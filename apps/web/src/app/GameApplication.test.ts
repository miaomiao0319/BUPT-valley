import { afterEach, expect, test, vi } from 'vitest';
import { GameApplication } from './GameApplication';
import { createWorld } from '../world/WorldRuntime';
import { sites, toWorld } from '../world/CampusLayout';

vi.mock('../world/WorldRuntime', () => ({ createWorld: vi.fn() }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
type MockWorld = Awaited<ReturnType<typeof createWorld>>;
function createMockWorld(overrides: Partial<MockWorld> = {}): MockWorld {
  return {
    dispose: vi.fn(),
    setEnabled: vi.fn(),
    setFirstPerson: vi.fn(),
    visit: vi.fn(),
    showOverview: vi.fn(),
    getSnapshot: vi.fn(),
    restoreSnapshot: vi.fn(),
    getNearbyPet: vi.fn(() => null),
    getPetStates: vi.fn(),
    getAllPetStates: vi.fn(),
    getPetVariants: vi.fn(() => ({ cat: 'cat-ginger' as const, dog: 'dog-shiba' as const })),
    getAllPetVariants: vi.fn(() => ({
      cat: 'cat-ginger' as const,
      'cat-2': 'cat-calico' as const,
      dog: 'dog-shiba' as const,
      'dog-2': 'dog-corgi' as const,
    })),
    setFollowingPet: vi.fn(),
    playPetReaction: vi.fn(),
    enterPhotoMode: vi.fn(() => true),
    exitPhotoMode: vi.fn(),
    enterDormRoom: vi.fn(() => false),
    setDormPhase: vi.fn(),
    exitDormRoom: vi.fn(),
    getCameraYaw: vi.fn(() => 0),
    enterCanteen: vi.fn(() => false),
    exitCanteen: vi.fn(),
    setPlayerOutfit: vi.fn(),
    setPlayerBaseModel: vi.fn(),
    setTimeOfDay: vi.fn(),
    ...overrides,
  };
}

test('publishes entrance and exit and rejects interaction outside the area', async () => {
  let frame: FrameRequestCallback = () => {};
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const [x, z] = toWorld(...sites.find((site) => site.id === 'teaching')!.approach);
  let position: [number, number, number] = [x, 0.73, z];
  vi.mocked(createWorld).mockResolvedValue(
    createMockWorld({
      getSnapshot: () => ({ sceneId: 'shahe-campus', position, rotationY: 0 }),
    }),
  );
  const app = new GameApplication();
  const changed = vi.fn();
  const requested = vi.fn();
  app.onInteractionLocationChanged(changed);
  app.onInteractionRequested(requested);
  await app.initialize(document.createElement('div'));
  expect(app.getInteractionLocation()?.id).toBe('teaching');
  expect(app.requestInteraction()).toBe(true);
  expect(requested).toHaveBeenCalledTimes(1);
  position = [0, 0.73, 0];
  frame(100);
  expect(app.getInteractionLocation()).toBeNull();
  expect(app.requestInteraction()).toBe(false);
  expect(changed).toHaveBeenCalledTimes(2);
  app.dispose();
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
  finish(createMockWorld({ dispose }));
  await pending;
  expect(dispose).toHaveBeenCalledOnce();
});

test('focus loss pauses input without changing the active mode and requires explicit focused resume', () => {
  const app = new GameApplication();
  const listener = vi.fn();
  const unsubscribe = app.subscribeFocusPause(listener);
  expect(app.setMode('MINIGAME')).toBe(true);
  window.dispatchEvent(new Event('blur'));
  window.dispatchEvent(new Event('blur'));
  expect(app.isFocusPaused()).toBe(true);
  expect(app.getMode()).toBe('MINIGAME');
  expect(listener).toHaveBeenCalledTimes(1);
  vi.spyOn(document, 'hasFocus').mockReturnValue(false);
  expect(app.resumeAfterFocusLoss()).toBe(false);
  vi.mocked(document.hasFocus).mockReturnValue(true);
  expect(app.resumeAfterFocusLoss()).toBe(true);
  expect(app.isFocusPaused()).toBe(false);
  expect(app.getMode()).toBe('MINIGAME');
  expect(listener).toHaveBeenCalledTimes(2);
  unsubscribe();
  app.dispose();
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
  vi.mocked(createWorld).mockResolvedValue(createMockWorld({ setEnabled }));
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
  expect(advanceTime).toHaveBeenCalledTimes(2);
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  expect(app.resumeAfterFocusLoss()).toBe(true);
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

test('campus map blocks movement, interactions and clock without changing an existing pause', async () => {
  let frame: FrameRequestCallback = () => {};
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const [x, z] = toWorld(...sites.find((site) => site.id === 'teaching')!.approach);
  const setEnabled = vi.fn();
  const advanceTime = vi.fn();
  vi.mocked(createWorld).mockResolvedValue(
    createMockWorld({
      setEnabled,
      getSnapshot: () => ({ sceneId: 'shahe-campus', position: [x, 0.73, z], rotationY: 0 }),
    }),
  );
  const app = new GameApplication({ advanceTime });
  await app.initialize(document.createElement('div'));
  frame(100);
  frame(120);
  app.setMapOpen(true);
  expect(setEnabled).toHaveBeenLastCalledWith(false);
  expect(app.requestInteraction()).toBe(false);
  frame(5000);
  expect(advanceTime).toHaveBeenCalledTimes(1);
  app.setMapOpen(false);
  expect(setEnabled).toHaveBeenLastCalledWith(true);
  frame(9000);
  frame(9030);
  expect(advanceTime).toHaveBeenLastCalledWith(30);
  expect(app.requestInteraction()).toBe(true);
  app.setMode('PAUSED');
  app.setMapOpen(true);
  app.setMapOpen(false);
  expect(app.getMode()).toBe('PAUSED');
  expect(setEnabled).toHaveBeenLastCalledWith(false);
  app.dispose();
});

test('publishes nearby pet changes and pauses movement/clock during photo mode', async () => {
  let frame: FrameRequestCallback = () => {};
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  let nearby: ReturnType<MockWorld['getNearbyPet']> = {
    id: 'cat',
    distance: 1.5,
    position: [10, 0.02, 10],
  };
  const setEnabled = vi.fn();
  const enterPhotoMode = vi.fn(() => true);
  const exitPhotoMode = vi.fn();
  const advanceTime = vi.fn();
  vi.mocked(createWorld).mockResolvedValue(
    createMockWorld({
      setEnabled,
      enterPhotoMode,
      exitPhotoMode,
      getNearbyPet: () => nearby,
      getSnapshot: () => ({ sceneId: 'shahe-campus', position: [10, 0.73, 11], rotationY: 0 }),
    }),
  );
  const app = new GameApplication({ advanceTime });
  const onNearby = vi.fn();
  app.onNearbyPetChanged(onNearby);
  await app.initialize(document.createElement('div'));
  expect(app.getNearbyPet()?.id).toBe('cat');
  expect(onNearby).toHaveBeenCalledTimes(1);
  expect(app.enterPhotoMode('dog')).toBe(false);
  expect(app.enterPhotoMode('cat')).toBe(true);
  expect(enterPhotoMode).toHaveBeenCalledWith('cat');
  expect(app.getPhotoPetId()).toBe('cat');
  expect(setEnabled).toHaveBeenLastCalledWith(false);
  frame(100);
  frame(200);
  expect(advanceTime).not.toHaveBeenCalled();
  app.exitPhotoMode();
  expect(exitPhotoMode).toHaveBeenCalledOnce();
  expect(app.getPhotoPetId()).toBeNull();
  expect(setEnabled).toHaveBeenLastCalledWith(true);
  nearby = null;
  frame(300);
  expect(app.getNearbyPet()).toBeNull();
  expect(onNearby).toHaveBeenCalledTimes(2);
  app.dispose();
});
