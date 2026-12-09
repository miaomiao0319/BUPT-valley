import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { createRunnerSession, DEFAULT_RUNNER_CONFIG as defaults, seededRandom, validateRunnerConfig } from './runner.ts';
import type { RunnerConfig } from './runner.ts';

test('jump, no double jump, landing and no repeat while held', () => {
  const game = createRunnerSession(defaults, seededRandom(1));
  assert.equal(game.snapshot().grounded, true); game.keyDown(); game.update(0.2);
  const before = game.snapshot(); assert.ok(before.height > 0); game.keyDown(); assert.equal(game.snapshot().velocity, before.velocity);
  game.update(0.7); assert.equal(game.snapshot().grounded, true); game.keyDown(); game.update(0.01); assert.equal(game.snapshot().height, 0);
  game.keyUp(); game.keyDown(); game.update(0.01); assert.ok(game.snapshot().height > 0);
});
test('obstacles are deterministic, move left and stay within configured bounds', () => {
  const a = createRunnerSession(defaults, seededRandom(10)), b = createRunnerSession(defaults, seededRandom(10));
  const first = a.update(0.1); assert.ok(first.obstacles[0].x < defaults.spawnX);
  assert.ok(first.obstacles[0].height >= defaults.minHeight && first.obstacles[0].height <= defaults.maxHeight);
  assert.ok(first.obstacles[0].width >= defaults.minWidth && first.obstacles[0].width <= defaults.maxWidth);
  assert.deepEqual(first, b.update(0.1));
});
test('collision terminates even for a large update and terminal states stay fixed', () => {
  const game = createRunnerSession(defaults, seededRandom(3)); const end = game.update(10);
  assert.equal(end.status, 'collided'); assert.deepEqual(game.update(10), end); assert.deepEqual(game.abort(), end);
});
test('a correctly timed jump clears the first obstacle', () => {
  const game = createRunnerSession(defaults, () => 0);
  game.update(2.8); game.keyDown(); game.update(0.8);
  assert.equal(game.snapshot().status, 'running'); assert.equal(game.snapshot().passed, 1);
});
test('contact at the finish loses, contact after the finish does not', () => {
  const edge = defaults.playerX + defaults.playerWidth;
  const speed = defaults.obstacleSpeed;
  const at = createRunnerSession({ ...defaults, durationSeconds: 3, spawnX: edge + speed * 3 }, () => 0);
  const after = createRunnerSession({ ...defaults, durationSeconds: 3, spawnX: edge + speed * 3 + 1 }, () => 0);
  assert.equal(at.update(3).status, 'collided'); assert.equal(after.update(3).status, 'won');
});
test('pause and abort prevent progress', () => {
  const game = createRunnerSession(defaults, seededRandom(1)); game.update(0.5); const paused = game.pause();
  assert.deepEqual(game.update(20), paused); game.resume(); game.update(0.1); const end = game.abort();
  assert.equal(end.status, 'aborted'); assert.deepEqual(game.update(10), end);
});
test('fixed step gives the same state across frame sizes', () => {
  const a = createRunnerSession(defaults, seededRandom(5)), b = createRunnerSession(defaults, seededRandom(5));
  a.update(1); for (let i = 0; i < 100; i++) b.update(0.01);
  assert.deepEqual(a.snapshot(), b.snapshot());
});
test('duration boundary and terminal victory', () => {
  const config = { ...defaults, durationSeconds: 1, spawnX: 5000 }; const game = createRunnerSession(config, seededRandom(4));
  assert.equal(game.update(0.99).status, 'running'); const end = game.update(0.01);
  assert.equal(end.status, 'won'); assert.equal(end.elapsed, 1); assert.deepEqual(game.update(2), end);
});
test('reject impossible configurations and isolate session configuration', () => {
  assert.throws(() => validateRunnerConfig({ ...defaults, maxHeight: 1000 }));
  assert.throws(() => validateRunnerConfig({ ...defaults, minGap: 1 }));
  assert.throws(() => validateRunnerConfig({ ...defaults, gravity: NaN }));
  const c = { ...defaults }; const a = createRunnerSession(c, seededRandom(2)), b = createRunnerSession(defaults, seededRandom(2));
  c.obstacleSpeed = 1; assert.deepEqual(a.update(1), b.update(1));
  assert.throws(() => createRunnerSession(defaults, () => 1).update(0.1));
});
test('45 second finish contact before, at and after, including segmented updates', () => {
  for (const [offset, status] of [[-0.01,'collided'],[0,'collided'],[0.01,'won']] as const) {
    const c = { ...defaults, spawnX: 10880 + offset, minGap: 20000, maxGap: 20000 };
    const a = createRunnerSession(c, () => 0), b = createRunnerSession(c, () => 0);
    const result = a.update(45); for (let i = 0; i < 2700; i++) b.update(1/60);
    assert.equal(result.status, status); assert.equal(b.snapshot().status, status);
  }
});
test('horizontal overlap uses height at the overlap time', () => {
  const g = createRunnerSession({ ...defaults, spawnX: 800.72 }, () => 0);
  g.update(2.958333333333333); g.keyDown(); g.update(3 - 2.958333333333333); g.update(1/240);
  assert.equal(g.snapshot().status, 'running');
});
test('held key remains held through pause; release during pause allows a fresh jump', () => {
  const g = createRunnerSession(defaults, () => 0); g.keyDown(); g.update(0.9); g.pause(); g.resume(); g.keyDown(); g.update(0.01);
  assert.equal(g.snapshot().height, 0); g.pause(); g.keyUp(); g.resume(); g.keyDown(); g.update(0.01); assert.ok(g.snapshot().height > 0);
});
test('missing fields, impossible margins and failed spawn leave no obstacle', () => {
  const c: Partial<RunnerConfig> = { ...defaults }; delete c.gravity;
  assert.throws(() => validateRunnerConfig(c as typeof defaults));
  assert.throws(() => validateRunnerConfig({ ...defaults, minHeight: 45, maxHeight: 45, minWidth: 119.9, maxWidth: 119.9 }));
  let calls = 0; const g = createRunnerSession(defaults, () => ++calls === 3 ? NaN : 0);
  assert.throws(() => g.update(0.01)); assert.equal(g.snapshot().obstacles.length, 0);
});
test('non-default speed and non-integer duration finish contact', () => {
  for (const duration of [45, 45.123]) for (const offset of [-0.001, 0, 0.001]) {
    for (const fps of [0,60,144]) {
      const config = { ...defaults, durationSeconds: duration, obstacleSpeed: 300, spawnX: 80 + 300 * duration + offset, minGap: 20000, maxGap: 20000 };
      const game = createRunnerSession(config, () => 0);
      if (fps === 0) game.update(duration); else { for (let t = 0; t < Math.ceil(duration * fps); t++) game.update(Math.min(1/fps, duration - t/fps)); }
      assert.equal(game.snapshot().status, offset <= 0 ? 'collided' : 'won');
    }
  }
});
test('top edge contact during ascent and safe clearance', () => {
  for (const [h, expected] of [[71.999,'running'],[72,'collided'],[72.001,'collided']] as const) {
    const game = createRunnerSession({ ...defaults, minHeight: h, maxHeight: h, minGap: 2000, maxGap: 2000 }, () => 0);
    game.update(2.8); game.keyDown(); game.update(0.8); assert.equal(game.snapshot().status, expected);
  }
});
test('descending departure distinguishes clearance and top contact', () => {
  const departure = (800 + defaults.minWidth - defaults.playerX) / defaults.obstacleSpeed - 2.6;
  const top = defaults.jumpVelocity * departure - defaults.gravity * departure ** 2 / 2;
  for (const [offset, expected] of [[-0.001,'running'],[0,'collided'],[0.001,'collided']] as const) {
    const h = top + offset;
    const game = createRunnerSession({ ...defaults, minHeight: h, maxHeight: h, minGap: 2000, maxGap: 2000 }, () => 0);
    game.update(2.6); game.keyDown(); game.update(0.8); assert.equal(game.snapshot().status, expected);
  }
});
test('full duration remains identical across frame rates', () => {
  const results = [30,60,120,144,240].map(fps => {
    const g = createRunnerSession({ ...defaults, spawnX: 20000, minGap: 30000, maxGap: 30000 }, seededRandom(42));
    for (let i = 0; i < fps * 45; i++) g.update(1/fps);
    return g.snapshot();
  });
  for (const result of results) { assert.equal(result.status, 'won'); assert.deepEqual(result, results[0]); }
});
test('default obstacles can be cleared over a full challenge with multiple seeds', () => {
  for (const seed of [0,1,3,42,123,4294967295]) {
    const g = createRunnerSession(defaults, seededRandom(seed));
    for (let i = 0; i < 45 * 240 && g.snapshot().status === 'running'; i++) {
      const s = g.snapshot(); const obstacle = s.obstacles.find(o => o.x + o.width >= defaults.playerX);
      if (s.grounded && obstacle && obstacle.x < defaults.playerX + defaults.playerWidth + defaults.obstacleSpeed * 0.23) { g.keyDown(); } else g.keyUp();
      g.update(1/240);
    }
    assert.equal(g.snapshot().status, 'won', `seed ${seed}`);
  }
});
