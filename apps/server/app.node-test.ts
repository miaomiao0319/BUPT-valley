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

test('V1 cloud validation accepts v1/v2/v3/v4, rejects malformed saves and round-trips v3/v4 over HTTP', async (t) => {
  const { openDatabase } = await import('./database.ts');
  const { registerAuthRoutes } = await import('./authRoutes.ts');
  const { createPlaytestCloudValidator, loadGameplayValidation } =
    await import('./cloudValidation.ts');
  const { randomUUID } = await import('node:crypto');
  const { createGameplay, createP1Gameplay, createV1Gameplay, validateSnapshot } =
    await loadGameplayValidation();
  const validate = await createPlaytestCloudValidator();
  const p0 = createGameplay({ seed: 123 });
  const p1 = createP1Gameplay({ seed: 321 });
  const v1Result = createV1Gameplay({ seed: 456 });
  if (!p0.ok || !p1.ok || !v1Result.ok) throw new Error('game fixture');
  const v2 = p0.data.getSnapshot();
  const v1 = { ...v2, modelVersion: 1, pets: { catAffinity: v2.pets.catAffinity } };
  const v3 = p1.data.getSnapshot();
  const v4 = v1Result.data.getSnapshot();
  assert.equal(v4.modelVersion, 4);
  assert.equal(v4.legacyTerm, false);
  assert.equal(validateSnapshot(v1).ok, true);
  assert.equal(validateSnapshot(v2).ok, true);
  assert.equal(validateSnapshot(v3).ok, true);
  assert.equal(validateSnapshot(v4).ok, true);
  const world = { sceneId: 'shahe-campus', position: [1, 0.73, 1], rotationY: 0 };
  const snapshot = (game: unknown) => ({
    schemaVersion: 1,
    contentVersion: 'integration-playtest-1',
    appWriteId: randomUUID(),
    world,
    game,
  });
  for (const game of [v1, v2, v3, v4]) assert.equal(validate(snapshot(game)), true);
  assert.equal(validate(snapshot({ ...v3, campus: null })), false);
  assert.equal(validate(snapshot({ ...v3, modelVersion: 4 })), false);
  assert.equal(validate(snapshot({ ...v4, legacyTerm: 'false' })), false);
  assert.equal(validate({ ...snapshot(v3), contentVersion: 'integration-v1' }), false);

  const db = openDatabase(':memory:');
  const app = createApp();
  const origin = 'http://127.0.0.1:5173';
  registerAuthRoutes(app, {
    database: db,
    origin,
    secureCookies: false,
    validateCloudSnapshot: validate,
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
  const credentials = { username: 'v3_cloud_test', password: 'long-password-12345' };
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
  const saveId = randomUUID();
  const data = snapshot(v3);
  const created = await app.inject({
    method: 'POST',
    url: '/api/v1/saves',
    headers,
    payload: { saveId, name: 'v3-v4', data },
  });
  assert.equal(created.statusCode, 201);
  assert.deepEqual(created.json().data.data, data);
  const url = '/api/v1/saves/' + saveId;
  const write = (snapshot: unknown, rev: number) =>
    app.inject({
      method: 'PUT',
      url,
      headers,
      payload: { name: 'v3-v4', expectedRevision: rev, data: snapshot },
    });
  const next = snapshot(v4);
  assert.equal((await write(next, 1)).statusCode, 200);
  assert.equal(
    (await write({ ...snapshot(v4), game: { ...v4, legacyTerm: 'false' } }, 2)).statusCode,
    422,
  );
  assert.equal(
    (await write({ ...snapshot(v4), game: { ...v4, campus: null } }, 2)).statusCode,
    422,
  );
  assert.equal((await write(data, 1)).statusCode, 409);
  assert.deepEqual((await app.inject({ url, headers })).json().data.data, next);
});

test('v3 cloud saves round-trip the six avatar IDs and legacy default over a real HTTP listener', async (t) => {
  const { randomUUID } = await import('node:crypto');
  const { openDatabase } = await import('./database.ts');
  const { registerAuthRoutes } = await import('./authRoutes.ts');
  const { createPlaytestCloudValidator, loadGameplayValidation } =
    await import('./cloudValidation.ts');
  const { createP1Gameplay, validateSnapshot } = await loadGameplayValidation();
  const p1 = createP1Gameplay({ seed: 321 });
  if (!p1.ok) throw new Error('game fixture');
  const baseGame = p1.data.getSnapshot();
  const world = { sceneId: 'shahe-campus', position: [1, 0.73, 1], rotationY: 0 };
  const avatarIds = [
    'girl-linxi',
    'girl-suwan',
    'girl-xiaotao',
    'boy-chenyu',
    'boy-linmo',
    'boy-luoyang',
    'default',
  ];
  const validate = await createPlaytestCloudValidator();
  const db = openDatabase(':memory:');
  const app = createApp();
  const origin = 'http://127.0.0.1:5173';
  registerAuthRoutes(app, {
    database: db,
    origin,
    secureCookies: false,
    validateCloudSnapshot: validate,
  });
  t.after(async () => {
    await app.close();
    db.close();
  });
  const base = await app.listen({ host: '127.0.0.1', port: 0 });
  const request = async (
    method: string,
    path: string,
    headers: Record<string, string>,
    body?: object,
  ) => {
    const response = await fetch(base + path, {
      method,
      headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const json = response.status === 204 ? undefined : ((await response.json()) as unknown);
    return { response, json };
  };

  const csrfResponse = await fetch(base + '/api/v1/auth/csrf');
  let cookie = csrfResponse.headers.getSetCookie()[0]!.split(';')[0]!;
  let csrfToken = ((await csrfResponse.json()) as { data: { csrfToken: string } }).data.csrfToken;
  const credentials = { username: 'avatar_http_test', password: 'long-password-12345' };
  const authHeaders = () => ({ origin, cookie, 'x-csrf-token': csrfToken });
  assert.equal(
    (await request('POST', '/api/v1/auth/register', authHeaders(), credentials)).response.status,
    201,
  );
  const login = await request('POST', '/api/v1/auth/login', authHeaders(), credentials);
  assert.equal(login.response.status, 200);
  cookie = login.response.headers.getSetCookie()[0]!.split(';')[0]!;
  csrfToken = (login.json as { data: { csrfToken: string } }).data.csrfToken;

  for (const baseModelId of avatarIds) {
    const game = { ...baseGame, profile: { ...baseGame.profile, baseModelId } };
    assert.equal(validateSnapshot(game).ok, true);
    const data = {
      schemaVersion: 1,
      contentVersion: 'integration-playtest-1',
      appWriteId: randomUUID(),
      world,
      game,
    };
    assert.equal(validate(data), true);
    const saveId = randomUUID();
    const created = await request('POST', '/api/v1/saves', authHeaders(), {
      saveId,
      name: baseModelId,
      data,
    });
    assert.equal(created.response.status, 201);
    assert.deepEqual((created.json as { data: { data: unknown } }).data.data, data);
    const loaded = await request('GET', '/api/v1/saves/' + saveId, authHeaders());
    assert.equal(loaded.response.status, 200);
    assert.deepEqual((loaded.json as { data: { data: unknown } }).data.data, data);
    const deleted = await request('DELETE', '/api/v1/saves/' + saveId, {
      ...authHeaders(),
      'if-match': '"1"',
    });
    assert.equal(deleted.response.status, 204);
  }
});
