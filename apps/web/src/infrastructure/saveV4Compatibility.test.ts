// @vitest-environment node
import Dexie from 'dexie';
import { IDBKeyRange, indexedDB } from 'fake-indexeddb';
import { afterEach, expect, it, vi } from 'vitest';
import {
  createGameplay,
  createP1Gameplay,
  createV1Gameplay,
  prepareRecovery,
  termTimetable,
  validateSnapshot,
  type Snapshot,
} from '../gameplay/p0';
import type { CloudSaveRecord } from './cloudSaveRepository';
import { createLocalSaveImportExport } from './localSaveImportExport';
import { createLocalSaveRepository, type LocalSaveData } from './localSaveRepository';
import { createSaveSyncService } from './saveSyncService';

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

it('stores v4 saves, migrates v1/v2/v3 into legacyTerm v4, and rejects v4 in old entry points', async () => {
  const name = 'v4-local-migration';
  const repository = createLocalSaveRepository(name);
  const { v1, v2, v3 } = legacySnapshots();
  const v4 = take(createV1Gameplay({ seed: 11 })).getSnapshot();
  expect(v4.modelVersion).toBe(4);
  expect(v4.legacyTerm).toBe(false);
  expect(validateSnapshot(v4).ok).toBe(true);
  const snapshots = [
    ['legacy-v1', v1, 1],
    ['legacy-v2', v2, 2],
    ['legacy-v3', v3, 3],
    ['current-v4', v4, 4],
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

    const v1Gameplay = take(createV1Gameplay({ seed: 99 }));
    for (const [saveId, , version] of snapshots.slice(0, 3)) {
      const loaded = take(await repository.load(saveId));
      const prepared = take(prepareRecovery(loaded.data.game));
      expect(prepared.modelVersion).toBe(version === 1 ? 2 : version);
      const restored = take(v1Gameplay.restoreSnapshot(prepared, true));
      expect(restored.modelVersion).toBe(4);
      expect(restored.legacyTerm).toBe(true);
      const migrated = await repository.save({
        saveId,
        name: loaded.name,
        data: { ...loaded.data, game: restored as unknown as LocalSaveData['game'] },
        expectedRevision: loaded.revision,
      });
      expect(migrated).toMatchObject({
        ok: true,
        data: { revision: loaded.revision + 1, data: { game: { modelVersion: 4 } } },
      });
    }

    const p0 = take(createGameplay({ seed: 5 }));
    const p1 = take(createP1Gameplay({ seed: 6 }));
    const current = take(await repository.load('current-v4'));
    expect(p0.restoreSnapshot(current.data.game, true)).toEqual({
      ok: false,
      error: { code: 'V4_REQUIRED' },
    });
    expect(p1.restoreSnapshot(current.data.game, true)).toEqual({
      ok: false,
      error: { code: 'V4_REQUIRED' },
    });
  } finally {
    repository.close();
    await Dexie.delete(name);
  }
});

