import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { config2048, configRunner } from './Game';
import { createSession, seededRandom } from './game2048';
import { createRunnerSession, seededRandom as runnerRandom } from './runner';
import type { Challenge } from './MiniGameManager';
import { afterEach, expect, test, vi } from 'vitest';
import { MiniGameManager, defaultChallengeOptions } from './MiniGameManager';
import { MiniGameHost } from './MiniGameHost';
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
test('host waits for start, external pause blocks resume, abort notifies once and dispose unmounts', () => {
  const manager = new MiniGameManager();
  const listener = vi.fn();
  manager.onFinished(listener);
  manager.initialize({
    challengeId: 'c1',
    courseId: 'math',
    courseSessionId: 's1',
    gameId: '2048',
    options: { ...defaultChallengeOptions },
  });
  const view = render(<MiniGameHost manager={manager} />);
  expect(view.container.querySelector('.minigame')).toBeNull();
  act(() => manager.start());
  expect(view.container.querySelector('.minigame')).not.toBeNull();
  act(() => manager.pause());
  expect((screen.getByRole('button', { name: '暂停' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '暂停' }));
  expect(manager.getState()).toBe('paused');
  act(() => manager.abort());
  expect(listener).toHaveBeenCalledTimes(1);
  expect(listener.mock.calls[0][0]).toMatchObject({
    challengeId: 'c1',
    courseId: 'math',
    courseSessionId: 's1',
    status: 'aborted',
    score: 0,
  });
  act(() => manager.dispose());
  expect(view.container.querySelector('.minigame')).toBeNull();
});

function challenge(gameId: Challenge['gameId'], id = gameId as string): Challenge {
  return {
    gameId,
    challengeId: id,
    courseId: gameId === '2048' ? 'math' : 'sports',
    courseSessionId: 'lesson-' + id,
    options: { ...defaultChallengeOptions, initial: 16, weight4: 0 },
  };
}

function clockFrames() {
  let next = 0;
  const pending = new Map<number, FrameRequestCallback>();
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    pending.set(++next, callback);
    return next;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    pending.delete(id);
  });
  const draw = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    stroke: vi.fn(),
    fillRect: draw,
  } as unknown as CanvasRenderingContext2D);
  function step(time: number) {
    const callbacks = [...pending.values()];
    pending.clear();
    act(() => callbacks.forEach((cb) => cb(time)));
  }
  return { pending, step, draw };
}

test.each(['running', 'paused'] as const)(
  '2048 abort while %s preserves the actual merge and active milliseconds',
  (mode) => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const manager = new MiniGameManager();
    const input = challenge('2048');
    const expected = createSession(
      config2048(input.options),
      seededRandom(input.options.seed),
    ).move('left');
    expect(expected.score).toBeGreaterThan(0);
    manager.initialize(input);
    const notify = vi.fn();
    manager.onFinished(notify);
    const view = render(<MiniGameHost manager={manager} />);
    now = 1000;
    act(() => manager.start());
    fireEvent.keyDown(view.container.querySelector('section')!, { key: 'ArrowLeft' });
    expect(screen.getByText(new RegExp('累计积分：' + expected.score))).toBeTruthy();
    now += 125;
    if (mode === 'paused') {
      act(() => manager.pause());
      now += 8000;
      fireEvent.keyDown(window, { key: 'ArrowUp' });
      expect(
        [...view.container.querySelectorAll('.tile')].map((t) => Number(t.textContent)),
      ).toEqual(expected.board.flat());
    }
    act(() => manager.abort());
    expect(notify.mock.calls).toEqual([
      [
        {
          outcome: 'failure',
          status: 'aborted',
          score: expected.score,
          elapsedMs: 125,
          gameId: '2048',
          challengeId: '2048',
          courseId: 'math',
          courseSessionId: 'lesson-2048',
        },
      ],
    ]);
    expect(screen.getByRole('status').textContent).toBe('挑战已退出。');
  },
);

