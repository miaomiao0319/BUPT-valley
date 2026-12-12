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
