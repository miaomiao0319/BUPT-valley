import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { probeRecords } from './schema.ts';

const migrationsFolder = fileURLToPath(new URL('./drizzle/', import.meta.url));

test('generated migrations apply to independent SQLite files and records persist after reopening', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'campus-sqlite-'));
  try {
    for (const name of ['first.sqlite', 'second.sqlite']) {
      const path = join(directory, name);
      const connection = new Database(path);
      try {
        const db = drizzle(connection);
        migrate(db, { migrationsFolder });
        migrate(db, { migrationsFolder });
        db.insert(probeRecords).values({ id: 'prototype', day: 2 }).run();
      } finally {
        connection.close();
      }
      const reopened = new Database(path);
      try {
        assert.deepEqual(drizzle(reopened).select().from(probeRecords).all(), [
          { id: 'prototype', day: 2 },
        ]);
      } finally {
        reopened.close();
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('M3 database constraints, session rotation, expiry and persistent account authentication', async () => {
  const { openDatabase } = await import('./database.ts');
  const { createAccountService } = await import('./accountService.ts');
  const { createSessionStore } = await import('./sessionStore.ts');
  const { users, sessions, gameSaves } = await import('./schema.ts');
  const directory = await mkdtemp(join(tmpdir(), 'campus-auth-'));
  const file = join(directory, 'auth.sqlite');
  const password = '测试密码-LongPassword15';
  let connection = openDatabase(file);
  try {
    const accounts = createAccountService(connection.db);
    const registered = await accounts.register('Campus_Test', password);
    assert.equal(registered.ok, true);
    assert.equal((await accounts.register('campus_test', password)).ok, false);
    assert.equal((await accounts.register('bad', 'short')).ok, false);
    const row = connection.db.select().from(users).get()!;
    assert.notEqual(row.passwordHash, password);
    assert.match(row.passwordHash, /^\$argon2id\$/);
    const bad = await accounts.authenticate('Campus_Test', 'wrong-password-123');
    assert.deepEqual(bad, await accounts.authenticate('nobody', 'wrong-password-123'));
    const signedIn = await accounts.authenticate('CAMPUS_TEST', password);
    assert.equal(signedIn.ok, true);
    assert.throws(() =>
      connection.db
        .insert(gameSaves)
        .values({
          id: 'save',
          userId: 'not-owner',
          name: 'x',
          schemaVersion: 1,
          contentVersion: 'x',
          revision: 1,
          stateJson: '{}',
          createdAt: 1,
          updatedAt: 1,
        })
        .run(),
    );
    assert.throws(() =>
      connection.db
        .insert(gameSaves)
        .values({
          id: 'save',
          userId: row.id,
          name: 'x',
          schemaVersion: 1,
          contentVersion: 'x',
          revision: 0,
          stateJson: '{}',
          createdAt: 1,
          updatedAt: 1,
        })
        .run(),
    );
    let now = 100000;
    const store = createSessionStore(connection.db, () => now);
    const anonymous = store.create(null);
    const rotated = store.rotate(anonymous.id, row.id)!;
    assert.notEqual(anonymous.id, rotated.id);
    assert.notEqual(anonymous.csrfToken, rotated.csrfToken);
    assert.equal(store.read(anonymous.id), null);
    assert.equal(store.rotate(anonymous.id, row.id), null);
    assert.equal(
      connection.db.select().from(sessions).get()!.sessionDataJson.includes(rotated.id),
      false,
    );
    connection.close();
    connection = openDatabase(file);
    const reopened = createSessionStore(connection.db, () => now);
    assert.equal(reopened.read(rotated.id)?.userId, row.id);
    const verified = await createAccountService(connection.db).authenticate(
      'campus_test',
      password,
    );
    assert.equal(verified.ok, true);
    now += 24 * 60 * 60 * 1000;
    assert.equal(reopened.read(rotated.id), null);
    const active = reopened.create(row.id);
    for (let i = 0; i < 13; i++) {
      now += 12 * 60 * 60 * 1000;
      assert.ok(reopened.read(active.id));
    }
    now += 12 * 60 * 60 * 1000;
    assert.equal(reopened.read(active.id), null);
    const revoked = reopened.create(row.id);
    reopened.destroy(revoked.id);
    assert.equal(reopened.read(revoked.id), null);
  } finally {
    connection.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('online backup restores a separate verified database without resurrecting sessions', async () => {
  const { openDatabase } = await import('./database.ts');
  const { restoreDatabaseCopy } = await import('./databaseBackup.ts');
  const { createAccountService } = await import('./accountService.ts');
  const { createSessionStore } = await import('./sessionStore.ts');
  const directory = await mkdtemp(join(tmpdir(), 'campus-backup-'));
  const source = openDatabase(join(directory, 'active.sqlite'));
  try {
    const account = await createAccountService(source.db).register(
      'Restore_User',
      'long-password-12345',
    );
    assert.equal(account.ok, true);
    if (!account.ok) throw new Error('register');
    const session = createSessionStore(source.db).create(account.data.userId);
    const backup = join(directory, 'backup.sqlite'),
      target = join(directory, 'restored.sqlite');
    await source.backup(backup);
    await assert.rejects(source.backup(backup));
    createSessionStore(source.db).destroy(session.id);
    await restoreDatabaseCopy(backup, target);
    await assert.rejects(restoreDatabaseCopy(backup, target));
    const restored = openDatabase(target);
    try {
      assert.equal(createSessionStore(restored.db).read(session.id), null);
      assert.equal(
        (
          await createAccountService(restored.db).authenticate(
            'restore_user',
            'long-password-12345',
          )
        ).ok,
        true,
      );
    } finally {
      restored.close();
    }
  } finally {
    source.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('V0 cloud validator uses the real gameplay snapshot and rejects invalid semantic data', async (t) => {
  const { createPlaytestCloudValidator, loadGameplayValidation } =
    await import('./cloudValidation.ts');
  const { openDatabase } = await import('./database.ts');
  const { createAccountService } = await import('./accountService.ts');
  const { createCloudSaveRepository } = await import('./cloudSaveRepository.ts');
  const { randomUUID } = await import('node:crypto');
  const { createGameplay } = await loadGameplayValidation();
  const gameplay = createGameplay({ seed: 123 });
  assert.equal(gameplay.ok, true);
  if (!gameplay.ok) throw new Error('initialization');
  const validate = await createPlaytestCloudValidator();
  const snapshot = {
    schemaVersion: 1,
    contentVersion: 'integration-playtest-1',
    world: { sceneId: 'shahe-campus', position: [0, 0.73, 0], rotationY: 0 },
    game: gameplay.data.getSnapshot(),
  };
  assert.equal(validate(snapshot), true);
  const invalid = structuredClone(snapshot);
  (invalid.game.semester as unknown as { status: unknown }).status = ['active'];
  assert.equal(validate(invalid), false);
  assert.equal(
    validate({ ...snapshot, world: { ...snapshot.world, position: [9999, 0.73, 0] } }),
    false,
  );
  assert.equal(validate({ ...snapshot, contentVersion: 'unknown' }), false);
  assert.equal(validate({ ...snapshot, userId: 'fake' }), false);
  const database = openDatabase(':memory:');
  t.after(() => database.close());
  const account = await createAccountService(database.db).register(
    'cloud_real',
    'long-password-12345',
  );
  if (!account.ok) throw new Error('account');
  const repository = createCloudSaveRepository(database.db, validate),
    id = randomUUID();
  const created = repository.create(account.data.userId, id, 'real', snapshot);
  assert.equal(created.ok, true);
  assert.deepEqual(repository.update(account.data.userId, id, 'bad', 1, invalid), {
    ok: false,
    error: { code: 'INVALID_SAVE_DATA' },
  });
  assert.deepEqual(repository.load(account.data.userId, id), created);
  const { gameSaves } = await import('./schema.ts');
  const { eq } = await import('drizzle-orm');
  database.db.update(gameSaves).set({ revision: 1.5 }).where(eq(gameSaves.id, id)).run();
  assert.deepEqual(repository.load(account.data.userId, id), {
    ok: false,
    error: { code: 'INVALID_SAVE_DATA' },
  });
  assert.deepEqual(repository.list(account.data.userId), { ok: true, data: [] });
  assert.deepEqual(repository.delete(account.data.userId, id, 1), {
    ok: false,
    error: { code: 'INVALID_SAVE_DATA' },
  });
  assert.equal(database.db.select().from(gameSaves).get()?.revision, 1.5);
});

test('maintenance CLI backs up without migrations and restores only to a fresh file', async () => {
  const { execFileSync } = await import('node:child_process');
  const { openDatabase } = await import('./database.ts');
  const { createAccountService } = await import('./accountService.ts');
  const { createSessionStore } = await import('./sessionStore.ts');
  const { users, sessions } = await import('./schema.ts');
  const folder = await mkdtemp(join(tmpdir(), 'campus-cli-'));
  const sourcePath = join(folder, 'source.sqlite'),
    backup = join(folder, 'backup.sqlite'),
    copy = join(folder, 'copy.sqlite');
  const cli = fileURLToPath(new URL('./db-maintenance.ts', import.meta.url));
  const run = (...args: string[]) =>
    execFileSync(process.execPath, [cli, ...args], { stdio: 'pipe', encoding: 'utf8' });
  const source = openDatabase(sourcePath);
  try {
    const account = await createAccountService(source.db).register(
      'cli_user',
      'backup-test-password',
    );
    if (!account.ok) throw new Error('register');
    createSessionStore(source.db).create(account.data.userId);
    assert.match(run('backup', sourcePath, backup), /completed/);
    assert.throws(() => run('backup', sourcePath, backup));
    assert.match(run('restore-copy', backup, copy), /completed/);
    assert.throws(() => run('restore-copy', backup, copy));
    assert.throws(() =>
      run('backup', join(folder, 'missing.sqlite'), join(folder, 'uncreated.sqlite')),
    );
    const restored = openDatabase(copy);
    try {
      assert.deepEqual(
        restored.db.select().from(users).all(),
        source.db.select().from(users).all(),
      );
      assert.equal(restored.db.select().from(sessions).all().length, 0);
      assert.equal(source.db.select().from(sessions).all().length, 1);
    } finally {
      restored.close();
    }
  } finally {
    source.close();
    await rm(folder, { recursive: true, force: true });
  }
});

test('maintenance restore preserves a pre-auth database without creating a new schema', async () => {
  const { execFileSync } = await import('node:child_process');
  const directory = await mkdtemp(join(tmpdir(), 'campus-old-backup-'));
  const original = join(directory, 'old.sqlite'),
    copy = join(directory, 'copy.sqlite');
  const cli = fileURLToPath(new URL('./db-maintenance.ts', import.meta.url));
  try {
    const source = new Database(original);
    try {
      source.exec('CREATE TABLE probe_records(id TEXT PRIMARY KEY, day INTEGER NOT NULL)');
      source.prepare('INSERT INTO probe_records VALUES (?,?)').run('old', 2);
    } finally {
      source.close();
    }
    execFileSync(process.execPath, [cli, 'restore-copy', original, copy], { stdio: 'pipe' });
    const restored = new Database(copy, { readonly: true, fileMustExist: true });
    try {
      assert.deepEqual(restored.prepare('SELECT * FROM probe_records').all(), [
        { id: 'old', day: 2 },
      ]);
      assert.equal(
        restored.prepare("SELECT 1 FROM sqlite_master WHERE name='sessions'").get(),
        undefined,
      );
    } finally {
      restored.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
