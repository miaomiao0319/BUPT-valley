import { expect, test } from 'vitest';
import { firstPersonMovement, preventSidewaysSlide } from './FirstPersonMovement';

test('turning right rotates in place, then forward follows the new heading', () => {
  const turned = firstPersonMovement(1, 0, 0, Math.PI / 3.6);
  expect(turned.x).toBeCloseTo(0);
  expect(turned.z).toBeCloseTo(0);
  expect(turned.angle).toBeCloseTo(-Math.PI / 2);
  const forward = firstPersonMovement(0, -1, turned.angle, 1 / 60);
  expect(forward.x).toBeCloseTo(1);
  expect(forward.z).toBeCloseTo(0);
});

test('forward collision does not turn into sideways movement', () => {
  expect(preventSidewaysSlide({ x: 0, z: -1 }, { x: 0.05, y: -0.01, z: -0.03 })).toEqual({
    x: 0,
    y: -0.01,
    z: 0,
  });
  expect(preventSidewaysSlide({ x: 0, z: -1 }, { x: 0, y: -0.01, z: -0.03 })).toEqual({
    x: 0,
    y: -0.01,
    z: -0.03,
  });
});

test('first-person stair stepping is not blocked by tiny lateral deflection', () => {
  expect(preventSidewaysSlide({ x: 0, z: -1 }, { x: 0.004, y: -0.01, z: -0.1 })).toEqual({
    x: 0.004,
    y: -0.01,
    z: -0.1,
  });
  expect(preventSidewaysSlide({ x: 0, z: -1 }, { x: 0.02, y: -0.16, z: -0.1 })).toEqual({
    x: 0.02,
    y: -0.16,
    z: -0.1,
  });
});
