// @vitest-environment node
import Dexie from 'dexie';
import { IDBKeyRange, indexedDB, IDBObjectStore } from 'fake-indexeddb';
import { expect, it, vi } from 'vitest';
import { createLocalSaveImportExport } from './localSaveImportExport';
import { createLocalSaveRepository, type LocalSaveData } from './localSaveRepository';

Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;

const data: LocalSaveData = {
  schemaVersion: 1,
  contentVersion: 'fixture',
  world: { sceneId: 'campus', position: [0, 0, 0], rotationY: 0 },
  game: { clock: { day: 1, minuteOfDay: 480 }, semester: { semesterNumber: 1 } },
};
const createRequest = { saveId: 'original', name: '校园', expectedRevision: null, data };

it('allows only one concurrent write and protects against stale deletes', async () => {
  const databaseName = 'cas-test';
  const first = createLocalSaveRepository(databaseName);
  const second = createLocalSaveRepository(databaseName);
  try {
    expect(await first.save(createRequest)).toMatchObject({ ok: true });
    const update = { ...createRequest, expectedRevision: 1 };
    const results = await Promise.all([
      first.save({ ...update, name: 'first' }),
      second.save({ ...update, name: 'second' }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results).toContainEqual({ ok: false, error: { code: 'SAVE_CONFLICT' } });
    expect(await second.delete('original', 1)).toMatchObject({ error: { code: 'SAVE_CONFLICT' } });
    const winner = results.find((result) => result.ok);
    expect(await second.load('original')).toEqual(winner);
  } finally {
    first.close();
    second.close();
    await Dexie.delete(databaseName);
  }
});

it('round-trips JSON into a new record and rejects bad imports without changing the original', async () => {
  const databaseName = 'backup-test';
  const repository = createLocalSaveRepository(databaseName);
  try {
    const original = await repository.save(createRequest);
    const backups = createLocalSaveImportExport(
      repository,
      () => true,
      () => 'imported',
    );
    const exported = await backups.exportSave('original');
    if (!exported.ok) throw new Error(exported.error.code);
    expect(await backups.importSave(exported.data)).toMatchObject({
      ok: true,
      data: { saveId: 'imported', revision: 1, data },
    });
    expect(await backups.importSave(exported.data)).toMatchObject({
      error: { code: 'SAVE_ID_CONFLICT' },
    });
    expect(await backups.importSave('{')).toMatchObject({ error: { code: 'INVALID_SAVE_DATA' } });
    expect(await repository.load('original')).toEqual(original);
  } finally {
    repository.close();
    await Dexie.delete(databaseName);
  }
});

it('keeps the old row on failed migration and atomically backs it up on success', async () => {
  const databaseName = 'migration-test';
  const repository = createLocalSaveRepository(databaseName, { 0: () => data });
  const inspection = new Dexie(databaseName);
  const previous = new Dexie(databaseName);
  previous.version(1).stores({ saves: 'saveId', deletedIds: 'saveId' });
  const legacy = {
    saveId: 'original',
    name: '校园',
    localRevision: 1,
    data: { schemaVersion: 0 },
  };
  try {
    await previous.table('saves').put(legacy);
    previous.close();
    expect(await repository.list()).toMatchObject({ ok: true, data: [{ revision: 1 }] });
    await inspection.open();
    const put = IDBObjectStore.prototype.put;
    const rejectWrite = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
      this: IDBObjectStore,
      ...args: Parameters<typeof put>
    ) {
      if (this.name === 'saves')
        throw new DOMException('Injected write failure', 'QuotaExceededError');
      return put.apply(this, args);
    });
    try {
      expect(await repository.load('original')).toMatchObject({
        error: { code: 'INTERNAL_ERROR' },
      });
    } finally {
      rejectWrite.mockRestore();
    }
    expect(await inspection.table('saves').get('original')).toEqual(legacy);
    expect(await inspection.table('saveBackups').count()).toBe(0);
    expect(await repository.load('original')).toMatchObject({
      ok: true,
      data: { revision: 2, data },
    });
    expect(await inspection.table('saveBackups').get(['original', 1])).toEqual(legacy);
    expect(await repository.load('original')).toMatchObject({ ok: true, data: { revision: 2 } });
    expect(await repository.save({ ...createRequest, expectedRevision: 1 })).toMatchObject({
      error: { code: 'SAVE_CONFLICT' },
    });
  } finally {
    repository.close();
    inspection.close();
    previous.close();
    await Dexie.delete(databaseName);
  }
});

