// @vitest-environment node
import Dexie from 'dexie';
import { IDBKeyRange, indexedDB } from 'fake-indexeddb';
import { afterEach, expect, it, vi } from 'vitest';
import {
  createGameplay,
  createP1Gameplay,
  prepareRecovery,
  validateSnapshot,
} from '../gameplay/p0';
import type { CloudSaveRecord } from './cloudSaveRepository';
import { createLocalSaveImportExport } from './localSaveImportExport';
import { createLocalSaveRepository, type LocalSaveData } from './localSaveRepository';
import { createSaveSyncService } from './saveSyncService';
import { createScopedLocalSaveRepository } from './scopedLocalSaveRepository';

Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;

const take = <T>(result: { ok: true; data: T } | { ok: false; error: unknown }): T => {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.data;
};

const world = (): LocalSaveData['world'] => ({
  sceneId: 'shahe-campus',
  position: [1, 0.73, 1],
  rotationY: 0,
});

const saveData = (game: unknown): LocalSaveData => ({
  schemaVersion: 1,
  contentVersion: 'integration-playtest-1',
  world: world(),
  game: game as LocalSaveData['game'],
});

const validateSaveData = (data: LocalSaveData) => validateSnapshot(data.game).ok;

const legacySnapshots = () => {
  const v2 = take(createGameplay({ seed: 7 })).getSnapshot();
  const v1 = { ...v2, modelVersion: 1, pets: { catAffinity: v2.pets.catAffinity } };
  const v3 = take(createP1Gameplay({ seed: 2 })).getSnapshot();
  expect(validateSnapshot(v1).ok).toBe(true);
  expect(validateSnapshot(v2).ok).toBe(true);
  expect(validateSnapshot(v3).ok).toBe(true);
  return { v1, v2, v3 };
};

afterEach(() => vi.unstubAllGlobals());

it('stores v1/v2/v3 snapshots locally and writes migrated v3 back without losing the slot', async () => {
  const name = 'v3-local-migration';
  const repository = createLocalSaveRepository(name);
  const { v1, v2, v3 } = legacySnapshots();
  const snapshots = [
    ['legacy-v1', v1, 1],
    ['legacy-v2', v2, 2],
    ['current-v3', v3, 3],
  ] as const;
  try {
    for (const [saveId, snapshot] of snapshots) {
      expect(
        await repository.save({
          saveId,
          name: saveId,
          data: saveData(snapshot),
          expectedRevision: null,
        }),
      ).toMatchObject({ ok: true, data: { revision: 1 } });
    }
    for (const [saveId, , version] of snapshots) {
      const loaded = take(await repository.load(saveId));
      expect(loaded.data.game.modelVersion).toBe(version);
      expect(validateSnapshot(loaded.data.game).ok).toBe(true);
    }

    const p1 = take(createP1Gameplay({ seed: 99 }));
    for (const [saveId, , version] of snapshots) {
      const loaded = take(await repository.load(saveId));
      const prepared = take(prepareRecovery(loaded.data.game));
      expect(prepared.modelVersion).toBe(version === 3 ? 3 : 2);
      const restored = take(p1.restoreSnapshot(prepared, true));
      expect(restored.modelVersion).toBe(3);
      const migrated = await repository.save({
        saveId,
        name: loaded.name,
        data: { ...loaded.data, game: restored as unknown as LocalSaveData['game'] },
        expectedRevision: loaded.revision,
      });
      expect(migrated).toMatchObject({
        ok: true,
        data: { revision: loaded.revision + 1, data: { game: { modelVersion: 3 } } },
      });
    }
    const p0 = take(createGameplay({ seed: 5 }));
    const current = take(await repository.load('current-v3'));
    expect(p0.restoreSnapshot(current.data.game, true)).toEqual({
      ok: false,
      error: { code: 'P1_DISABLED' },
    });
  } finally {
    repository.close();
    await Dexie.delete(name);
  }
});

