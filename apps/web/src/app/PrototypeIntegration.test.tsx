import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { PrototypeIntegration } from './PrototypeIntegration';
import type { GameApplication } from './GameApplication';
import { sites, toWorld } from '../world/CampusLayout';
import { createGameplay } from '../gameplay/p0';
import { createLocalSaveRepository } from '../infrastructure/localSaveRepository';
import * as saveRepository from '../infrastructure/localSaveRepository';
import { findInteractionLocation, type InteractionLocation } from './InteractionAreas';

afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  await Dexie.delete('campus-tales-local');
});

test.each(['exit', 'reload', 'failed-reload', 'lost-receipt', 'lost-receipt-conflict'])(
  'checkpoint conflict: %s keeps save and session safe',
  async (action) => {
    let loseReceipt = false;
    let checkpointWrites = 0;
    const createRepository = saveRepository.createLocalSaveRepository;
    const repositorySpy = vi
      .spyOn(saveRepository, 'createLocalSaveRepository')
      .mockImplementation((...args) => {
        const repository = createRepository(...args);
        const save = repository.save;
        repository.save = async (request) => {
          const result = await save(request);
          if (loseReceipt && result.ok) {
            loseReceipt = false;
            checkpointWrites++;
            throw new Error('simulated lost receipt');
          }
          return result;
        };
        return repository;
      });
    let held = false;
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: async (
          _name: string,
          _options: unknown,
          callback: (lock: object | null) => Promise<void>,
        ) => {
          if (held) return callback(null);
          held = true;
          try {
            return await callback({});
          } finally {
            held = false;
          }
        },
      },
    });
    let mode = 'EXPLORING';
    let location: InteractionLocation | null = null;
    let requested: ((value: InteractionLocation) => void) | undefined;
    const listeners = new Set<() => void>();
    const world = { sceneId: 'shahe-campus', position: [1, 0.73, 1], rotationY: 0 };
    const application = {
      setGameplayClock: vi.fn(),
      getMode: () => mode,
      subscribeMode: () => () => {},
      isFocusPaused: () => false,
      subscribeFocusPause: () => () => {},
      getInteractionLocation: () => location,
      subscribeInteractionLocation: (fn: () => void) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      onInteractionRequested: (fn: (value: InteractionLocation) => void) => {
        requested = fn;
        return () => {
          requested = undefined;
        };
      },
      requestInteraction: () => {
        if (!location) return false;
        requested?.(location);
        return true;
      },
      setMode: (next: string) => {
        mode = next;
        return true;
      },
      getWorldSnapshot: () => world,
      restoreWorldSnapshot: vi.fn(() => true),
    } as unknown as GameApplication;
    render(<PrototypeIntegration application={application} />);
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(screen.getByText(/上次保存成功/)).toBeTruthy());
    const port = vi
      .mocked(application.setGameplayClock)
      .mock.calls.find((call) => call[0])![0] as Extract<
      ReturnType<typeof createGameplay>,
      { ok: true }
    >['data'];
    const initial = port.stateReader.getState();
    const selected = initial.courses.records.find((record) => record.selected)!;
    const session = initial.courses.timetable.sessions.find(
      (item) => item.sessionId === selected.sessionId,
    )!;
    const [x, z] = toWorld(...sites.find((site) => site.id === session.locationId)!.approach);
    world.position = [x, 0.73, z];
    act(() => {
      location = findInteractionLocation([x, 0.73, z]);
      listeners.forEach((listener) => listener());
      port.advanceTime(
        ((session.day - initial.clock.day) * 1440 +
          session.startMinute -
          initial.clock.minuteOfDay) *
          1000,
      );
    });
    fireEvent.keyDown(window, { key: 'e' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '接受挑战' }).hasAttribute('disabled')).toBe(false),
    );
    const other = createLocalSaveRepository();
    const loaded = await other.load('integration-playtest');
    if (!loaded.ok) throw new Error(loaded.error.code);
    expect(
      (
        loaded.data.data.game as unknown as ReturnType<typeof port.getSnapshot>
      ).courses.records.find((record) => record.sessionId === session.sessionId)?.attendance,
    ).toBe('attended');
    const external = action.startsWith('lost-receipt')
      ? loaded
      : await other.save({
          saveId: loaded.data.saveId,
          name: '另一个页面',
          data: loaded.data.data,
          expectedRevision: loaded.data.revision,
        });
    if (!external.ok) throw new Error(external.error.code);
    if (action.startsWith('lost-receipt')) loseReceipt = true;
    fireEvent.click(screen.getByRole('button', { name: '接受挑战' }));
    if (action.startsWith('lost-receipt')) {
      const retry = await screen.findByRole('button', { name: '核对后重试保存' });
      const before = port.getSnapshot();
      const id = before.courses.records.find((item) => item.sessionId === session.sessionId)
        ?.challenge?.challengeId;
      expect(id).toBeTruthy();
      const checkpoint = await other.load('integration-playtest');
      if (!checkpoint.ok) throw new Error(checkpoint.error.code);
      if (action === 'lost-receipt-conflict') {
        const newer = await other.save({
          saveId: checkpoint.data.saveId,
          name: '其他会话',
          data: checkpoint.data.data,
          expectedRevision: checkpoint.data.revision,
        });
        if (!newer.ok) throw new Error(newer.error.code);
        fireEvent.click(retry);
        await waitFor(() =>
          expect(screen.getAllByText(/存档冲突，请先读取/).length).toBeGreaterThan(0),
        );
        expect(screen.queryByText('课堂正式挑战')).toBeNull();
        expect(await other.load('integration-playtest')).toEqual(newer);
        other.close();
        repositorySpy.mockRestore();
        return;
      }
      fireEvent.click(retry);
      await screen.findByText('课堂正式挑战');
      expect(
        port.getSnapshot().courses.records.find((item) => item.sessionId === session.sessionId)
          ?.challenge?.challengeId,
      ).toBe(id);
      expect(await other.load('integration-playtest')).toEqual(checkpoint);
      expect(checkpointWrites).toBe(1);
      other.close();
      repositorySpy.mockRestore();
      return;
    }
    const leave = await screen.findByRole('button', { name: '放弃挑战并返回校园' });
    expect(await other.load('integration-playtest')).toEqual(external);
    if (action === 'exit') fireEvent.click(leave);
    else {
      if (action === 'failed-reload')
        vi.mocked(application.restoreWorldSnapshot).mockReturnValue(false);
      fireEvent.click(screen.getByRole('button', { name: '读取最新存档' }));
      fireEvent.click(screen.getByRole('button', { name: '确认读取并放弃当前进度' }));
    }
    if (action === 'failed-reload') {
      await waitFor(() =>
        expect(screen.getAllByText(/读取失败：位置无效/).length).toBeGreaterThan(0),
      );
      expect(held).toBe(true);
      expect(await other.load('integration-playtest')).toEqual(external);
      expect(
        port.stateReader
          .getState()
          .courses.records.find((item) => item.sessionId === session.sessionId)?.challengeStatus,
      ).toBe('in-progress');
      other.close();
      repositorySpy.mockRestore();
      return;
    }
    await waitFor(() => expect(held).toBe(false));
    expect(screen.queryByText('课堂挑战')).toBeNull();
    const final = await other.load('integration-playtest');
    if (action === 'exit') expect(final).toEqual(external);
    else expect(final).toMatchObject({ ok: true, data: { revision: external.data.revision + 1 } });
    expect(
      port.stateReader
        .getState()
        .courses.records.find((item) => item.sessionId === session.sessionId)?.challengeStatus,
    ).toBe(action === 'exit' ? 'interrupted' : 'skipped');
    other.close();
    repositorySpy.mockRestore();
  },
);