it('lists healthy saves alongside unreadable records and preserves the originals', async () => {
  const databaseName = 'bad-save-test';
  const repository = createLocalSaveRepository(databaseName);
  const inspection = new Dexie(databaseName);
  try {
    const original = await repository.save(createRequest);
    expect(original.ok).toBe(true);
    await inspection.open();
    const table = inspection.table('saves');
    const broken = { saveId: 'broken', localRevision: 1, data: { schemaVersion: 1 } };
    const future = { saveId: 'future', localRevision: 1, data: { ...data, schemaVersion: 2 } };
    await table.bulkPut([broken, future]);
    const beforeList = await table.toArray();
    expect(await repository.list()).toMatchObject({
      ok: true,
      data: [{ saveId: 'original', revision: 1 }],
    });
    expect(await repository.load('original')).toEqual(original);
    expect(await repository.load('broken')).toMatchObject({ error: { code: 'INVALID_SAVE_DATA' } });
    expect(await repository.load('future')).toMatchObject({
      error: { code: 'UNSUPPORTED_SAVE_VERSION' },
    });
    expect(await table.toArray()).toEqual(beforeList);
  } finally {
    repository.close();
    inspection.close();
    await Dexie.delete(databaseName);
  }
});
it.each([0, 1, 2])(
  'preserves unreadable or unmigrated schema %i on direct update',
  async (version) => {
    const name = 'protected-' + version;
    const repo = createLocalSaveRepository(name, { 0: () => data });
    const db = new Dexie(name);
    try {
      await repo.save(createRequest);
      await db.open();
      const table = db.table('saves');
      const row = { ...(await table.get('original')), data: { schemaVersion: version } };
      await table.put(row);
      const result = await repo.save({ ...createRequest, expectedRevision: 1 });
      expect(result).toMatchObject({
        error: {
          code:
            version === 0
              ? 'SAVE_CONFLICT'
              : version === 1
                ? 'INVALID_SAVE_DATA'
                : 'UNSUPPORTED_SAVE_VERSION',
        },
      });
      expect(await table.get('original')).toEqual(row);
      if (version === 0) {
        const loaded = await Promise.all([repo.load('original'), repo.load('original')]);
        for (const item of loaded) expect(item).toMatchObject({ ok: true, data: { revision: 2 } });
        expect(await db.table('saveBackups').toArray()).toEqual([row]);
      }
    } finally {
      db.close();
      repo.close();
      await Dexie.delete(name);
    }
  },
);
it('migrates legacy JSON into a separate slot and rejects broken migration output', async () => {
  const name = 'import-migration';
  const repo = createLocalSaveRepository(name, {
    0: (raw) => (raw && typeof raw === 'object' && 'legacy' in raw ? data : { schemaVersion: 1 }),
  });
  try {
    const original = await repo.save(createRequest);
    const validate = vi.fn(() => true);
    const importer = createLocalSaveImportExport(repo, validate, () => 'copy');
    const json = (extra: object) =>
      JSON.stringify({ name: 'copy', data: { schemaVersion: 0, ...extra } });
    expect(await importer.importSave(json({}))).toMatchObject({
      error: { code: 'INVALID_SAVE_DATA' },
    });
    expect(validate).not.toHaveBeenCalled();
    expect(await importer.importSave(json({ legacy: true }))).toMatchObject({
      ok: true,
      data: { saveId: 'copy', revision: 1, data },
    });
    expect(validate).toHaveBeenCalledWith(data);
    expect(await repo.load('original')).toEqual(original);
  } finally {
    repo.close();
    await Dexie.delete(name);
  }
});

