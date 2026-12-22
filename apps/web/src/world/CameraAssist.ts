/** Physics keeps the player outside buildings; the third-person camera needs its own clearance. */
export const CAMERA_OBSTACLE_RADIUS = 0.25;
export const CAMERA_CLEARANCE = 0.06;
export const CAMERA_MIN_DISTANCE = 0.12;
export const CAMERA_RECOVERY_RATE = 8;
export const CAMERA_OCCLUSION_HOLD_MS = 120;
export const CAMERA_ALTERNATE_TRIGGER = 0.68;
export const CAMERA_PRIMARY_RECOVERY = 0.88;
export const CAMERA_ALTERNATE_GAIN = 1;
export const CAMERA_ALTERNATE_RATE = 7;
export const CAMERA_FOLLOW_RATE = 5;
export const CAMERA_FOLLOW_DEADZONE = 0.002;
export const CAMERA_MANUAL_RESUME_MS = 1200;
export const CHARACTER_FADE_START_DISTANCE = 2.4;
export const CHARACTER_HIDE_DISTANCE = 1.25;
export const BUILDING_FADE_OPACITY = 0.18;

export type CameraBox = {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
};

/** Collision bits: camera-only decorations must never push the player controller around. */
export const WORLD_COLLISION_GROUP = 0x0001;
export const BUILDING_COLLISION_GROUP = 0x0002;
export const CAMERA_ONLY_COLLISION_GROUP = 0x0004;
const ALL_COLLISION_GROUPS =
  WORLD_COLLISION_GROUP | BUILDING_COLLISION_GROUP | CAMERA_ONLY_COLLISION_GROUP;

export function interactionGroups(membership: number, filter: number) {
  return ((membership & 0xffff) << 16) | (filter & 0xffff);
}

export const WORLD_COLLIDER_GROUPS = interactionGroups(
  WORLD_COLLISION_GROUP,
  WORLD_COLLISION_GROUP | BUILDING_COLLISION_GROUP,
);
export const BUILDING_COLLIDER_GROUPS = interactionGroups(
  BUILDING_COLLISION_GROUP,
  WORLD_COLLISION_GROUP | BUILDING_COLLISION_GROUP,
);
export const CAMERA_ONLY_COLLIDER_GROUPS = interactionGroups(
  CAMERA_ONLY_COLLISION_GROUP,
  CAMERA_ONLY_COLLISION_GROUP,
);
export const PLAYER_QUERY_GROUPS = interactionGroups(
  WORLD_COLLISION_GROUP,
  WORLD_COLLISION_GROUP | BUILDING_COLLISION_GROUP,
);
export const CAMERA_QUERY_GROUPS = interactionGroups(ALL_COLLISION_GROUPS, ALL_COLLISION_GROUPS);
/** Used only when a tight corner would otherwise zoom into the character and fade them out. */
export const CAMERA_LOOK_THROUGH_GROUPS = interactionGroups(
  WORLD_COLLISION_GROUP,
  WORLD_COLLISION_GROUP,
);

const QUARTER_TURN = Math.PI / 2;
const EIGHTH_TURN = Math.PI / 4;
const THREE_QUARTER_TURN = (Math.PI * 3) / 4;

/** Off-axis views in increasing deviation order, tested around the desired heading. */
export const CAMERA_YAW_OFFSETS = [
  -EIGHTH_TURN,
  EIGHTH_TURN,
  -QUARTER_TURN,
  QUARTER_TURN,
  -THREE_QUARTER_TURN,
  THREE_QUARTER_TURN,
  Math.PI,
] as const;

export type CameraCandidate = { offset: number; clearance: number };

/** Pull the camera boom in front of a swept hit while keeping the requested orbit distance. */
export function resolveCameraDistance(desired: number, obstruction: number | null) {
  if (obstruction === null || !Number.isFinite(obstruction)) return desired;
  return Math.min(desired, Math.max(CAMERA_MIN_DISTANCE, obstruction - CAMERA_CLEARANCE));
}

/** Obstructions snap in immediately; clearance recovers smoothly to avoid a visible jump. */
export function easeCameraDistance(
  current: number,
  target: number,
  deltaSeconds: number,
  rate = CAMERA_RECOVERY_RATE,
) {
  if (target <= current) return target;
  const alpha = 1 - Math.exp(-rate * Math.max(0, deltaSeconds));
  return current + (target - current) * alpha;
}

/** Keep headings in [-PI, PI) so follow and side-step transitions choose the short way around. */
export function normalizeAngle(angle: number) {
  const turn = Math.PI * 2;
  return ((((angle + Math.PI) % turn) + turn) % turn) - Math.PI;
}

