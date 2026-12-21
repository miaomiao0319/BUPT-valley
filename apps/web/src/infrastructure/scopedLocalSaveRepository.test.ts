// @vitest-environment node
import Dexie from 'dexie';
import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import { expect, it } from 'vitest';
import { createScopedLocalSaveRepository } from './scopedLocalSaveRepository';
import type { LocalSaveData } from './localSaveRepository';

Dexie.dependencies.indexedDB = indexedDB;
Dexie.dependencies.IDBKeyRange = IDBKeyRange;
const a = '00000000-0000-4000-8000-000000000001',
  b = '00000000-0000-4000-8000-000000000002',
  copied = '00000000-0000-4000-8000-000000000003';
const data: LocalSaveData = {
  schemaVersion: 1,
  contentVersion: 'fixture',
  world: { sceneId: 'campus', position: [0, 0, 0], rotationY: 0 },
  game: { clock: { day: 1, minuteOfDay: 480 }, semester: { semesterNumber: 1 } },
};
it('separates guest and account slots, rejects stale handles and copies guests only explicitly', async () => {
  const base = 'scope-test';
  let active: string | null = null;
  const guest = createScopedLocalSaveRepository(
    null,
    () => active,
    () => true,
    base,
  );
  const alice = createScopedLocalSaveRepository(
    a,
    () => active,
    () => true,
    base,
  );
  const bob = createScopedLocalSaveRepository(
    b,
    () => active,
    () => true,
    base,
  );
  try {
    expect(
      await guest.save({ saveId: 'same', name: 'guest', data, expectedRevision: null }),
    ).toMatchObject({ ok: true });
    active = a;
    expect(await guest.list()).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    expect(await alice.list()).toEqual({ ok: true, data: [] });
    expect(await alice.copyGuestSave('same', copied)).toMatchObject({
      ok: true,
      data: { saveId: copied, revision: 1 },
    });
    expect(
      await alice.save({ saveId: 'same', name: 'alice', data, expectedRevision: null }),
    ).toMatchObject({ ok: true });
    active = b;
    expect(await alice.load('same')).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    expect(await alice.delete('same', 1)).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    expect(await bob.list()).toEqual({ ok: true, data: [] });
    expect(
      await bob.save({ saveId: 'same', name: 'bob', data, expectedRevision: null }),
    ).toMatchObject({ ok: true });
    active = null;
    expect(await guest.load('same')).toMatchObject({ ok: true, data: { name: 'guest' } });
    expect(await bob.exportSave('same')).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    active = a;
    expect(await alice.load('same')).toMatchObject({ ok: true, data: { name: 'alice' } });
    expect(await alice.copyGuestSave('same', copied)).toMatchObject({
      error: { code: 'SAVE_ID_CONFLICT' },
    });
  } finally {
    guest.close();
    alice.close();
    bob.close();
    for (const name of [base, base + ':account:' + a, base + ':account:' + b])
      await Dexie.delete(name);
  }
});

it('imports the fixed legacy playtest ID once per account and never overwrites the mapped slot', async () => {
  const base = 'legacy-mapping-test';
  let active: string | null = null;
  const guest = createScopedLocalSaveRepository(
    null,
    () => active,
    () => true,
    base,
  );
  const alice = createScopedLocalSaveRepository(
    a,
    () => active,
    () => true,
    base,
  );
  const second = createScopedLocalSaveRepository(
    a,
    () => active,
    () => true,
    base,
  );
  const marker = crypto.randomUUID(),
    snapshot = { ...data, appWriteId: marker };
  try {
    const original = await guest.save({
      saveId: 'integration-playtest',
      name: 'legacy',
      data: snapshot,
      expectedRevision: null,
    });
    active = a;
    const results = await Promise.all([
      alice.importLegacyPlaytest(),
      second.importLegacyPlaytest(),
    ]);
    expect(results.every((r) => r.ok)).toBe(true);
    const ids = results.flatMap((r) => (r.ok ? [r.data.saveId] : []));
    expect(new Set(ids).size).toBe(1);
    const id = ids[0]!;
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(results.filter((r) => r.ok && r.data.created)).toHaveLength(1);
    expect(await alice.load(id)).toMatchObject({ ok: true, data: { revision: 1, data: snapshot } });
    const updated = await alice.save({
      saveId: id,
      name: 'new progress',
      data: { ...snapshot, appWriteId: crypto.randomUUID() },
      expectedRevision: 1,
    });
    expect(await alice.importLegacyPlaytest()).toEqual({
      ok: true,
      data: { saveId: id, created: false },
    });
    expect(await alice.load(id)).toEqual(updated);
    active = null;
    expect(await guest.load('integration-playtest')).toEqual(original);
    active = a;
    expect(await alice.delete(id, 2)).toMatchObject({ ok: true });
    expect(await alice.importLegacyPlaytest()).toMatchObject({ error: { code: 'SAVE_NOT_FOUND' } });
  } finally {
    guest.close();
    alice.close();
    second.close();
    await Dexie.delete(base);
    await Dexie.delete(base + ':account:' + a);
  }
});
