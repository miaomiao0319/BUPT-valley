import Dexie, { type EntityTable } from 'dexie';

// Internal candidate. Shared SaveData and the business snapshot schema are pending review.
export interface LocalSaveData {
  schemaVersion: number;
  contentVersion: string;
  appWriteId?: string;
  world: { sceneId: string; position: [number, number, number]; rotationY: number };
  game: {
    clock: { day: number; minuteOfDay: number };
    semester: { semesterNumber: number };
  } & Record<string, unknown>;
}

interface StoredSave {
  saveId: string;
  name: string;
  localRevision: number;
  createdAt: string;
  updatedAt: string;
  data: LocalSaveData;
}

type SaveRecord = Omit<StoredSave, 'localRevision'> & { revision: number };

interface SaveSummary {
  saveId: string;
  name: string;
  revision: number;
  schemaVersion: number;
  contentVersion: string;
  updatedAt: string;
  summary: { semesterNumber: number; day: number; minuteOfDay: number };
}

type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_SAVE_DATA'
  | 'UNSUPPORTED_SAVE_VERSION'
  | 'SAVE_ID_CONFLICT'
  | 'SAVE_NOT_FOUND'
  | 'SAVE_CONFLICT'
  | 'INTERNAL_ERROR';

type Result<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode } };

interface SaveRequest {
  saveId: string;
  name: string;
  data: unknown;
  expectedRevision: number | null;
}

const schemaVersion = 1;

const ok = <T>(data: T): Result<T> => ({ ok: true, data });
const fail = (code: ErrorCode): Result<never> => ({ ok: false, error: { code } });
const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const isRevision = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;

function isJson(value: unknown, ancestors = new Set<object>()): boolean {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return true;
  if (isFiniteNumber(value)) return true;
  if (!Array.isArray(value) && !isObject(value)) return false;
  if (ancestors.has(value)) return false;

  ancestors.add(value);
  const items = Array.isArray(value) ? Array.from(value) : Object.values(value);
  const valid = items.every((item) => isJson(item, ancestors));
  ancestors.delete(value);
  return valid;
}

export function validateLocalSaveData(value: unknown): Result<LocalSaveData> {
  if (!isObject(value) || !isRevision(value.schemaVersion)) return fail('INVALID_SAVE_DATA');
  if (
    'appWriteId' in value &&
    (typeof value.appWriteId !== 'string' ||
      !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
        value.appWriteId,
      ))
  )
    return fail('INVALID_SAVE_DATA');
  if (value.schemaVersion !== schemaVersion) return fail('UNSUPPORTED_SAVE_VERSION');
  if (!isText(value.contentVersion) || !isObject(value.world) || !isObject(value.game)) {
    return fail('INVALID_SAVE_DATA');
  }

  const { world, game } = value;
  if (
    !isText(world.sceneId) ||
    !Array.isArray(world.position) ||
    world.position.length !== 3 ||
    !Array.from(world.position).every(isFiniteNumber) ||
    !isFiniteNumber(world.rotationY) ||
    !isObject(game.clock) ||
    !isRevision(game.clock.day) ||
    typeof game.clock.minuteOfDay !== 'number' ||
    !Number.isInteger(game.clock.minuteOfDay) ||
    game.clock.minuteOfDay < 0 ||
    game.clock.minuteOfDay >= 1440 ||
    !isObject(game.semester) ||
    !isRevision(game.semester.semesterNumber) ||
    !isJson(value)
  ) {
    return fail('INVALID_SAVE_DATA');
  }

  return ok(value as unknown as LocalSaveData);
}

function toRecord({ localRevision, ...record }: StoredSave): SaveRecord {
  return { ...record, revision: localRevision };
}

function toSummary(record: StoredSave, data: LocalSaveData): SaveSummary {
  return {
    saveId: record.saveId,
    name: record.name,
    revision: record.localRevision,
    updatedAt: record.updatedAt,
    schemaVersion: data.schemaVersion,
    contentVersion: data.contentVersion,
    summary: {
      day: data.game.clock.day,
      minuteOfDay: data.game.clock.minuteOfDay,
      semesterNumber: data.game.semester.semesterNumber,
    },
  };
}

