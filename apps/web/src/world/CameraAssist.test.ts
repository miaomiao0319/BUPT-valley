import { expect, test } from 'vitest';
import {
  BUILDING_COLLIDER_GROUPS,
  CAMERA_LOOK_THROUGH_GROUPS,
  CAMERA_ONLY_COLLIDER_GROUPS,
  CAMERA_QUERY_GROUPS,
  CAMERA_YAW_OFFSETS,
  CHARACTER_FADE_START_DISTANCE,
  CHARACTER_HIDE_DISTANCE,
  PLAYER_QUERY_GROUPS,
  WORLD_COLLIDER_GROUPS,
  alignAngleToRoad,
  cameraAngleFromRotationY,
  characterVisibility,
  chooseCameraYawOffset,
  easeCameraDistance,
  easeCameraFollow,
  easeCameraYaw,
  normalizeAngle,
  resolveCameraDistance,
  segmentIntersectsBox,
  type CameraCandidate,
} from './CameraAssist';

const EIGHTH_TURN = Math.PI / 4;
const QUARTER_TURN = Math.PI / 2;

function candidates(clearance: (offset: number) => number): CameraCandidate[] {
  return CAMERA_YAW_OFFSETS.map((offset) => ({ offset, clearance: clearance(offset) }));
}

test('camera distance contracts in front of a swept hit and keeps a usable clearance', () => {
  expect(resolveCameraDistance(12, null)).toBe(12);
  expect(resolveCameraDistance(12, 6)).toBeCloseTo(5.94);
  expect(resolveCameraDistance(4, 6)).toBe(4);
  expect(resolveCameraDistance(12, 0.1)).toBeCloseTo(0.12);
});

test('camera recovers smoothly after leaving a wall but snaps in when obstructed', () => {
  expect(easeCameraDistance(1, 5, 0)).toBe(1);
  const recovered = easeCameraDistance(1, 5, 1 / 60);
  expect(recovered).toBeGreaterThan(1);
  expect(recovered).toBeLessThan(5);
  expect(easeCameraDistance(5, 1, 1 / 60)).toBe(1);
});

test('camera follow eases behind the travel heading and wraps the short way around', () => {
  expect(easeCameraFollow(0, QUARTER_TURN, 0)).toBe(0);
  const eased = easeCameraFollow(0, QUARTER_TURN, 1 / 60);
  expect(eased).toBeGreaterThan(0);
  expect(eased).toBeLessThan(QUARTER_TURN);
  expect(easeCameraFollow(0, 0.001, 1 / 60)).toBeCloseTo(0.001);
  const wrapped = easeCameraFollow(Math.PI - 0.05, -Math.PI + 0.05, 1 / 60);
  expect(normalizeAngle(wrapped - (Math.PI - 0.05))).toBeGreaterThan(0);
  expect(Math.abs(normalizeAngle(wrapped - (-Math.PI + 0.05)))).toBeLessThan(0.1);
});

test('camera searches wider angles and picks the nearest readable view', () => {
  expect(
    chooseCameraYawOffset(
      12,
      9,
      candidates(() => 12),
      0,
    ),
  ).toBe(0);
  const wide = candidates((offset) => {
    if (offset === -QUARTER_TURN) return 11;
    if (offset === QUARTER_TURN) return 4;
    return 2;
  });
  expect(chooseCameraYawOffset(12, 2, wide, 0)).toBe(-QUARTER_TURN);
  const near = candidates((offset) => (Math.abs(offset) === EIGHTH_TURN ? 8 : 12));
  expect(chooseCameraYawOffset(12, 2, near, 0)).toBe(-EIGHTH_TURN);
});

test('camera keeps a readable side view until the primary angle recovers', () => {
  const side = candidates((offset) => (offset === -QUARTER_TURN ? 10 : 12));
  expect(chooseCameraYawOffset(12, 4, side, -QUARTER_TURN)).toBe(-QUARTER_TURN);
  const blocked = candidates((offset) => (offset === -QUARTER_TURN ? 2 : 12));
  expect(chooseCameraYawOffset(12, 4, blocked, -QUARTER_TURN)).toBe(-EIGHTH_TURN);
  expect(chooseCameraYawOffset(12, 11, side, -QUARTER_TURN)).toBe(0);
});

