/** Left/right turn in place; forward/backward move along the current view. */
export function firstPersonMovement(x: number, z: number, angle: number, deltaSeconds: number) {
  const nextAngle = angle - x * 1.8 * deltaSeconds;
  return { angle: nextAngle, x: z * Math.sin(nextAngle), z: z * Math.cos(nextAngle) };
}

/** Reject sideways wall sliding during forward/back movement. Keep vertical & stair stepping smooth. */
export function preventSidewaysSlide(
  direction: { x: number; z: number },
  corrected: { x: number; y: number; z: number },
) {
  const length = Math.hypot(direction.x, direction.z);
  if (length === 0) return corrected;
  if (Math.abs(corrected.y) > 0.03) return corrected;
  const sideways = (corrected.x * direction.z - corrected.z * direction.x) / length;
  return Math.abs(sideways) > 0.015 ? { x: 0, y: corrected.y, z: 0 } : corrected;
}
