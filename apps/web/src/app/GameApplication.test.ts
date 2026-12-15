import { afterEach, expect, test, vi } from 'vitest';
import { GameApplication } from './GameApplication';
import { createWorld } from '../world/WorldRuntime';

vi.mock('../world/WorldRuntime', () => ({ createWorld: vi.fn() }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
test('disposes a world that finishes initialization after application disposal', async () => {
  let finish!: (world: Awaited<ReturnType<typeof createWorld>>) => void;
  const dispose = vi.fn();
  vi.mocked(createWorld).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const app = new GameApplication();
  const pending = app.initialize(document.createElement('div'));
  app.dispose();
  finish({
    dispose,
    setEnabled: vi.fn(),
    visit: vi.fn(),
    showOverview: vi.fn(),
    getSnapshot: vi.fn(),
    restoreSnapshot: vi.fn(),
  });
  await pending;
  expect(dispose).toHaveBeenCalledOnce();
});

test('advances injected gameplay only during visible exploration and resets the baseline', async () => {
  let callback: FrameRequestCallback | undefined;
  let visible = true;
  const cancel = vi.fn();
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => {
    callback = next;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', cancel);
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() =>
    visible ? 'visible' : 'hidden',
  );
  const step = (time: number) => callback?.(time);
  const advanceTime = vi.fn();
  const setEnabled = vi.fn();
  vi.mocked(createWorld).mockResolvedValue({
    dispose: vi.fn(),
    setEnabled,
    visit: vi.fn(),
    showOverview: vi.fn(),
    getSnapshot: vi.fn(),
    restoreSnapshot: vi.fn(),
  });
  const app = new GameApplication({ advanceTime });
  await app.initialize(document.createElement('div'));
  step(100);
  step(116);
  expect(advanceTime).toHaveBeenCalledExactlyOnceWith(16);
  app.setMode('MINIGAME');
  step(1000);
  app.setMode('EXPLORING');
  step(2000);
  step(2020);
  expect(advanceTime).toHaveBeenLastCalledWith(20);
  visible = false;
  document.dispatchEvent(new Event('visibilitychange'));
  step(3000);
  visible = true;
  document.dispatchEvent(new Event('visibilitychange'));
  step(9000);
  step(9030);
  expect(advanceTime).toHaveBeenCalledTimes(3);
  expect(advanceTime).toHaveBeenLastCalledWith(30);
  expect(setEnabled).toHaveBeenCalledWith(false);
  app.dispose();
  step(9050);
  expect(advanceTime).toHaveBeenCalledTimes(3);
  expect(cancel).toHaveBeenCalled();
});
