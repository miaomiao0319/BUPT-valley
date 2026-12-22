import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PrototypeIntegration } from './PrototypeIntegration';
import type { GameApplication, GameMode } from './GameApplication';
import type { AccountServices } from './AccountCloudCoordinator';
import { createSaveSyncService } from '../infrastructure/saveSyncService';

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

function createMockApplication() {
  let mode: GameMode = 'MENU';
  const modeListeners = new Set<() => void>();
  const setPlayerOutfit = vi.fn();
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
    getInteractionLocation: () => null,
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
  } as unknown as GameApplication;
  return { app, setPlayerOutfit };
}

function createGuestServices(): AccountServices {
  const databaseBase = `v1-test-${crypto.randomUUID()}`;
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

describe('v1.0.0 integration (P0 setup + P1 gameplay + 4 minigames + SFX)', () => {
  beforeEach(() => {
    installWebLocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('validates timetable conflicts in custom setup and applies selected outfit to 3D player', async () => {
    const { app, setPlayerOutfit } = createMockApplication();
    render(<PrototypeIntegration application={app} accountServices={createGuestServices()} />);

    const setupBtn = await screen.findByRole('button', { name: '自定义建角与课表' });
    fireEvent.click(setupBtn);

    expect(screen.getByRole('dialog', { name: '创建角色与课表' })).toBeTruthy();

    // Default timetable has a Day 1 08:00-09:30 math class; adding the exact same slot triggers conflict
    const slotSelect = screen.getByLabelText('时段');
    fireEvent.change(slotSelect, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: '添加课程' }));

    expect(screen.getByRole('alert').textContent).toContain('课表校验未通过');
    expect(
      (screen.getByRole('button', { name: '以此配置开始新游戏' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    // Reset to valid default timetable, pick outfit, and start
    fireEvent.click(screen.getByRole('button', { name: '恢复预设课表' }));
    fireEvent.click(screen.getByRole('button', { name: '邮苑蓝卫衣' }));
    fireEvent.change(screen.getByLabelText('角色昵称'), { target: { value: '邮苑测试员' } });
    fireEvent.click(screen.getByRole('button', { name: '以此配置开始新游戏' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '公告板' })).toBeTruthy();
    });
    expect(setPlayerOutfit).toHaveBeenCalledWith('#4f78a8', '#223a54');
  });

  it('opens campus board, executes an event, launches snake minigame, and toggles sound in menu', async () => {
    const { app } = createMockApplication();
    render(
      <PrototypeIntegration application={app} debug accountServices={createGuestServices()} />,
    );
    app.setMode('EXPLORING');

    // Open notice board and participate in an event
    fireEvent.click(await screen.findByRole('button', { name: '公告板' }));
    expect(screen.getByRole('dialog', { name: '校园公告板' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '帮忙指路' }));
    fireEvent.click(screen.getByRole('button', { name: '确认操作' }));
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('迷路的新生');
    });
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));

    // Wait for background autoSave triggered by the event to finish before opening menu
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
});
