import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from './app.ts';
import { openDatabase } from './database.ts';
import { registerAuthRoutes } from './authRoutes.ts';
import { createPlaytestCloudValidator, loadGameplayValidation } from './cloudValidation.ts';

async function batch(count: number, operation: () => Promise<Response>) {
  const start = performance.now();
  const results = await Promise.all(
    Array.from({ length: count }, async () => {
      const before = performance.now();
      const response = await operation();
      await response.arrayBuffer();
      return { status: response.status, ms: performance.now() - before };
    }),
  );
  const times = results.map((result) => result.ms).sort((a, b) => a - b);
  const counts: Record<number, number> = {};
  for (const result of results) counts[result.status] = (counts[result.status] ?? 0) + 1;
  return {
    counts,
    totalMs: Math.round(performance.now() - start),
    p50Ms: Math.round(times[Math.ceil(count * 0.5) - 1]!),
    p95Ms: Math.round(times[Math.ceil(count * 0.95) - 1]!),
  };
}

const folder = await mkdtemp(join(tmpdir(), 'campus-m3-load-'));
const db = openDatabase(join(folder, 'test.sqlite'));
const app = createApp();
try {
  const origin = 'http://127.0.0.1';
  registerAuthRoutes(app, {
    database: db,
    origin,
    secureCookies: false,
    validateCloudSnapshot: await createPlaytestCloudValidator(),
  });
  const url = await app.listen({ host: '127.0.0.1', port: 0 });
  const csrf = await fetch(url + '/api/v1/auth/csrf');
  assert.equal(csrf.status, 200);
  const cookie = csrf.headers.get('set-cookie')!.split(';')[0]!;
  const csrfToken = (await csrf.json()).data.csrfToken as string;
  const credentials = {
    username: 'stress_' + randomBytes(4).toString('hex'),
    password: randomBytes(18).toString('hex'),
  };
  const send = (path: string, method: string, body: unknown, c = cookie, token = csrfToken) =>
    fetch(url + '/api/v1' + path, {
      method,
      headers: { origin, cookie: c, 'x-csrf-token': token, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  assert.equal((await send('/auth/register', 'POST', credentials)).status, 201);
  const login = await send('/auth/login', 'POST', credentials);
  assert.equal(login.status, 200);
  const authCookie = login.headers.get('set-cookie')!.split(';')[0]!;
  const nextToken = (await login.json()).data.csrfToken as string;
  const { createGameplay } = await loadGameplayValidation();
  const game = createGameplay({ seed: 123 });
  if (!game.ok) throw new Error('Unable to initialize test game');
  const data = {
    schemaVersion: 1,
    contentVersion: 'integration-playtest-1',
    world: { sceneId: 'shahe-campus', position: [0, 0.73, 0], rotationY: 0 },
    game: game.data.getSnapshot(),
  };
  const id = randomUUID();
  const path = '/saves/' + id;
  assert.equal(
    (await send('/saves', 'POST', { saveId: id, name: 'test', data }, authCookie, nextToken))
      .status,
    201,
  );
  const writes = await batch(32, () =>
    send(path, 'PUT', { name: 'updated', data, expectedRevision: 1 }, authCookie, nextToken),
  );
  assert.equal(writes.counts[200], 1);
  assert.equal(writes.counts[409], 31);
  const reading = await batch(20, () =>
    fetch(url + '/api/v1' + path, { headers: { cookie: authCookie } }),
  );
  assert.equal(reading.counts[200], 20);
  const saved = await fetch(url + '/api/v1' + path, { headers: { cookie: authCookie } });
  assert.equal((await saved.json()).data.revision, 2);
  const capacity = await batch(8, () =>
    send('/saves', 'POST', { saveId: randomUUID(), name: 'capacity', data }, authCookie, nextToken),
  );
  assert.equal(capacity.counts[201], 4);
  assert.equal(capacity.counts[409], 4);
  const attack = await batch(20, () =>
    send(
      '/auth/login',
      'POST',
      { username: 'missing_user', password: 'wrong-password-12345' },
      authCookie,
      nextToken,
    ),
  );
  assert.equal(attack.counts[401], 5);
  assert.equal(attack.counts[429], 15);
  console.log(JSON.stringify({ writes, reading, capacity, attack }, null, 2));
} finally {
  await app.close();
  db.close();
  await rm(folder, { recursive: true, force: true });
}