it('round-trips v4 lesson records and lecture progress through local import/export', async () => {
  const name = 'v4-lesson-import';
  const repository = createLocalSaveRepository(name);
  const game = take(createV1Gameplay({ seed: 42 }));
  take(game.advanceTime(60 * 1000));
  const session = termTimetable().sessions[0]!;
  take(game.commands.checkIn(session.sessionId, { locationId: session.locationId }));
  take(
    game.commands.chooseLesson(
      session.sessionId,
      'study',
      game.stateReader.getState().semester.semesterId,
    ),
  );
  const snapshot = game.getSnapshot();
  const record = snapshot.courses.records.find((item) => item.sessionId === session.sessionId);
  const progress = snapshot.courses.progress.find((item) => item.courseId === session.courseId);
  expect(snapshot.modelVersion).toBe(4);
  expect(snapshot.legacyTerm).toBe(false);
  expect(record).toMatchObject({ attendance: 'attended', lesson: 'study' });
  expect(record?.studyKnowledge ?? 0).toBeGreaterThan(0);
  expect(progress?.knowledge ?? 0).toBeGreaterThan(0);
  expect(validateSnapshot(snapshot).ok).toBe(true);
  try {
    expect(
      await repository.save({
        saveId: 'source-v4',
        name: 'v4',
        data: saveData(snapshot),
        expectedRevision: null,
      }),
    ).toMatchObject({ ok: true });
    const loaded = take(await repository.load('source-v4'));
    expect(loaded.data.game).toMatchObject({
      modelVersion: 4,
      legacyTerm: false,
      courses: {
        records: expect.arrayContaining([
          expect.objectContaining({
            sessionId: session.sessionId,
            lesson: 'study',
            studyKnowledge: record?.studyKnowledge,
          }),
        ]),
      },
    });
    expect(validateSnapshot(loaded.data.game).ok).toBe(true);

    const backups = createLocalSaveImportExport(repository, validateSaveData, () => 'imported-v4');
    const exported = take(await backups.exportSave('source-v4'));
    const imported = await backups.importSave(exported);
    expect(imported).toMatchObject({
      ok: true,
      data: { saveId: 'imported-v4', data: { game: { modelVersion: 4, legacyTerm: false } } },
    });
    if (imported.ok) {
      const importedGame = imported.data.data.game as unknown as Snapshot;
      expect(
        importedGame.courses.records.find((item) => item.sessionId === session.sessionId),
      ).toMatchObject({ lesson: 'study', studyKnowledge: record?.studyKnowledge });
    }
    const invalid = JSON.stringify({
      name: 'bad-v4',
      data: saveData({ ...snapshot, legacyTerm: 'false' }),
    });
    expect(await backups.importSave(invalid)).toEqual({
      ok: false,
      error: { code: 'INVALID_SAVE_DATA' },
    });
  } finally {
    repository.close();
    await Dexie.delete(name);
  }
});

it('uploads and resolves cloud conflicts with a real v4 snapshot intact', async () => {
  vi.stubGlobal('navigator', {
    locks: {
      request: async (_name: string, _opts: unknown, cb: (lock: object) => unknown) => cb({}),
    },
  });
  const saveId = '66666666-6666-4666-8666-666666666666';
  const ownerId = '77777777-7777-4777-8777-777777777777';
  const v4 = take(createV1Gameplay({ seed: 12 })).getSnapshot();
  const nextV4 = take(createV1Gameplay({ seed: 13 })).getSnapshot();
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
          createdAt: remote?.createdAt ?? '2026-12-23T00:00:00.000Z',
          updatedAt: '2026-12-23T00:00:00.000Z',
          data: structuredClone(data),
        };
        return { ok: true as const, data: structuredClone(remote) };
      },
    ),
  };
  const database = 'v4-sync';
  const sync = createSaveSyncService(
    cloud,
    () => ({ userId: ownerId, csrfToken: 'token' }),
    database,
  );
  const local = (localRevision: number, game: unknown) => ({
    saveId,
    name: 'v4',
    localRevision,
    data: saveData(game),
  });
  try {
    expect(await sync.upload(ownerId, local(1, v4))).toMatchObject({
      ok: true,
      data: { baseRevision: 1, uploadedLocalRevision: 1 },
    });
    expect(cloud.write.mock.calls[0]?.[2]).toEqual(local(1, v4).data);
    remote = {
      saveId,
      name: 'v4',
      revision: 2,
      createdAt: '2026-12-23T00:00:00.000Z',
      updatedAt: '2026-12-23T00:00:00.000Z',
      data: saveData(nextV4),
    };
    expect(await sync.upload(ownerId, local(2, nextV4))).toMatchObject({
      error: { code: 'SAVE_CONFLICT' },
    });
    expect(await sync.resolveConflict(ownerId, local(2, nextV4), 2, 'use-cloud')).toMatchObject({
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
