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
  return !solids.some(
    (solid) =>
      Math.abs(x - solid.x) < solid.width / 2 + radius &&
      Math.abs(z - solid.z) < solid.depth / 2 + radius &&
      y - 0.64 < solid.height,
  );
}