it('restores a migrated backup once into a fresh slot even if the current snapshot is corrupt', async () => {
  const name = 'recover-legacy';
  const repo = createLocalSaveRepository(name, { 0: () => data });
  const db = new Dexie(name);
  try {
    await repo.save(createRequest);
    await db.open();
    const saves = db.table('saves');
    await saves.update('original', { data: { schemaVersion: 0 } });
    const original = await saves.get('original');
    expect(await repo.load('original')).toMatchObject({ ok: true, data: { revision: 2 } });
    await saves.update('original', { data: null });
    const damaged = await saves.get('original');
    expect(await repo.listMigrationBackups()).toEqual({
      ok: true,
      data: [{ saveId: 'original', revision: 1 }],
    });
    const restore = () =>
      repo.restoreMigrationBackup(
        'original',
        1,
        'copy',
        (snapshot) => snapshot.world.sceneId === 'campus',
      );
    const attempts = await Promise.all([restore(), restore()]);
    expect(attempts.filter((r) => r.ok)).toHaveLength(1);
    expect(attempts).toContainEqual({ ok: false, error: { code: 'SAVE_ID_CONFLICT' } });
    expect(await repo.load('copy')).toMatchObject({ ok: true, data: { revision: 1, data } });
    expect(await saves.get('original')).toEqual(damaged);
    expect(await db.table('saveBackups').toArray()).toEqual([original]);
  } finally {
    db.close();
    repo.close();
    await Dexie.delete(name);
  }
});

it('rejects missing, unsupported, invalid and deleted backup sources and protected targets', async () => {
  const name = 'recover-errors';
  const repo = createLocalSaveRepository(name);
  const db = new Dexie(name);
  try {
    const original = await repo.save(createRequest);
    await db.open();
    const backups = db.table('saveBackups');
    const row = await db.table('saves').get('original');
    const restore = (target = 'new', check = () => true) =>
      repo.restoreMigrationBackup('original', 1, target, check);
    const error = (code: string) => ({ ok: false, error: { code } });
    expect(await restore()).toEqual(error('SAVE_NOT_FOUND'));
    await backups.put({ ...row, data: { schemaVersion: 0 } });
    expect(await restore()).toEqual(error('UNSUPPORTED_SAVE_VERSION'));
    await backups.put({ ...row, data: null });
    expect(await restore()).toEqual(error('INVALID_SAVE_DATA'));
    await backups.put(row);
    expect(await restore('new', () => false)).toEqual(error('INVALID_SAVE_DATA'));
    expect(
      await restore('new', () => {
        throw new Error();
      }),
    ).toEqual(error('INVALID_SAVE_DATA'));
    expect(await restore('original')).toEqual(error('SAVE_ID_CONFLICT'));
    await repo.save({ ...createRequest, saveId: 'gone' });
    await repo.delete('gone', 1);
    expect(await restore('gone')).toEqual(error('SAVE_ID_CONFLICT'));
    expect(await repo.load('original')).toEqual(original);
    await repo.delete('original', 1);
    expect(await repo.listMigrationBackups()).toEqual({ ok: true, data: [] });
    expect(await restore()).toEqual(error('SAVE_NOT_FOUND'));
    expect(await db.table('saves').count()).toBe(0);
    expect(await backups.toArray()).toEqual([row]);
  } finally {
    db.close();
    repo.close();
    await Dexie.delete(name);
  }
});

