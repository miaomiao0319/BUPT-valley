import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PrototypeIntegration } from './PrototypeIntegration';
import type { GameApplication, GameMode } from './GameApplication';
import { createOwnerSaveRepository, type AccountServices } from './AccountCloudCoordinator';
import { createGameplay, validateSnapshot } from '../gameplay/p0';
import { createSaveSyncService } from '../infrastructure/saveSyncService';
import type { InteractionLocation } from './InteractionAreas';

function installWebLocks() {
  const held = new Set<string>();
  vi.stubGlobal('navigator', {
    ...navigator,
    locks: {
      request: async (
        name: string,
        options: { ifAvailable?: boolean } | ((lock: object | null) => Promise<unknown>),
        maybeCallback?: (lock: object | null) => Promise<unknown>,
      ) => {
        const callback = typeof options === 'function' ? options : maybeCallback!;
        const ifAvailable = typeof options === 'function' ? false : !!options.ifAvailable;
        if (held.has(name) && ifAvailable) return callback(null);
        held.add(name);
        try {
          return await callback({});
        } finally {
          held.delete(name);
        }
      },
    },
  });
}

function createMockApplication(initialLocation: InteractionLocation | null = null) {
  let mode: GameMode = 'MENU';
  const modeListeners = new Set<() => void>();
  const setPlayerOutfit = vi.fn();
  const setPlayerBaseModel = vi.fn();
  const world = {
    sceneId: 'shahe-campus',
    position: [1, 0.73, 1] as [number, number, number],
    rotationY: 0,
  };
  const app = {
    setGameplayClock: vi.fn(),
    getMode: () => mode,
    subscribeMode: (fn: () => void) => {
      modeListeners.add(fn);
      return () => modeListeners.delete(fn);
    },
    isFocusPaused: () => false,
    subscribeFocusPause: () => () => {},
    getInteractionLocation: () => initialLocation,
    subscribeInteractionLocation: () => () => {},
    onInteractionRequested: () => () => {},
    requestInteraction: () => false,
    setMode(next: GameMode) {
      mode = next;
      modeListeners.forEach((fn) => fn());
      return true;
    },
    getWorldSnapshot: () => ({
      sceneId: world.sceneId,
      position: [...world.position] as [number, number, number],
      rotationY: world.rotationY,
    }),
    restoreWorldSnapshot: (data: typeof world) => {
      world.sceneId = data.sceneId;
      world.position = [...data.position];
      world.rotationY = data.rotationY;
      return true;
    },
    onMenuRequested: () => () => {},
    onQuickSaveRequested: () => () => {},
    onQuickLoadRequested: () => () => {},
    subscribeNearbyPet: () => () => {},
    getNearbyPet: () => null,
    subscribePhotoPet: () => () => {},
    getPhotoPetId: () => null,
    onDormExitRequested: () => () => {},
    syncFollowingPet: vi.fn(),
    exitPhotoMode: vi.fn(),
    setPlayerOutfit,
    setPlayerBaseModel,
  } as unknown as GameApplication;
  return { app, setPlayerOutfit, setPlayerBaseModel };
}

function createGuestServices(databaseBase = `v1-test-${crypto.randomUUID()}`): AccountServices {
  const cloud: AccountServices['cloud'] = {
    list: async () => ({ ok: true as const, data: [] }),
    load: async () => ({
      ok: false as const,
      error: { code: 'SAVE_NOT_FOUND', message: 'nf' },
    }),
    write: async () => ({
      ok: false as const,
      error: { code: 'UNAUTHORIZED', message: 'unauth' },
    }),
    delete: async () => ({
      ok: false as const,
      error: { code: 'UNAUTHORIZED', message: 'unauth' },
    }),
  };
  return {
    databaseBase,
    auth: {
      me: async () => ({
        ok: false as const,
        error: { code: 'UNAUTHORIZED', message: 'guest' },
      }),
      login: async () => ({
        ok: false as const,
        error: { code: 'INVALID_CREDENTIALS', message: 'err' },
      }),
      register: async () => ({
        ok: false as const,
        error: { code: 'USERNAME_TAKEN', message: 'err' },
      }),
      logout: async () => ({ ok: true as const, data: undefined }),
      refreshCsrf: async () => ({
        ok: false as const,
        error: { code: 'UNAUTHORIZED', message: 'guest' },
      }),
      getCsrfToken: () => undefined,
    },
    cloud,
    createSyncService: (currentAuth) => createSaveSyncService(cloud, currentAuth),
  };
}

