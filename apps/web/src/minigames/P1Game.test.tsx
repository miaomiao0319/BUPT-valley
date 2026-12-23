import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { P1Game } from './P1Game';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test('blur stops frames, explicit continue restarts time, and unmount releases resources', () => {
  let tick!: FrameRequestCallback;
  vi.spyOn(performance, 'now').mockReturnValue(100);
  const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    tick = callback;
    return raf.mock.calls.length;
  });
  const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  const remove = vi.spyOn(window, 'removeEventListener');
  const view = render(<P1Game kind="word-whack" seed={42} />);
  expect(raf).not.toHaveBeenCalled();
  expect(screen.getByText('剩余 45 秒')).toBeTruthy();
  fireEvent.click(screen.getByText('开始挑战'));
  act(() => tick(1100));
  expect(screen.getByText('剩余 44 秒')).toBeTruthy();
  fireEvent.blur(window);
  expect(screen.getByText('继续')).toBeTruthy();
  expect(cancel).toHaveBeenCalled();
  const before = raf.mock.calls.length;
  fireEvent.focus(window);
  expect(raf).toHaveBeenCalledTimes(before);
  vi.mocked(performance.now).mockReturnValue(31000);
  fireEvent.click(screen.getByText('继续'));
  act(() => tick(32000));
  expect(screen.getByText('剩余 43 秒')).toBeTruthy();
  view.unmount();
  expect(cancel).toHaveBeenLastCalledWith(raf.mock.calls.length);
  expect(remove).toHaveBeenCalledWith('blur', expect.any(Function));
});

test('snake waits for start, focuses the game and accepts the first turn', () => {
  let tick!: FrameRequestCallback;
  vi.spyOn(performance, 'now').mockReturnValue(100);
  const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    tick = callback;
    return 1;
  });
  render(<P1Game kind="snake" seed={1} />);
  const area = screen.getByRole('region', { name: '游戏区' });
  const board = screen.getByLabelText('贪吃蛇棋盘');
  fireEvent.keyDown(area, { key: 'ArrowDown' });
  expect(raf).not.toHaveBeenCalled();
  expect(board.children[77]?.getAttribute('data-cell')).toBe('head');
  fireEvent.click(screen.getByText('开始挑战'));
  expect(document.activeElement).toBe(area);
  fireEvent.keyDown(area, { key: 'ArrowUp' });
  act(() => tick(250));
  expect(board.children[65]?.getAttribute('data-cell')).toBe('head');
});

test('external pause resumes a running game but preserves player pause and reports once', () => {
  let tick!: FrameRequestCallback;
  vi.spyOn(performance, 'now').mockReturnValue(100);
  const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    tick = callback;
    return raf.mock.calls.length;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  const finish = vi.fn();
  const panel = (externalPaused: boolean) => (
    <P1Game kind="word-whack" seed={42} externalPaused={externalPaused} finish={finish} />
  );
  const view = render(panel(false));
  fireEvent.click(screen.getByText('开始挑战'));
  act(() => tick(1100));
  view.rerender(panel(true));
  const count = raf.mock.calls.length;
  vi.mocked(performance.now).mockReturnValue(31000);
  view.rerender(panel(false));
  expect(raf.mock.calls.length).toBeGreaterThan(count);
  act(() => tick(32000));
  expect(screen.getByText('剩余 43 秒')).toBeTruthy();
  fireEvent.click(screen.getByText('暂停'));
  view.rerender(panel(true));
  expect((screen.getByText('继续') as HTMLButtonElement).disabled).toBe(true);
  const pausedFrames = raf.mock.calls.length;
  view.rerender(panel(false));
  expect(raf).toHaveBeenCalledTimes(pausedFrames);
  fireEvent.click(screen.getByText('继续'));
  act(() => tick(80000));
  view.rerender(panel(true));
  expect(finish).toHaveBeenCalledExactlyOnceWith({
    outcome: 'failure',
    status: 'timeout',
    elapsedMs: 45000,
    score: 0,
    wordHits: [],
  });
});