/** Smoothly bring the camera behind the character's travel direction without a long-way spin. */
export function easeCameraFollow(
  current: number,
  target: number,
  deltaSeconds: number,
  rate = CAMERA_FOLLOW_RATE,
) {
  const difference = normalizeAngle(target - current);
  if (Math.abs(difference) <= CAMERA_FOLLOW_DEADZONE) return normalizeAngle(target);
  const alpha = 1 - Math.exp(-rate * Math.max(0, deltaSeconds));
  return normalizeAngle(current + difference * alpha);
}

/**
 * Pick the nearest view that keeps the character readable. A view is usable once the camera can
 * stay beyond the character fade distance; current side views are kept until the primary angle
 * recovers to avoid oscillating between two equally valid corners.
 */
export function chooseCameraYawOffset(
  desired: number,
  primary: number,
  candidates: readonly CameraCandidate[],
  current = 0,
) {
  if (candidates.length === 0) return 0;
  if (primary >= desired * CAMERA_PRIMARY_RECOVERY) return 0;
  const usable = Math.max(desired * 0.5, CHARACTER_FADE_START_DISTANCE + 0.6);
  const active =
    current !== 0
      ? candidates.find((candidate) => Math.abs(normalizeAngle(candidate.offset - current)) < 0.001)
      : undefined;
  if (active && active.clearance >= usable) return active.offset;
  if (primary >= desired * CAMERA_ALTERNATE_TRIGGER) return 0;
  const readable = candidates.filter((candidate) => candidate.clearance >= usable);
  if (readable.length > 0) {
    return readable.reduce((best, candidate) =>
      Math.abs(candidate.offset - current) < Math.abs(best.offset - current) - 1e-9
        ? candidate
        : best,
    ).offset;
  }
  const best = candidates.reduce((winner, candidate) =>
    candidate.clearance > winner.clearance ? candidate : winner,
  );
  return best.clearance >= primary + CAMERA_ALTERNATE_GAIN ? best.offset : 0;
}

/** Smooth the orbit around the character along the shortest arc so large angle changes do not pop. */
export function easeCameraYaw(current: number, target: number, deltaSeconds: number) {
  if (target === current) return target;
  const difference = normalizeAngle(target - current);
  if (Math.abs(difference) < 1e-4) return target;
  const alpha = 1 - Math.exp(-CAMERA_ALTERNATE_RATE * Math.max(0, deltaSeconds));
  return current + difference * alpha;
}

/** Fade the character before the camera gets close enough to fill the screen with the head. */
export function characterVisibility(distance: number) {
  if (distance >= CHARACTER_FADE_START_DISTANCE) return 1;
  if (distance <= CHARACTER_HIDE_DISTANCE) return 0;
  const t =
    (distance - CHARACTER_HIDE_DISTANCE) /
    (CHARACTER_FADE_START_DISTANCE - CHARACTER_HIDE_DISTANCE);
  return t * t * (3 - 2 * t);
}

/** Return true when a sight line passes through an axis-aligned solid or camera-obstacle box. */
export function segmentIntersectsBox(
  from: { x: number; y: number; z: number },
  to: { x: number; y: number; z: number },
  box: CameraBox,
) {
  const origin = [from.x, from.y, from.z];
  const direction = [to.x - from.x, to.y - from.y, to.z - from.z];
  const minimum = [box.x - box.width / 2, box.y - box.height / 2, box.z - box.depth / 2];
  const maximum = [box.x + box.width / 2, box.y + box.height / 2, box.z + box.depth / 2];
  let near = 0;
  let far = 1;
  for (let axis = 0; axis < 3; axis++) {
    const start = origin[axis]!;
    const delta = direction[axis]!;
    const low = minimum[axis]!;
    const high = maximum[axis]!;
    if (Math.abs(delta) < 1e-9) {
      if (start < low - 1e-6 || start > high + 1e-6) return false;
      continue;
    }
    let entry = (low - start) / delta;
    let exit = (high - start) / delta;
    if (entry > exit) [entry, exit] = [exit, entry];
    near = Math.max(near, entry);
    far = Math.min(far, exit);
    if (near > far) return false;
  }
  return true;
}

/** All campus roads are axis-aligned, so the nearest road heading is a quarter-turn multiple. */
export function alignAngleToRoad(angle: number) {
  return Math.round(angle / QUARTER_TURN) * QUARTER_TURN;
}

/** The character faces `angle + PI` when moving; reuse that convention after restoring a save. */
export function cameraAngleFromRotationY(rotationY: number) {
  return rotationY + Math.PI;
}
