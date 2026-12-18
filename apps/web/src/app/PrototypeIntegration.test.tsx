import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { PrototypeIntegration } from './PrototypeIntegration';
import type { GameApplication } from './GameApplication';
import { sites, toWorld } from '../world/CampusLayout';
import { createGameplay } from '../gameplay/p0';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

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
  const world = { sceneId: 'shahe-campus', position: [1, 0.73, 1], rotationY: 0 };
  const application = {
    setGameplayClock: vi.fn(),
    getMode: () => mode,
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
    port.advanceTime(
      ((session.day - initial.clock.day) * 1440 + session.startMinute - initial.clock.minuteOfDay) *
        1000,
    );
  });
  fireEvent.click(screen.getByRole('button', { name: '课程签到' }));
  expect(screen.getByText(/是否接受课堂挑战/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '接受挑战' }));
  await waitFor(() => expect(screen.getByText('课堂正式挑战')).toBeTruthy());
  expect(
    port.stateReader.getState().courses.records.find((item) => item.sessionId === session.sessionId)
      ?.challengeStatus,
  ).toBe('in-progress');
  fireEvent.click(screen.getByRole('button', { name: '返回校园' }));
  await waitFor(() => expect(screen.getByText(/已保存到本地/)).toBeTruthy());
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