test('camera stays put when no alternate view meaningfully improves clearance', () => {
  expect(
    chooseCameraYawOffset(
      12,
      1,
      candidates(() => 1.5),
      0,
    ),
  ).toBe(0);
  const better = candidates((offset) => (offset === -QUARTER_TURN ? 3 : 1));
  expect(chooseCameraYawOffset(12, 1, better, 0)).toBe(-QUARTER_TURN);
  expect(chooseCameraYawOffset(12, 1, [], 0)).toBe(0);
});

test('alternate orbit yaw eases instead of popping and takes the short arc', () => {
  expect(easeCameraYaw(0, 0, 0)).toBe(0);
  const eased = easeCameraYaw(0, QUARTER_TURN, 1 / 60);
  expect(eased).toBeGreaterThan(0);
  expect(eased).toBeLessThan(QUARTER_TURN);
  expect(easeCameraYaw(QUARTER_TURN, 0, 1 / 60)).toBeLessThan(QUARTER_TURN);
  const from = (Math.PI * 3) / 4;
  const to = -(Math.PI * 3) / 4;
  const wrapped = easeCameraYaw(from, to, 1 / 60);
  expect(normalizeAngle(wrapped - from)).toBeGreaterThan(0);
  expect(Math.abs(normalizeAngle(wrapped - to))).toBeLessThan(Math.PI / 2);
});

test('camera-only obstacles block the camera without pushing the player', () => {
  const intersects = (a: number, b: number) =>
    ((a >>> 16) & (b & 0xffff)) !== 0 && ((b >>> 16) & (a & 0xffff)) !== 0;
  expect(intersects(PLAYER_QUERY_GROUPS, WORLD_COLLIDER_GROUPS)).toBe(true);
  expect(intersects(PLAYER_QUERY_GROUPS, BUILDING_COLLIDER_GROUPS)).toBe(true);
  expect(intersects(PLAYER_QUERY_GROUPS, CAMERA_ONLY_COLLIDER_GROUPS)).toBe(false);
  expect(intersects(CAMERA_QUERY_GROUPS, WORLD_COLLIDER_GROUPS)).toBe(true);
  expect(intersects(CAMERA_QUERY_GROUPS, BUILDING_COLLIDER_GROUPS)).toBe(true);
  expect(intersects(CAMERA_QUERY_GROUPS, CAMERA_ONLY_COLLIDER_GROUPS)).toBe(true);
  expect(intersects(CAMERA_LOOK_THROUGH_GROUPS, WORLD_COLLIDER_GROUPS)).toBe(true);
  expect(intersects(CAMERA_LOOK_THROUGH_GROUPS, BUILDING_COLLIDER_GROUPS)).toBe(false);
  expect(intersects(CAMERA_LOOK_THROUGH_GROUPS, CAMERA_ONLY_COLLIDER_GROUPS)).toBe(false);
});

test('look-through fallback finds the buildings crossed by the sight line', () => {
  const wall = { x: 0, y: 1.5, z: 5, width: 4, height: 3, depth: 1 };
  expect(segmentIntersectsBox({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: 12 }, wall)).toBe(true);
  expect(segmentIntersectsBox({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: 3 }, wall)).toBe(false);
  expect(segmentIntersectsBox({ x: 9, y: 1.5, z: 0 }, { x: 9, y: 1.5, z: 12 }, wall)).toBe(false);
});

test('character fades out before the camera reaches head-blocking distance', () => {
  expect(characterVisibility(CHARACTER_FADE_START_DISTANCE)).toBe(1);
  expect(characterVisibility(5)).toBe(1);
  expect(characterVisibility(CHARACTER_HIDE_DISTANCE)).toBe(0);
  expect(characterVisibility(0.5)).toBe(0);
  const midpoint = (CHARACTER_FADE_START_DISTANCE + CHARACTER_HIDE_DISTANCE) / 2;
  expect(characterVisibility(midpoint)).toBeCloseTo(0.5);
});

test('road alignment snaps the view to the nearest quarter turn', () => {
  expect(alignAngleToRoad(0.3)).toBe(0);
  expect(alignAngleToRoad(0.9)).toBeCloseTo(Math.PI / 2);
  expect(alignAngleToRoad(-0.8)).toBeCloseTo(-Math.PI / 2);
  expect(alignAngleToRoad(Math.PI * 1.3)).toBeCloseTo(Math.PI * 1.5);
});

test('restored camera heading matches the saved character orientation', () => {
  expect(cameraAngleFromRotationY(0)).toBeCloseTo(Math.PI);
  expect(cameraAngleFromRotationY(Math.PI / 2)).toBeCloseTo((Math.PI * 3) / 2);
});