test.each(['timeout', 'aborted'] as const)(
  'runner returns its actual passed count on %s',
  (ending) => {
    const { pending, step } = clockFrames();
    const input = challenge('runner');
    input.options.duration = 3.5;
    const oracle = createRunnerSession(
      configRunner(input.options),
      runnerRandom(input.options.seed),
    );
    const manager = new MiniGameManager();
    const notify = vi.fn();
    manager.onFinished(notify);
    manager.initialize(input);
    render(
      <StrictMode>
        <MiniGameHost manager={manager} />
      </StrictMode>,
    );
    expect(pending.size).toBe(0);
    act(() => manager.start());
    expect(pending.size).toBe(1);
    step(0);
    step(2800);
    oracle.update(2.8);
    oracle.keyDown();
    fireEvent.keyDown(window, { code: 'Space' });
    step(3300);
    let actual = oracle.update(0.5);
    expect(actual.passed).toBeGreaterThan(0);
    expect(screen.getByText(/已越过 1/)).toBeTruthy();
    if (ending === 'timeout') {
      step(3500);
      actual = oracle.update(0.2);
    } else {
      act(() => manager.pause());
      step(9000);
      act(() => manager.abort());
    }
    expect(notify.mock.calls).toEqual([
      [
        {
          challengeId: 'runner',
          courseId: 'sports',
          courseSessionId: 'lesson-runner',
          gameId: 'runner',
          score: actual.passed,
          elapsedMs: Math.round(actual.elapsed * 1000),
          status: ending,
          outcome: ending === 'timeout' ? 'success' : 'failure',
        },
      ],
    ]);
    expect(pending.size).toBe(0);
  },
);

test('Strict Mode replay retains the runtime, real Host loss publishes its checkpoint once and cannot restart it', async () => {
  let now = 500;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const manager = new MiniGameManager();
  manager.initialize(challenge('2048'));
  manager.start();
  const notify = vi.fn();
  manager.onFinished(notify);
  const view = render(
    <StrictMode>
      <MiniGameHost manager={manager} />
    </StrictMode>,
  );
  await act(async () => {});
  expect(notify).not.toHaveBeenCalled();
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(screen.getByText(/累计积分：32/)).toBeTruthy();
  now += 240;
  view.unmount();
  await act(async () => {});
  expect(notify).toHaveBeenCalledOnce();
  expect(manager.getResult()).toMatchObject({
    outcome: 'failure',
    status: 'error',
    score: 32,
    elapsedMs: 240,
  });
  const remount = render(<MiniGameHost manager={manager} />);
  expect(remount.container.querySelector('.grid')).toBeNull();
  expect(screen.getByRole('status').textContent).toBe('挑战因技术异常结束。');
});

test('switching games in one React batch ignores the old result and the old runtime cleanup', async () => {
  const { pending, step } = clockFrames();
  const manager = new MiniGameManager();
  manager.initialize(challenge('2048', 'first'));
  manager.start();
  const old = manager.createFinishHandler();
  const notify = vi.fn();
  manager.onFinished(notify);
  const view = render(<MiniGameHost manager={manager} />);
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  act(() => {
    manager.abort();
    manager.initialize(challenge('runner', 'second'));
    manager.start();
    old({ status: 'aborted', outcome: 'failure', elapsedMs: 120, score: 32 });
  });
  await act(async () => {});
  expect(view.container.querySelector('.grid')).toBeNull();
  expect(view.container.querySelector('canvas')).toBeTruthy();
  expect(notify).toHaveBeenCalledOnce();
  expect(notify.mock.calls[0][0]).toMatchObject({ challengeId: 'first', score: 32 });
  expect(pending.size).toBe(1);
  step(1000);
  step(1200);
  act(() => manager.abort());
  expect(notify.mock.calls[1][0]).toMatchObject({
    challengeId: 'second',
    gameId: 'runner',
    score: 0,
    elapsedMs: 200,
  });
});

