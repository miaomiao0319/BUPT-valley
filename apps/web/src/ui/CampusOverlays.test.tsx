import { cleanup, fireEvent, render, screen, act } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  GameMenu,
  SavePanel,
  ChallengeInvite,
  ChallengeResultView,
  type SaveView,
} from './CampusOverlays';

afterEach(cleanup);
const save = {
  id: 'a',
  name: '测试存档',
  semester: '第一学期',
  day: 2,
  time: '10:00',
  updatedAt: '今天',
  revision: 3,
};
const base: SaveView = { status: 'idle', dirty: true, challengeActive: false, saves: [save] };
const props = () => ({
  onSave: vi.fn(),
  onLoad: vi.fn(),
  onDelete: vi.fn(),
  onReload: vi.fn(),
  onCancelConflict: vi.fn(),
  onClose: vi.fn(),
});

test('menu emits commands and blocks save during challenges', () => {
  const resume = vi.fn(),
    close = vi.fn(),
    onSave = vi.fn();
  const view = render(
    <GameMenu
      onResume={resume}
      onClose={close}
      onSave={onSave}
      onLoad={vi.fn()}
      challengeActive={true}
    />,
  );
  expect((screen.getByText('保存游戏') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByText('继续游戏'));
  expect(resume).toHaveBeenCalledOnce();
  view.rerender(
    <GameMenu
      onResume={resume}
      onClose={close}
      onSave={onSave}
      onLoad={vi.fn()}
      challengeActive={false}
    />,
  );
  fireEvent.click(screen.getByText('保存游戏'));
  expect(onSave).toHaveBeenCalledOnce();
});

test('save panel confirms operations, hides revision and offers only conflict recovery', async () => {
  const actions = props();
  const view = render(<SavePanel view={base} {...actions} />);
  expect(screen.getByText(/有未保存进度/)).toBeTruthy();
  expect(screen.getByText('存档 ID：a')).toBeTruthy();
  expect(screen.queryByText('3')).toBeNull();
  fireEvent.click(screen.getByText('删除'));
  expect(actions.onDelete).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByText('确认')));
  expect(actions.onDelete).toHaveBeenCalledWith(save);
  view.rerender(<SavePanel view={{ ...base, status: 'conflict' }} {...actions} />);
  expect(screen.getByText(/存档版本冲突/)).toBeTruthy();
  expect(screen.queryByText('手动保存')).toBeNull();
  await act(async () => fireEvent.click(screen.getByText('重新读取')));
  expect(actions.onReload).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByText('确认重新读取')));
  expect(actions.onReload).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText('取消'));
  expect(actions.onCancelConflict).toHaveBeenCalledOnce();
});

test('challenge locks save and duplicate asynchronous actions are blocked', async () => {
  let resolve!: () => void;
  const actions = props();
  actions.onSave.mockReturnValue(
    new Promise<void>((r) => {
      resolve = r;
    }),
  );
  const view = render(<SavePanel view={base} {...actions} />);
  fireEvent.click(screen.getByText('手动保存'));
  fireEvent.click(screen.getByText('手动保存'));
  expect(actions.onSave).toHaveBeenCalledOnce();
  await act(async () => resolve());
  view.rerender(<SavePanel view={{ ...base, challengeActive: true }} {...actions} />);
  expect((screen.getByText('手动保存') as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByText('读取') as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByText('删除') as HTMLButtonElement).disabled).toBe(true);
});

test('invitations display external targets and only accept once', () => {
  const accept = vi.fn(() => 'started' as const);
  const view = render(
    <ChallengeInvite
      invitation={{ courseName: '数学', game: { kind: '2048', targetTile: 512 } }}
      onAccept={accept}
      onDecline={vi.fn()}
    />,
  );
  expect(screen.getByText('合成一个512方块')).toBeTruthy();
  fireEvent.click(screen.getByText('接受挑战'));
  fireEvent.click(screen.getByText('接受挑战'));
  expect(accept).toHaveBeenCalledOnce();
  view.unmount();
  render(
    <ChallengeInvite
      invitation={{ courseName: '体育', game: { kind: 'runner', durationSeconds: 45 } }}
      onAccept={() => 'started'}
      onDecline={vi.fn()}
    />,
  );
  expect(screen.getByText('坚持45秒而不碰撞障碍物')).toBeTruthy();
});

