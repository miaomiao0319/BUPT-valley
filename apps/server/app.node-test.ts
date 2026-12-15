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
