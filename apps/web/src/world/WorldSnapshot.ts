import type { CampusSolid } from './CampusScene';

export type WorldSnapshot = {
  sceneId: string;
  position: [number, number, number];
  rotationY: number;
};

/** This preview has a flat exterior. Reject unsupported positions before changing the session. */
export function validateCampusSnapshot(
  snapshot: WorldSnapshot,
  solids: readonly CampusSolid[],
  halfWidth: number,
  halfDepth: number,
): boolean {
  if (
    !snapshot ||
    snapshot.sceneId !== 'shahe-campus' ||
    !Array.isArray(snapshot.position) ||
    snapshot.position.length !== 3 ||
    !snapshot.position.every(Number.isFinite) ||
    !Number.isFinite(snapshot.rotationY)
  )
    return false;
  const [x, y, z] = snapshot.position;
  // Slightly below the physics capsule radius (0.28 + 0.019 contact offset) so valid wall-adjacent saves reload cleanly.
  const radius = 0.25;
  if (Math.abs(x) > halfWidth - radius - 0.5 || Math.abs(z) > halfDepth - radius - 0.5)
    return false;
  if (y < 0.63 || y > 0.83) return false;
  return !solids.some((solid) => {
    if (y - 0.64 >= solid.height) return false;
    const halfW = solid.width / 2;
    const halfD = solid.depth / 2;
    const closestX = Math.max(solid.x - halfW, Math.min(x, solid.x + halfW));
    const closestZ = Math.max(solid.z - halfD, Math.min(z, solid.z + halfD));
    const dx = x - closestX;
    const dz = z - closestZ;
    return dx * dx + dz * dz < radius * radius;
  });
}

/**
 * Resolves a valid exterior position for a saved world snapshot.
 * If a structurally valid in-bounds save slightly clips a building/prop collider
 * (e.g. saved flush against a doorway or after a map collider adjustment), gently
 * nudges the player to the nearest free position instead of refusing to load.
 */
export function resolveSafeCampusPosition(
  snapshot: WorldSnapshot,
  solids: readonly CampusSolid[],
  halfWidth: number,
  halfDepth: number,
): [number, number, number] | null {
  if (
    !snapshot ||
    snapshot.sceneId !== 'shahe-campus' ||
    !Array.isArray(snapshot.position) ||
    snapshot.position.length !== 3 ||
    !snapshot.position.every(Number.isFinite) ||
    !Number.isFinite(snapshot.rotationY)
  ) {
    return null;
  }
  const [x, y, z] = snapshot.position;
  if (Math.abs(x) > halfWidth - 0.5 || Math.abs(z) > halfDepth - 0.5) return null;
  if (y < 0.5 || y > 1.2) return null;
  const clampedY = Math.max(0.63, Math.min(0.83, y));
  const candidate: WorldSnapshot = {
    ...snapshot,
    position: [x, clampedY, z],
  };
  if (validateCampusSnapshot(candidate, solids, halfWidth, halfDepth)) {
    return [x, clampedY, z];
  }
  const directions = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
    [0.707, 0.707],
    [-0.707, 0.707],
    [0.707, -0.707],
    [-0.707, -0.707],
  ] as const;
  for (const dist of [0.35, 0.7, 1.2, 2.0, 3.2, 4.5]) {
    for (const [dx, dz] of directions) {
      const nx = x + dx * dist;
      const nz = z + dz * dist;
      if (
        validateCampusSnapshot(
          { ...snapshot, position: [nx, 0.73, nz] },
          solids,
          halfWidth,
          halfDepth,
        )
      ) {
        return [nx, 0.73, nz];
      }
    }
  }
  return null;
}
