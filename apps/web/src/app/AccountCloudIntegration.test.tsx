import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createGameplay } from '../gameplay/p0';
import {
  createLocalSaveRepository,
  type LocalSaveData,
} from '../infrastructure/localSaveRepository';
import { createSaveSyncService } from '../infrastructure/saveSyncService';
import type { GameApplication } from './GameApplication';
import { PrototypeIntegration } from './PrototypeIntegration';
import type { AccountServices, AuthClient, CloudSaveRepository } from './AccountCloudCoordinator';

const ALICE_ID = '11111111-1111-4111-8111-111111111111';
const VALID_PASSWORD = 'BuptValley!2026StrongPass';

function installNavigatorLocks() {
  const held = new Set<string>();
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: async (
        name: string,
        options: { ifAvailable?: boolean } | ((lock: object | null) => Promise<unknown>),
        maybeCallback?: (lock: object | null) => Promise<unknown>,
      ) => {
        const callback = typeof options === 'function' ? options : maybeCallback!;
        const ifAvailable = typeof options === 'function' ? false : !!options.ifAvailable;
        if (held.has(name)) {
          if (ifAvailable) return callback(null);
        }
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

function makeFakeApplication(): GameApplication {
  let mode = 'MENU';
  const world = {
    sceneId: 'shahe-campus',
    position: [1, 0.73, 1] as [number, number, number],
    rotationY: 0,
  };
  return {
    setGameplayClock: vi.fn(),
    getMode: () => mode,
    subscribeMode: () => () => {},
    isFocusPaused: () => false,
    subscribeFocusPause: () => () => {},
    getInteractionLocation: () => null,
    subscribeInteractionLocation: () => () => {},
    onInteractionRequested: () => () => {},
    requestInteraction: () => false,
    setMode: (next: string) => {
      mode = next;
      return true;
    },
    getWorldSaveData: () => ({
      sceneId: world.sceneId,
      position: [...world.position] as [number, number, number],
      rotationY: world.rotationY,
    }),
    restoreWorldSaveData: (data: typeof world) => {
      world.sceneId = data.sceneId;
      world.position = [...data.position];
      world.rotationY = data.rotationY;
    },
    onMenuRequested: () => () => {},
    onQuickSaveRequested: () => () => {},
    onQuickLoadRequested: () => () => {},
    subscribeNearbyPet: () => () => {},
    getNearbyPet: () => null,
    subscribePhotoPet: () => () => {},
    getPhotoPetId: () => null,
    syncFollowingPet: vi.fn(),
    exitPhotoMode: vi.fn(),
  } as unknown as GameApplication;
}

function makeValidSaveData(rotationY = 0): LocalSaveData {
  const game = createGameplay({ rules: { checkInWindowMinutes: 11 } });
  if (!game.ok) throw new Error('failed to create gameplay');
  const snapshot = game.data.stateReader.getState();
  return {
    schemaVersion: 1,
    contentVersion: 'integration-playtest-1',
    world: { sceneId: 'shahe-campus', position: [1, 0.73, 1], rotationY },
    game: snapshot as unknown as LocalSaveData['game'],
  };
}

interface CloudEntry {
  saveId: string;
  name: string;
  revision: number;
  updatedAt: string;
  createdAt: string;
  data: LocalSaveData;
}

function createFakeServices(dbSuffix: string, opts?: { initialAuthed?: boolean }) {
  const databaseBase = `campus-tales-test-${dbSuffix}`;
  const syncDbName = `campus-tales-sync-test-${dbSuffix}`;
  let authedUser: { userId: string; username: string } | null = opts?.initialAuthed
    ? { userId: ALICE_ID, username: 'alice_bupt' }
    : null;
  let csrfToken: string | undefined = opts?.initialAuthed ? 'csrf-token-1' : undefined;
  let forceSessionExpired = false;
  let failWriteAfterCommit = false;

  const cloudStore = new Map<string, CloudEntry>();

  const auth: AuthClient = {
    getCsrfToken: () => csrfToken,
    async me() {
      if (forceSessionExpired) {
        return { ok: false, error: { code: 'SESSION_EXPIRED', message: 'expired' } };
      }
      if (!authedUser) {
        return { ok: false, error: { code: 'NETWORK_ERROR', message: 'offline' } };
      }
      return { ok: true, data: authedUser };
    },
    async refreshCsrf() {
      if (!authedUser) {
        return { ok: false, error: { code: 'UNAUTHORIZED', message: 'unauth' } };
      }
      csrfToken = 'csrf-token-refreshed';
      return { ok: true, data: { csrfToken } };
    },
    async login(username: string, password: string) {
      if (password !== VALID_PASSWORD) {
        return { ok: false, error: { code: 'INVALID_CREDENTIALS', message: 'bad creds' } };
      }
      forceSessionExpired = false;
      authedUser = { userId: ALICE_ID, username };
      csrfToken = 'csrf-token-login';
      return { ok: true, data: { user: authedUser, csrfToken } };
    },
    async register(username: string) {
      return { ok: true, data: { userId: ALICE_ID, username } };
    },
    async logout() {
      authedUser = null;
      csrfToken = undefined;
      return { ok: true, data: undefined };
    },
  };

  const cloud: CloudSaveRepository = {
    async list() {
      if (forceSessionExpired) {
        return { ok: false, error: { code: 'SESSION_EXPIRED', message: 'expired' } };
      }
      if (!authedUser) {
        return { ok: false, error: { code: 'UNAUTHORIZED', message: 'unauth' } };
      }
      return {
        ok: true,
        data: Array.from(cloudStore.values()).map((entry) => ({
          saveId: entry.saveId,
          name: entry.name,
          revision: entry.revision,
          schemaVersion: entry.data.schemaVersion,
          contentVersion: entry.data.contentVersion,
          updatedAt: entry.updatedAt,
          summary: {
            semesterNumber: entry.data.game.semester.semesterNumber,
            day: entry.data.game.clock.day,
            minuteOfDay: entry.data.game.clock.minuteOfDay,
          },
        })),
      };
    },
    async load(saveId: string) {
      if (forceSessionExpired) {
        return { ok: false, error: { code: 'SESSION_EXPIRED', message: 'expired' } };
      }
      const entry = cloudStore.get(saveId);
      if (!entry) return { ok: false, error: { code: 'SAVE_NOT_FOUND', message: 'not found' } };
      return { ok: true, data: structuredClone(entry) };
    },
    async write(saveId, name, data, expectedRevision) {
      if (forceSessionExpired) {
        return { ok: false, error: { code: 'SESSION_EXPIRED', message: 'expired' } };
      }
      const existing = cloudStore.get(saveId);
      if (expectedRevision === null) {
        if (existing) {
          return { ok: false, error: { code: 'SAVE_ID_CONFLICT', message: 'exists' } };
        }
      } else {
        if (!existing) {
          return { ok: false, error: { code: 'SAVE_NOT_FOUND', message: 'missing' } };
        }
        if (existing.revision !== expectedRevision) {
          return { ok: false, error: { code: 'SAVE_CONFLICT', message: 'conflict' } };
        }
      }
      const now = new Date().toISOString();
      const next: CloudEntry = {
        saveId,
        name,
        revision: (existing?.revision ?? 0) + 1,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        data: structuredClone(data),
      };
      cloudStore.set(saveId, next);
      if (failWriteAfterCommit) {
        failWriteAfterCommit = false;
        return { ok: false, error: { code: 'NETWORK_ERROR', message: 'lost receipt' } };
      }
      return { ok: true, data: structuredClone(next) };
    },
    async delete(saveId, expectedRevision) {
      const existing = cloudStore.get(saveId);
      if (!existing || existing.revision !== expectedRevision) {
        return { ok: false, error: { code: 'SAVE_CONFLICT', message: 'conflict' } };
      }
      cloudStore.delete(saveId);
      return { ok: true, data: undefined };
    },
  };

  const services: AccountServices = {
    auth,
    cloud,
    databaseBase,
    createSyncService: (currentAuth) => createSaveSyncService(cloud, currentAuth, syncDbName),
  };

  return {
    services,
    databaseBase,
    syncDbName,
    cloudStore,
    setForceSessionExpired: (v: boolean) => {
      forceSessionExpired = v;
    },
    setFailWriteAfterCommit: (v: boolean) => {
      failWriteAfterCommit = v;
    },
  };
}

const dbsToClean: string[] = [];

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  while (dbsToClean.length) {
    const name = dbsToClean.pop()!;
    await Dexie.delete(name);
  }
});