test('result displays provided score and rewards while retrying save once', async () => {
  let resolve!: () => void;
  const retry = vi.fn(
    () =>
      new Promise<void>((r) => {
        resolve = r;
      }),
  );
  render(
    <ChallengeResultView
      score={64}
      outcome="success"
      rewards={[{ label: '课程知识', value: 20 }]}
      saveStatus="save-failed"
      onRetrySave={retry}
      onClose={vi.fn()}
    />,
  );
  expect(screen.getByText('小游戏表现 64')).toBeTruthy();
  expect(screen.getByText('课程知识 +20')).toBeTruthy();
  const button = screen.getByRole('button', { name: '重试保存' }) as HTMLButtonElement;
  fireEvent.click(button);
  expect(screen.getByRole('status').textContent).toBe('保存中');
  expect(button.disabled).toBe(true);
  fireEvent.click(button);
  expect(retry).toHaveBeenCalledOnce();
  expect(screen.getByText('课程知识 +20')).toBeTruthy();
  await act(async () => resolve());
  expect(screen.getByRole('status').textContent).toContain('保存失败');
  expect(button.disabled).toBe(false);
});

test('dialog isolates keyboard and restores previous focus on close', () => {
  const world = vi.fn();
  window.addEventListener('keydown', world);
  const button = document.createElement('button');
  document.body.appendChild(button);
  button.focus();
  const view = render(
    <GameMenu
      onResume={vi.fn()}
      onClose={vi.fn()}
      onSave={vi.fn()}
      onLoad={vi.fn()}
      challengeActive={false}
    />,
  );
  expect(document.activeElement?.getAttribute('role')).toBe('dialog');
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(screen.getByText('读取存档'));
  fireEvent.keyDown(screen.getByText('读取存档'), { key: 'Tab' });
  expect(document.activeElement).toBe(screen.getByText('关闭'));
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'w' });
  expect(world).not.toHaveBeenCalled();
  view.unmount();
  expect(document.activeElement).toBe(button);
  button.remove();
  window.removeEventListener('keydown', world);
});

test.each([
  ['saving', '保存中'],
  ['saved', '已保存'],
  ['save-failed', '保存失败'],
  ['loading', '读取中'],
  ['load-failed', '读取失败'],
] as const)('save status %s is displayed', (status, label) => {
  render(<SavePanel view={{ ...base, status }} {...props()} />);
  expect(screen.getByRole('status').textContent).toContain(label);
  if (status === 'saving' || status === 'loading') {
    expect((screen.getByText('手动保存') as HTMLButtonElement).disabled).toBe(true);
  }
});

test.each([
  { reason: 'revision changes', changed: { ...base, saves: [{ ...save, revision: 4 }] } },
  { reason: 'save disappears', changed: { ...base, saves: [] } },
  { reason: 'challenge begins', changed: { ...base, challengeActive: true } },
  { reason: 'conflict arises', changed: { ...base, status: 'conflict' as const } },
  { reason: 'save starts', changed: { ...base, status: 'saving' as const } },
])('confirmation is discarded when $reason', ({ changed }) => {
  const actions = props();
  const view = render(<SavePanel view={base} {...actions} />);
  fireEvent.click(screen.getByRole('button', { name: '删除' }));
  expect(screen.getByRole('group', { name: '确认操作' })).toBeTruthy();
  view.rerender(<SavePanel view={changed} {...actions} />);
  expect(screen.queryByRole('group', { name: '确认操作' })).toBeNull();
  view.rerender(<SavePanel view={base} {...actions} />);
  expect(screen.queryByRole('group', { name: '确认操作' })).toBeNull();
  expect(actions.onDelete).not.toHaveBeenCalled();
  expect(actions.onLoad).not.toHaveBeenCalled();
});

test('load confirmation uses a snapshot of the current revision', async () => {
  const actions = props();
  const view = render(<SavePanel view={base} {...actions} />);
  fireEvent.click(screen.getByRole('button', { name: '读取' }));
  expect(actions.onLoad).not.toHaveBeenCalled();
  const current = { ...save, revision: 4 };
  view.rerender(<SavePanel view={{ ...base, saves: [current] }} {...actions} />);
  expect(screen.queryByRole('group', { name: '确认操作' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '读取' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '确认' })));
  expect(actions.onLoad).toHaveBeenCalledOnce();
  expect(actions.onLoad).toHaveBeenCalledWith(current);
});

