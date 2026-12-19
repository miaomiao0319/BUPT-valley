import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyResourceAction,
  applyResourceDelta,
  createInitialResources,
  INITIAL_RESOURCES,
  restoreEnergyForSleep,
  validateResourceState,
} from './resourceSystem.ts';

const initial = () => ({ ...INITIAL_RESOURCES });

test('creates the V1.1 initial resource values', () => {
  assert.deepEqual(createInitialResources(), {
    energy: 80,
    hunger: 70,
    coins: 50,
    campusExp: 0,
  });
});

test('validates resource bounds and safe integer values', () => {
  assert.equal(validateResourceState(initial()).ok, true);
  assert.equal(validateResourceState({ ...initial(), energy: 101 }).ok, false);
  assert.equal(validateResourceState({ ...initial(), hunger: -1 }).ok, false);
  assert.equal(validateResourceState({ ...initial(), coins: -1 }).ok, false);
  assert.equal(validateResourceState({ ...initial(), campusExp: 1.5 }).ok, false);
  assert.equal(validateResourceState(null).ok, false);
});

test('charges course attendance exactly once per call', () => {
  const result = applyResourceAction(initial(), 'courseAttendance');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.data.after, { energy: 65, hunger: 65, coins: 50, campusExp: 0 });
  assert.deepEqual(result.data.actualDelta, { energy: -15, hunger: -5, coins: 0, campusExp: 0 });
});

test('charges for a cafeteria meal and caps hunger at 100', () => {
  const result = applyResourceAction({ ...initial(), hunger: 90 }, 'cafeteriaMeal');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.data.after, { energy: 80, hunger: 100, coins: 40, campusExp: 0 });
  assert.equal(result.data.actualDelta.hunger, 10);
  assert.ok(result.data.clampedResources.includes('hunger'));
});

test('rejects a cafeteria meal when coins are insufficient without partial changes', () => {
  const before = { ...initial(), coins: 9 };
  const result = applyResourceAction(before, 'cafeteriaMeal');
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.error.code, 'INSUFFICIENT_COINS');
  assert.deepEqual(before, { energy: 80, hunger: 70, coins: 9, campusExp: 0 });
});

test('applies campus activity costs', () => {
  const result = applyResourceAction(initial(), 'campusActivity');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.data.after, { energy: 70, hunger: 65, coins: 50, campusExp: 0 });
});

test('applies part-time costs and earnings atomically', () => {
  const result = applyResourceAction(initial(), 'campusPartTime');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.data.after, { energy: 62, hunger: 62, coins: 70, campusExp: 0 });
});

test('restores energy during dorm rest and consumes hunger without going below zero', () => {
  const result = applyResourceAction(
    { energy: 10, hunger: 2, coins: 50, campusExp: 0 },
    'dormRest',
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.data.after, { energy: 40, hunger: 0, coins: 50, campusExp: 0 });
  assert.equal(result.data.actualDelta.hunger, -2);
  assert.ok(result.data.clampedResources.includes('hunger'));
});

test('caps energy recovery at 100', () => {
  const result = applyResourceAction(
    { energy: 90, hunger: 70, coins: 50, campusExp: 0 },
    'dormRest',
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.data.after.energy, 100);
  assert.equal(result.data.actualDelta.energy, 10);
});

test('restores energy to 100 on sleep and leaves other resources unchanged', () => {
  const result = restoreEnergyForSleep({ energy: 0, hunger: 13, coins: 7, campusExp: 22 });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.data.after, { energy: 100, hunger: 13, coins: 7, campusExp: 22 });
  assert.deepEqual(result.data.actualDelta, { energy: 100, hunger: 0, coins: 0, campusExp: 0 });
});

test('permits only sleep as a named resource action when energy is zero', () => {
  const exhausted = { energy: 0, hunger: 70, coins: 50, campusExp: 0 };
  const meal = applyResourceAction(exhausted, 'cafeteriaMeal');
  const rest = applyResourceAction(exhausted, 'dormRest');
  assert.equal(meal.ok, false);
  assert.equal(rest.ok, false);
  if (!meal.ok) assert.equal(meal.error.code, 'INSUFFICIENT_ENERGY');
  if (!rest.ok) assert.equal(rest.error.code, 'INSUFFICIENT_ENERGY');
  assert.equal(applyResourceAction(exhausted, 'sleep').ok, true);
});

test('rejects an unaffordable energy cost without changing any resource', () => {
  const before = { energy: 14, hunger: 70, coins: 50, campusExp: 0 };
  const result = applyResourceAction(before, 'courseAttendance');
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'INSUFFICIENT_ENERGY');
  assert.equal(before.energy, 14);
  assert.equal(before.hunger, 70);
});

test('allows generic reward grants and caps bounded resources', () => {
  const result = applyResourceDelta(
    { energy: 95, hunger: 95, coins: 50, campusExp: 0 },
    { energy: 20, hunger: 20, coins: 5, campusExp: 8 },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.data.after, { energy: 100, hunger: 100, coins: 55, campusExp: 8 });
  assert.deepEqual(result.data.clampedResources, ['energy', 'hunger']);
});

test('rejects insufficient campus experience without partial changes', () => {
  const result = applyResourceDelta(initial(), { campusExp: -1, coins: -1 });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'INSUFFICIENT_CAMPUS_EXP');
});

test('clamps hunger consumption at zero and does not invent a hunger penalty', () => {
  const result = applyResourceDelta(
    { energy: 20, hunger: 1, coins: 50, campusExp: 0 },
    { energy: -10, hunger: -5 },
  );
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.data.after, { energy: 10, hunger: 0, coins: 50, campusExp: 0 });
});

test('does not mutate caller state or delta', () => {
  const before = initial();
  const delta = { energy: -10, hunger: 5 };
  const result = applyResourceDelta(before, delta);
  assert.equal(result.ok, true);
  assert.deepEqual(before, { energy: 80, hunger: 70, coins: 50, campusExp: 0 });
  assert.deepEqual(delta, { energy: -10, hunger: 5 });
});

test('rejects non-integer, unknown and unsafe deltas', () => {
  assert.equal(applyResourceDelta(initial(), { energy: -1.5 }).ok, false);
  assert.equal(applyResourceDelta(initial(), { unknown: 1 }).ok, false);
  assert.equal(applyResourceDelta(initial(), { coins: Number.MAX_SAFE_INTEGER }).ok, false);
});

test('rejects unknown action IDs', () => {
  const result = applyResourceAction(initial(), 'flyToMoon');
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, 'UNKNOWN_RESOURCE_ACTION');
});

test('does not expose mutable shared initial constants', () => {
  const first = createInitialResources();
  const second = createInitialResources();
  assert.notEqual(first, second);
  assert.equal(Object.isFrozen(first), true);
});
