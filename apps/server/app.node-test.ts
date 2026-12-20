import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from './app.ts';

test('health returns the expected public response', async (t) => {
  const app = createApp();
  t.after(() => app.close());
  const response = await app.inject('/api/v1/health');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok' });
});

test('valid TypeBox input is accepted', async (t) => {
  const app = createApp();
  t.after(() => app.close());
  const response = await app.inject({
    method: 'POST',
    url: '/prototype/validate',
    payload: { day: 2 },
  });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { day: 2 });
});

test('missing, mistyped and out-of-range fields are rejected', async (t) => {
  const app = createApp();
  t.after(() => app.close());
  for (const payload of [{}, { day: '2' }, { day: 8 }]) {
    const response = await app.inject({
      method: 'POST',
      url: '/prototype/validate',
      payload,
    });
    assert.equal(response.statusCode, 400);
  }
});

test('auth HTTP uses anonymous CSRF, rotated cookies, no-store, authenticated identity and logout', async (t) => {
  const { openDatabase } = await import('./database.ts');
  const { registerAuthRoutes } = await import('./authRoutes.ts');
  const database = openDatabase(':memory:');
  const app = createApp();
  const origin = 'http://127.0.0.1:5173';
  registerAuthRoutes(app, { database, origin, secureCookies: false });
  t.after(async () => {
    await app.close();
    database.close();
  });
  const csrf = await app.inject('/api/v1/auth/csrf');
  assert.equal(csrf.statusCode, 200);
  assert.equal(csrf.headers['cache-control'], 'no-store');
  const cookie = String(csrf.headers['set-cookie']).split(';')[0]!;
  assert.match(String(csrf.headers['set-cookie']), /HttpOnly/);
  const headers = { origin, cookie, 'x-csrf-token': csrf.json().data.csrfToken };
  const payload = { username: 'Example_User', password: 'long-password-12345' };
  const post = (path: string, headers: Record<string, string>, body?: object) =>
    app.inject({ method: 'POST', url: '/api/v1/auth/' + path, headers, payload: body });
  assert.equal(
    (await post('register', { ...headers, origin: 'https://foreign.example' }, payload)).statusCode,
    403,
  );
  assert.equal(
    (await post('register', { ...headers, 'x-csrf-token': 'wrong' }, payload)).statusCode,
    403,
  );
  assert.equal((await post('register', headers, payload)).statusCode, 201);
  assert.equal(
    (await post('register', headers, { ...payload, username: 'example_user' })).statusCode,
    409,
  );
  assert.equal((await app.inject({ url: '/api/v1/auth/me', headers: { cookie } })).statusCode, 401);
  const login = await post('login', headers, payload);
  assert.equal(login.statusCode, 200);
  const nextCookie = String(login.headers['set-cookie']).split(';')[0]!;
  assert.notEqual(nextCookie, cookie);
  assert.notEqual(login.json().data.csrfToken, headers['x-csrf-token']);
  assert.equal((await post('login', headers, payload)).statusCode, 403);
  const me = await app.inject({ url: '/api/v1/auth/me', headers: { cookie: nextCookie } });
  assert.equal(me.statusCode, 200);
  assert.equal(me.json().data.username, payload.username);
  assert.equal(Object.hasOwn(me.json().data, 'passwordHash'), false);
  const logout = await post('logout', {
    ...headers,
    cookie: nextCookie,
    'x-csrf-token': login.json().data.csrfToken,
  });
  assert.equal(logout.statusCode, 204);
  assert.equal(logout.body, '');
  assert.equal(
    (await app.inject({ url: '/api/v1/auth/me', headers: { cookie: nextCookie } })).statusCode,
    401,
  );
});