describe('v1.0.0 integration (B createP1Gameplay + 4 courses + board/outfits + v2->v3 migration)', () => {
  beforeEach(() => {
    installWebLocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('validates four-course timetable conflicts in custom setup, picks a male avatar, and starts with formal P1 default outfit', async () => {
    const { app, setPlayerOutfit, setPlayerBaseModel } = createMockApplication();
    render(<PrototypeIntegration application={app} accountServices={createGuestServices()} />);

    const setupBtn = await screen.findByRole('button', { name: '自定义建角与课表' });
    fireEvent.click(setupBtn);

    expect(screen.getByRole('dialog', { name: '创建角色与课表' })).toBeTruthy();
    expect(screen.getAllByText(/计算机基础/).length).toBeGreaterThan(0);

    // Switch to male avatars and pick 林墨 (boy-linmo)
    fireEvent.click(screen.getByRole('tab', { name: '男生形象（3）' }));
    fireEvent.click(screen.getByRole('radio', { name: /林墨/ }));

    // Default four-course timetable has a Day 1 08:00-09:30 math class; adding the exact same slot triggers conflict
    const slotSelect = screen.getByLabelText('时段');
    fireEvent.change(slotSelect, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: '添加课程' }));

    expect(screen.getByRole('alert').textContent).toContain('课表校验未通过');
    expect(
      (screen.getByRole('button', { name: '以此配置开始新游戏' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    // Reset to valid four-course timetable and start
    fireEvent.click(screen.getByRole('button', { name: '恢复预设课表' }));
    fireEvent.change(screen.getByLabelText('角色昵称'), { target: { value: '邮苑测试员' } });
    fireEvent.click(screen.getByRole('button', { name: '以此配置开始新游戏' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '公告板' })).toBeTruthy();
    });
    expect(setPlayerBaseModel).toHaveBeenCalledWith('boy-linmo');
    expect(setPlayerOutfit).toHaveBeenCalledWith('#f0e8d7', '#684752');
  });

  it('executes B campus activity on board, buys & equips hoodie at activity center, toggles sound, and launches snake', async () => {
    const activityLocation: InteractionLocation = {
      id: 'activity',
      name: '学生活动中心',
      businessLocationId: 'activity',
      action: 'checkIn',
    };
    const { app, setPlayerOutfit } = createMockApplication(activityLocation);
    render(
      <PrototypeIntegration application={app} debug accountServices={createGuestServices()} />,
    );
    app.setMode('EXPLORING');

    // Open notice board and participate in daily campus activity at activity center
    fireEvent.click(await screen.findByRole('button', { name: '公告板' }));
    expect(screen.getByRole('dialog', { name: '校园公告板' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '参加校园活动' }));
    fireEvent.click(screen.getByRole('button', { name: '确认操作' }));
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('校园活动');
    });
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));

    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: '练习 2048' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    // Open menu -> shop -> claim unlocked volunteer vest -> close -> wardrobe -> equip
    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    fireEvent.click(screen.getByRole('button', { name: '服装商店' }));
    fireEvent.click(screen.getByRole('button', { name: '购买志愿者马甲' }));
    fireEvent.click(screen.getByRole('button', { name: '确认操作' }));
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('已获取该服装');
    });
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));

    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: '练习 2048' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    fireEvent.click(screen.getByRole('button', { name: '我的衣柜' }));
    fireEvent.click(screen.getByRole('button', { name: '装备志愿者马甲' }));
    await waitFor(() => {
      expect(setPlayerOutfit).toHaveBeenCalledWith('#d47f92', '#5c2f3b');
    });
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));

    await waitFor(() => {
      expect(
        (screen.getByRole('button', { name: '练习 2048' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    // Open menu -> toggle sound -> open practice hub -> launch snake
    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    const soundBtn = screen.getByRole('button', { name: /音效：/ });
    const beforeLabel = soundBtn.textContent;
    fireEvent.click(soundBtn);
    expect(screen.getByRole('button', { name: /音效：/ }).textContent).not.toBe(beforeLabel);

    fireEvent.click(screen.getByRole('button', { name: '小游戏练习' }));
    expect(screen.getByRole('dialog', { name: '小游戏练习场' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '校园贪吃蛇' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '开始挑战' })).toBeTruthy();
    });
  });

  it('migrates legacy v2 save to v3 on load and persists valid v3 snapshot back to repository', async () => {
    const dbBase = `v1-migrate-${crypto.randomUUID()}`;
    const legacy = createGameplay({ seed: 101 });
    if (!legacy.ok) throw new Error(legacy.error.code);
    const legacySnap = legacy.data.getSnapshot();
    expect(legacySnap.modelVersion).toBe(2);

    const seedRepo = createOwnerSaveRepository(null, () => null, dbBase);
    const saved = await seedRepo.save({
      saveId: 'legacy-v2-slot',
      name: '旧版 v2 存档',
      expectedRevision: null,
      data: {
        schemaVersion: 1,
        contentVersion: 'integration-playtest-1',
        world: { sceneId: 'shahe-campus', position: [1, 0.73, 1], rotationY: 0 },
        game: legacySnap as unknown as Record<string, unknown>,
      },
    });
    expect(saved.ok).toBe(true);
    seedRepo.close();

    const { app } = createMockApplication();
    render(
      <PrototypeIntegration application={app} accountServices={createGuestServices(dbBase)} />,
    );

    await waitFor(() => {
      expect((screen.getByRole('button', { name: '继续游戏' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });
    fireEvent.click(screen.getByRole('button', { name: '继续游戏' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '公告板' })).toBeTruthy();
    });

    const verifyRepo = createOwnerSaveRepository(null, () => null, dbBase);
    const upgraded = await verifyRepo.load('legacy-v2-slot');
    verifyRepo.close();
    expect(upgraded.ok).toBe(true);
    if (upgraded.ok) {
      expect(upgraded.data.revision).toBe(2);
      expect((upgraded.data.data.game as { modelVersion?: number }).modelVersion).toBe(3);
      expect(validateSnapshot(upgraded.data.data.game).ok).toBe(true);
    }
  });
});
