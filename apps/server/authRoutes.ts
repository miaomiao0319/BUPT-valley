import { timingSafeEqual } from 'node:crypto';
import { installApiDocumentation } from './apiDocumentation.ts';
import { registerSwaggerUi } from './swaggerUi.ts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Type } from 'typebox';
import { createAccountService } from './accountService.ts';
import type { openDatabase } from './database.ts';
import { createCloudSaveRepository, type CloudSnapshot } from './cloudSaveRepository.ts';
import { createSessionStore } from './sessionStore.ts';

export interface AuthOptions {
  database: ReturnType<typeof openDatabase>;
  origin: string;
  secureCookies: boolean;
  enableSwagger?: boolean;
  validateCloudSnapshot?: (data: unknown) => data is CloudSnapshot;
}

const credentials = Type.Object(
  {
    username: Type.String({ pattern: '^[A-Za-z0-9_]{3,24}$' }),
    password: Type.String({ minLength: 15, maxLength: 128 }),
  },
  { additionalProperties: false },
);
const cookieName = 'campus.sid';
const errors = {
  VALIDATION_ERROR: [400, '输入格式错误'],
  INVALID_CREDENTIALS: [401, '账号或密码错误'],
  UNAUTHORIZED: [401, '请先登录'],
  CSRF_INVALID: [403, '请求验证失败'],
  USERNAME_TAKEN: [409, '用户名已存在'],
  RATE_LIMITED: [429, '操作过于频繁'],
  DATABASE_BUSY: [503, '数据库暂忙'],
  SAVE_NOT_FOUND: [404, '存档不存在'],
  SAVE_CONFLICT: [409, '存档版本冲突'],
  SAVE_ID_CONFLICT: [409, '存档 ID 已使用'],
  SAVE_LIMIT_REACHED: [409, '存档数量达到上限'],
  INVALID_SAVE_DATA: [422, '存档无效'],
  UNSUPPORTED_SAVE_VERSION: [422, '存档版本不支持'],
  PAYLOAD_TOO_LARGE: [413, '请求体过大'],
  INTERNAL_ERROR: [500, '服务暂不可用'],
} as const;
type ErrorCode = keyof typeof errors;

function reject(
  request: FastifyRequest,
  reply: FastifyReply,
  code: ErrorCode,
  details?: { expectedRevision: number; currentRevision: number },
) {
  const [status, message] = errors[code];
  return reply.code(status).send({
    ok: false,
    error: { code, message, ...(details ? { details } : {}) },
    requestId: request.id,
  });
}
const success = <T>(data: T) => ({ ok: true, data });