test('auth rejects repeated attempts and production cookies require HTTPS', async (t) => {
  const { openDatabase } = await import('./database.ts');
  const { registerAuthRoutes } = await import('./authRoutes.ts');
  const database = openDatabase(':memory:');
  const app = createApp();
  const origin = 'https://campus.example';
  registerAuthRoutes(app, { database, origin, secureCookies: true });
  t.after(async () => {
    await app.close();
    database.close();
  });
  const csrf = await app.inject('/api/v1/auth/csrf');
  assert.match(String(csrf.headers['set-cookie']), /; Secure/);
  const headers = {
    origin,
    cookie: String(csrf.headers['set-cookie']).split(';')[0]!,
    'x-csrf-token': csrf.json().data.csrfToken,
  };
  for (let i = 0; i < 6; i++) {
    const result = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers,
      payload: { username: 'no_user', password: 'wrong-password-12345' },
    });
    assert.equal(result.statusCode, i < 5 ? 401 : 429);
  }
});

test('cloud saves enforce per-account access, capacity, CSRF and CAS via HTTP', async (t) => {
  const { randomUUID } = await import('node:crypto');
  const { openDatabase } = await import('./database.ts');
  const { registerAuthRoutes } = await import('./authRoutes.ts');
  type Snapshot = import('./cloudSaveRepository.ts').CloudSnapshot;
  const database = openDatabase(':memory:');
  const app = createApp();
  const origin = 'http://127.0.0.1:5173';
  const snapshot: Snapshot = {
    schemaVersion: 1,
    contentVersion: 'fixture',
    world: { sceneId: 'fixture' },
    game: { clock: { day: 1, minuteOfDay: 480 }, semester: { semesterNumber: 1 } },
  };
  registerAuthRoutes(app, {
    database,
    origin,
    secureCookies: false,
    validateCloudSnapshot: (value): value is Snapshot =>
      typeof value === 'object' &&
      value !== null &&
      'world' in value &&
      'game' in value &&
      (value as Snapshot).world.sceneId === 'fixture',
  });
  t.after(async () => {
    await app.close();
    database.close();
  });
  async function login(username: string) {
    const csrf = await app.inject('/api/v1/auth/csrf');
    const headers = {
      origin,
      cookie: String(csrf.headers['set-cookie']).split(';')[0]!,
      'x-csrf-token': csrf.json().data.csrfToken,
    };
    const payload = { username, password: 'test-password-12345' };
    assert.equal(
      (await app.inject({ method: 'POST', url: '/api/v1/auth/register', headers, payload }))
        .statusCode,
      201,
    );
    const signed = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers,
      payload,
    });
    assert.equal(signed.statusCode, 200);
    return {
      ...headers,
      cookie: String(signed.headers['set-cookie']).split(';')[0]!,
      'x-csrf-token': signed.json().data.csrfToken,
    };
  }
  const doc = await app.inject('/api/v1/openapi.json');
  assert.equal(doc.statusCode, 200);
  assert.ok(doc.json().paths['/api/v1/saves/{saveId}'].put);
  assert.ok(doc.json().paths['/api/v1/auth/login'].post.requestBody);
  const alice = await login('Alice_Test'),
    bob = await login('Bob_Test');
  const saveId = randomUUID(),
    url = '/api/v1/saves/' + saveId;
  const create = { saveId, name: 'first', data: snapshot };
  assert.equal((await app.inject('/api/v1/saves')).statusCode, 401);
  assert.equal(
    (
      await app.inject({
        method: 'POST',
        url: '/api/v1/saves',
        headers: { ...alice, 'x-csrf-token': 'bad' },
        payload: create,
      })
    ).statusCode,
    403,
  );
  assert.equal(
    (await app.inject({ method: 'POST', url: '/api/v1/saves', headers: alice, payload: create }))
      .statusCode,
    201,
  );
  assert.equal(
    (await app.inject({ method: 'POST', url: '/api/v1/saves', headers: alice, payload: create }))
      .statusCode,
    409,
  );
  assert.deepEqual((await app.inject({ url: '/api/v1/saves', headers: bob })).json().data, []);
  assert.equal((await app.inject({ url, headers: bob })).statusCode, 404);
  assert.equal(
    (
      await app.inject({
        method: 'PUT',
        url,
        headers: bob,
        payload: { name: 'bad', expectedRevision: 1, data: snapshot },
      })
    ).statusCode,
    404,
  );
  assert.equal(
    (await app.inject({ method: 'DELETE', url, headers: { ...bob, 'if-match': '"1"' } }))
      .statusCode,
    404,
  );
  const payload = { name: 'second', expectedRevision: 1, data: snapshot };
  const writes = await Promise.all([
    app.inject({ method: 'PUT', url, headers: alice, payload }),
    app.inject({ method: 'PUT', url, headers: alice, payload }),
  ]);
  assert.deepEqual(writes.map((r) => r.statusCode).sort(), [200, 409]);
  assert.deepEqual(writes.find((r) => r.statusCode === 409)!.json().error.details, {
    expectedRevision: 1,
    currentRevision: 2,
  });
  assert.equal((await app.inject({ url, headers: alice })).json().data.revision, 2);
  for (let i = 0; i < 4; i++)
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/saves',
          headers: alice,
          payload: { ...create, saveId: randomUUID() },
        })
      ).statusCode,
      201,
    );
  assert.equal(
    (
      await app.inject({
        method: 'POST',
        url: '/api/v1/saves',
        headers: alice,
        payload: { ...create, saveId: randomUUID() },
      })
    ).json().error.code,
    'SAVE_LIMIT_REACHED',
  );
  assert.equal(
    (await app.inject({ method: 'DELETE', url, headers: { ...alice, 'if-match': '"1"' } }))
      .statusCode,
    409,
  );
  assert.equal(
    (await app.inject({ method: 'DELETE', url, headers: { ...alice, 'if-match': '"2"' } }))
      .statusCode,
    204,
  );
  assert.equal((await app.inject({ url, headers: alice })).statusCode, 404);
});

