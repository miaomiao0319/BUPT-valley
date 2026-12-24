import 'fake-indexeddb/auto';
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GameApplication } from './GameApplication';
import { PrototypeIntegration } from './PrototypeIntegration';
import { buildPetView, PetInteractionPanel, type PetPanelProps } from './PetBridge';
import { createWorld } from '../world/WorldRuntime';
import { sites, toWorld } from '../world/CampusLayout';
import type { NearbyPet } from '../world/PetSystem';
import type { PetId } from '../world/PetVisual';

vi.mock('../world/WorldRuntime', () => ({ createWorld: vi.fn() }));

async function resetStorage() {
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('bupt-campus-tales');
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await resetStorage();
});

function setupWorldMock(initialPos: [number, number, number], initialNearby: NearbyPet | null) {
  let frame: FrameRequestCallback = () => {};
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('navigator', {
    locks: {
      request: async (_name: string, _opts: unknown, cb: (lock: object) => Promise<void>) =>
        await cb({}),
    },
  });

  let pos: [number, number, number] = initialPos;
  let nearby: NearbyPet | null = initialNearby;
  const setFollowingPet = vi.fn();
  const playPetReaction = vi.fn();
  const enterPhotoMode = vi.fn(() => true);
  const exitPhotoMode = vi.fn();

  vi.mocked(createWorld).mockResolvedValue({
    dispose: vi.fn(),
    setEnabled: vi.fn(),
    setFirstPerson: vi.fn(),
    visit: vi.fn(),
    showOverview: vi.fn(),
    setPlayerOutfit: vi.fn(),
    setPlayerBaseModel: vi.fn(),
    setTimeOfDay: vi.fn(),
    getSnapshot: () => ({ sceneId: 'shahe-campus', position: pos, rotationY: 0 }),
    restoreSnapshot: (snapshot) => {
      pos = [...snapshot.position] as [number, number, number];
      return true;
    },
    getNearbyPet: () => nearby,
    getPetStates: vi.fn(),
    getAllPetStates: vi.fn(),
    getPetVariants: vi.fn(() => ({ cat: 'cat-ginger' as const, dog: 'dog-shiba' as const })),
    getAllPetVariants: vi.fn(() => ({
      cat: 'cat-ginger' as const,
      'cat-2': 'cat-calico' as const,
      dog: 'dog-shiba' as const,
      'dog-2': 'dog-corgi' as const,
    })),
    setFollowingPet,
    playPetReaction,
    enterPhotoMode,
    exitPhotoMode,
    enterDormRoom: vi.fn(() => false),
    setDormPhase: vi.fn(),
    exitDormRoom: vi.fn(),
    getCameraYaw: vi.fn(() => 0),
    enterCanteen: vi.fn(() => false),
    exitCanteen: vi.fn(),
  });

  return {
    setPos: (next: [number, number, number]) => {
      pos = next;
    },
    setNearby: (next: NearbyPet | null) => {
      nearby = next;
    },
    tick: (t: number) => frame(t),
    setFollowingPet,
    playPetReaction,
    enterPhotoMode,
    exitPhotoMode,
  };
}

