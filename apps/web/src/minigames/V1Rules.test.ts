import { expect, test, vi } from 'vitest';
import { P1_RULES, wordScore, type P1ChallengeConfig } from '../gameplay/p0';
import { validMiniGameResult } from '../gameplay/p0/settlement';
import { createSnake } from './snake';
import { createWordWhack } from './wordWhack';
import { MiniGameManager } from './MiniGameManager';

test('snake ends immediately at ten viruses during a single long tick', () => {
  const route = [78, 79, 80, 81, 82, 83, 71, 59, 47, 35];
  let body = [77, 76, 75];
  const obstacles = [28, 29, 100, 101];
  const values = route.map((cell) => {
    const free = Array.from({ length: 144 }, (_, index) => index).filter(
      (index) => !body.includes(index) && !obstacles.includes(index),
    );
    body = [cell, ...body];
    return (free.indexOf(cell) + 0.5) / free.length;
  });
  const game = createSnake(1, () => values.shift()!);
  game.advance(900);
  game.steer('up');
  game.advance(30000);
  expect(game.snapshot()).toMatchObject({
    reason: 'completed',
    score: 10,
    elapsedMs: 1500,
    virus: null,
  });
  expect(game.snapshot().body[0]).toBe(35);
});

test('word trace matches the B score and lasts exactly 45 active seconds', () => {
  const game = createWordWhack(42, 'animal');
  const seen = new Set<number>();
  for (let i = 0; i < P1_RULES.wordSeconds; i++) {
    const word = game.snapshot().word!;
    seen.add(word.id);
    if (word.category === 'animal') {
      game.hit(word.id);
      game.hit(word.id);
    }
    game.advance(1000);
  }
  const state = game.snapshot();
  expect(seen.size).toBe(45);
  expect(state.elapsedMs).toBe(45000);
  expect(state.reason).toBe('timeout');
  expect(state.score).toBeGreaterThanOrEqual(10);
  expect(wordScore(state.hits)).toEqual({ ok: true, data: state.score });
});

test.each([
  ['math', '2048', null, 'completed', 1000, 2048],
  ['pe', 'runner', 45, 'timeout', 45000, 2],
  ['computer', 'snake', null, 'completed', 1500, 10],
  ['english', 'word-whack', 45, 'timeout', 45000, 10],
] as const)(
  'formal %s results retain identity and notify once',
  (courseId, gameId, durationSeconds, status, elapsedMs, score) => {
    const manager = new MiniGameManager();
    const config: P1ChallengeConfig = {
      challengeId: 'challenge',
      courseId,
      courseSessionId: 'course-session',
      gameId,
      durationSeconds,
      kind: 'regular',
      difficulty: 1,
      randomSeed: 42,
      target2048: 2048,
      scoreRulesVersion: 1,
    };
    const observe = vi.fn();
    manager.onFinished(observe);
    manager.initializeFormal(config);
    manager.start();
    const finish = manager.createFinishHandler();
    const result = {
      elapsedMs,
      score,
      status,
      outcome: 'success' as const,
      ...(gameId === 'word-whack' && { wordHits: Array<boolean>(10).fill(true) }),
    };
    finish(result);
    finish(result);
    expect(observe).toHaveBeenCalledOnce();
    expect(manager.getResult()).toMatchObject({
      challengeId: config.challengeId,
      courseId,
      courseSessionId: config.courseSessionId,
      gameId,
    });
    expect(validMiniGameResult(manager.getResult(), config)).toBe(true);
  },
);

test('word manager rejects inflated traces and accepts genuine timeout failures', () => {
  const manager = new MiniGameManager();
  const config: P1ChallengeConfig = {
    challengeId: 'attempt',
    courseId: 'english',
    courseSessionId: 'class',
    gameId: 'word-whack',
    durationSeconds: 45,
    kind: 'regular',
    difficulty: 1,
    randomSeed: 1,
    target2048: 2048,
    scoreRulesVersion: 1,
  };
  manager.initializeFormal(config);
  manager.start();
  manager.createFinishHandler()({
    outcome: 'success',
    status: 'timeout',
    elapsedMs: 45000,
    score: 10,
    wordHits: [true],
  });
  expect(manager.getResult()?.status).toBe('error');
  manager.initializeFormal({ ...config, challengeId: 'next' });
  manager.start();
  manager.createFinishHandler()({
    outcome: 'failure',
    status: 'timeout',
    elapsedMs: 45000,
    score: 0,
    wordHits: [false],
  });
  expect(manager.getResult()).toMatchObject({ outcome: 'failure', status: 'timeout' });
});