test('local Swagger UI serves bundled assets only when enabled', async (t) => {
  const { openDatabase } = await import('./database.ts');
  const { registerAuthRoutes } = await import('./authRoutes.ts');
  const db = openDatabase(':memory:');
  const app = createApp();
  registerAuthRoutes(app, {
    database: db,
    origin: 'http://127.0.0.1:8080',
    secureCookies: false,
    enableSwagger: true,
  });
  t.after(async () => {
    await app.close();
    db.close();
  });
  const html = await app.inject('/api/v1/docs');
  assert.equal(html.statusCode, 200);
  assert.match(html.body, /swagger-ui-bundle.js/);
  assert.match(String(html.headers['content-security-policy']), /frame-ancestors 'none'/);
  const js = await app.inject('/api/v1/docs/swagger-ui-bundle.js');
  assert.equal(js.statusCode, 200);
  assert.ok(js.body.length > 1000);
  assert.equal((await app.inject('/api/v1/docs/unknown')).statusCode, 404);
});

test('successful logins do not consume the failed-login quota', async (t) => {
  const { openDatabase } = await import('./database.ts');
  const { registerAuthRoutes } = await import('./authRoutes.ts');
  const database = openDatabase(':memory:'),
    app = createApp();
  const origin = 'https://campus.example';
  registerAuthRoutes(app, { database, origin, secureCookies: true });
  t.after(async () => {
    await app.close();
    database.close();
  });
  const csrf = await app.inject('/api/v1/auth/csrf');
  let headers = {
    origin,
    cookie: String(csrf.headers['set-cookie']).split(';')[0]!,
    'x-csrf-token': csrf.json().data.csrfToken,
  };
  const payload = { username: 'login_success', password: 'test-password-12345' };
  assert.equal(
    (await app.inject({ method: 'POST', url: '/api/v1/auth/register', headers, payload }))
      .statusCode,
    201,
  );
  for (let i = 0; i < 6; i++) {
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', headers, payload });
    assert.equal(login.statusCode, 200);
    headers = {
      origin,
      cookie: String(login.headers['set-cookie']).split(';')[0]!,
      'x-csrf-token': login.json().data.csrfToken,
    };
  }
});