test('buys food at cafeteria, feeds/strokes near cat, and syncs follow across sleep and reload', async () => {
  const [flavorX, flavorZ] = toWorld(...sites.find((s) => s.id === 'flavor')!.approach);
  const [dormX, dormZ] = toWorld(...sites.find((s) => s.id === 'north-dorm-a')!.approach);
  const harness = setupWorldMock([flavorX, 0.73, flavorZ], null);

  const app = new GameApplication();
  await app.initialize(document.createElement('div'));
  render(<PrototypeIntegration application={app} debug />);

  const clickEnabled = async (name: string | RegExp) => {
    let button!: HTMLElement;
    await waitFor(() => {
      button = screen.getByRole('button', { name });
      expect((button as HTMLButtonElement).disabled).toBe(false);
    });
    fireEvent.click(button);
  };

  // Buy cat food at cafeteria.
  await clickEnabled(/买猫粮/);
  await waitFor(() => expect(screen.getByText(/已购买猫粮/)).toBeTruthy());

  // Walk near cat and feed it.
  harness.setNearby({ id: 'cat', distance: 1.5, position: [flavorX, 0.02, flavorZ + 1.5] });
  act(() => harness.tick(100));

  await clickEnabled('投喂猫粮');
  await waitFor(() => expect(screen.getByText(/投喂校园小猫成功，好感 \+10/)).toBeTruthy());
  expect(harness.playPetReaction).toHaveBeenCalledWith('cat', 'eat');

  // Buy more food and advance days via sleep to reach >= 60 affinity, follow cat, then sleep to verify follow reset.
  for (let i = 0; i < 6; i++) {
    await clickEnabled(/买猫粮/);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: new RegExp(`买猫粮（${i + 1}/20）`) }),
      ).toBeTruthy(),
    );
  }
  await clickEnabled('投喂猫粮');
  await waitFor(() => expect(screen.getByText('好感 20/100')).toBeTruthy());

  // Move to dorm and sleep to Day 2.
  harness.setPos([dormX, 0.73, dormZ]);
  harness.setNearby(null);
  act(() => harness.tick(200));
  await clickEnabled(/回宿舍/);
  await clickEnabled(/晚安睡觉/);
  await clickEnabled('确认晚安睡觉');
  await waitFor(() => expect(screen.getByText(/第2天/)).toBeTruthy());

  // Day 2: feed twice (40) + stroke (+5 => 45).
  harness.setNearby({ id: 'cat', distance: 1.2, position: [dormX, 0.02, dormZ + 1.2] });
  act(() => harness.tick(300));
  await clickEnabled('投喂猫粮');
  await waitFor(() => expect(screen.getByText('好感 30/100')).toBeTruthy());
  await clickEnabled('投喂猫粮');
  await waitFor(() => expect(screen.getByText('好感 40/100')).toBeTruthy());
  await clickEnabled(/抚摸/);
  await waitFor(() => expect(screen.getByText('好感 45/100')).toBeTruthy());
  expect(harness.playPetReaction).toHaveBeenCalledWith('cat', 'stroke');

  // Sleep to Day 3 and feed twice (65) => follow unlocked!
  harness.setNearby(null);
  act(() => harness.tick(400));
  await clickEnabled(/回宿舍/);
  await clickEnabled(/晚安睡觉/);
  await clickEnabled('确认晚安睡觉');
  await waitFor(() => expect(screen.getByText(/第3天/)).toBeTruthy());

  harness.setNearby({ id: 'cat', distance: 1.2, position: [dormX, 0.02, dormZ + 1.2] });
  act(() => harness.tick(500));
  await clickEnabled('投喂猫粮');
  await waitFor(() => expect(screen.getByText('好感 55/100')).toBeTruthy());
  await clickEnabled('投喂猫粮');
  await waitFor(() => expect(screen.getByText('好感 65/100')).toBeTruthy());

  harness.setFollowingPet.mockClear();
  await clickEnabled('一起走');
  await waitFor(() => expect(screen.getByText(/校园小猫开始跟随你/)).toBeTruthy());
  expect(harness.setFollowingPet).toHaveBeenCalledWith('cat', undefined);

  // Reloading the saved slot restores the following pet with reposition=true.
  harness.setFollowingPet.mockClear();
  await clickEnabled('读取');
  await waitFor(() =>
    expect(harness.setFollowingPet).toHaveBeenCalledWith('cat', {
      reposition: true,
      resetHome: true,
    }),
  );

  // Sleeping across day clears following and resets pet to home.
  harness.setFollowingPet.mockClear();
  harness.setNearby(null);
  act(() => harness.tick(600));
  await clickEnabled(/回宿舍/);
  await clickEnabled(/晚安睡觉/);
  await clickEnabled('确认晚安睡觉');
  await waitFor(() => expect(screen.getByText(/第4天/)).toBeTruthy());
  expect(harness.setFollowingPet).toHaveBeenLastCalledWith(null, {
    reposition: false,
    resetHome: true,
  });

  app.dispose();
});

test('supports injecting a custom D PetPanel and handles photo mode entry/exit', async () => {
  const [flavorX, flavorZ] = toWorld(...sites.find((s) => s.id === 'flavor')!.approach);
  const harness = setupWorldMock([flavorX, 0.73, flavorZ], {
    id: 'dog',
    distance: 1.4,
    position: [flavorX, 0.02, flavorZ + 1.4],
  });

  const CustomDPanel = ({ view, onAction, onExitPhoto }: PetPanelProps) => (
    <div data-testid="d-pet-panel">
      <span>nearby:{view.nearbyPetId ?? 'none'}</span>
      <span>dog-food:{view.pets.dog.food}</span>
      <span>photo:{view.photoPetId ?? 'off'}</span>
      <button onClick={() => onAction('buy', 'dog' as PetId)}>d-buy-dog</button>
      <button onClick={onExitPhoto}>d-exit-photo</button>
    </div>
  );

  const app = new GameApplication();
  await app.initialize(document.createElement('div'));
  render(<PrototypeIntegration application={app} debug PetPanel={CustomDPanel} />);

  expect(screen.getByTestId('d-pet-panel')).toBeTruthy();
  expect(screen.getByText('nearby:dog')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'd-buy-dog' }));
  await waitFor(() => expect(screen.getByText('dog-food:1')).toBeTruthy());

  // Enter photo mode directly through application and exit via injected D callback.
  act(() => {
    expect(app.enterPhotoMode('dog')).toBe(true);
  });
  expect(harness.enterPhotoMode).toHaveBeenCalledWith('dog');
  expect(screen.getByText('photo:dog')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'd-exit-photo' }));
  expect(harness.exitPhotoMode).toHaveBeenCalledOnce();
  expect(screen.getByText('photo:off')).toBeTruthy();

  app.dispose();
});

test('clicking locked pet actions shows temporary affinity threshold hint and auto-hides', () => {
  vi.useFakeTimers();
  try {
    const onAction = vi.fn();
    const pets = {
      catAffinity: 0,
      dogAffinity: 20,
      food: { cat: 0, dog: 1 },
      fed: { cat: 0, dog: 2 },
      stroked: { cat: false, dog: false },
      photoBadge: { cat: false, dog: false },
      following: null,
    };
    const view = buildPetView({
      pets,
      nearbyPetId: 'dog',
      canBuyFood: false,
      photoPetId: null,
      coins: 50,
      energy: 100,
      busy: false,
      feedback: '',
      bestFriendUnlocked: null,
    });

    render(<PetInteractionPanel view={view} onAction={onAction} onExitPhoto={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '抚摸' }));
    expect(screen.getByText('好感度不足：当前 20/100，达到 30 即可解锁「抚摸」')).toBeTruthy();
    expect(onAction).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '一起走' }));
    expect(screen.getByText('好感度不足：当前 20/100，达到 60 即可解锁「一起走」')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '合照' }));
    expect(screen.getByText('好感度不足：当前 20/100，达到 80 即可解锁「合照」')).toBeTruthy();
    expect(onAction).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByText(/即可解锁/)).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
