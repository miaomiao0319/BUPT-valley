import { expect, test } from 'vitest';
import { resolveSafeCampusPosition, validateCampusSnapshot } from './WorldSnapshot';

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
  // or grazing a building corner (0.28 / sqrt(2) ≈ 0.198) must remain reloadable.
  expect(check({ ...valid, position: [4 + 1 + 0.299, 0.73, 3] })).toBe(true);
  expect(check({ ...valid, position: [4 + 1 + 0.198, 0.73, 3 + 1 + 0.198] })).toBe(true);
});

test('nudges slightly overlapping saved positions to nearest valid spot while rejecting corrupt saves', () => {
  const solid = { x: 4, z: 3, width: 2, depth: 2, height: 10 };
  const clipped = {
    sceneId: 'shahe-campus',
    position: [4 + 1 + 0.05, 0.73, 3] as [number, number, number],
    rotationY: 0,
  };
  const resolved = resolveSafeCampusPosition(clipped, [solid], 30, 20);
  expect(resolved).not.toBeNull();
  expect(validateCampusSnapshot({ ...clipped, position: resolved! }, [solid], 30, 20)).toBe(true);
  expect(resolveSafeCampusPosition({ ...clipped, sceneId: 'other' }, [solid], 30, 20)).toBeNull();
  expect(
    resolveSafeCampusPosition({ ...clipped, position: [999, 0.73, 0] }, [solid], 30, 20),
  ).toBeNull();
});