test('concurrent failed logins reserve the five-attempt budget before expensive hashing', async (t) => {
  const { openDatabase } = await import('./database.ts');
  const { registerAuthRoutes } = await import('./authRoutes.ts');
  const database = openDatabase(':memory:'),
    app = createApp();
  const origin = 'https://campus.example';
  registerAuthRoutes(app, { database, origin, secureCookies: true });
  t.after(async () => {
    await app.close();
    database.close();
  });
  const csrf = await app.inject('/api/v1/auth/csrf');
  const headers = {
    origin,
    cookie: String(csrf.headers['set-cookie']).split(';')[0]!,
    'x-csrf-token': csrf.json().data.csrfToken,
  };
  const replies = await Promise.all(
    Array.from({ length: 20 }, () =>
      app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers,
        payload: { username: 'missing_user', password: 'wrong-password-12345' },
      }),
    ),
  );
  assert.equal(replies.filter((r) => r.statusCode === 401).length, 5);
  assert.equal(replies.filter((r) => r.statusCode === 429).length, 15);
});

test('cloud roundtrip preserves the optional App write identifier and rejects invalid identifiers', async (t) => {
  const { openDatabase } = await import('./database.ts');
  const { registerAuthRoutes } = await import('./authRoutes.ts');
  const { createPlaytestCloudValidator, loadGameplayValidation } =
    await import('./cloudValidation.ts');
  const { randomUUID } = await import('node:crypto');
  const db = openDatabase(':memory:'),
    app = createApp();
  const origin = 'http://127.0.0.1:5173';
  registerAuthRoutes(app, {
    database: db,
    origin,
    secureCookies: false,
    validateCloudSnapshot: await createPlaytestCloudValidator(),
  });
  t.after(async () => {
    await app.close();
    db.close();
  });
  const csrf = await app.inject('/api/v1/auth/csrf');
  let headers = {
    origin,
    cookie: String(csrf.headers['set-cookie']).split(';')[0]!,
    'x-csrf-token': csrf.json().data.csrfToken,
  };
  const credentials = { username: 'marker_test', password: 'long-password-12345' };
  assert.equal(
    (
      await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        headers,
        payload: credentials,
      })
    ).statusCode,
    201,
  );
  const login = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers,
    payload: credentials,
  });
  headers = {
    origin,
    cookie: String(login.headers['set-cookie']).split(';')[0]!,
    'x-csrf-token': login.json().data.csrfToken,
  };
  const { createGameplay } = await loadGameplayValidation(),
    game = createGameplay({ seed: 123 });
  if (!game.ok) throw new Error('game');
  const saveId = randomUUID(),
    data = {
      schemaVersion: 1,
      contentVersion: 'integration-playtest-1',
      appWriteId: randomUUID(),
      world: { sceneId: 'shahe-campus', position: [0, 0.73, 0], rotationY: 0 },
      game: game.data.getSnapshot(),
    };
  const created = await app.inject({
    method: 'POST',
    url: '/api/v1/saves',
    headers,
    payload: { saveId, name: 'test', data },
  });
  assert.equal(created.statusCode, 201);
  assert.deepEqual(created.json().data.data, data);
  const url = '/api/v1/saves/' + saveId;
  const write = (snapshot: unknown, rev: number) =>
    app.inject({
      method: 'PUT',
      url,
      headers,
      payload: { name: 'test', expectedRevision: rev, data: snapshot },
    });
  assert.equal((await write({ ...data, appWriteId: 'bad' }, 1)).statusCode, 400);
  const next = { ...data, appWriteId: randomUUID() };
  assert.equal((await write(next, 1)).statusCode, 200);
  assert.equal((await write(data, 1)).statusCode, 409);
  assert.deepEqual((await app.inject({ url, headers })).json().data.data, next);
});