test('offline guest mode works without backend and isolates saves from logged-in account with explicit copy', async () => {
  installNavigatorLocks();
  const ctx = createFakeServices('guest-iso');
  dbsToClean.push(ctx.databaseBase, `${ctx.databaseBase}:account:${ALICE_ID}`, ctx.syncDbName);

  // Seed a guest save
  const guestRepo = createLocalSaveRepository(ctx.databaseBase);
  const seeded = await guestRepo.save({
    saveId: 'guest-slot-1',
    name: '游客沙河存档',
    data: makeValidSaveData(0.25),
    expectedRevision: null,
  });
  guestRepo.close();
  expect(seeded.ok).toBe(true);

  render(
    <PrototypeIntegration application={makeFakeApplication()} accountServices={ctx.services} />,
  );

  // Starts in guest mode even though backend me() returned NETWORK_ERROR
  await waitFor(() => {
    expect(screen.getByText('游客模式（本地存档）')).toBeTruthy();
    expect(screen.getByRole('button', { name: /继续游戏/ })).toBeTruthy();
  });

  // Open account modal and log in
  fireEvent.click(screen.getByRole('button', { name: '账号与云存档' }));
  fireEvent.change(screen.getByLabelText('用户名'), { target: { value: 'alice_bupt' } });
  fireEvent.change(screen.getByLabelText('密码'), { target: { value: VALID_PASSWORD } });
  fireEvent.click(screen.getByRole('button', { name: '登录' }));

  // Signed in: account has no saves yet (guest save was NOT auto-migrated), but guest import card appears
  await waitFor(() => {
    expect(screen.getByText('当前账号没有存档。')).toBeTruthy();
    expect(screen.getByText('导入游客本地存档')).toBeTruthy();
    expect(screen.getByText('游客沙河存档')).toBeTruthy();
  });

  // Explicitly copy guest save into current account
  fireEvent.click(screen.getByRole('button', { name: '复制到当前账号' }));

  await waitFor(() => {
    expect(screen.getByText(/已复制「游客沙河存档」到当前账号/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '上传' })).toBeTruthy();
  });

  // Upload copied save to cloud
  fireEvent.click(screen.getByRole('button', { name: '上传' }));
  await waitFor(() => {
    expect(screen.getByText('已同步')).toBeTruthy();
  });
  expect(ctx.cloudStore.size).toBe(1);

  // Verify original guest save is still intact in guest DB
  const checkGuest = createLocalSaveRepository(ctx.databaseBase);
  const guestList = await checkGuest.list();
  checkGuest.close();
  expect(
    guestList.ok && guestList.data.length === 1 && guestList.data[0]?.saveId === 'guest-slot-1',
  ).toBe(true);
});

