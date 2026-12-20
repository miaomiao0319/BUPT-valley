import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { StrictMode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from './App';
vi.mock('../world/WorldRuntime', () => ({
  createWorld: vi.fn(async () => ({
    setEnabled: vi.fn(),
    dispose: vi.fn(),
    visit: vi.fn(),
    showOverview: vi.fn(),
    setFirstPerson: vi.fn(),
    getSnapshot: () => ({ sceneId: 'shahe-campus', position: [0, 0.73, 0], rotationY: 0 }),
  })),
}));
afterEach(cleanup);
test('storage remains usable after React strict mode replays effects', async () => {
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: async (
        _name: string,
        _options: unknown,
        callback: (lock: object) => Promise<void>,
      ) => callback({}),
    },
  });
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  const save = await screen.findByRole('button', { name: '保存' });
  fireEvent.click(save);
  await waitFor(() => expect(screen.getByText(/上次保存成功/)).toBeTruthy());
});
test('mounts and unmounts the prototype', () => {
  const { unmount } = render(<App />);
  expect(screen.getByRole('heading', { name: '邮苑物语 · 场景原型' })).toBeTruthy();
  unmount();
});
test('offers a location map and switches perspective without a building selector', async () => {
  render(<App />);
  const firstPerson = await screen.findByRole('button', { name: '第一人称' });
  expect(screen.queryByRole('button', { name: '查看建筑' })).toBeNull();
  fireEvent.click(firstPerson);
  expect(screen.getByRole('button', { name: '第三人称' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '全校总览' }));
  const map = screen.getByRole('img', { name: '校园地图和当前位置' });
  expect(map.querySelector('[aria-label="当前位置"]')?.getAttribute('transform')).toBe(
    'translate(1025 753.5)',
  );
  fireEvent.click(screen.getByRole('button', { name: '关闭地图' }));
  expect(screen.queryByRole('img', { name: '校园地图和当前位置' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '暂停' }));
  fireEvent.click(screen.getByRole('button', { name: '全校总览' }));
  fireEvent.click(screen.getByRole('button', { name: '关闭地图' }));
  expect(screen.getByRole('button', { name: '继续' })).toBeTruthy();
});

test('focus loss pauses an active minigame until the player resumes it', async () => {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: '练习 2048' }));
  expect(screen.getByText(/练习模式/)).toBeTruthy();
  const game = screen.getByRole('heading', { name: '2048 · 高等数学课堂挑战' }).closest('section')!;
  fireEvent.blur(window);
  expect(screen.getByRole('dialog', { name: '游戏已暂停' })).toBeTruthy();
  fireEvent.blur(game, { relatedTarget: screen.getByRole('button', { name: '继续游戏' }) });
  fireEvent.focus(window);
  expect(screen.getByRole('dialog', { name: '游戏已暂停' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '继续游戏' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: '游戏已暂停' })).toBeNull());
  expect(screen.getByText(/练习模式/)).toBeTruthy();
  expect(within(game).getByRole('button', { name: '暂停' })).toBeTruthy();
  expect(document.activeElement).toBe(game);
  fireEvent.click(within(game).getByRole('button', { name: '暂停' }));
  fireEvent.blur(window);
  fireEvent.blur(game, { relatedTarget: screen.getByRole('button', { name: '继续游戏' }) });
  fireEvent.focus(window);
  fireEvent.click(screen.getByRole('button', { name: '继续游戏' }));
  expect(within(game).getByRole('button', { name: '继续' })).toBeTruthy();
  vi.restoreAllMocks();
});
