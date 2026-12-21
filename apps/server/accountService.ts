import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { openDatabase } from './database.ts';
import { hashPassword, verifyPassword } from './password.ts';
import { users } from './schema.ts';

const validUsername = (value: string) => /^[A-Za-z0-9_]{3,24}$/.test(value);
const validPassword = (value: string) => {
  const length = Array.from(value).length;
  return length >= 15 && length <= 128;
};
const fail = <T extends string>(code: T) => ({ ok: false as const, error: { code } });

export function createAccountService(db: ReturnType<typeof openDatabase>['db']) {
  // A missing user still performs a full password derivation.
  let dummyHash: Promise<string> | undefined;
  return {
    async register(username: string, password: string) {
      if (!validUsername(username) || !validPassword(password)) return fail('VALIDATION_ERROR');
      const time = Date.now();
      const userId = randomUUID();
      const passwordHash = await hashPassword(password);
      const result = db
        .insert(users)
        .values({
          id: userId,
          username,
          usernameNormalized: username.toLowerCase(),
          passwordHash,
          createdAt: time,
          updatedAt: time,
        })
        .onConflictDoNothing({ target: users.usernameNormalized })
        .run();
      if (!result.changes) return fail('USERNAME_TAKEN');
      return { ok: true as const, data: { userId, username } };
    },
    async authenticate(username: string, password: string) {
      if (!validUsername(username) || !validPassword(password)) return fail('INVALID_CREDENTIALS');
      const user = db
        .select()
        .from(users)
        .where(eq(users.usernameNormalized, username.toLowerCase()))
        .get();
      dummyHash ??= hashPassword(randomUUID());
      const fallback = await dummyHash;
      const hash = user?.passwordHash ?? fallback;
      const valid = await verifyPassword(password, hash);
      if (!user || !valid) return fail('INVALID_CREDENTIALS');
      return { ok: true as const, data: { userId: user.id, username: user.username } };
    },
    getUser(userId: string) {
      return (
        db
          .select({ userId: users.id, username: users.username })
          .from(users)
          .where(eq(users.id, userId))
          .get() ?? null
      );
    },
  };
}
