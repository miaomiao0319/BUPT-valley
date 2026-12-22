import { and, eq, desc, sql } from 'drizzle-orm';
import type { openDatabase } from './database.ts';
import { gameSaves } from './schema.ts';

export type CloudSnapshot = {
  schemaVersion: number;
  contentVersion: string;
  appWriteId?: string;
  world: Record<string, unknown>;
  game: {
    clock: { day: number; minuteOfDay: number };
    semester: { semesterNumber: number };
  } & Record<string, unknown>;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const positive = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) > 0;
const validName = (name: string) => name.trim().length > 0 && Array.from(name).length <= 32;
const fail = <T extends string>(code: T) => ({ ok: false as const, error: { code } });
const ok = <T>(data: T) => ({ ok: true as const, data });
type Row = typeof gameSaves.$inferSelect;

export function createCloudSaveRepository(
  db: ReturnType<typeof openDatabase>['db'],
  validate: (data: unknown) => data is CloudSnapshot,
) {
  const find = (userId: string, id: string) =>
    db
      .select()
      .from(gameSaves)
      .where(and(eq(gameSaves.id, id), eq(gameSaves.userId, userId)))
      .get();
  function checked(data: unknown) {
    if (data === null || typeof data !== 'object') return fail('INVALID_SAVE_DATA');
    if ('schemaVersion' in data && data.schemaVersion !== 1)
      return fail('UNSUPPORTED_SAVE_VERSION');
    try {
      const json = JSON.stringify(data);
      if (Buffer.byteLength(json) > 1024 * 1024) return fail('PAYLOAD_TOO_LARGE');
      const snapshot: unknown = JSON.parse(json);
      if (validate(snapshot) !== true) return fail('INVALID_SAVE_DATA');
      if (
        snapshot.schemaVersion !== 1 ||
        typeof snapshot.contentVersion !== 'string' ||
        !snapshot.contentVersion.trim() ||
        !positive(snapshot.game?.clock?.day) ||
        !positive(snapshot.game?.semester?.semesterNumber) ||
        !Number.isInteger(snapshot.game.clock.minuteOfDay) ||
        snapshot.game.clock.minuteOfDay < 0 ||
        snapshot.game.clock.minuteOfDay >= 1440
      )
        return fail('INVALID_SAVE_DATA');
      return ok(snapshot);
    } catch {
      return fail('INVALID_SAVE_DATA');
    }
  }
  function project(row: Row) {
    if (
      !positive(row.revision) ||
      !Number.isSafeInteger(row.createdAt) ||
      !Number.isSafeInteger(row.updatedAt) ||
      !Number.isFinite(new Date(row.createdAt).getTime()) ||
      !Number.isFinite(new Date(row.updatedAt).getTime())
    )
      return fail('INVALID_SAVE_DATA');
    const data = checked({
      ...JSON.parse(row.stateJson),
      schemaVersion: row.schemaVersion,
      contentVersion: row.contentVersion,
    });
    if (!data.ok) return data;
    return ok({
      saveId: row.id,
      name: row.name,
      revision: row.revision,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
      data: data.data,
    });
  }
  function columns(data: CloudSnapshot) {
    return {
      schemaVersion: data.schemaVersion,
      contentVersion: data.contentVersion,
      stateJson: JSON.stringify({
        world: data.world,
        game: data.game,
        ...(data.appWriteId !== undefined ? { appWriteId: data.appWriteId } : {}),
      }),
    };
  }
  return {
    list(userId: string) {
      const rows = db
        .select()
        .from(gameSaves)
        .where(eq(gameSaves.userId, userId))
        .orderBy(desc(gameSaves.updatedAt))
        .all();
      const summaries = [];
      for (const row of rows) {
        const result = project(row);
        if (!result.ok) continue;
        const { data, saveId, name, revision, updatedAt } = result.data;
        summaries.push({
          saveId,
          name,
          revision,
          updatedAt,
          schemaVersion: data.schemaVersion,
          contentVersion: data.contentVersion,
          summary: {
            day: data.game.clock.day,
            minuteOfDay: data.game.clock.minuteOfDay,
            semesterNumber: data.game.semester.semesterNumber,
          },
        });
      }
      return ok(summaries);
    },
    load(userId: string, id: string) {
      if (!uuid.test(id)) return fail('VALIDATION_ERROR');
      const row = find(userId, id);
      return row ? project(row) : fail('SAVE_NOT_FOUND');
    },
    create(userId: string, id: string, name: string, data: unknown) {
      if (!uuid.test(id) || !validName(name)) return fail('VALIDATION_ERROR');
      const parsed = checked(data);
      if (!parsed.ok) return parsed;
      return db.transaction(
        () => {
          if (find(userId, id)) return fail('SAVE_ID_CONFLICT');
          if (
            db
              .select({ n: sql<number>`count(*)` })
              .from(gameSaves)
              .where(eq(gameSaves.userId, userId))
              .get()!.n >= 5
          )
            return fail('SAVE_LIMIT_REACHED');
          const now = Date.now();
          const inserted = db
            .insert(gameSaves)
            .values({
              id,
              userId,
              name: name.trim(),
              revision: 1,
              createdAt: now,
              updatedAt: now,
              ...columns(parsed.data),
            })
            .onConflictDoNothing({ target: gameSaves.id })
            .run();
          if (!inserted.changes) return fail('SAVE_ID_CONFLICT');
          return project(find(userId, id)!);
        },
        { behavior: 'immediate' },
      );
    },
    update(userId: string, id: string, name: string, expectedRevision: number, data: unknown) {
      if (!uuid.test(id) || !validName(name) || !positive(expectedRevision))
        return fail('VALIDATION_ERROR');
      const parsed = checked(data);
      if (!parsed.ok) return parsed;
      return db.transaction(
        () => {
          const row = find(userId, id);
          if (!row) return fail('SAVE_NOT_FOUND');
          if (!positive(row.revision)) return fail('INVALID_SAVE_DATA');
          if (row.revision !== expectedRevision)
            return {
              ok: false as const,
              error: {
                code: 'SAVE_CONFLICT' as const,
                details: { expectedRevision, currentRevision: row.revision },
              },
            };
          const previous = project(row);
          if (!previous.ok) return previous;
          if (expectedRevision === Number.MAX_SAFE_INTEGER) return fail('INTERNAL_ERROR');
          db.update(gameSaves)
            .set({
              name: name.trim(),
              revision: expectedRevision + 1,
              updatedAt: Date.now(),
              ...columns(parsed.data),
            })
            .where(
              and(
                eq(gameSaves.userId, userId),
                eq(gameSaves.id, id),
                eq(gameSaves.revision, expectedRevision),
              ),
            )
            .run();
          return project(find(userId, id)!);
        },
        { behavior: 'immediate' },
      );
    },
    delete(userId: string, id: string, expectedRevision: number) {
      if (!uuid.test(id) || !positive(expectedRevision)) return fail('VALIDATION_ERROR');
      return db.transaction(
        () => {
          const row = find(userId, id);
          if (!row) return fail('SAVE_NOT_FOUND');
          if (!positive(row.revision)) return fail('INVALID_SAVE_DATA');
          if (row.revision !== expectedRevision)
            return {
              ok: false as const,
              error: {
                code: 'SAVE_CONFLICT' as const,
                details: { expectedRevision, currentRevision: row.revision },
              },
            };
          db.delete(gameSaves)
            .where(
              and(
                eq(gameSaves.userId, userId),
                eq(gameSaves.id, id),
                eq(gameSaves.revision, expectedRevision),
              ),
            )
            .run();
          return ok(undefined);
        },
        { behavior: 'immediate' },
      );
    },
  };
}