it.each([0, -1, 1.5, '1', null])(
  'rejects corrupt stored revision %s without exposing an unusable save',
  async (revision) => {
    const databaseName = 'corrupt-revision-' + String(revision);
    const repository = createLocalSaveRepository(databaseName);
    const db = new Dexie(databaseName);
    try {
      await repository.save(createRequest);
      await repository.save({ ...createRequest, saveId: 'healthy' });
      await db.open();
      const table = db.table('saves');
      const row = { ...(await table.get('original')), localRevision: revision };
      await table.put(row);
      expect(await repository.load('original')).toEqual({
        ok: false,
        error: { code: 'INVALID_SAVE_DATA' },
      });
      expect(await repository.list()).toMatchObject({
        ok: true,
        data: [{ saveId: 'healthy', revision: 1 }],
      });
      expect(await table.get('original')).toEqual(row);
    } finally {
      db.close();
      repository.close();
      await Dexie.delete(databaseName);
    }
  },
);

it('keeps the latest committed snapshot through a failed autosave and retries only persistence', async () => {
  const databaseName = 'autosave-retry-sequence';
  const repository = createLocalSaveRepository(databaseName);
  try {
    const created = await repository.save(createRequest);
    if (!created.ok) throw new Error(created.error.code);
    const attendance = { ...data, game: { ...data.game, attendance: 'attended' } };
    const checkpoint = { ...attendance, game: { ...attendance.game, challenge: 'in-progress' } };
    const settled = {
      ...checkpoint,
      game: { ...checkpoint.game, challenge: 'settled', knowledge: 20 },
    };
    const first = await repository.save({
      ...createRequest,
      expectedRevision: created.data.revision,
      data: attendance,
    });
    if (!first.ok) throw new Error(first.error.code);
    const second = await repository.save({
      ...createRequest,
      expectedRevision: first.data.revision,
      data: checkpoint,
    });
    if (!second.ok) throw new Error(second.error.code);
    const write = { ...createRequest, expectedRevision: second.data.revision, data: settled };
    const failure = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('Injected quota failure', 'QuotaExceededError');
    });
    try {
      expect(await repository.save(write)).toEqual({
        ok: false,
        error: { code: 'INTERNAL_ERROR' },
      });
    } finally {
      failure.mockRestore();
    }
    expect(await repository.load('original')).toEqual(second);
    const final = await repository.save(write);
    expect(final).toMatchObject({ ok: true, data: { revision: 4, data: settled } });
    expect(await repository.load('original')).toEqual(final);
    expect(await repository.save(write)).toMatchObject({ error: { code: 'SAVE_CONFLICT' } });
    expect(await repository.load('original')).toEqual(final);
  } finally {
    repository.close();
    await Dexie.delete(databaseName);
  }
});

it('protects an existing slot on refresh and allows saving only after loading its current revision', async () => {
  const databaseName = 'refresh-conflict-recovery';
  const first = createLocalSaveRepository(databaseName);
  const second = createLocalSaveRepository(databaseName);
  try {
    const saved = await first.save(createRequest);
    expect(saved).toMatchObject({ ok: true, data: { revision: 1 } });
    expect(await second.save(createRequest)).toMatchObject({ error: { code: 'SAVE_ID_CONFLICT' } });
    expect(await second.load('original')).toEqual(saved);
    const loaded = await second.load('original');
    if (!loaded.ok) throw new Error(loaded.error.code);
    const updated = await second.save({
      ...createRequest,
      expectedRevision: loaded.data.revision,
      data: {
        ...loaded.data.data,
        game: { ...loaded.data.data.game, clock: { day: 2, minuteOfDay: 480 } },
      },
    });
    expect(updated).toMatchObject({ ok: true, data: { revision: 2 } });
    expect(await first.save({ ...createRequest, expectedRevision: 1 })).toMatchObject({
      error: { code: 'SAVE_CONFLICT' },
    });
    expect(await first.load('original')).toEqual(updated);
  } finally {
    first.close();
    second.close();
    await Dexie.delete(databaseName);
  }
});