test('handles pending upload verification and cloud download into account local DB', async () => {
  installNavigatorLocks();
  const ctx = createFakeServices('pending-dl', { initialAuthed: true });
  dbsToClean.push(ctx.databaseBase, `${ctx.databaseBase}:account:${ALICE_ID}`, ctx.syncDbName);

  // Pre-seed one local account save and one cloud-only save
  const accountRepo = createLocalSaveRepository(`${ctx.databaseBase}:account:${ALICE_ID}`);
  await accountRepo.save({
    saveId: 'acc-local-1',
    name: '本地账号存档',
    data: makeValidSaveData(0.5),
    expectedRevision: null,
  });
  accountRepo.close();

  ctx.cloudStore.set('cloud-only-1', {
    saveId: 'cloud-only-1',
    name: '云端远端存档',
    revision: 2,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    data: makeValidSaveData(1.25),
  });

  render(
    <PrototypeIntegration application={makeFakeApplication()} accountServices={ctx.services} />,
  );

  await waitFor(() => {
    expect(screen.getByText('已登录：alice_bupt')).toBeTruthy();
  });

  fireEvent.click(screen.getByRole('button', { name: '账号与云存档' }));

  await waitFor(() => {
    expect(screen.getByText('本地账号存档')).toBeTruthy();
    expect(screen.getByText('云端远端存档')).toBeTruthy();
  });

  // Simulate network drop right after cloud commit -> enters pending state -> verify succeeds
  ctx.setFailWriteAfterCommit(true);
  fireEvent.click(screen.getByRole('button', { name: '上传' }));

  await waitFor(() => {
    expect(screen.getByRole('button', { name: '核实同步结果' })).toBeTruthy();
  });

  fireEvent.click(screen.getByRole('button', { name: '核实同步结果' }));
  await waitFor(() => {
    expect(screen.getByText('已同步')).toBeTruthy();
  });

  // Download cloud-only save (requires confirmation dialog in CloudPanel)
  const cloudOnlyRow = screen.getByRole('heading', { name: '云端远端存档' }).closest('article')!;
  fireEvent.click(within(cloudOnlyRow).getByRole('button', { name: '下载' }));
  fireEvent.click(screen.getByRole('button', { name: '确认操作' }));

  await waitFor(async () => {
    const verifyRepo = createLocalSaveRepository(`${ctx.databaseBase}:account:${ALICE_ID}`);
    const loaded = await verifyRepo.load('cloud-only-1');
    verifyRepo.close();
    expect(loaded.ok).toBe(true);
    if (loaded.ok) expect(loaded.data.name).toBe('云端远端存档');
  });
});

