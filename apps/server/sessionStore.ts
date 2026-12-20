import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { openDatabase } from './database.ts';
import { sessions } from './schema.ts';

const idle = 24 * 60 * 60 * 1000;
const absolute = 7 * idle;
const token = () => randomBytes(32).toString('base64url');
const key = (id: string) => createHash('sha256').update(id).digest('hex');
const validId = (id: string) => /^[A-Za-z0-9_-]{43}$/.test(id);

export function createSessionStore(db: ReturnType<typeof openDatabase>['db'], now = Date.now) {
  function create(userId: string | null) {
    const id = token();
    const csrfToken = token();
    const time = now();
    db.insert(sessions)
      .values({
        sessionIdHash: key(id),
        userId,
        sessionDataJson: JSON.stringify({ csrfToken }),
        createdAt: time,
        updatedAt: time,
        expiresAt: time + idle,
      })
      .run();
    return { id, userId, csrfToken };
  }
  function destroy(id: string) {
    if (validId(id))
      db.delete(sessions)
        .where(eq(sessions.sessionIdHash, key(id)))
        .run();
  }
  function read(id: string) {
    if (!validId(id)) return null;
    const time = now();
    const row = db
      .select()
      .from(sessions)
      .where(eq(sessions.sessionIdHash, key(id)))
      .get();
    if (!row) return null;
    if (row.expiresAt <= time || row.createdAt + absolute <= time) {
      destroy(id);
      return null;
    }
    let csrfToken: unknown;
    try {
      csrfToken = JSON.parse(row.sessionDataJson).csrfToken;
    } catch {
      return null;
    }
    if (typeof csrfToken !== 'string' || !validId(csrfToken)) return null;
    const updated = db
      .update(sessions)
      .set({
        updatedAt: time,
        expiresAt: Math.min(time + idle, row.createdAt + absolute),
      })
      .where(and(eq(sessions.sessionIdHash, row.sessionIdHash), gt(sessions.expiresAt, time)))
      .run();
    if (!updated.changes) return null;
    return { id, userId: row.userId, csrfToken };
  }
  return {
    create,
    read,
    destroy,
    rotate(id: string, userId: string) {
      return db.transaction(() => {
        // A revoked session cannot authenticate again through a delayed login.
        if (!read(id)) return null;
        destroy(id);
        return create(userId);
      });
    },
    purgeExpired() {
      return db.delete(sessions).where(lte(sessions.expiresAt, now())).run().changes;
    },
  };
}
