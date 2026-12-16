import { expect, test, vi } from 'vitest';
import { MiniGameManager, defaultChallengeOptions } from './MiniGameManager';
test('guards lifecycle, binds identity and ignores old results', () => {
  const manager = new MiniGameManager();
  const listener = vi.fn();
  manager.onFinished(listener);
  const input = {
    challengeId: 'one',
    courseId: 'course',
    courseSessionId: 'session',
    gameId: '2048' as const,
    options: { ...defaultChallengeOptions },
  };
  manager.initialize(input);
  input.options.target = 512;
  expect(manager.getChallenge()?.options.target).toBe(2048);
  expect(manager.getState()).toBe('ready');
  manager.start();
  expect(() => manager.start()).toThrow();
  manager.pause();
  manager.resume();
  const finish = manager.createFinishHandler();
  finish({ outcome: 'success', status: 'completed', elapsedMs: 5, score: 12 });
  finish({ outcome: 'success', status: 'completed', elapsedMs: 5, score: 12 });
  expect(listener).toHaveBeenCalledTimes(1);
  expect(listener.mock.calls[0][0]).toMatchObject({
    challengeId: 'one',
    courseId: 'course',
    score: 12,
  });
  manager.initialize({ ...input, challengeId: 'two', gameId: 'runner' });
  finish({ outcome: 'failure', status: 'aborted', elapsedMs: 0, score: 0 });
  expect(listener).toHaveBeenCalledTimes(1);
  manager.dispose();
});
test('an incompatible result finishes as a technical error and the next challenge can finish normally', () => {
  const manager = new MiniGameManager();
  manager.initialize({
    challengeId: 'runner',
    courseId: 'sports',
    courseSessionId: 's',
    gameId: 'runner',
    options: { ...defaultChallengeOptions },
  });
  manager.start();
  const finish = manager.createFinishHandler();
  const listener = vi.fn();
  manager.onFinished(listener);
  finish({ outcome: 'success', status: 'completed', elapsedMs: 1, score: 12 });
  expect(manager.getState()).toBe('finished');
  expect(listener).toHaveBeenCalledOnce();
  expect(listener.mock.calls[0][0]).toMatchObject({
    outcome: 'failure',
    status: 'error',
    score: 0,
    elapsedMs: 0,
  });
  manager.initialize({ ...manager.getChallenge()!, challengeId: 'runner-2' });
  manager.start();
  manager.createFinishHandler()({ outcome: 'success', status: 'timeout', elapsedMs: 10, score: 3 });
  expect(listener).toHaveBeenCalledTimes(2);
  expect(listener.mock.calls[1][0]).toMatchObject({
    gameId: 'runner',
    score: 3,
    status: 'timeout',
  });
});

test('abort before Host mounts settles synchronously once, even if a subscriber fails', () => {
  const manager = new MiniGameManager();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const listener = vi.fn();
  manager.onFinished(() => {
    throw new Error('observer failed');
  });
  manager.onFinished(listener);
  manager.initialize({
    challengeId: 'early',
    courseId: 'math',
    courseSessionId: 's',
    gameId: '2048',
    options: defaultChallengeOptions,
  });
  manager.start();
  const late = manager.createFinishHandler();
  manager.abort();
  expect(manager.getState()).toBe('finished');
  expect(listener.mock.calls).toEqual([
    [
      {
        challengeId: 'early',
        courseId: 'math',
        courseSessionId: 's',
        gameId: '2048',
        outcome: 'failure',
        status: 'aborted',
        score: 0,
        elapsedMs: 0,
      },
    ],
  ]);
  late({ outcome: 'success', status: 'completed', score: 4, elapsedMs: 10 });
  expect(() => manager.abort()).toThrow();
  expect(listener).toHaveBeenCalledOnce();
  vi.restoreAllMocks();
});
