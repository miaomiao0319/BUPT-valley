// @vitest-environment node
import Dexie from 'dexie';
import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, expect, it, vi } from 'vitest';
import { createSaveSyncService } from './saveSyncService';
import type { CloudSaveRecord } from './cloudSaveRepository';
import type { LocalSaveData } from './localSaveRepository';

Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;
const saveId = '00000000-0000-4000-8000-000000000001';
const data: LocalSaveData = {
  schemaVersion: 1,
  contentVersion: 'fixture',
  world: { sceneId: 'campus', position: [0, 0, 0], rotationY: 0 },
  game: { clock: { day: 1, minuteOfDay: 480 }, semester: { semesterNumber: 1 } },
};
const local = (localRevision: number) => ({
  saveId,
  name: 'test',
  localRevision,
  data: { ...data, game: { ...data.game, clock: { day: 1, minuteOfDay: 480 + localRevision } } },
});
const record = (revision: number, value = local(revision)): CloudSaveRecord => ({
  saveId,
  name: value.name,
  data: value.data,
  revision,
  createdAt: '2026-12-18T00:00:00Z',
  updatedAt: '2026-12-18T00:00:00Z',
});
const failure = (code: string) => ({ ok: false as const, error: { code, message: code } });
afterEach(() => vi.unstubAllGlobals());

it('recovers a lost upload response after reopening and keeps newer local revisions pending', async () => {
  vi.stubGlobal('navigator', {
    locks: {
      request: async (_name: string, _opts: unknown, cb: (lock: object) => unknown) => cb({}),
    },
  });
  let auth: { userId: string; csrfToken: string } | null = { userId: 'alice', csrfToken: 'token' };
  let remote: CloudSaveRecord | undefined;
  const cloud = {
    load: vi.fn(async () =>
      remote ? { ok: true as const, data: remote } : failure('SAVE_NOT_FOUND'),
    ),
    write: vi.fn(
      async (
        _id: string,
        _name: string,
        _data: LocalSaveData,
        revision: number | null,
        token: string,
      ) => {
        expect(token).toBe('token');
        remote = record((revision ?? 0) + 1, local((revision ?? 0) + 1));
        return failure('REQUEST_TIMEOUT');
      },
    ),
  };
  const name = 'sync-lost-response';
  let sync = createSaveSyncService(cloud, () => auth, name);
  try {
    expect(await sync.upload('alice', local(1))).toMatchObject({
      error: { code: 'REQUEST_TIMEOUT' },
    });
    sync.close();
    sync = createSaveSyncService(cloud, () => auth, name);
    expect(await sync.upload('alice', local(2))).toMatchObject({
      ok: true,
      data: { baseRevision: 1, uploadedLocalRevision: 1 },
    });
    expect(await sync.status('alice', saveId, 2)).toMatchObject({ data: { status: 'pending' } });
    expect(cloud.write).toHaveBeenCalledTimes(1);
    auth = { userId: 'bob', csrfToken: 'new' };
    expect(await sync.status('alice', saveId, 2)).toMatchObject({
      error: { code: 'UNAUTHORIZED' },
    });
    expect(await sync.upload('alice', local(2))).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    expect(await sync.status('bob', saveId, 2)).toMatchObject({ data: { status: 'local-only' } });
  } finally {
    sync.close();
    await Dexie.delete(name);
  }
});

