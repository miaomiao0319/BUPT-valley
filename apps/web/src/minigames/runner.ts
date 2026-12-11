// Internal game state, independent of the shared minigame contract and DOM.
export interface RunnerConfig {
  durationSeconds: number;
  obstacleSpeed: number;
  gravity: number;
  jumpVelocity: number;
  minHeight: number;
  maxHeight: number;
  minWidth: number;
  maxWidth: number;
  minGap: number;
  maxGap: number;
  playerX: number;
  playerWidth: number;
  playerHeight: number;
  spawnX: number;
}
export const DEFAULT_RUNNER_CONFIG: Readonly<RunnerConfig> = Object.freeze({
  durationSeconds: 45,
  obstacleSpeed: 240,
  gravity: 1200,
  jumpVelocity: 480,
  minHeight: 20,
  maxHeight: 45,
  minWidth: 15,
  maxWidth: 25,
  minGap: 450,
  maxGap: 600,
  playerX: 60,
  playerWidth: 20,
  playerHeight: 60,
  spawnX: 800,
});
export type RunnerStatus = 'running' | 'paused' | 'won' | 'collided' | 'aborted';
export interface Obstacle {
  id: number;
  x: number;
  width: number;
  height: number;
  passed: boolean;
}
export interface RunnerSnapshot {
  status: RunnerStatus;
  elapsed: number;
  height: number;
  velocity: number;
  grounded: boolean;
  obstacles: Obstacle[];
  passed: number;
}
export type Random = () => number;
export function seededRandom(seed: number): Random {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Invalid seed');
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function validateRunnerConfig(c: RunnerConfig): void {
  const fields: (keyof RunnerConfig)[] = [
    'durationSeconds',
    'obstacleSpeed',
    'gravity',
    'jumpVelocity',
    'minHeight',
    'maxHeight',
    'minWidth',
    'maxWidth',
    'minGap',
    'maxGap',
    'playerX',
    'playerWidth',
    'playerHeight',
    'spawnX',
  ];
  if (
    !c ||
    fields.some((key) => typeof c[key] !== 'number' || !Number.isFinite(c[key])) ||
    c.durationSeconds <= 0 ||
    c.durationSeconds > 3600 ||
    c.obstacleSpeed <= 0 ||
    c.gravity <= 0 ||
    c.jumpVelocity <= 0 ||
    c.minHeight <= 0 ||
    c.maxHeight < c.minHeight ||
    c.minWidth <= 0 ||
    c.maxWidth < c.minWidth ||
    c.minGap <= 0 ||
    c.maxGap < c.minGap ||
    c.playerX < 0 ||
    c.playerWidth <= 0 ||
    c.playerHeight <= 0 ||
    c.spawnX <= c.playerX + c.playerWidth
  )
    throw new Error('Invalid runner configuration');
  // A conservative bound: the player must clear the whole widest obstacle above its top.
  const discriminant = c.jumpVelocity ** 2 - 2 * c.gravity * c.maxHeight;
  if (discriminant <= 0) throw new Error('Obstacle is too tall to jump');
  const clearTime = (2 * Math.sqrt(discriminant)) / c.gravity;
  if (
    clearTime * c.obstacleSpeed < c.maxWidth + c.playerWidth + c.obstacleSpeed * 0.1 ||
    c.minGap <
      c.maxWidth + c.playerWidth + c.obstacleSpeed * ((2 * c.jumpVelocity) / c.gravity + 0.1) ||
    c.spawnX - c.playerX - c.playerWidth <
      c.obstacleSpeed * ((2 * c.jumpVelocity) / c.gravity + 0.1)
  )
    throw new Error('Obstacles cannot be safely traversed');
}
const STEP = 1 / 240;
export function createRunnerSession(
  input: RunnerConfig = DEFAULT_RUNNER_CONFIG,
  random: Random = Math.random,
) {
  validateRunnerConfig(input);
  const c = { ...input };
  let status: RunnerStatus = 'running',
    elapsed = 0,
    height = 0,
    velocity = 0,
    passed = 0,
    nextId = 0;
  let requestedTime = 0,
    held = false,
    nextSpawn = 0,
    steps = 0;
  let obstacles: Obstacle[] = [];
  const spawnTimes = new Map<number, number>();
  const snapshot = (): RunnerSnapshot => ({
    status,
    elapsed,
    height,
    velocity,
    grounded: height === 0,
    obstacles: obstacles.map((o) => ({ ...o })),
    passed,
  });
  const sample = () => {
    const v = random();
    if (!Number.isFinite(v) || v < 0 || v >= 1) throw new Error('Random value must be in [0, 1)');
    return v;
  };
  const range = (a: number, b: number) => a + (b - a) * sample();
  const tick = (dt: number) => {
    if (nextSpawn <= 0) {
      const width = range(c.minWidth, c.maxWidth),
        obstacleHeight = range(c.minHeight, c.maxHeight),
        gap = range(c.minGap, c.maxGap);
      const obstacle = { id: nextId++, x: c.spawnX, width, height: obstacleHeight, passed: false };
      obstacles.push(obstacle);
      spawnTimes.set(obstacle.id, elapsed);
      nextSpawn += gap / c.obstacleSpeed;
    }
    nextSpawn -= dt;
    const previousHeight = height,
      previousVelocity = velocity;
    height = Math.max(0, height + velocity * dt - (c.gravity * dt * dt) / 2);
    velocity = height === 0 ? 0 : velocity - c.gravity * dt;
    for (const obstacle of obstacles) {
      const oldX = obstacle.x;
      const endTime = Math.min(c.durationSeconds, (steps + 1) * STEP);
      obstacle.x = c.spawnX - c.obstacleSpeed * (endTime - spawnTimes.get(obstacle.id)!);
      const enter = Math.max(0, (oldX - (c.playerX + c.playerWidth)) / c.obstacleSpeed);
      const exit = Math.min(dt, (oldX + obstacle.width - c.playerX) / c.obstacleSpeed);
      const heightAt = (t: number) =>
        Math.max(0, previousHeight + previousVelocity * t - (c.gravity * t * t) / 2);
      // Tolerances are far below a pixel and one simulation step; clamp contact to the step.
      const timeTolerance = 1e-10;
      const heightTolerance = 1e-9;
      if (
        enter <= exit + timeTolerance &&
        Math.min(heightAt(Math.min(dt, enter)), heightAt(Math.max(0, exit))) <=
          obstacle.height + heightTolerance
      ) {
        status = 'collided';
        break;
      }
      if (!obstacle.passed && obstacle.x + obstacle.width < c.playerX) {
        obstacle.passed = true;
        passed++;
      }
    }
    obstacles = obstacles.filter((o) => {
      if (o.x + o.width >= 0) return true;
      spawnTimes.delete(o.id);
      return false;
    });
    steps++;
    elapsed = Math.min(c.durationSeconds, steps * STEP);
    if (status === 'running' && elapsed >= c.durationSeconds) status = 'won';
  };
  return {
    snapshot,
    keyDown() {
      if (status === 'running' && !held && height === 0) velocity = c.jumpVelocity;
      held = true;
      return snapshot();
    },
    keyUp() {
      held = false;
      return snapshot();
    },
    pause() {
      if (status === 'running') status = 'paused';
      return snapshot();
    },
    resume() {
      if (status === 'paused') status = 'running';
      return snapshot();
    },
    abort() {
      if (status === 'running' || status === 'paused') status = 'aborted';
      return snapshot();
    },
    update(seconds: number) {
      if (!Number.isFinite(seconds) || seconds < 0) throw new Error('Invalid elapsed time');
      if (status !== 'running') return snapshot();
      requestedTime = Math.min(c.durationSeconds, requestedTime + seconds);
      while (
        status === 'running' &&
        requestedTime + 1e-10 >= Math.min((steps + 1) * STEP, c.durationSeconds)
      ) {
        const dt = Math.min((steps + 1) * STEP, c.durationSeconds) - elapsed;
        tick(dt);
      }
      return snapshot();
    },
  };
}