test('App pause composes with local pause, exit confirmation and window blur without advancing the simulation', () => {
  const { pending, step, draw } = clockFrames();
  const manager = new MiniGameManager();
  manager.initialize(challenge('runner'));
  manager.start();
  render(<MiniGameHost manager={manager} />);
  step(0);
  step(500);
  const obstacle = draw.mock.lastCall;
  fireEvent.click(screen.getByText('退出挑战'));
  act(() => manager.pause());
  fireEvent.click(screen.getByText('取消'));
  step(8000);
  expect(pending.size).toBe(0);
  expect(draw.mock.lastCall).toBe(obstacle);
  expect(screen.getByText(/剩余 44.5 秒/)).toBeTruthy();
  act(() => manager.resume());
  step(8000);
  expect(draw.mock.lastCall).toEqual(obstacle);
  fireEvent.click(screen.getByText('暂停'));
  act(() => manager.pause());
  act(() => manager.resume());
  expect(pending.size).toBe(0);
  fireEvent.click(screen.getByText('继续'));
  fireEvent.click(screen.getByText('退出挑战'));
  act(() => manager.pause());
  fireEvent.blur(window);
  fireEvent.click(screen.getByText('取消'));
  act(() => manager.resume());
  expect(pending.size).toBe(0);
  fireEvent.click(screen.getByText('继续'));
  step(12000);
  step(12100);
  expect(screen.getByText(/剩余 44.4 秒/)).toBeTruthy();
  expect(draw.mock.lastCall?.[0]).toBeLessThan(obstacle?.[0]);
});

test('invalid result on a live game ends as an error with trusted progress', () => {
  const manager = new MiniGameManager();
  manager.initialize(challenge('2048'));
  manager.start();
  render(<MiniGameHost manager={manager} />);
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  act(() =>
    manager.createFinishHandler()({
      outcome: 'success',
      status: 'timeout',
      elapsedMs: -1,
      score: 9000,
    }),
  );
  expect(manager.getResult()).toMatchObject({ score: 32, outcome: 'failure', status: 'error' });
  expect(screen.getByRole('status').textContent).toBe('挑战因技术异常结束。');
  expect(screen.queryByText('退出挑战')).toBeNull();
});

test('dispose removes the animation and input handlers, Host unsubscribes, and no result is published', async () => {
  const { pending } = clockFrames();
  const add = vi.spyOn(window, 'addEventListener'),
    remove = vi.spyOn(window, 'removeEventListener');
  const docAdd = vi.spyOn(document, 'addEventListener'),
    docRemove = vi.spyOn(document, 'removeEventListener');
  const manager = new MiniGameManager();
  const subscribe = manager.subscribe;
  const unsubscribed = vi.fn();
  vi.spyOn(manager, 'subscribe').mockImplementation((cb) => {
    const unsubscribe = subscribe(cb);
    return () => {
      unsubscribed();
      unsubscribe();
    };
  });
  const notify = vi.fn();
  manager.onFinished(notify);
  manager.initialize(challenge('runner'));
  manager.start();
  const view = render(<MiniGameHost manager={manager} />);
  expect(pending.size).toBe(1);
  act(() => manager.dispose());
  expect(view.container.querySelector('canvas')).toBeNull();
  expect(pending.size).toBe(0);
  for (const type of ['keydown', 'keyup', 'blur']) {
    const handlers = add.mock.calls.filter((call) => call[0] === type);
    expect(handlers.length).toBeGreaterThan(0);
    for (const [, handler] of handlers) expect(remove).toHaveBeenCalledWith(type, handler);
  }
  const visibility = docAdd.mock.calls.find((call) => call[0] === 'visibilitychange');
  expect(visibility).toBeDefined();
  expect(docRemove).toHaveBeenCalledWith('visibilitychange', visibility![1]);
  view.unmount();
  await act(async () => {});
  expect(unsubscribed).toHaveBeenCalledOnce();
  expect(notify).not.toHaveBeenCalled();
});