it('blocks stale writes and requires a newly confirmed revision for explicit overwrite', async () => {
  vi.stubGlobal('navigator', {
    locks: {
      request: async (_name: string, _opts: unknown, cb: (lock: object) => unknown) => cb({}),
    },
  });
  let remote = record(1);
  const cloud = {
    load: vi.fn(async () => ({ ok: true as const, data: remote })),
    write: vi.fn(
      async (
        _id: string,
        name: string,
        data: LocalSaveData,
        revision: number | null,
        token: string,
      ) => {
        expect(token).toBe('token');
        if (revision !== remote.revision) return failure('SAVE_CONFLICT');
        remote = { ...remote, name, data, revision: remote.revision + 1 };
        return { ok: true as const, data: remote };
      },
    ),
  };
  const name = 'sync-conflict';
  const sync = createSaveSyncService(cloud, () => ({ userId: 'alice', csrfToken: 'token' }), name);
  try {
    expect(await sync.upload('alice', local(1))).toMatchObject({
      error: { code: 'SAVE_CONFLICT' },
    });
    expect(await sync.upload('alice', local(2))).toMatchObject({
      error: { code: 'SAVE_CONFLICT' },
    });
    expect(cloud.write).toHaveBeenCalledTimes(1);
    remote = record(2);
    expect(await sync.resolveConflict('alice', local(2), 1, 'overwrite-cloud')).toMatchObject({
      error: { code: 'SAVE_CONFLICT' },
    });
    expect(await sync.resolveConflict('alice', local(3), 2, 'use-cloud')).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    });
    expect(await sync.resolveConflict('alice', local(3), 2, 'overwrite-cloud')).toMatchObject({
      ok: true,
    });
    expect(await sync.upload('alice', local(3))).toMatchObject({
      ok: true,
      data: { baseRevision: 3, uploadedLocalRevision: 3 },
    });
    expect(await sync.status('alice', saveId, 4)).toMatchObject({ data: { status: 'pending' } });
  } finally {
    sync.close();
    await Dexie.delete(name);
  }
});

it('discards definitively rejected upload data so a corrected newer revision can be saved', async () => {
  vi.stubGlobal('navigator', {
    locks: {
      request: async (_name: string, _opts: unknown, cb: (lock: object) => unknown) => cb({}),
    },
  });
  const cloud = {
    load: vi.fn(async () => failure('SAVE_NOT_FOUND')),
    write: vi
      .fn<
        (
          id: string,
          name: string,
          data: LocalSaveData,
          revision: number | null,
          token: string,
        ) => Promise<ReturnType<typeof failure> | { ok: true; data: CloudSaveRecord }>
      >()
      .mockResolvedValueOnce(failure('INVALID_SAVE_DATA'))
      .mockResolvedValueOnce({ ok: true, data: record(1, local(2)) }),
  };
  const name = 'sync-definitive-failure';
  const sync = createSaveSyncService(cloud, () => ({ userId: 'alice', csrfToken: 'token' }), name);
  try {
    expect(await sync.upload('alice', local(1))).toMatchObject({
      error: { code: 'INVALID_SAVE_DATA' },
    });
    expect(await sync.status('alice', saveId, 2)).toMatchObject({ data: { status: 'pending' } });
    expect(await sync.upload('alice', local(2))).toMatchObject({
      ok: true,
      data: { baseRevision: 1, uploadedLocalRevision: 2 },
    });
    expect(cloud.write.mock.calls[1]?.[2]).toEqual(local(2).data);
    expect(cloud.load).not.toHaveBeenCalled();
  } finally {
    sync.close();
    await Dexie.delete(name);
  }
});

it('records a committed upload for the original account but rejects late results after account change', async () => {
  vi.stubGlobal('navigator', {
    locks: {
      request: async (_name: string, _opts: unknown, cb: (lock: object) => unknown) => cb({}),
    },
  });
  let auth = { userId: 'alice', csrfToken: 'token' };
  let complete!: (r: { ok: true; data: CloudSaveRecord }) => void;
  const cloud = {
    load: vi.fn(async () => failure('SAVE_NOT_FOUND')),
    write: vi.fn(
      () =>
        new Promise<{ ok: true; data: CloudSaveRecord }>((resolve) => {
          complete = resolve;
        }),
    ),
  };
  const name = 'sync-late-account-change';
  const sync = createSaveSyncService(cloud, () => auth, name);
  try {
    const pending = sync.upload('alice', local(1));
    await vi.waitFor(() => expect(cloud.write).toHaveBeenCalledOnce());
    auth = { userId: 'bob', csrfToken: 'new' };
    complete({ ok: true, data: record(1) });
    expect(await pending).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    expect(await sync.status('bob', saveId, 1)).toMatchObject({ data: { status: 'local-only' } });
    auth = { userId: 'alice', csrfToken: 'other-token' };
    expect(await sync.status('alice', saveId, 1)).toMatchObject({
      data: { status: 'synced', baseRevision: 1 },
    });
    expect(await sync.upload('alice', local(1))).toMatchObject({
      ok: true,
      data: { uploadedLocalRevision: 1 },
    });
    expect(cloud.write).toHaveBeenCalledTimes(1);
  } finally {
    sync.close();
    await Dexie.delete(name);
  }
});