it('round-trips the six post-P1 avatar IDs locally and preserves legacy default through migration', async () => {
  const name = 'v3-avatar-ids';
  const repository = createLocalSaveRepository(name);
  const { v2, v3 } = legacySnapshots();
  const avatarIds = [
    'girl-linxi',
    'girl-suwan',
    'girl-xiaotao',
    'boy-chenyu',
    'boy-linmo',
    'boy-luoyang',
  ];
  try {
    for (const baseModelId of avatarIds) {
      const game = { ...v3, profile: { ...v3.profile, baseModelId } };
      expect(validateSnapshot(game).ok).toBe(true);
      expect(
        await repository.save({
          saveId: baseModelId,
          name: baseModelId,
          data: saveData(game),
          expectedRevision: null,
        }),
      ).toMatchObject({ ok: true, data: { data: { game: { profile: { baseModelId } } } } });
      const loaded = take(await repository.load(baseModelId));
      expect(loaded.data.game.profile).toMatchObject({ baseModelId });
      expect(validateSnapshot(loaded.data.game).ok).toBe(true);
    }

    const legacy = { ...v2, profile: { ...v2.profile, baseModelId: 'default' } };
    expect(validateSnapshot(legacy).ok).toBe(true);
    expect(
      await repository.save({
        saveId: 'legacy-default',
        name: 'legacy-default',
        data: saveData(legacy),
        expectedRevision: null,
      }),
    ).toMatchObject({ ok: true });
    const loadedLegacy = take(await repository.load('legacy-default'));
    expect(loadedLegacy.data.game.profile).toMatchObject({ baseModelId: 'default' });
    const p1 = take(createP1Gameplay({ seed: 99 }));
    const restored = take(p1.restoreSnapshot(take(prepareRecovery(loadedLegacy.data.game)), true));
    expect(restored.modelVersion).toBe(3);
    expect(restored.profile.baseModelId).toBe('default');
    expect(validateSnapshot(restored).ok).toBe(true);
  } finally {
    repository.close();
    await Dexie.delete(name);
  }
});

it('imports a valid v3 backup after business validation and rejects malformed v3 data', async () => {
  const name = 'v3-local-import';
  const repository = createLocalSaveRepository(name);
  const { v3 } = legacySnapshots();
  try {
    expect(
      await repository.save({
        saveId: 'source-v3',
        name: 'v3',
        data: saveData(v3),
        expectedRevision: null,
      }),
    ).toMatchObject({ ok: true });
    const backups = createLocalSaveImportExport(repository, validateSaveData, () => 'imported-v3');
    const exported = take(await backups.exportSave('source-v3'));
    const imported = await backups.importSave(exported);
    expect(imported).toMatchObject({
      ok: true,
      data: { saveId: 'imported-v3', data: { game: { modelVersion: 3 } } },
    });
    expect(await backups.importSave(exported)).toMatchObject({
      error: { code: 'SAVE_ID_CONFLICT' },
    });
    const invalid = JSON.stringify({
      name: 'bad-v3',
      data: saveData({ ...v3, campus: null }),
    });
    expect(await backups.importSave(invalid)).toEqual({
      ok: false,
      error: { code: 'INVALID_SAVE_DATA' },
    });
    const listed = await repository.list();
    if (!listed.ok) throw new Error(JSON.stringify(listed.error));
    expect(listed.data.map((entry) => entry.saveId).sort()).toEqual(['imported-v3', 'source-v3']);
  } finally {
    repository.close();
    await Dexie.delete(name);
  }
});

