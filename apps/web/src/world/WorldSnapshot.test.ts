import { expect, test } from 'vitest';
import { validateCampusSnapshot } from './WorldSnapshot';

test('rejects invalid, obstructed, unsupported, and out-of-bounds exterior positions', () => {
  const solid = { x: 4, z: 3, width: 2, depth: 2, height: 10 };
  const valid = {
    sceneId: 'shahe-campus',
    position: [0, 0.73, 0] as [number, number, number],
    rotationY: 1,
  };
  const check = (snapshot: typeof valid) => validateCampusSnapshot(snapshot, [solid], 30, 20);
  expect(check(valid)).toBe(true);
  expect(check({ ...valid, sceneId: 'other' })).toBe(false);
  expect(check({ ...valid, position: [4, 0.73, 3] })).toBe(false);
  expect(check({ ...valid, position: [30, 0.73, 0] })).toBe(false);
  expect(check({ ...valid, position: [0, 4, 0] })).toBe(false);
  expect(check({ ...valid, rotationY: Number.NaN })).toBe(false);
  // Standing flush against a building wall (Rapier capsule 0.28 + offset 0.019 = 0.299)
  // must remain reloadable after a page refresh.
  expect(check({ ...valid, position: [4 + 1 + 0.299, 0.73, 3] })).toBe(true);
});