it('requires explicit use-cloud with the applied remote snapshot and blocks deleted remote slots', async () => {
  vi.stubGlobal('navigator', {
    locks: {
      request: async (_name: string, _opts: unknown, cb: (lock: object) => unknown) => cb({}),
    },
  });
  let remote = record(2);
  const cloud = {
    load: vi.fn(async () => ({ ok: true as const, data: remote })),
    write: vi.fn(async () => failure('SAVE_CONFLICT')),
  };
  const name = 'sync-accept-remote';
  const sync = createSaveSyncService(cloud, () => ({ userId: 'alice', csrfToken: 'token' }), name);
  try {
    expect(await sync.upload('alice', local(1))).toMatchObject({
      error: { code: 'SAVE_CONFLICT' },
    });
    expect(await sync.resolveConflict('alice', local(1), 2, 'use-cloud')).toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    });
    expect(await sync.resolveConflict('alice', local(2), 2, 'use-cloud')).toMatchObject({
      ok: true,
    });
    expect(await sync.status('alice', saveId, 2)).toMatchObject({
      data: { status: 'synced', baseRevision: 2 },
    });
    expect(await sync.upload('alice', local(2))).toMatchObject({
      ok: true,
      data: { uploadedLocalRevision: 2 },
    });
    cloud.write.mockResolvedValueOnce(failure('SAVE_NOT_FOUND'));
    expect(await sync.upload('alice', local(3))).toMatchObject({
      error: { code: 'SAVE_NOT_FOUND' },
    });
    expect(await sync.status('alice', saveId, 3)).toMatchObject({ data: { status: 'conflict' } });
    expect(await sync.upload('alice', local(4))).toMatchObject({
      error: { code: 'SAVE_CONFLICT' },
    });
    expect(cloud.write).toHaveBeenCalledTimes(2);
    remote = record(3);
    expect(await sync.resolveConflict('alice', local(3), 2, 'use-cloud')).toMatchObject({
      error: { code: 'SAVE_CONFLICT' },
    });
  } finally {
    sync.close();
    await Dexie.delete(name);
  }
});

it('retries the pending snapshot after an uncommitted timeout before uploading the newer revision', async () => {
  vi.stubGlobal('navigator', {
    locks: {
      request: async (_name: string, _opts: unknown, cb: (lock: object) => unknown) => cb({}),
    },
  });
  const cloud = {
    load: vi.fn(async () => failure('SAVE_NOT_FOUND')),
    write: vi
      .fn<
        (
          id: string,
          name: string,
          data: LocalSaveData,
          rev: number | null,
          token: string,
        ) => Promise<ReturnType<typeof failure> | { ok: true; data: CloudSaveRecord }>
      >()
      .mockResolvedValueOnce(failure('REQUEST_TIMEOUT'))
      .mockResolvedValueOnce({ ok: true, data: record(1, local(1)) })
      .mockResolvedValueOnce({ ok: true, data: record(2, local(2)) }),
  };
  const name = 'sync-uncommitted-timeout';
  const sync = createSaveSyncService(cloud, () => ({ userId: 'alice', csrfToken: 'token' }), name);
  try {
    expect(await sync.upload('alice', local(1))).toMatchObject({
      error: { code: 'REQUEST_TIMEOUT' },
    });
    expect(await sync.upload('alice', local(2))).toMatchObject({
      ok: true,
      data: { uploadedLocalRevision: 1, baseRevision: 1 },
    });
    expect(cloud.write.mock.calls[1]?.[2]).toEqual(local(1).data);
    expect(cloud.write.mock.calls[1]?.[3]).toBeNull();
    expect(await sync.status('alice', saveId, 2)).toMatchObject({ data: { status: 'pending' } });
    expect(await sync.upload('alice', local(2))).toMatchObject({
      ok: true,
      data: { uploadedLocalRevision: 2, baseRevision: 2 },
    });
    expect(cloud.write.mock.calls[2]?.[3]).toBe(1);
  } finally {
    sync.close();
    await Dexie.delete(name);
  }
});
