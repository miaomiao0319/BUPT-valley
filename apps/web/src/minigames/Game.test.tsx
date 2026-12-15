import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { Game, defaults } from './Game';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
test('2048 has no developer settings and confirms exit only once', () => {
  const finish = vi.fn();
  const view = render(
    <StrictMode>
      <Game kind="2048" options={defaults} finish={finish} />
    </StrictMode>,
  );
  expect(screen.queryByLabelText('随机种子')).toBeNull();
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  fireEvent.click(screen.getByText('退出挑战'));
  expect(finish).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('确认退出'));
  expect(screen.getByRole('status').textContent).toBe('挑战已退出。');
  expect(finish).toHaveBeenCalledTimes(1);
  expect(finish.mock.calls[0][0]).toMatchObject({ outcome: 'failure', status: 'aborted' });
  view.unmount();
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(finish).toHaveBeenCalledTimes(1);
});
test('blur pauses and resume is available', () => {
  render(<Game kind="2048" options={defaults} finish={vi.fn()} />);
  fireEvent.blur(window);
  expect(screen.getByText('继续')).toBeTruthy();
  fireEvent.click(screen.getByText('继续'));
  expect(screen.getByText('暂停')).toBeTruthy();
});
test('cancel exit while paused restores focus without resuming or moving tiles', () => {
  const view = render(<Game kind="2048" options={defaults} finish={vi.fn()} />);
  const root = view.container.querySelector('section')!;
  fireEvent.click(screen.getByText('暂停'));
  const before = Array.from(view.container.querySelectorAll('.tile'), (tile) => tile.textContent);
  fireEvent.click(screen.getByText('退出挑战'));
  fireEvent.click(screen.getByText('取消'));
  expect(screen.getByText('继续')).toBeTruthy();
  expect(document.activeElement).toBe(root);
  fireEvent.keyDown(root, { key: 'ArrowLeft' });
  expect(
    Array.from(view.container.querySelectorAll('.tile'), (tile) => tile.textContent),
  ).toStrictEqual(before);
});
test('cancel exit restores prior state and focus loss prevents automatic resume', () => {
  render(<Game kind="2048" options={defaults} finish={vi.fn()} />);
  fireEvent.click(screen.getByText('退出挑战'));
  expect((screen.getByText('继续') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByText('取消'));
  expect(screen.getByText('暂停')).toBeTruthy();
  fireEvent.click(screen.getByText('退出挑战'));
  fireEvent.blur(window);
  fireEvent.click(screen.getByText('取消'));
  expect(screen.getByText('继续')).toBeTruthy();
});
test('session keeps target snapshot after parent rerender', () => {
  const finish = vi.fn();
  const view = render(<Game kind="2048" options={defaults} finish={finish} />);
  view.rerender(<Game kind="2048" options={{ ...defaults, target: 512 }} finish={finish} />);
  expect(screen.getByText(/目标方块：2048/)).toBeTruthy();
  expect(screen.getByText('挑战目标：合成一个2048方块')).toBeTruthy();
  expect(screen.getByText(/累计积分：0/)).toBeTruthy();
  expect(screen.getByText(/最大方块：[24]/)).toBeTruthy();
});
test('invalid configuration reports a single error result', () => {
  const finish = vi.fn();
  render(
    <StrictMode>
      <Game kind="2048" options={{ ...defaults, target: 3 }} finish={finish} />
    </StrictMode>,
  );
  expect(finish).toHaveBeenCalledTimes(1);
  expect(finish.mock.calls[0][0]).toMatchObject({ status: 'error', outcome: 'failure' });
  expect(screen.getByRole('status').textContent).toBe('挑战因技术异常结束。');
});
test('2048 keys move tiles, pause prevents moves, cancel returns focus', () => {
  const { container } = render(<Game kind="2048" options={defaults} finish={vi.fn()} />);
  const game = container.querySelector('section')!;
  const tiles = () =>
    Array.from(container.querySelectorAll('.tile')).map((tile) => tile.textContent);
  const before = tiles();
  for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'])
    fireEvent.keyDown(game, { key });
  expect(tiles()).not.toStrictEqual(before);
  fireEvent.click(screen.getByText('暂停'));
  const paused = tiles();
  fireEvent.keyDown(game, { key: 'ArrowLeft' });
  expect(tiles()).toStrictEqual(paused);
  fireEvent.click(screen.getByText('继续'));
  fireEvent.click(screen.getByText('退出挑战'));
  fireEvent.click(screen.getByText('取消'));
  expect(document.activeElement).toBe(game);
});
test('runner frame loop pauses, resumes, ends and cleans up in StrictMode', () => {
  let next = 0;
  const callbacks = new Map<number, FrameRequestCallback>();
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    callbacks.set(++next, cb);
    return next;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    callbacks.delete(id);
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const step = (time: number) => {
    const entries = [...callbacks.entries()];
    callbacks.clear();
    act(() => entries.forEach(([, cb]) => cb(time)));
  };
  const finish = vi.fn();
  const view = render(
    <StrictMode>
      <Game kind="runner" options={{ ...defaults, duration: 1 }} finish={finish} />
    </StrictMode>,
  );
  expect(callbacks.size).toBe(1);
  step(0);
  step(200);
  const prior = screen.getByText(/剩余/).textContent;
  fireEvent.click(screen.getByText('暂停'));
  expect(callbacks.size).toBe(0);
  step(5000);
  expect(screen.getByText(/剩余/).textContent).toBe(prior);
  fireEvent.click(screen.getByText('继续'));
  step(5000);
  step(6000);
  expect(finish).toHaveBeenCalledTimes(1);
  expect(finish.mock.calls[0][0]).toMatchObject({ status: 'timeout', outcome: 'success' });
  expect(screen.getByRole('status').textContent).toBe('挑战成功，已坚持至计时结束。');
  expect(callbacks.size).toBe(0);
  view.unmount();
  expect(callbacks.size).toBe(0);
  const again = render(<Game kind="runner" options={defaults} finish={vi.fn()} />);
  expect(callbacks.size).toBe(1);
  again.unmount();
  expect(callbacks.size).toBe(0);
});
test('runner jumps on space, ignores repeats, pauses on background and collision ends once', () => {
  let next = 0;
  const callbacks = new Map<number, FrameRequestCallback>();
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    callbacks.set(++next, cb);
    return next;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    callbacks.delete(id);
  });
  const arc = vi.fn();
  const ctx = {
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc,
    stroke: vi.fn(),
    fillRect: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  const step = (time: number) => {
    const entries = [...callbacks.values()];
    callbacks.clear();
    act(() => entries.forEach((cb) => cb(time)));
  };
  const finish = vi.fn();
  const view = render(<Game kind="runner" options={defaults} finish={finish} />);
  const root = view.container.querySelector('section')!;
  step(0);
  fireEvent.keyDown(root, { code: 'Space' });
  step(100);
  expect(arc.mock.lastCall?.[1]).toBeLessThan(128);
  fireEvent.keyUp(root, { code: 'Space' });
  fireEvent.keyDown(root, { code: 'Space', repeat: true });
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  fireEvent(document, new Event('visibilitychange'));
  expect(screen.getByText('继续')).toBeTruthy();
  expect(callbacks.size).toBe(0);
  hidden.mockReturnValue(false);
  fireEvent.click(screen.getByText('继续'));
  step(5000);
  step(9000);
  expect(finish).toHaveBeenCalledTimes(1);
  expect(finish.mock.calls[0][0]).toMatchObject({ outcome: 'failure', status: 'completed' });
  expect(screen.getByRole('status').textContent).toBe('挑战失败，碰到障碍物。');
  expect(callbacks.size).toBe(0);
});