test('resolves cloud conflicts with use-cloud and overwrite-cloud and handles SESSION_EXPIRED', async () => {
  installNavigatorLocks();
  const ctx = createFakeServices('conflict-exp', { initialAuthed: true });
  dbsToClean.push(ctx.databaseBase, `${ctx.databaseBase}:account:${ALICE_ID}`, ctx.syncDbName);

  // Seed two saves that already exist on cloud at revision 2 (no local baseRevision -> SAVE_ID_CONFLICT on upload)
  const accountRepo = createLocalSaveRepository(`${ctx.databaseBase}:account:${ALICE_ID}`);
  await accountRepo.save({
    saveId: 'conflict-use-cloud',
    name: '本地版本A',
    data: makeValidSaveData(0.1),
    expectedRevision: null,
  });
  await accountRepo.save({
    saveId: 'conflict-overwrite',
    name: '本地版本B',
    data: makeValidSaveData(0.2),
    expectedRevision: null,
  });
  accountRepo.close();

  const now = new Date().toISOString();
  ctx.cloudStore.set('conflict-use-cloud', {
    saveId: 'conflict-use-cloud',
    name: '云端最新A',
    revision: 2,
    createdAt: now,
    updatedAt: now,
    data: makeValidSaveData(1.1),
  });
  ctx.cloudStore.set('conflict-overwrite', {
    saveId: 'conflict-overwrite',
    name: '云端旧版B',
    revision: 2,
    createdAt: now,
    updatedAt: now,
    data: makeValidSaveData(1.2),
  });

  render(
    <PrototypeIntegration application={makeFakeApplication()} accountServices={ctx.services} />,
  );

  await waitFor(() => {
    expect(screen.getByText('已登录：alice_bupt')).toBeTruthy();
  });

  fireEvent.click(screen.getByRole('button', { name: '账号与云存档' }));

  await waitFor(() => {
    expect(screen.getByRole('heading', { name: '本地版本A' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '本地版本B' })).toBeTruthy();
  });

  // Trigger conflict on row A and resolve with use-cloud
  const rowA = screen.getByRole('heading', { name: '本地版本A' }).closest('article')!;
  fireEvent.click(within(rowA).getByRole('button', { name: '同步到云端' }));
  fireEvent.click(screen.getByRole('button', { name: '确认操作' }));

  await waitFor(() => {
    expect(screen.getByRole('button', { name: '使用云端版本' })).toBeTruthy();
  });

  fireEvent.click(screen.getByRole('button', { name: '使用云端版本' }));
  fireEvent.click(screen.getByRole('button', { name: '确认操作' }));

  await waitFor(() => {
    expect(screen.getByRole('heading', { name: '云端最新A' })).toBeTruthy();
  });

  // Trigger conflict on row B and resolve with overwrite-cloud
  const rowB = screen.getByRole('heading', { name: '本地版本B' }).closest('article')!;
  fireEvent.click(within(rowB).getByRole('button', { name: '同步到云端' }));
  fireEvent.click(screen.getByRole('button', { name: '确认操作' }));

  await waitFor(() => {
    expect(screen.getByRole('button', { name: '用本地版本更新云端' })).toBeTruthy();
  });

  fireEvent.click(screen.getByRole('button', { name: '用本地版本更新云端' }));
  fireEvent.click(screen.getByRole('button', { name: '确认操作' }));

  await waitFor(() => {
    expect(ctx.cloudStore.get('conflict-overwrite')?.revision).toBe(3);
    expect(ctx.cloudStore.get('conflict-overwrite')?.name).toBe('本地版本B');
    expect(screen.getByRole('button', { name: '刷新云端' })).toBeTruthy();
  });

  // Simulate SESSION_EXPIRED on refresh -> transitions session to expired
  ctx.setForceSessionExpired(true);
  fireEvent.click(screen.getByRole('button', { name: '刷新云端' }));

  await waitFor(() => {
    expect(screen.getByText(/会话已过期/)).toBeTruthy();
  });
});
