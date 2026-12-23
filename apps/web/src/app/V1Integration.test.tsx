import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PrototypeIntegration } from './PrototypeIntegration';
import type { GameApplication, GameMode } from './GameApplication';
import { GameModeManager } from './GameModeManager';
import { createOwnerSaveRepository, type AccountServices } from './AccountCloudCoordinator';
import {
  attendanceInfo,
  createGameplay,
  createP1Gameplay,
  createV1Gameplay,
  validateSnapshot,
} from '../gameplay/p0';
import { createSaveSyncService } from '../infrastructure/saveSyncService';
import type { InteractionLocation } from './InteractionAreas';
import { CampusMapModal } from './CampusMapModal';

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

function createMockApplication(
  initialLocation: InteractionLocation | null = null,
  initialMode: GameMode = 'MENU',
) {
  const modeManager = new GameModeManager(initialMode);
  let gameplayClock: { advanceTime(ms: number): void } | null = null;
  let currentLocation: InteractionLocation | null = initialLocation;
  const locationListeners = new Set<() => void>();
  const interactionListeners = new Set<(target: InteractionLocation) => void>();
  const setPlayerOutfit = vi.fn();
  const setPlayerBaseModel = vi.fn();
  const setEventMarkers = vi.fn();
  const enterCanteen = vi.fn(() => true);
  const exitCanteen = vi.fn(() => true);
  const world = {
    sceneId: 'shahe-campus',
    position: [1, 0.73, 1] as [number, number, number],
    rotationY: 0,
  };
  const app = {
    setGameplayClock: vi.fn((clock: { advanceTime(ms: number): void } | null) => {
      gameplayClock = clock;
    }),
    getMode: () => modeManager.getState(),
    subscribeMode: (fn: () => void) => modeManager.subscribe(fn),
    isFocusPaused: () => false,
    subscribeFocusPause: () => () => {},
    getInteractionLocation: () => currentLocation,
    subscribeInteractionLocation: (fn: () => void) => {
      locationListeners.add(fn);
      return () => locationListeners.delete(fn);
    },
    onInteractionRequested: (fn: (target: InteractionLocation) => void) => {
      interactionListeners.add(fn);
      return () => interactionListeners.delete(fn);
    },
    requestInteraction: () => {
      if (!currentLocation) return false;
      const target = currentLocation;
      interactionListeners.forEach((fn) => fn(target));
      return true;
    },
    setMode: (next: GameMode) => modeManager.transition(next),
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
    onCanteenExitRequested: () => () => {},
    enterCanteen,
    exitCanteen,
    setEventMarkers,
    syncFollowingPet: vi.fn(),
    exitPhotoMode: vi.fn(),
    setPlayerOutfit,
    setPlayerBaseModel,
  } as unknown as GameApplication;
  return {
    app,
    modeManager,
    getClock: () => gameplayClock,
    setLocation: (next: InteractionLocation | null) => {
      currentLocation = next;
      locationListeners.forEach((fn) => fn());
    },
    setPlayerOutfit,
    setPlayerBaseModel,
    setEventMarkers,
    enterCanteen,
    exitCanteen,
  };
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
      expect((upgraded.data.data.game as { modelVersion?: number }).modelVersion).toBe(4);
      expect((upgraded.data.data.game as { legacyTerm?: boolean }).legacyTerm).toBe(true);
      expect(validateSnapshot(upgraded.data.data.game).ok).toBe(true);
    }
  });

  it('dines inside student canteen using B flavor locationId and auto-saves without WRONG_LOCATION', async () => {
    const dbBase = `v1-canteen-${crypto.randomUUID()}`;
    const studentCanteen: InteractionLocation = {
      id: 'student',
      name: '学生餐厅',
      businessLocationId: 'flavor',
      action: 'meal',
    };
    const { app, getClock } = createMockApplication(studentCanteen, 'EXPLORING');
    render(
      <PrototypeIntegration
        application={app}
        debug
        accountServices={createGuestServices(dbBase)}
      />,
    );

    // Advance clock slightly so hunger drops below 100 and meal succeeds
    getClock()?.advanceTime(30_000);

    fireEvent.click(await screen.findByRole('button', { name: '进入食堂' }));
    expect(screen.getByRole('dialog', { name: '学生餐厅室内' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '窗口用餐' }));
    expect(await screen.findByRole('dialog', { name: '用餐确认' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '确认用餐' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: '学生餐厅室内' }).textContent).toContain(
        '用餐成功',
      );
    });
    expect(screen.getByRole('dialog', { name: '学生餐厅室内' }).textContent).not.toContain(
      '请前往对应地点',
    );

    // Verify indoor dining triggered auto-save cleanly
    const verifyRepo = createOwnerSaveRepository(null, () => null, dbBase);
    await waitFor(async () => {
      const saved = await verifyRepo.load('integration-playtest');
      expect(saved.ok).toBe(true);
    });
    verifyRepo.close();
  });

  it('transitions MENU -> EXPLORING -> DIALOGUE cleanly on course-panel check-in challenge, closes course panel, and restores EXPLORING on decline', async () => {
    const dbBase = `v1-fsm-decline-${crypto.randomUUID()}`;
    const seeded = createP1Gameplay({ seed: 42 });
    if (!seeded.ok) throw new Error(seeded.error.code);
    const initSnap = seeded.data.getSnapshot();
    const selectedRecord = initSnap.courses.records.find((r) => r.selected);
    expect(selectedRecord).toBeTruthy();
    const targetSession = initSnap.courses.timetable.sessions.find(
      (s) => s.sessionId === selectedRecord!.sessionId,
    )!;
    const windowInfo = attendanceInfo(initSnap, targetSession.sessionId)!;

    let guard = 0;
    while (guard < 5000) {
      const s = seeded.data.getSnapshot();
      if (s.clock.day === targetSession.day && s.clock.minuteOfDay >= windowInfo.start) break;
      seeded.data.advanceTime(5_000);
      guard += 1;
    }
    const readySnap = seeded.data.getSnapshot();
    expect(attendanceInfo(readySnap, targetSession.sessionId)?.open).toBe(true);

    const seedRepo = createOwnerSaveRepository(null, () => null, dbBase);
    const saved = await seedRepo.save({
      saveId: 'fsm-decline-slot',
      name: '状态机回归档',
      expectedRevision: null,
      data: {
        schemaVersion: 1,
        contentVersion: 'integration-playtest-1',
        world: { sceneId: 'shahe-campus', position: [1, 0.73, 1], rotationY: 0 },
        game: readySnap as unknown as Record<string, unknown>,
      },
    });
    expect(saved.ok).toBe(true);
    seedRepo.close();

    const courseLocation: InteractionLocation = {
      id: targetSession.locationId,
      name: targetSession.locationId === 'activity' ? '学生活动中心' : '教学实验综合楼',
      businessLocationId: targetSession.locationId,
      action: 'checkIn',
    };
    const { app } = createMockApplication(courseLocation, 'MENU');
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
      expect(app.getMode()).toBe('EXPLORING');
    });

    fireEvent.click(screen.getByRole('button', { name: '课程' }));
    expect(app.getMode()).toBe('MENU');
    expect(screen.getByRole('complementary', { name: '课程面板' })).toBeTruthy();

    const checkInBtn = screen
      .getAllByRole('button')
      .find((btn) => !btn.hasAttribute('disabled') && btn.textContent?.includes('签到'));
    expect(checkInBtn).toBeTruthy();
    fireEvent.click(checkInBtn!);

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: '课堂挑战' })).toBeTruthy();
    });
    expect(app.getMode()).toBe('DIALOGUE');
    expect(screen.queryByRole('complementary', { name: '课程面板' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '放弃挑战' }));
    await waitFor(() => {
      expect(app.getMode()).toBe('EXPLORING');
    });
    expect(screen.queryByRole('dialog', { name: '课堂挑战' })).toBeNull();
    expect(screen.queryByRole('complementary', { name: '课程面板' })).toBeNull();
  });

  it('accepts formal challenge via initializeFormal from course panel check-in and enters MINIGAME cleanly', async () => {
    const dbBase = `v1-fsm-accept-${crypto.randomUUID()}`;
    const seeded = createP1Gameplay({ seed: 42 });
    if (!seeded.ok) throw new Error(seeded.error.code);
    const initSnap = seeded.data.getSnapshot();
    const selectedRecord = initSnap.courses.records.find((r) => r.selected)!;
    const targetSession = initSnap.courses.timetable.sessions.find(
      (s) => s.sessionId === selectedRecord.sessionId,
    )!;
    const windowInfo = attendanceInfo(initSnap, targetSession.sessionId)!;

    let guard = 0;
    while (guard < 5000) {
      const s = seeded.data.getSnapshot();
      if (s.clock.day === targetSession.day && s.clock.minuteOfDay >= windowInfo.start) break;
      seeded.data.advanceTime(5_000);
      guard += 1;
    }
    const readySnap = seeded.data.getSnapshot();

    const seedRepo = createOwnerSaveRepository(null, () => null, dbBase);
    await seedRepo.save({
      saveId: 'fsm-accept-slot',
      name: '正式挑战启动档',
      expectedRevision: null,
      data: {
        schemaVersion: 1,
        contentVersion: 'integration-playtest-1',
        world: { sceneId: 'shahe-campus', position: [1, 0.73, 1], rotationY: 0 },
        game: readySnap as unknown as Record<string, unknown>,
      },
    });
    seedRepo.close();

    const courseLocation: InteractionLocation = {
      id: targetSession.locationId,
      name: targetSession.locationId === 'activity' ? '学生活动中心' : '教学实验综合楼',
      businessLocationId: targetSession.locationId,
      action: 'checkIn',
    };
    const { app } = createMockApplication(courseLocation, 'MENU');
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
      expect(app.getMode()).toBe('EXPLORING');
    });

    fireEvent.click(screen.getByRole('button', { name: '课程' }));
    expect(app.getMode()).toBe('MENU');
    const checkInBtn = screen
      .getAllByRole('button')
      .find((btn) => !btn.hasAttribute('disabled') && btn.textContent?.includes('签到'));
    fireEvent.click(checkInBtn!);

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: '课堂挑战' })).toBeTruthy();
    });
    expect(app.getMode()).toBe('DIALOGUE');

    fireEvent.click(screen.getByRole('button', { name: '接受挑战' }));
    await waitFor(() => {
      expect(app.getMode()).toBe('MINIGAME');
    });
    expect(screen.getByText('课堂正式挑战')).toBeTruthy();
  });

  it('clears check-in success notice when moving from course building to dorm (V1-11)', async () => {
    const dbBase = `v1-notice-clear-${crypto.randomUUID()}`;
    const seeded = createP1Gameplay({ seed: 42 });
    if (!seeded.ok) throw new Error(seeded.error.code);
    const initSnap = seeded.data.getSnapshot();
    const ordinaryRecord = initSnap.courses.records.find((r) => !r.selected)!;
    const targetSession = initSnap.courses.timetable.sessions.find(
      (s) => s.sessionId === ordinaryRecord.sessionId,
    )!;
    const windowInfo = attendanceInfo(initSnap, targetSession.sessionId)!;

    let guard = 0;
    while (guard < 5000) {
      const s = seeded.data.getSnapshot();
      if (s.clock.day === targetSession.day && s.clock.minuteOfDay >= windowInfo.start) break;
      seeded.data.advanceTime(5_000);
      guard += 1;
    }
    const readySnap = seeded.data.getSnapshot();

    const seedRepo = createOwnerSaveRepository(null, () => null, dbBase);
    await seedRepo.save({
      saveId: 'notice-clear-slot',
      name: '提示清理档',
      expectedRevision: null,
      data: {
        schemaVersion: 1,
        contentVersion: 'integration-playtest-1',
        world: { sceneId: 'shahe-campus', position: [1, 0.73, 1], rotationY: 0 },
        game: readySnap as unknown as Record<string, unknown>,
      },
    });
    seedRepo.close();

    const courseLocation: InteractionLocation = {
      id: targetSession.locationId,
      name: targetSession.locationId === 'activity' ? '学生活动中心' : '教学实验综合楼',
      businessLocationId: targetSession.locationId,
      action: 'checkIn',
    };
    const dormLocation: InteractionLocation = {
      id: 'yannan-s4',
      name: '雁南园 S4',
      businessLocationId: 'dorm',
      action: 'rest',
    };
    const { app, setLocation } = createMockApplication(courseLocation, 'MENU');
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
      expect(app.getMode()).toBe('EXPLORING');
    });

    fireEvent.click(await screen.findByRole('button', { name: /课程签到/ }));
    await waitFor(() => {
      expect(screen.getByText(/签到成功，知识/)).toBeTruthy();
    });

    setLocation(dormLocation);
    await waitFor(() => {
      expect(screen.getByText('雁南园 S4')).toBeTruthy();
    });
    expect(screen.queryByText(/签到成功/)).toBeNull();
  });

  it('keeps clean save state right after load and clears dirty after manual save (V1-10)', async () => {
    const dbBase = `v1-save-dirty-${crypto.randomUUID()}`;
    const seeded = createP1Gameplay({ seed: 7 });
    if (!seeded.ok) throw new Error(seeded.error.code);
    const seedRepo = createOwnerSaveRepository(null, () => null, dbBase);
    await seedRepo.save({
      saveId: 'save-dirty-slot',
      name: '保存状态回归档',
      expectedRevision: null,
      data: {
        schemaVersion: 1,
        contentVersion: 'integration-playtest-1',
        world: { sceneId: 'shahe-campus', position: [1, 0.73, 1], rotationY: 0 },
        game: seeded.data.getSnapshot() as unknown as Record<string, unknown>,
      },
    });
    seedRepo.close();

    const { app, getClock } = createMockApplication(
      { id: 'yannan-s4', name: '雁南园 S4', businessLocationId: 'dorm', action: 'rest' },
      'MENU',
    );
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
      expect(app.getMode()).toBe('EXPLORING');
    });
    expect(screen.queryByText(/有未保存进度/)).toBeNull();

    // Sub-minute fractional tick should not falsely mark dirty
    getClock()?.advanceTime(200);
    await waitFor(() => {
      expect(screen.queryByText(/有未保存进度/)).toBeNull();
    });

    // Whole-minute progression marks dirty, then manual save clears dirty cleanly
    getClock()?.advanceTime(2_000);
    await waitFor(() => {
      expect(screen.getByText(/有未保存进度/)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    fireEvent.click(screen.getByRole('button', { name: '保存游戏' }));
    fireEvent.click(screen.getByRole('button', { name: '手动保存' }));
    await waitFor(() => {
      expect(screen.queryByText(/有未保存进度/)).toBeNull();
    });
  });

  it('runs v4 two-step attendance without +30 copy, supports minimize/reopen, and leaves classroom without spending energy', async () => {
    const dbBase = `v1-twostep-${crypto.randomUUID()}`;
    const seeded = createV1Gameplay({ seed: 7 });
    if (!seeded.ok) throw new Error(seeded.error.code);
    const firstSession = seeded.data.getSnapshot().courses.timetable.sessions[0]!;
    const info = attendanceInfo(seeded.data.getSnapshot(), firstSession.sessionId)!;
    seeded.data.advanceTime((info.start - seeded.data.getSnapshot().clock.minuteOfDay) * 1000);

    const seedRepo = createOwnerSaveRepository(null, () => null, dbBase);
    const seededSave = await seedRepo.save({
      saveId: 'v4-twostep-slot',
      name: '两步签到测试档',
      expectedRevision: null,
      data: {
        schemaVersion: 1,
        contentVersion: 'integration-playtest-1',
        world: { sceneId: 'shahe-campus', position: [0, 0.73, 0], rotationY: 0 },
        game: seeded.data.getSnapshot() as unknown as Record<string, unknown>,
      },
    });
    expect(seededSave.ok).toBe(true);
    seedRepo.close();

    const { app } = createMockApplication(
      {
        id: 'teaching-main',
        name: '教学实验综合楼',
        businessLocationId: firstSession.locationId,
        action: 'checkIn',
      },
      'MENU',
    );
    render(
      <PrototypeIntegration application={app} accountServices={createGuestServices(dbBase)} />,
    );

    await waitFor(() => {
      expect((screen.getByRole('button', { name: '继续游戏' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });
    fireEvent.click(screen.getByRole('button', { name: '继续游戏' }));
    await waitFor(() => expect(app.getMode()).toBe('EXPLORING'));

    fireEvent.click(await screen.findByRole('button', { name: /课程签到/ }));
    expect(await screen.findByRole('dialog', { name: '课堂选择' })).toBeTruthy();
    expect(screen.queryByText(/知识 \+30/)).toBeNull();
    expect(app.getMode()).toBe('DIALOGUE');

    // Minimize choice keeps exploration blocked and allows reopening without auto-settling
    fireEvent.click(screen.getByRole('button', { name: '稍后决定' }));
    expect(await screen.findByRole('button', { name: '返回课堂选择' })).toBeTruthy();
    expect(app.getMode()).toBe('DIALOGUE');

    fireEvent.click(screen.getByRole('button', { name: '返回课堂选择' }));
    const leaveBtn = await screen.findByRole('button', { name: '离开教室' });
    await waitFor(() => expect(leaveBtn.hasAttribute('disabled')).toBe(false));
    fireEvent.click(leaveBtn);
    await waitFor(() => expect(app.getMode()).toBe('EXPLORING'));
  });

  it('opens rest confirmation modal pausing world, cancels without command, and confirms 120m rest with actualDelta', async () => {
    const dbBase = `v1-rest-confirm-${crypto.randomUUID()}`;
    const { app } = createMockApplication(
      { id: 'yannan-s4', name: '雁南园 S4', businessLocationId: 'north-dorm-a', action: 'rest' },
      'EXPLORING',
    );
    render(
      <PrototypeIntegration
        application={app}
        debug
        accountServices={createGuestServices(dbBase)}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: /休息/ }));
    expect(await screen.findByRole('dialog', { name: '休息确认' })).toBeTruthy();
    expect(app.getMode()).toBe('MENU');

    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(app.getMode()).toBe('EXPLORING'));

    fireEvent.click(screen.getByRole('button', { name: /休息/ }));
    expect(await screen.findByRole('dialog', { name: '休息确认' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /休息 120 分钟/ }));
    fireEvent.click(screen.getByRole('button', { name: '确认休息' }));
    await waitFor(() => expect(app.getMode()).toBe('EXPLORING'));
    expect(screen.getAllByText(/休息 120 分钟，体力 \+20/).length).toBeGreaterThan(0);
  });

  it('switches player base model in-game via menu and saves only when changed', async () => {
    const dbBase = `v1-avatar-switch-${crypto.randomUUID()}`;
    const { app, setPlayerBaseModel } = createMockApplication(null, 'EXPLORING');
    render(
      <PrototypeIntegration
        application={app}
        debug
        accountServices={createGuestServices(dbBase)}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '菜单' }));
    fireEvent.click(await screen.findByRole('button', { name: '更换形象' }));
    expect(await screen.findByRole('dialog', { name: '更换角色形象' })).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /苏晚/ }));
    fireEvent.click(screen.getByRole('button', { name: '确认更换形象' }));
    await waitFor(() => {
      expect(setPlayerBaseModel).toHaveBeenCalledWith('girl-suwan');
      expect(screen.getByRole('status').textContent).toContain('苏晚');
    });
    const verifyRepo = createOwnerSaveRepository(null, () => null, dbBase);
    await waitFor(async () => {
      const saved = await verifyRepo.load('integration-playtest');
      expect(saved.ok).toBe(true);
    });
    verifyRepo.close();

    // Selecting the same model again reports unchanged without error
    fireEvent.click(screen.getByRole('button', { name: '确认更换形象' }));
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('当前已是该角色形象');
    });
  });

  it('syncs non-spoiler eventMarkers to application and renders exclamation marker on CampusMapModal', async () => {
    const dbBase = `v1-events-map-${crypto.randomUUID()}`;
    const { app, getClock, setEventMarkers } = createMockApplication(null, 'EXPLORING');
    render(
      <PrototypeIntegration
        application={app}
        debug
        accountServices={createGuestServices(dbBase)}
      />,
    );

    // Advance from 08:00 past 14:30 (390 minutes) so both global and location events are active
    getClock()?.advanceTime(400 * 1000);
    await waitFor(() => {
      const calls = setEventMarkers.mock.calls;
      const latest = calls[calls.length - 1]?.[0] as
        { id: string; locationId: string; remainingMinutes: number; active: boolean }[] | undefined;
      expect(latest && latest.length > 0).toBe(true);
    });

    const latestMarkers = setEventMarkers.mock.calls.at(-1)![0] as {
      id: string;
      locationId: string;
      day: number;
      startsAt: number;
      expiresAt: number;
      active: boolean;
      remainingMinutes: number;
    }[];
    render(
      <CampusMapModal
        position={[0, 0.73, 0]}
        cameraYaw={0}
        petStates={null}
        petVariants={{ cat: 'cat-ginger', dog: 'dog-shiba' }}
        eventMarkers={latestMarkers}
        onClose={() => {}}
      />,
    );
    expect(screen.getByLabelText(/校园事件标记/)).toBeTruthy();
  });

  it('allows re-triggering a random event via notice board and location button after clicking 稍后再看', async () => {
    const dbBase = `v1-event-retrigger-${crypto.randomUUID()}`;
    const { app, getClock, setLocation, setEventMarkers } = createMockApplication(
      null,
      'EXPLORING',
    );
    render(
      <PrototypeIntegration
        application={app}
        debug
        accountServices={createGuestServices(dbBase)}
      />,
    );

    // Advance past 14:30 so both global and location events are active
    getClock()?.advanceTime(400 * 1000);
    const popup = await screen.findByRole('dialog', { name: '校园随机事件' });
    expect(popup).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '稍后再看' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: '校园随机事件' })).toBeNull();
    });

    // Global event remains triggerable via 公告板
    fireEvent.click(screen.getByRole('button', { name: '公告板' }));
    expect(await screen.findByRole('dialog', { name: '校园公告板' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: '参与事件' }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));
    await waitFor(() => expect(app.getMode()).toBe('EXPLORING'));

    // Location event can also be re-opened directly from the location interaction bar
    const latestMarkers = setEventMarkers.mock.calls.at(-1)?.[0] as
      { id: string; locationId: string }[] | undefined;
    expect(latestMarkers && latestMarkers.length > 0).toBe(true);
    const locId = latestMarkers![0]!.locationId;
    setLocation({
      id: locId,
      name: '事件地点',
      businessLocationId: locId,
      action: locId === 'flavor' ? 'meal' : locId === 'north-dorm-a' ? 'rest' : 'checkIn',
    });
    fireEvent.click(await screen.findByRole('button', { name: '查看校园事件' }));
    expect(await screen.findByRole('dialog', { name: '校园随机事件' })).toBeTruthy();
  });
});