test('pointer on the 2048 grid restores focus without scrolling and keyboard moves tiles', () => {
  const focus = vi.spyOn(HTMLElement.prototype, 'focus');
  const { container } = render(<Game kind="2048" options={defaults} finish={vi.fn()} />);
  const game = container.querySelector('section')!;
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  const pause = screen.getByText('暂停');
  pause.focus();
  const tiles = () => Array.from(container.querySelectorAll('.tile'), (tile) => tile.textContent);
  const before = tiles();
  const tile = container.querySelector('.tile')!;
  expect(fireEvent.pointerDown(tile)).toBe(false);
  expect(document.activeElement).toBe(game);
  expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
  for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'])
    fireEvent.keyDown(game, { key });
  expect(tiles()).not.toStrictEqual(before);
  pause.focus();
  expect(fireEvent.pointerDown(pause)).toBe(true);
  expect(document.activeElement).toBe(pause);
  fireEvent.click(pause);
  expect(screen.getByText('继续')).toBeTruthy();
  fireEvent.click(screen.getByText('退出挑战'));
  const cancel = screen.getByText('取消');
  cancel.focus();
  expect(fireEvent.pointerDown(cancel)).toBe(true);
  expect(document.activeElement).toBe(cancel);
  fireEvent.click(cancel);
  expect(screen.getByText('继续')).toBeTruthy();
});