test('connects gameplay, practice mode and the local checkpoint', async () => {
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
  let mode = 'EXPLORING';
  let location: InteractionLocation | null = null;
  let requested: ((value: InteractionLocation) => void) | undefined;
  const locationListeners = new Set<() => void>();
  const world = { sceneId: 'shahe-campus', position: [1, 0.73, 1], rotationY: 0 };
  const application = {
    setGameplayClock: vi.fn(),
    getMode: () => mode,
    subscribeMode: () => () => {},
    isFocusPaused: () => false,
    subscribeFocusPause: () => () => {},
    getInteractionLocation: () => location,
    subscribeInteractionLocation: (listener: () => void) => {
      locationListeners.add(listener);
      return () => locationListeners.delete(listener);
    },
    onInteractionRequested: (listener: (value: InteractionLocation) => void) => {
      requested = listener;
      return () => {
        requested = undefined;
      };
    },
    requestInteraction: () => {
      if (!location) return false;
      requested?.(location);
      return true;
    },
    setMode: (next: string) => {
      mode = next;
      return true;
    },
    getWorldSnapshot: () => world,
    restoreWorldSnapshot: vi.fn(() => true),
  } as unknown as GameApplication;
  render(<PrototypeIntegration application={application} />);
  expect(screen.getByText(/高等数学（未签到）/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '保存' }));
  await waitFor(() => expect(screen.getByText(/上次保存成功/)).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: '练习 2048' }));
  expect(screen.getByText(/结果不计入课程奖励/)).toBeTruthy();
  expect(screen.getByRole('button', { name: '保存' }).hasAttribute('disabled')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '返回校园' }));
  fireEvent.click(screen.getByRole('button', { name: '读取' }));
  await waitFor(() => expect(screen.getByText(/已读取本地存档/)).toBeTruthy());
  expect(application.restoreWorldSnapshot).toHaveBeenCalled();

  const port = vi
    .mocked(application.setGameplayClock)
    .mock.calls.find((call) => call[0])![0] as Extract<
    ReturnType<typeof createGameplay>,
    { ok: true }
  >['data'];
  const initial = port.stateReader.getState();
  const selected = initial.courses.records.find((record) => record.selected)!;
  const session = initial.courses.timetable.sessions.find(
    (item) => item.sessionId === selected.sessionId,
  )!;
  const site = sites.find((item) => item.id === session.locationId)!;
  const [x, z] = toWorld(...site.approach);
  world.position = [x, 0.73, z];
  act(() => {
    location = findInteractionLocation([x, 0.73, z]);
    locationListeners.forEach((listener) => listener());
    port.advanceTime(
      ((session.day - initial.clock.day) * 1440 + session.startMinute - initial.clock.minuteOfDay) *
        1000,
    );
  });
  expect(screen.getByRole('button', { name: /课程签到/ })).toBeTruthy();
  fireEvent.keyDown(window, { key: 'e' });
  expect(screen.getByText(/是否接受课堂挑战/)).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: '接受挑战' }).hasAttribute('disabled')).toBe(false),
  );
  fireEvent.click(screen.getByRole('button', { name: '接受挑战' }));
  await waitFor(() => expect(screen.getByText('课堂正式挑战')).toBeTruthy());
  expect(
    port.stateReader.getState().courses.records.find((item) => item.sessionId === session.sessionId)
      ?.challengeStatus,
  ).toBe('in-progress');
  const failedWrite = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
    throw new DOMException('写入失败', 'QuotaExceededError');
  });
  fireEvent.click(screen.getByRole('button', { name: '返回校园' }));
  await screen.findByRole('button', { name: '核对后重试保存奖励' });
  const settledBeforeRetry = port.getSnapshot();
  failedWrite.mockRestore();
  fireEvent.click(screen.getByRole('button', { name: '核对后重试保存奖励' }));
  await waitFor(() => expect(screen.getByText(/已保存到本地/)).toBeTruthy());
  expect(port.getSnapshot()).toEqual(settledBeforeRetry);
  expect(
    port.stateReader.getState().courses.records.find((item) => item.sessionId === session.sessionId)
      ?.challengeStatus,
  ).toBe('settled');
  fireEvent.click(screen.getByRole('button', { name: '返回校园' }));
  fireEvent.click(screen.getByRole('button', { name: '读取' }));
  await waitFor(() => expect(screen.getByText(/已读取本地存档/)).toBeTruthy());
  expect(
    port.stateReader.getState().courses.records.find((item) => item.sessionId === session.sessionId)
      ?.challengeStatus,
  ).toBe('settled');
});