it('isolates v3 snapshots per account and copies guest v3 data only explicitly', async () => {
  const base = 'v3-scope';
  const aliceId = '11111111-1111-4111-8111-111111111111';
  const bobId = '22222222-2222-4222-8222-222222222222';
  const copiedId = '33333333-3333-4333-8333-333333333333';
  let active: string | null = null;
  const guest = createScopedLocalSaveRepository(null, () => active, validateSaveData, base);
  const alice = createScopedLocalSaveRepository(aliceId, () => active, validateSaveData, base);
  const bob = createScopedLocalSaveRepository(bobId, () => active, validateSaveData, base);
  const { v3 } = legacySnapshots();
  try {
    expect(
      await guest.save({
        saveId: 'guest-v3',
        name: 'guest-v3',
        data: saveData(v3),
        expectedRevision: null,
      }),
    ).toMatchObject({ ok: true });
    active = aliceId;
    expect(await guest.list()).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    expect(await alice.list()).toEqual({ ok: true, data: [] });
    expect(await alice.copyGuestSave('guest-v3', copiedId)).toMatchObject({
      ok: true,
      data: { saveId: copiedId, data: { game: { modelVersion: 3 } } },
    });
    active = bobId;
    expect(await alice.load(copiedId)).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    expect(await bob.list()).toEqual({ ok: true, data: [] });
    active = null;
    expect(await guest.load('guest-v3')).toMatchObject({
      ok: true,
      data: { data: { game: { modelVersion: 3 } } },
    });
  } finally {
    guest.close();
    alice.close();
    bob.close();
    for (const database of [base, base + ':account:' + aliceId, base + ':account:' + bobId])
      await Dexie.delete(database);
  }
});

it('uploads and resolves cloud conflicts with a real v3 snapshot intact', async () => {
  vi.stubGlobal('navigator', {
    locks: {
      request: async (_name: string, _opts: unknown, cb: (lock: object) => unknown) => cb({}),
    },
  });
  const saveId = '44444444-4444-4444-8444-444444444444';
  const ownerId = '55555555-5555-4555-8555-555555555555';
  const { v3 } = legacySnapshots();
  const nextV3 = take(createP1Gameplay({ seed: 77 })).getSnapshot();
  let remote: CloudSaveRecord | undefined;
  const cloud = {
    load: vi.fn(async () =>
      remote
        ? { ok: true as const, data: structuredClone(remote) }
        : { ok: false as const, error: { code: 'SAVE_NOT_FOUND', message: 'missing' } },
    ),
    write: vi.fn(
      async (_id: string, name: string, data: LocalSaveData, expectedRevision: number | null) => {
        if ((remote?.revision ?? null) !== expectedRevision) {
          return { ok: false as const, error: { code: 'SAVE_CONFLICT', message: 'conflict' } };
        }
        remote = {
          saveId,
          name,
          revision: (remote?.revision ?? 0) + 1,
          createdAt: remote?.createdAt ?? '2026-12-22T00:00:00.000Z',
          updatedAt: '2026-12-22T00:00:00.000Z',
          data: structuredClone(data),
        };
        return { ok: true as const, data: structuredClone(remote) };
      },
    ),
  };
  const database = 'v3-sync';
  const sync = createSaveSyncService(
    cloud,
    () => ({ userId: ownerId, csrfToken: 'token' }),
    database,
  );
  const local = (localRevision: number, game: unknown) => ({
    saveId,
    name: 'v3',
    localRevision,
    data: saveData(game),
  });
  try {
    expect(await sync.upload(ownerId, local(1, v3))).toMatchObject({
      ok: true,
      data: { baseRevision: 1, uploadedLocalRevision: 1 },
    });
    expect(cloud.write.mock.calls[0]?.[2]).toEqual(local(1, v3).data);
    remote = {
      saveId,
      name: 'v3',
      revision: 2,
      createdAt: '2026-12-22T00:00:00.000Z',
      updatedAt: '2026-12-22T00:00:00.000Z',
      data: saveData(nextV3),
    };
    expect(await sync.upload(ownerId, local(2, nextV3))).toMatchObject({
      error: { code: 'SAVE_CONFLICT' },
    });
    expect(await sync.resolveConflict(ownerId, local(2, nextV3), 2, 'use-cloud')).toMatchObject({
      ok: true,
    });
    expect(await sync.status(ownerId, saveId, 2)).toMatchObject({
      data: { status: 'synced', baseRevision: 2 },
    });
  } finally {
    sync.close();
    await Dexie.delete(database);
  }
});