function sessionId(request: FastifyRequest) {
  const matches = (request.headers.cookie ?? '')
    .split(';')
    .map((value) => value.trim())
    .filter((value) => value.startsWith(cookieName + '='));
  return matches.length === 1 ? matches[0]!.slice(cookieName.length + 1) : '';
}
function sameToken(a: unknown, b: string) {
  return (
    typeof a === 'string' &&
    a.length === b.length &&
    Buffer.byteLength(a) === Buffer.byteLength(b) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}

export function registerAuthRoutes(app: FastifyInstance, options: AuthOptions) {
  const base = new URL(options.origin);
  if (
    (base.protocol !== 'http:' && base.protocol !== 'https:') ||
    base.origin !== options.origin ||
    (!options.secureCookies && !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))
  ) {
    throw new Error('Invalid development origin');
  }
  if (options.secureCookies && base.protocol !== 'https:') throw new Error('HTTPS origin required');
  const accounts = createAccountService(options.database.db);
  const sessions = createSessionStore(options.database.db);
  const timer = setInterval(() => {
    try {
      sessions.purgeExpired();
    } catch {
      app.log.warn('Session cleanup failed');
    }
  }, 60_000);
  timer.unref();
  app.addHook('onClose', async () => clearInterval(timer));
  const buckets = new Map<string, { count: number; expiresAt: number }>();
  // Process-local limit for the single-process SQLite deployment. Bounded memory.
  function limited(key: string, count: number, windowMs: number) {
    const now = Date.now();
    const row = buckets.get(key);
    if (row && row.expiresAt > now) {
      if (row.count >= count) return true;
      row.count++;
      return false;
    }
    if (buckets.size >= 10000) {
      for (const [id, item] of buckets) if (item.expiresAt <= now) buckets.delete(id);
      if (buckets.size >= 10000) return true;
    }
    buckets.set(key, { count: 1, expiresAt: now + windowMs });
    return false;
  }
  function reserveLogin(key: string) {
    if (limited(key, 5, 60000)) return null;
    const reservation = buckets.get(key);
    return () => {
      if (reservation && buckets.get(key) === reservation && reservation.count > 0) {
        reservation.count--;
      }
    };
  }
  function setCookie(reply: FastifyReply, id: string, clear = false) {
    reply.header(
      'set-cookie',
      cookieName +
        '=' +
        id +
        '; Path=/; HttpOnly; SameSite=Lax' +
        (options.secureCookies ? '; Secure' : '') +
        (clear ? '; Max-Age=0' : '; Max-Age=86400'),
    );
  }
  function csrf(request: FastifyRequest, reply: FastifyReply) {
    if (request.headers.origin !== options.origin) {
      reject(request, reply, 'CSRF_INVALID');
      return null;
    }
    const session = sessions.read(sessionId(request));
    if (!session || !sameToken(request.headers['x-csrf-token'], session.csrfToken)) {
      reject(request, reply, 'CSRF_INVALID');
      return null;
    }
    return session;
  }
  app.register(
    async (scope) => {
      installApiDocumentation(scope);
      if (options.enableSwagger) registerSwaggerUi(scope);
      scope.addHook('onRequest', async (request, reply) => {
        reply.header('cache-control', 'no-store');
        if (limited('ip:' + request.ip, 120, 60000)) return reject(request, reply, 'RATE_LIMITED');
      });
      scope.setErrorHandler((error, request, reply) => {
        const e = error as { validation?: unknown; code?: string; statusCode?: number };
        return reject(
          request,
          reply,
          e.statusCode === 413
            ? 'PAYLOAD_TOO_LARGE'
            : e.validation || e.statusCode === 400 || e.statusCode === 415
              ? 'VALIDATION_ERROR'
              : e.code?.startsWith('SQLITE_BUSY')
                ? 'DATABASE_BUSY'
                : 'INTERNAL_ERROR',
        );
      });
      scope.get('/auth/csrf', async (request, reply) => {
        const session = sessions.read(sessionId(request)) ?? sessions.create(null);
        setCookie(reply, session.id);
        return success({ csrfToken: session.csrfToken });
      });
      scope.post<{ Body: { username: string; password: string } }>(
        '/auth/register',
        { schema: { body: credentials } },
        async (request, reply) => {
          if (!csrf(request, reply)) return;
          if (limited('register:' + request.ip, 3, 600000))
            return reject(request, reply, 'RATE_LIMITED');
          const result = await accounts.register(request.body.username, request.body.password);
          if (!result.ok) return reject(request, reply, result.error.code);
          return reply.code(201).send(success(result.data));
        },
      );
      scope.post<{ Body: { username: string; password: string } }>(
        '/auth/login',
        { schema: { body: credentials } },
        async (request, reply) => {
          const old = csrf(request, reply);
          if (!old) return;
          const releaseIp = reserveLogin('login-ip:' + request.ip);
          if (!releaseIp) return reject(request, reply, 'RATE_LIMITED');
          const releaseUser = reserveLogin('login-user:' + request.body.username.toLowerCase());
          if (!releaseUser) {
            releaseIp();
            return reject(request, reply, 'RATE_LIMITED');
          }
          const result = await accounts.authenticate(request.body.username, request.body.password);
          if (!result.ok) return reject(request, reply, result.error.code);
          releaseIp();
          releaseUser();
          const session = sessions.rotate(old.id, result.data.userId);
          if (!session) return reject(request, reply, 'CSRF_INVALID');
          setCookie(reply, session.id);
          return success({ user: result.data, csrfToken: session.csrfToken });
        },
      );
      scope.get('/auth/me', async (request, reply) => {
        const session = sessions.read(sessionId(request));
        const user = session?.userId ? accounts.getUser(session.userId) : null;
        if (!user) return reject(request, reply, 'UNAUTHORIZED');
        setCookie(reply, session!.id);
        return success(user);
      });
      if (options.validateCloudSnapshot) {
        const saves = createCloudSaveRepository(options.database.db, options.validateCloudSnapshot);
        const name = Type.String({ minLength: 1, maxLength: 32 });
        const id = Type.String({ pattern: '^[0-9a-fA-F-]{36}$' });
        const data = Type.Object(
          {
            schemaVersion: Type.Integer({ minimum: 1 }),
            contentVersion: Type.String({ minLength: 1 }),
            appWriteId: Type.Optional(
              Type.String({
                pattern:
                  '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
              }),
            ),
            world: Type.Record(Type.String(), Type.Unknown()),
            game: Type.Record(Type.String(), Type.Unknown()),
          },
          { additionalProperties: false },
        );
        const params = Type.Object({ saveId: id }, { additionalProperties: false });
        function owner(request: FastifyRequest, reply: FastifyReply, write = false) {
          const session = write ? csrf(request, reply) : sessions.read(sessionId(request));
          if (!session?.userId) {
            if (!reply.sent) reject(request, reply, 'UNAUTHORIZED');
            return null;
          }
          if (limited('user:' + session.userId, 120, 60000)) {
            reject(request, reply, 'RATE_LIMITED');
            return null;
          }
          setCookie(reply, session.id);
          return session.userId;
        }
        type Outcome =
          | { ok: true; data: unknown }
          | {
              ok: false;
              error: {
                code: ErrorCode;
                details?: { expectedRevision: number; currentRevision: number };
              };
            };
        function send(request: FastifyRequest, reply: FastifyReply, result: Outcome, status = 200) {
          if (!result.ok) return reject(request, reply, result.error.code, result.error.details);
          if (status === 204) return reply.code(204).send();
          return reply.code(status).send(success(result.data));
        }
        scope.get('/saves', async (request, reply) => {
          const user = owner(request, reply);
          if (user) return send(request, reply, saves.list(user));
        });
        scope.post<{ Body: { saveId: string; name: string; data: unknown } }>(
          '/saves',
          {
            bodyLimit: 1024 * 1024,
            schema: {
              body: Type.Object({ saveId: id, name, data }, { additionalProperties: false }),
            },
          },
          async (request, reply) => {
            const user = owner(request, reply, true);
            if (user)
              return send(
                request,
                reply,
                saves.create(user, request.body.saveId, request.body.name, request.body.data),
                201,
              );
          },
        );
        scope.get<{ Params: { saveId: string } }>(
          '/saves/:saveId',
          { schema: { params } },
          async (request, reply) => {
            const user = owner(request, reply);
            if (user) return send(request, reply, saves.load(user, request.params.saveId));
          },
        );
        scope.put<{
          Params: { saveId: string };
          Body: { name: string; expectedRevision: number; data: unknown };
        }>(
          '/saves/:saveId',
          {
            bodyLimit: 1024 * 1024,
            schema: {
              params,
              body: Type.Object(
                {
                  name,
                  expectedRevision: Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
                  data,
                },
                { additionalProperties: false },
              ),
            },
          },
          async (request, reply) => {
            const user = owner(request, reply, true);
            if (user)
              return send(
                request,
                reply,
                saves.update(
                  user,
                  request.params.saveId,
                  request.body.name,
                  request.body.expectedRevision,
                  request.body.data,
                ),
              );
          },
        );
        scope.delete<{ Params: { saveId: string } }>(
          '/saves/:saveId',
          { schema: { params } },
          async (request, reply) => {
            const user = owner(request, reply, true);
            if (!user) return;
            const match = /^"([1-9][0-9]*)"$/.exec(String(request.headers['if-match'] ?? ''));
            return send(
              request,
              reply,
              saves.delete(user, request.params.saveId, Number(match?.[1])),
              204,
            );
          },
        );
      }
      scope.post('/auth/logout', async (request, reply) => {
        const session = csrf(request, reply);
        if (!session) return;
        if (!session.userId) return reject(request, reply, 'UNAUTHORIZED');
        sessions.destroy(session.id);
        setCookie(reply, '', true);
        return reply.code(204).send();
      });
    },
    { prefix: '/api/v1' },
  );
}