test('pointer on runner canvas restores focus and space causes a jump', () => {
  let next = 0;
  const callbacks = new Map<number, FrameRequestCallback>();
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    callbacks.set(++next, cb);
    return next;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    callbacks.delete(id);
  });
  const arc = vi.fn();
  const ctx = {
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc,
    stroke: vi.fn(),
    fillRect: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  const step = (time: number) => {
    const entries = [...callbacks.values()];
    callbacks.clear();
    act(() => entries.forEach((cb) => cb(time)));
  };
  const { container } = render(<Game kind="runner" options={defaults} finish={vi.fn()} />);
  const game = container.querySelector('section')!;
  const canvas = screen.getByLabelText('跑酷游戏画面');
  screen.getByText('暂停').focus();
  expect(fireEvent.pointerDown(canvas)).toBe(false);
  expect(document.activeElement).toBe(game);
  step(0);
  fireEvent.keyDown(game, { code: 'Space' });
  step(100);
  expect(arc.mock.lastCall?.[1]).toBeLessThan(128);
  fireEvent.keyUp(game, { code: 'Space' });
  fireEvent.click(screen.getByText('暂停'));
  expect(screen.getByText('继续')).toBeTruthy();
  fireEvent.click(screen.getByText('继续'));
  expect(screen.getByText('暂停')).toBeTruthy();
});

test.each([
  ['标题', (game: HTMLElement) => game.querySelector('h2')!],
  [
    '积分',
    (game: HTMLElement) =>
      Array.from(game.querySelectorAll('p')).find((p) => p.textContent?.includes('累计积分'))!,
  ],
  [
    '操作提示',
    (game: HTMLElement) =>
      Array.from(game.querySelectorAll('p')).find((p) => p.textContent === '方向键移动')!,
  ],
  ['容器', (game: HTMLElement) => game],
])('pointer on %s restores focus and directional keys change the board', (_label, target) => {
  const view = render(
    <Game kind="2048" options={{ ...defaults, initial: 16, weight4: 0 }} finish={vi.fn()} />,
  );
  const game = view.container.querySelector('section')!;
  const before = Array.from(game.querySelectorAll('.tile'), (tile) => tile.textContent);
  screen.getByText('暂停').focus();
  expect(fireEvent.pointerDown(target(game))).toBe(false);
  expect(document.activeElement).toBe(game);
  fireEvent.keyDown(game, { key: 'ArrowLeft' });
  expect(Array.from(game.querySelectorAll('.tile'), (tile) => tile.textContent)).not.toStrictEqual(
    before,
  );
});

test('interactive button descendants retain their native pointer and focus behavior', () => {
  const view = render(<Game kind="2048" options={defaults} finish={vi.fn()} />);
  const pause = screen.getByText('暂停');
  const child = document.createElement('span');
  pause.appendChild(child);
  pause.focus();
  expect(fireEvent.pointerDown(child)).toBe(true);
  expect(document.activeElement).toBe(pause);
  child.remove();
  fireEvent.click(pause);
  expect(screen.getByText('继续')).toBeTruthy();
  fireEvent.click(screen.getByText('退出挑战'));
  const cancel = screen.getByText('取消');
  cancel.focus();
  expect(fireEvent.pointerDown(screen.getByText('确认退出？退出视为失败。'))).toBe(true);
  expect(document.activeElement).toBe(cancel);
  fireEvent.click(cancel);
  expect(screen.getByText('继续')).toBeTruthy();
  expect(view.container.querySelector('[role=dialog]')).toBeNull();
});