export function createLocalSaveRepository(
  databaseName = 'campus-tales-local',
  migrations: Readonly<Partial<Record<number, (data: unknown) => unknown>>> = {},
) {
  const db = new Dexie(databaseName) as Dexie & {
    saves: EntityTable<StoredSave, 'saveId'>;
    saveBackups: Dexie.Table<StoredSave, [string, number]>;
    deletedIds: EntityTable<{ saveId: string }, 'saveId'>;
    legacyMappings: EntityTable<{ sourceId: string; saveId: string }, 'sourceId'>;
  };

  db.version(1).stores({ saves: 'saveId', deletedIds: 'saveId' });

  db.version(2).stores({ saveBackups: '[saveId+localRevision]' });
  db.version(3).stores({ legacyMappings: 'sourceId' });

  function readSnapshot(data: unknown): Result<LocalSaveData> {
    if (!isObject(data) || typeof data.schemaVersion !== 'number') {
      return fail('INVALID_SAVE_DATA');
    }
    let candidate = data;
    for (let version = data.schemaVersion; version < schemaVersion; version++) {
      if (!Number.isSafeInteger(version) || version < 0) return fail('INVALID_SAVE_DATA');
      const migrate = migrations[version];
      if (!migrate) return fail('UNSUPPORTED_SAVE_VERSION');
      try {
        const next = migrate(structuredClone(candidate));
        if (!isObject(next) || next.schemaVersion !== version + 1) {
          return fail('INVALID_SAVE_DATA');
        }
        candidate = next;
      } catch {
        return fail('INVALID_SAVE_DATA');
      }
    }
    return validateLocalSaveData(candidate);
  }

  async function storageOperation<T>(operation: () => Promise<Result<T>>): Promise<Result<T>> {
    try {
      return await operation();
    } catch {
      return fail('INTERNAL_ERROR');
    }
  }

  const repository = {
    close: () => db.close(),
    // Pure preparation for JSON imports. Never writes back to the source slot.
    prepareImport: readSnapshot,

    save(request: SaveRequest): Promise<Result<SaveRecord>> {
      return storageOperation(async () => {
        const { saveId, expectedRevision } = request;
        if (
          !isText(saveId) ||
          !isText(request.name) ||
          (expectedRevision !== null && !isRevision(expectedRevision))
        ) {
          return fail('VALIDATION_ERROR');
        }
        const name = request.name.trim();
        const checked = validateLocalSaveData(request.data);
        if (!checked.ok) return checked;
        const data = structuredClone(checked.data);

        return db.transaction('rw', db.saves, db.deletedIds, async () => {
          const current = await db.saves.get(saveId);
          if (expectedRevision === null) {
            if (current || (await db.deletedIds.get(saveId))) return fail('SAVE_ID_CONFLICT');
          } else {
            if (!current) return fail('SAVE_NOT_FOUND');
            if (current.localRevision !== expectedRevision) return fail('SAVE_CONFLICT');
            // Only load() may upgrade a slot: it backs up the original in the same transaction.
            const previous = readSnapshot(current.data);
            if (!previous.ok) return previous;
            if (current.data.schemaVersion !== schemaVersion) return fail('SAVE_CONFLICT');
            if (expectedRevision === Number.MAX_SAFE_INTEGER) return fail('INTERNAL_ERROR');
          }

          const updatedAt = new Date().toISOString();
          const record = {
            saveId,
            name,
            localRevision: (expectedRevision ?? 0) + 1,
            createdAt: current?.createdAt ?? updatedAt,
            updatedAt,
            data,
          };
          await db.saves.put(record);
          return ok(toRecord(record));
        });
      });
    },

    // Explicit import of the old fixed-ID guest slot. The mapping and new slot
    // commit together, so retries never create another copy or overwrite progress.
    copyLegacyPlaytest(request: {
      name: string;
      data: LocalSaveData;
    }): Promise<Result<{ saveId: string; created: boolean }>> {
      return storageOperation<{ saveId: string; created: boolean }>(async () =>
        db.transaction('rw', db.saves, db.deletedIds, db.legacyMappings, async () => {
          const sourceId = 'integration-playtest';
          const mapping = await db.legacyMappings.get(sourceId);
          if (mapping) {
            if (!(await db.saves.get(mapping.saveId))) return fail('SAVE_NOT_FOUND');
            return ok({ saveId: mapping.saveId, created: false });
          }
          const saveId = crypto.randomUUID();
          const result = await repository.save({ ...request, saveId, expectedRevision: null });
          if (!result.ok) return result;
          await db.legacyMappings.add({ sourceId, saveId });
          return ok({ saveId, created: true });
        }),
      );
    },

    listMigrationBackups(): Promise<Result<{ saveId: string; revision: number }[]>> {
      return storageOperation(async () =>
        db.transaction('r', db.saveBackups, db.deletedIds, async () => {
          const deleted = new Set(await db.deletedIds.toCollection().primaryKeys());
          const keys = await db.saveBackups.toCollection().primaryKeys();
          return ok(
            keys
              .filter(([id, revision]) => isText(id) && isRevision(revision) && !deleted.has(id))
              .map(([saveId, revision]) => ({ saveId, revision })),
          );
        }),
      );
    },

    restoreMigrationBackup(
      sourceId: string,
      revision: number,
      targetId: string,
      validateSnapshot: (snapshot: LocalSaveData) => boolean,
    ): Promise<Result<SaveRecord>> {
      return storageOperation(async () => {
        if (!isText(sourceId) || !isText(targetId) || !isRevision(revision))
          return fail('VALIDATION_ERROR');
        if (sourceId === targetId) return fail('SAVE_ID_CONFLICT');
        // Keep the deletion check and creation in one transaction, including across tabs.
        return db.transaction('rw', db.saveBackups, db.deletedIds, db.saves, async () => {
          if (await db.deletedIds.get(sourceId)) return fail('SAVE_NOT_FOUND');
          const backup = await db.saveBackups.get([sourceId, revision]);
          if (!backup) return fail('SAVE_NOT_FOUND');
          if (!isText(backup.name)) return fail('INVALID_SAVE_DATA');
          const checked = readSnapshot(backup.data);
          if (!checked.ok) return checked;
          try {
            if (validateSnapshot(structuredClone(checked.data)) !== true)
              return fail('INVALID_SAVE_DATA');
          } catch {
            return fail('INVALID_SAVE_DATA');
          }
          return repository.save({
            saveId: targetId,
            name: backup.name,
            data: checked.data,
            expectedRevision: null,
          });
        });
      });
    },

    load(saveId: string): Promise<Result<SaveRecord>> {
      return storageOperation(async () => {
        if (!isText(saveId)) return fail('VALIDATION_ERROR');
        return db.transaction('rw', db.saves, db.saveBackups, async () => {
          const record = await db.saves.get(saveId);
          if (!record) return fail('SAVE_NOT_FOUND');
          if (!isRevision(record.localRevision)) return fail('INVALID_SAVE_DATA');
          const checked = readSnapshot(record.data);
          if (!checked.ok) return checked;
          if (record.data.schemaVersion === checked.data.schemaVersion) return ok(toRecord(record));
          if (record.localRevision === Number.MAX_SAFE_INTEGER) {
            return fail('INTERNAL_ERROR');
          }

          const updated = {
            ...record,
            data: checked.data,
            localRevision: record.localRevision + 1,
            updatedAt: new Date().toISOString(),
          };
          await db.saveBackups.add(record);
          await db.saves.put(updated);
          return ok(toRecord(updated));
        });
      });
    },

    list(): Promise<Result<SaveSummary[]>> {
      return storageOperation(async () => {
        const records = await db.saves.toArray();
        const summaries = [];
        for (const record of records) {
          if (!isRevision(record.localRevision)) continue;
          const data = readSnapshot(record.data);
          // Keep unreadable records intact; a direct load still reports their error.
          if (!data.ok) continue;
          summaries.push(toSummary(record, data.data));
        }
        return ok(summaries);
      });
    },

    delete(saveId: string, expectedRevision: number): Promise<Result<void>> {
      return storageOperation(async () => {
        if (!isText(saveId) || !isRevision(expectedRevision)) return fail('VALIDATION_ERROR');

        return db.transaction('rw', db.saves, db.deletedIds, async () => {
          const current = await db.saves.get(saveId);
          if (!current) return fail('SAVE_NOT_FOUND');
          if (current.localRevision !== expectedRevision) return fail('SAVE_CONFLICT');
          await db.deletedIds.add({ saveId });
          await db.saves.delete(saveId);
          return ok(undefined);
        });
      });
    },
  };
  return repository;
}
