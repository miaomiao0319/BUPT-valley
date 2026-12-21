import { expect, it, vi } from 'vitest';
import { createApiClient } from './apiClient';
import { createAuthClient } from './authClient';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
it('maps 204, JSON errors, non-JSON replies and network failure without retry', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(
      json(
        {
          ok: false,
          error: {
            code: 'SAVE_CONFLICT',
            message: 'conflict',
            details: { expectedRevision: 1, currentRevision: 2 },
          },
          requestId: 'x',
        },
        409,
      ),
    )
    .mockResolvedValueOnce(new Response('<html>', { status: 502 }))
    .mockRejectedValueOnce(new Error('offline'));
  const api = createApiClient(fetcher);
  expect(await api.request('/auth/logout', { method: 'POST' })).toEqual({
    ok: true,
    data: undefined,
  });
  expect(await api.request('/saves/test')).toMatchObject({
    error: { code: 'SAVE_CONFLICT', details: { currentRevision: 2 } },
    requestId: 'x',
  });
  expect(await api.request('/saves')).toMatchObject({ error: { code: 'INTERNAL_ERROR' } });
  expect(await api.request('/saves')).toMatchObject({ error: { code: 'NETWORK_ERROR' } });
  expect(await api.request('//external')).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  expect(fetcher).toHaveBeenCalledTimes(4);
});
it('uses anonymous CSRF, rotates it on login and clears on logout', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(json({ ok: true, data: { csrfToken: 'old' } }))
    .mockResolvedValueOnce(
      json({ ok: true, data: { user: { userId: 'test', username: 'test' }, csrfToken: 'new' } }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const auth = createAuthClient(createApiClient(fetcher));
  expect(await auth.login('test', 'password')).toMatchObject({ ok: true });
  expect(fetcher.mock.calls[1]?.[1]?.headers).toMatchObject({ 'x-csrf-token': 'old' });
  expect(await auth.logout()).toMatchObject({ ok: true });
  expect(fetcher.mock.calls[2]?.[1]?.headers).toMatchObject({ 'x-csrf-token': 'new' });
  expect(auth.getCsrfToken()).toBeUndefined();
});

it('cloud client validates returned snapshot and sends versioned mutation requests', async () => {
  const { createCloudSaveRepository } = await import('./cloudSaveRepository');
  const id = '00000000-0000-4000-8000-000000000001';
  const data = {
    schemaVersion: 1,
    contentVersion: 'fixture',
    world: { sceneId: 'campus', position: [0, 0, 0] as [number, number, number], rotationY: 0 },
    game: { clock: { day: 1, minuteOfDay: 480 }, semester: { semesterNumber: 1 } },
  };
  const response = {
    saveId: id,
    name: 'test',
    revision: 2,
    createdAt: '2026-12-18T00:00:00Z',
    updatedAt: '2026-12-18T00:00:00Z',
    data,
  };
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(json({ ok: true, data: response }))
    .mockResolvedValueOnce(json({ ok: true, data: { ...response, revision: 0 } }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const cloud = createCloudSaveRepository(createApiClient(fetcher));
  expect(await cloud.write(id, 'test', data, 1, 'csrf')).toMatchObject({
    ok: true,
    data: { revision: 2 },
  });
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({
    method: 'PUT',
    headers: { 'x-csrf-token': 'csrf' },
  });
  expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).expectedRevision).toBe(1);
  expect(await cloud.load(id)).toMatchObject({ error: { code: 'INTERNAL_ERROR' } });
  expect(await cloud.delete(id, 2, 'csrf')).toMatchObject({ ok: true });
  expect(fetcher.mock.calls[2]?.[1]?.headers).toMatchObject({ 'if-match': '"2"' });
});