test('failed challenge displays zero knowledge and saving progresses to saved', () => {
  const result = {
    score: 16,
    outcome: 'failure' as const,
    rewards: [
      { label: '课程知识', value: 0 },
      { label: '校园经验', value: 2 },
    ],
    onRetrySave: vi.fn(),
    onClose: vi.fn(),
  };
  const view = render(<ChallengeResultView {...result} saveStatus="saving" />);
  expect(screen.getByText('挑战失败')).toBeTruthy();
  expect(screen.getByText('课程知识 +0')).toBeTruthy();
  expect(screen.getByText('校园经验 +2')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toBe('保存中');
  expect(screen.queryByRole('button', { name: '重试保存' })).toBeNull();
  view.rerender(<ChallengeResultView {...result} saveStatus="saved" />);
  expect(screen.getByRole('status').textContent).toBe('已保存');
  expect(screen.getByText('校园经验 +2')).toBeTruthy();
  expect(result.onRetrySave).not.toHaveBeenCalled();
});

test('rejected retry keeps rewards and allows another save attempt', async () => {
  const retry = vi.fn().mockRejectedValueOnce(new Error('mock save failure'));
  const result = {
    score: 128,
    outcome: 'success' as const,
    rewards: [{ label: '校园经验', value: 8 }],
    onRetrySave: retry,
    onClose: vi.fn(),
  };
  const view = render(<ChallengeResultView {...result} saveStatus="save-failed" />);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '重试保存' })));
  expect(screen.getByText('校园经验 +8')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain('保存失败');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: '重试保存' })));
  expect(retry).toHaveBeenCalledTimes(2);
  view.rerender(<ChallengeResultView {...result} saveStatus="saved" />);
  expect(screen.getByRole('status').textContent).toBe('已保存');
  expect(screen.queryByRole('button', { name: '重试保存' })).toBeNull();
});

test('dirty conflict reload requires confirmation, cancellation keeps progress and repeat confirmation calls once', async () => {
  const actions = props();
  let finish!: () => void;
  actions.onReload.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  render(<SavePanel view={{ ...base, status: 'conflict' }} {...actions} />);
  fireEvent.click(screen.getByText('重新读取'));
  expect(screen.getByText('重新读取存档将丢失当前未保存的进度，确定继续吗？')).toBeTruthy();
  fireEvent.click(screen.getByText('取消重新读取'));
  expect(actions.onReload).not.toHaveBeenCalled();
  expect(screen.getByText(/有未保存进度/)).toBeTruthy();
  fireEvent.click(screen.getByText('重新读取'));
  const confirm = screen.getByText('确认重新读取');
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  expect(actions.onReload).toHaveBeenCalledOnce();
  await act(async () => finish());
});

test('clean conflict reload starts directly and pending confirmation is discarded on challenge or status changes', async () => {
  const actions = props();
  const view = render(
    <SavePanel view={{ ...base, status: 'conflict', dirty: false }} {...actions} />,
  );
  await act(async () => fireEvent.click(screen.getByText('重新读取')));
  expect(actions.onReload).toHaveBeenCalledOnce();
  view.rerender(<SavePanel view={{ ...base, status: 'conflict' }} {...actions} />);
  fireEvent.click(screen.getByText('重新读取'));
  view.rerender(
    <SavePanel view={{ ...base, status: 'conflict', challengeActive: true }} {...actions} />,
  );
  view.rerender(<SavePanel view={{ ...base, status: 'conflict' }} {...actions} />);
  expect(screen.queryByText('确认重新读取')).toBeNull();
  expect(actions.onReload).toHaveBeenCalledOnce();
});

test('checkpoint failure unlocks the same invitation for retry and success stays locked', async () => {
  let resolve!: (value: 'checkpoint-failed') => void;
  const accept = vi
    .fn()
    .mockReturnValueOnce(
      new Promise<'checkpoint-failed'>((r) => {
        resolve = r;
      }),
    )
    .mockReturnValueOnce('started');
  const decline = vi.fn();
  render(
    <ChallengeInvite
      invitation={{ courseName: '数学', game: { kind: '2048', targetTile: 512 } }}
      onAccept={accept}
      onDecline={decline}
    />,
  );
  const button = screen.getByRole('button', { name: '接受挑战' });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(accept).toHaveBeenCalledOnce();
  expect((button as HTMLButtonElement).disabled).toBe(true);
  await act(async () => resolve('checkpoint-failed'));
  expect(screen.getByRole('status').textContent).toContain('保存检查点失败');
  expect((button as HTMLButtonElement).disabled).toBe(false);
  await act(async () => fireEvent.click(button));
  fireEvent.click(button);
  expect(accept).toHaveBeenCalledTimes(2);
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(decline).not.toHaveBeenCalled();
});

test('checkpoint failure permits closing without remounting', async () => {
  const decline = vi.fn();
  render(
    <ChallengeInvite
      invitation={{ courseName: '体育', game: { kind: 'runner', durationSeconds: 45 } }}
      onAccept={() => 'checkpoint-failed'}
      onDecline={decline}
    />,
  );
  await act(async () => fireEvent.click(screen.getByText('接受挑战')));
  fireEvent.click(screen.getByText('关闭'));
  expect(decline).toHaveBeenCalledOnce();
});
