import { expect, test } from 'vitest';
import {
  createRunnerSession,
  DEFAULT_RUNNER_CONFIG as defaults,
  seededRandom,
  validateRunnerConfig,
} from './runner';
import type { RunnerConfig } from './runner';

test('jump, no double jump, landing and no repeat while held', () => {
  const game = createRunnerSession(defaults, seededRandom(1));
  expect(game.snapshot().grounded).toBe(true);
  game.keyDown();
  game.update(0.2);
  const before = game.snapshot();
  expect(before.height > 0).toBeTruthy();
  game.keyDown();
  expect(game.snapshot().velocity).toBe(before.velocity);
  game.update(0.7);
  expect(game.snapshot().grounded).toBe(true);
  game.keyDown();
  game.update(0.01);
  expect(game.snapshot().height).toBe(0);
  game.keyUp();
  game.keyDown();
  game.update(0.01);
  expect(game.snapshot().height > 0).toBeTruthy();
});
test('obstacles are deterministic, move left and stay within configured bounds', () => {
  const a = createRunnerSession(defaults, seededRandom(10)),
    b = createRunnerSession(defaults, seededRandom(10));
  const first = a.update(0.1);
  expect(first.obstacles[0].x < defaults.spawnX).toBeTruthy();
  expect(
    first.obstacles[0].height >= defaults.minHeight &&
      first.obstacles[0].height <= defaults.maxHeight,
  ).toBeTruthy();
  expect(
    first.obstacles[0].width >= defaults.minWidth && first.obstacles[0].width <= defaults.maxWidth,
  ).toBeTruthy();
  expect(first).toStrictEqual(b.update(0.1));
});
test('collision terminates even for a large update and terminal states stay fixed', () => {
  const game = createRunnerSession(defaults, seededRandom(3));
  const end = game.update(10);
  expect(end.status).toBe('collided');
  expect(game.update(10)).toStrictEqual(end);
  expect(game.abort()).toStrictEqual(end);
});
test('a correctly timed jump clears the first obstacle', () => {
  const game = createRunnerSession(defaults, () => 0);
  game.update(2.8);
  game.keyDown();
  game.update(0.8);
  expect(game.snapshot().status).toBe('running');
  expect(game.snapshot().passed).toBe(1);
});
test('contact at the finish loses, contact after the finish does not', () => {
  const edge = defaults.playerX + defaults.playerWidth;
  const speed = defaults.obstacleSpeed;
  const at = createRunnerSession(
    { ...defaults, durationSeconds: 3, spawnX: edge + speed * 3 },
    () => 0,
  );
  const after = createRunnerSession(
    { ...defaults, durationSeconds: 3, spawnX: edge + speed * 3 + 1 },
    () => 0,
  );
  expect(at.update(3).status).toBe('collided');
  expect(after.update(3).status).toBe('won');
});
test('pause and abort prevent progress', () => {
  const game = createRunnerSession(defaults, seededRandom(1));
  game.update(0.5);
  const paused = game.pause();
  expect(game.update(20)).toStrictEqual(paused);
  game.resume();
  game.update(0.1);
  const end = game.abort();
  expect(end.status).toBe('aborted');
  expect(game.update(10)).toStrictEqual(end);
});
test('fixed step gives the same state across frame sizes', () => {
  const a = createRunnerSession(defaults, seededRandom(5)),
    b = createRunnerSession(defaults, seededRandom(5));
  a.update(1);
  for (let i = 0; i < 100; i++) b.update(0.01);
  expect(a.snapshot()).toStrictEqual(b.snapshot());
});
test('duration boundary and terminal victory', () => {
  const config = { ...defaults, durationSeconds: 1, spawnX: 5000 };
  const game = createRunnerSession(config, seededRandom(4));
  expect(game.update(0.99).status).toBe('running');
  const end = game.update(0.01);
  expect(end.status).toBe('won');
  expect(end.elapsed).toBe(1);
  expect(game.update(2)).toStrictEqual(end);
});
test('reject impossible configurations and isolate session configuration', () => {
  expect(() => validateRunnerConfig({ ...defaults, maxHeight: 1000 })).toThrow();
  expect(() => validateRunnerConfig({ ...defaults, minGap: 1 })).toThrow();
  expect(() => validateRunnerConfig({ ...defaults, gravity: NaN })).toThrow();
  const c = { ...defaults };
  const a = createRunnerSession(c, seededRandom(2)),
    b = createRunnerSession(defaults, seededRandom(2));
  c.obstacleSpeed = 1;
  expect(a.update(1)).toStrictEqual(b.update(1));
  expect(() => createRunnerSession(defaults, () => 1).update(0.1)).toThrow();
});
test('45 second finish contact before, at and after, including segmented updates', () => {
  for (const [offset, status] of [
    [-0.01, 'collided'],
    [0, 'collided'],
    [0.01, 'won'],
  ] as const) {
    const c = { ...defaults, spawnX: 10880 + offset, minGap: 20000, maxGap: 20000 };
    const a = createRunnerSession(c, () => 0),
      b = createRunnerSession(c, () => 0);
    const result = a.update(45);
    for (let i = 0; i < 2700; i++) b.update(1 / 60);
    expect(result.status).toBe(status);
    expect(b.snapshot().status).toBe(status);
  }
});
test('horizontal overlap uses height at the overlap time', () => {
  const g = createRunnerSession({ ...defaults, spawnX: 800.72 }, () => 0);
  g.update(2.958333333333333);
  g.keyDown();
  g.update(3 - 2.958333333333333);
  g.update(1 / 240);
  expect(g.snapshot().status).toBe('running');
});
test('held key remains held through pause; release during pause allows a fresh jump', () => {
  const g = createRunnerSession(defaults, () => 0);
  g.keyDown();
  g.update(0.9);
  g.pause();
  g.resume();
  g.keyDown();
  g.update(0.01);
  expect(g.snapshot().height).toBe(0);
  g.pause();
  g.keyUp();
  g.resume();
  g.keyDown();
  g.update(0.01);
  expect(g.snapshot().height > 0).toBeTruthy();
});
test('missing fields, impossible margins and failed spawn leave no obstacle', () => {
  const c: Partial<RunnerConfig> = { ...defaults };
  delete c.gravity;
  expect(() => validateRunnerConfig(c as typeof defaults)).toThrow();
  expect(() =>
    validateRunnerConfig({
      ...defaults,
      minHeight: 45,
      maxHeight: 45,
      minWidth: 119.9,
      maxWidth: 119.9,
    }),
  ).toThrow();
  let calls = 0;
  const g = createRunnerSession(defaults, () => (++calls === 3 ? NaN : 0));
  expect(() => g.update(0.01)).toThrow();
  expect(g.snapshot().obstacles.length).toBe(0);
});
test('non-default speed and non-integer duration finish contact', () => {
  for (const duration of [45, 45.123])
    for (const offset of [-0.001, 0, 0.001]) {
      for (const fps of [0, 60, 144]) {
        const config = {
          ...defaults,
          durationSeconds: duration,
          obstacleSpeed: 300,
          spawnX: 80 + 300 * duration + offset,
          minGap: 20000,
          maxGap: 20000,
        };
        const game = createRunnerSession(config, () => 0);
        if (fps === 0) game.update(duration);
        else {
          for (let t = 0; t < Math.ceil(duration * fps); t++)
            game.update(Math.min(1 / fps, duration - t / fps));
        }
        expect(game.snapshot().status).toBe(offset <= 0 ? 'collided' : 'won');
      }
    }
});
test('top edge contact during ascent and safe clearance', () => {
  for (const [h, expected] of [
    [71.999, 'running'],
    [72, 'collided'],
    [72.001, 'collided'],
  ] as const) {
    const game = createRunnerSession(
      { ...defaults, minHeight: h, maxHeight: h, minGap: 2000, maxGap: 2000 },
      () => 0,
    );
    game.update(2.8);
    game.keyDown();
    game.update(0.8);
    expect(game.snapshot().status).toBe(expected);
  }
});
test('descending departure distinguishes clearance and top contact', () => {
  const departure = (800 + defaults.minWidth - defaults.playerX) / defaults.obstacleSpeed - 2.6;
  const top = defaults.jumpVelocity * departure - (defaults.gravity * departure ** 2) / 2;
  for (const [offset, expected] of [
    [-0.001, 'running'],
    [0, 'collided'],
    [0.001, 'collided'],
  ] as const) {
    const h = top + offset;
    const game = createRunnerSession(
      { ...defaults, minHeight: h, maxHeight: h, minGap: 2000, maxGap: 2000 },
      () => 0,
    );
    game.update(2.6);
    game.keyDown();
    game.update(0.8);
    expect(game.snapshot().status).toBe(expected);
  }
});
test('full duration remains identical across frame rates', () => {
  const results = [30, 60, 120, 144, 240].map((fps) => {
    const g = createRunnerSession(
      { ...defaults, spawnX: 20000, minGap: 30000, maxGap: 30000 },
      seededRandom(42),
    );
    for (let i = 0; i < fps * 45; i++) g.update(1 / fps);
    return g.snapshot();
  });
  for (const result of results) {
    expect(result.status).toBe('won');
    expect(result).toStrictEqual(results[0]);
  }
});
test('default obstacles can be cleared over a full challenge with multiple seeds', () => {
  for (const seed of [0, 1, 3, 42, 123, 4294967295]) {
    const g = createRunnerSession(defaults, seededRandom(seed));
    for (let i = 0; i < 45 * 240 && g.snapshot().status === 'running'; i++) {
      const s = g.snapshot();
      const obstacle = s.obstacles.find((o) => o.x + o.width >= defaults.playerX);
      if (
        s.grounded &&
        obstacle &&
        obstacle.x < defaults.playerX + defaults.playerWidth + defaults.obstacleSpeed * 0.23
      ) {
        g.keyDown();
      } else g.keyUp();
      g.update(1 / 240);
    }
    expect(g.snapshot().status, `seed ${seed}`).toBe('won');
  }
});
