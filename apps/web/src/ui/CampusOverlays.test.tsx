import { cleanup, fireEvent, render, screen, act } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  GameMenu,
  GameStartScreen,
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

const startupActions = () => ({
  onNewGame: vi.fn<(requestId: string) => Promise<'completed' | 'failed'>>(),
  onContinue: vi.fn<(id: string, requestId: string) => Promise<'completed' | 'failed'>>(),
  onManageSaves: vi.fn(),
  onRetryQuery: vi.fn(),
});

test('startup shows query, empty, usable saves and errors from App', () => {
  const actions = startupActions();
  const view = render(<GameStartScreen view={{ status: 'querying' }} {...actions} />);
  expect(screen.getByRole('status').textContent).toBe('正在查询存档');
  fireEvent.click(screen.getByRole('button', { name: '开始新游戏' }));
  expect(actions.onNewGame).not.toHaveBeenCalled();
  view.rerender(<GameStartScreen view={{ status: 'ready' }} {...actions} />);
  expect(screen.getByText('没有可继续的存档。')).toBeTruthy();
  expect((screen.getByRole('button', { name: '继续游戏' }) as HTMLButtonElement).disabled).toBe(
    true,
  );
  fireEvent.click(screen.getByRole('button', { name: '存档管理' }));
  expect(actions.onManageSaves).toHaveBeenCalledOnce();
  view.rerender(<GameStartScreen view={{ status: 'ready', latestSave: save }} {...actions} />);
  expect(screen.getByText(save.name)).toBeTruthy();
  expect(screen.getByText(/第一学期.*10:00/)).toBeTruthy();
  view.rerender(
    <GameStartScreen view={{ status: 'failed', errorCode: 'INVALID_SAVE_DATA' }} {...actions} />,
  );
  expect(screen.getByRole('alert').textContent).toContain('损坏');
  view.rerender(
    <GameStartScreen
      view={{ status: 'failed', errorCode: 'UNSUPPORTED_SAVE_VERSION' }}
      {...actions}
    />,
  );
  expect(screen.getByRole('alert').textContent).toContain('不兼容');
  view.rerender(
    <GameStartScreen view={{ status: 'failed', errorCode: 'INTERNAL_ERROR' }} {...actions} />,
  );
  fireEvent.click(screen.getByRole('button', { name: '重新查询' }));
  expect(actions.onRetryQuery).toHaveBeenCalledOnce();
});

test('startup serializes requests, retries a definite failure and creates without using the old save ID', async () => {
  const actions = startupActions();
  let finish!: (value: 'failed') => void;
  actions.onContinue.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  actions.onNewGame.mockResolvedValue('completed');
  render(<GameStartScreen view={{ status: 'ready', latestSave: save }} {...actions} />);
  const load = screen.getByRole('button', { name: '继续游戏' });
  const create = screen.getByRole('button', { name: '开始新游戏' });
  fireEvent.click(load);
  fireEvent.click(load);
  fireEvent.click(create);
  expect(screen.getByRole('status').textContent).toBe('正在读取存档');
  expect(actions.onContinue).toHaveBeenCalledWith(save.id, expect.any(String));
  expect(actions.onNewGame).not.toHaveBeenCalled();
  await act(async () => finish('failed'));
  expect(screen.getByRole('alert').textContent).toContain('请重试');
  await act(async () => {
    fireEvent.click(create);
    fireEvent.click(create);
  });
  expect(screen.getByRole('status').textContent).toBe('正在创建新游戏');
  expect(actions.onNewGame).toHaveBeenCalledWith(expect.any(String));
});

test('startup does not retry an unknown create result', async () => {
  const actions = startupActions();
  actions.onNewGame.mockRejectedValue(new Error('disconnected'));
  render(<GameStartScreen view={{ status: 'ready', latestSave: save }} {...actions} />);
  const create = screen.getByRole('button', { name: '开始新游戏' });
  await act(async () => fireEvent.click(create));
  expect(screen.getByRole('status').textContent).toContain('核实');
  fireEvent.click(create);
  fireEvent.click(screen.getByRole('button', { name: '继续游戏' }));
  expect(actions.onNewGame).toHaveBeenCalledOnce();
  expect(actions.onContinue).not.toHaveBeenCalled();
});

test('startup only unlocks for the matching App verification and ignores stale results', async () => {
  const actions = startupActions();
  actions.onNewGame.mockRejectedValue(new Error('unknown'));
  const view = render(<GameStartScreen view={{ status: 'ready' }} {...actions} />);
  await act(async () => fireEvent.click(screen.getByText('开始新游戏')));
  const id = actions.onNewGame.mock.calls[0]![0];
  view.rerender(
    <GameStartScreen
      view={{ status: 'ready' }}
      resolution={{ requestId: 'old', outcome: 'failed' }}
      {...actions}
    />,
  );
  expect((screen.getByText('开始新游戏') as HTMLButtonElement).disabled).toBe(true);
  view.rerender(
    <GameStartScreen view={{ status: 'failed', errorCode: 'INTERNAL_ERROR' }} {...actions} />,
  );
  expect((screen.getByText('开始新游戏') as HTMLButtonElement).disabled).toBe(true);
  view.rerender(
    <GameStartScreen
      view={{ status: 'ready' }}
      resolution={{ requestId: id, outcome: 'failed' }}
      {...actions}
    />,
  );
  expect((screen.getByText('开始新游戏') as HTMLButtonElement).disabled).toBe(false);
  await act(async () => fireEvent.click(screen.getByText('开始新游戏')));
  expect(actions.onNewGame).toHaveBeenCalledTimes(2);
  const nextId = actions.onNewGame.mock.calls[1]![0];
  expect(nextId).not.toBe(id);
  view.rerender(
    <GameStartScreen
      view={{ status: 'ready' }}
      resolution={{ requestId: nextId, outcome: 'completed' }}
      {...actions}
    />,
  );
  expect(screen.getByRole('status').textContent).toContain('进入游戏');
  expect((screen.getByText('开始新游戏') as HTMLButtonElement).disabled).toBe(true);
});

test('menu blocks direct saving during unsafe states and leaves recovery panel accessible', () => {
  const saveAction = vi.fn();
  const loadAction = vi.fn();
  const menu = {
    onResume: vi.fn(),
    onClose: vi.fn(),
    onSave: saveAction,
    onLoad: loadAction,
    challengeActive: false,
  };
  const view = render(<GameMenu {...menu} saveStatus="saving" />);
  for (const status of ['saving', 'loading', 'verifying', 'conflict'] as const) {
    view.rerender(<GameMenu {...menu} saveStatus={status} />);
    fireEvent.click(screen.getByText('保存游戏'));
    expect(saveAction).not.toHaveBeenCalled();
  }
  fireEvent.click(screen.getByText('读取存档'));
  expect(loadAction).toHaveBeenCalledOnce();
});

test('closing and reopening a result leaves saving state and rewards under App control', () => {
  const result = {
    score: 3,
    outcome: 'success' as const,
    rewards: [{ label: '校园经验', value: 8 }],
    onRetrySave: vi.fn(),
    onClose: vi.fn(),
  };
  const view = render(<ChallengeResultView {...result} saveStatus="verifying" />);
  fireEvent.click(screen.getByText('关闭'));
  expect(result.onClose).toHaveBeenCalledOnce();
  view.unmount();
  render(<ChallengeResultView {...result} saveStatus="verifying" />);
  expect(screen.getByText('校园经验 +8')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain('核实');
  expect(result.onRetrySave).not.toHaveBeenCalled();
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
  expect(actions.onDelete).toHaveBeenCalledWith(save, expect.any(String));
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

test('dirty reading explains the loss and a rejected save stays locked until App verifies', async () => {
  const actions = props();
  actions.onSave.mockRejectedValueOnce(new Error('unknown save result'));
  const view = render(<SavePanel view={base} {...actions} />);
  fireEvent.click(screen.getByRole('button', { name: '读取' }));
  expect(screen.getByText('读取存档将丢失当前未保存的进度。')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '取消操作' }));
  expect(actions.onLoad).not.toHaveBeenCalled();
  const saveButton = screen.getByRole('button', { name: '手动保存' });
  await act(async () => fireEvent.click(saveButton));
  expect(screen.getByRole('status').textContent).toContain('正在核实');
  fireEvent.click(saveButton);
  expect(actions.onSave).toHaveBeenCalledOnce();
  view.rerender(<SavePanel view={{ ...base, status: 'verifying' }} {...actions} />);
  expect((saveButton as HTMLButtonElement).disabled).toBe(true);
  view.rerender(
    <SavePanel
      view={{ ...base, status: 'save-failed', errorCode: 'INTERNAL_ERROR' }}
      {...actions}
    />,
  );
  expect(screen.getByRole('alert').textContent).toContain('存储操作失败');
  await act(async () => fireEvent.click(saveButton));
  expect(actions.onSave).toHaveBeenCalledTimes(2);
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
  expect(actions.onLoad).toHaveBeenCalledWith(current, expect.any(String));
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

test('rejected retry keeps rewards but waits for App to verify before allowing another save attempt', async () => {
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
  expect(screen.getByRole('status').textContent).toContain('正在核实保存结果');
  expect(screen.queryByRole('button', { name: '重试保存' })).toBeNull();
  expect(retry).toHaveBeenCalledOnce();
  view.rerender(<ChallengeResultView {...result} saveStatus="verifying" />);
  view.rerender(<ChallengeResultView {...result} saveStatus="conflict" />);
  expect(screen.getByText('校园经验 +8')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toContain('版本冲突');
  expect(screen.queryByRole('button', { name: '重试保存' })).toBeNull();
  view.rerender(<ChallengeResultView {...result} saveStatus="save-failed" />);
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

test('challenge verification accepts only the matching operation and preserves retry protection', async () => {
  const accept = vi.fn<(id: string) => 'checkpoint-unconfirmed'>(() => 'checkpoint-unconfirmed');
  const props = {
    invitation: { courseName: '数学', game: { kind: '2048' as const, targetTile: 512 } },
    onAccept: accept,
    onDecline: vi.fn(),
  };
  const view = render(<ChallengeInvite {...props} />);
  await act(async () => fireEvent.click(screen.getByText('接受挑战')));
  const id = accept.mock.calls[0]![0];
  view.rerender(
    <ChallengeInvite {...props} resolution={{ requestId: 'stale', outcome: 'failed' }} />,
  );
  expect((screen.getByText('接受挑战') as HTMLButtonElement).disabled).toBe(true);
  view.rerender(<ChallengeInvite {...props} resolution={{ requestId: id, outcome: 'failed' }} />);
  expect((screen.getByText('接受挑战') as HTMLButtonElement).disabled).toBe(false);
  await act(async () => fireEvent.click(screen.getByText('接受挑战')));
  const nextId = accept.mock.calls[1]![0];
  expect(nextId).not.toBe(id);
  view.rerender(<ChallengeInvite {...props} resolution={{ requestId: id, outcome: 'failed' }} />);
  expect((screen.getByText('接受挑战') as HTMLButtonElement).disabled).toBe(true);
  view.rerender(
    <ChallengeInvite {...props} resolution={{ requestId: nextId, outcome: 'completed' }} />,
  );
  fireEvent.click(screen.getByText('接受挑战'));
  expect(accept).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('status').textContent).toContain('挑战已启动');
});

test('a new challenge ignores the previous instance request and its late completion', async () => {
  let finish!: (result: 'checkpoint-failed') => void;
  const oldAccept = vi.fn<(id: string) => Promise<'checkpoint-failed'>>(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const invitation = { courseName: '数学', game: { kind: '2048' as const, targetTile: 512 } };
  const view = render(
    <ChallengeInvite key="old" invitation={invitation} onAccept={oldAccept} onDecline={vi.fn()} />,
  );
  fireEvent.click(screen.getByText('接受挑战'));
  const oldId = oldAccept.mock.calls[0]![0];
  const newAccept = vi.fn<(id: string) => 'checkpoint-unconfirmed'>(() => 'checkpoint-unconfirmed');
  view.rerender(
    <ChallengeInvite key="new" invitation={invitation} onAccept={newAccept} onDecline={vi.fn()} />,
  );
  await act(async () => fireEvent.click(screen.getByText('接受挑战')));
  expect(newAccept.mock.calls[0]![0]).not.toBe(oldId);
  await act(async () => finish('checkpoint-failed'));
  view.rerender(
    <ChallengeInvite
      key="new"
      invitation={invitation}
      onAccept={newAccept}
      onDecline={vi.fn()}
      resolution={{ requestId: oldId, outcome: 'failed' }}
    />,
  );
  expect((screen.getByText('接受挑战') as HTMLButtonElement).disabled).toBe(true);
  expect(newAccept).toHaveBeenCalledOnce();
});

test('checkpoint recovery failure stays locked until App verifies the correct challenge', async () => {
  const accept = vi.fn<(id: string) => 'checkpoint-conflict'>(() => 'checkpoint-conflict');
  const recovery = {
    dirty: false,
    onReload: vi.fn().mockRejectedValue(new Error('unknown')),
    onCancel: vi.fn(),
  };
  const props = {
    invitation: { courseName: '体育', game: { kind: 'runner' as const, durationSeconds: 45 } },
    onAccept: accept,
    onDecline: vi.fn(),
    recovery,
  };
  const view = render(<ChallengeInvite {...props} />);
  await act(async () => fireEvent.click(screen.getByText('接受挑战')));
  const id = accept.mock.calls[0]![0];
  await act(async () => fireEvent.click(screen.getByText('重新读取')));
  expect(screen.getByRole('status').textContent).toContain('无法确认');
  expect((screen.getByText('接受挑战') as HTMLButtonElement).disabled).toBe(true);
  view.rerender(<ChallengeInvite {...props} resolution={{ requestId: id, outcome: 'failed' }} />);
  expect((screen.getByText('接受挑战') as HTMLButtonElement).disabled).toBe(false);
});

test('successful conflict recovery waits for App decision and rejects duplicate reloads', async () => {
  let resolve!: () => void;
  const accept = vi.fn<(id: string) => 'checkpoint-conflict'>(() => 'checkpoint-conflict');
  const recovery = {
    dirty: false,
    onReload: vi.fn(
      () =>
        new Promise<void>((r) => {
          resolve = r;
        }),
    ),
    onCancel: vi.fn(),
  };
  const props = {
    invitation: { courseName: '体育', game: { kind: 'runner' as const, durationSeconds: 45 } },
    onAccept: accept,
    onDecline: vi.fn(),
    recovery,
  };
  const view = render(<ChallengeInvite {...props} />);
  await act(async () => fireEvent.click(screen.getByText('接受挑战')));
  const id = accept.mock.calls[0]![0];
  const reload = screen.getByText('重新读取');
  fireEvent.click(reload);
  fireEvent.click(reload);
  expect(recovery.onReload).toHaveBeenCalledOnce();
  await act(async () => resolve());
  expect((screen.getByText('接受挑战') as HTMLButtonElement).disabled).toBe(true);
  view.rerender(
    <ChallengeInvite {...props} resolution={{ requestId: id, outcome: 'completed' }} />,
  );
  expect(screen.getByRole('status').textContent).toContain('挑战已启动');
});

test('a dirty checkpoint conflict requires consent to reload and keeps acceptance blocked', async () => {
  const onAccept = vi.fn(() => 'checkpoint-conflict' as const);
  const onDecline = vi.fn();
  const onCancel = vi.fn();
  let finish!: () => void;
  const onReload = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  render(
    <ChallengeInvite
      invitation={{ courseName: '体育', game: { kind: 'runner', durationSeconds: 45 } }}
      onAccept={onAccept}
      onDecline={onDecline}
      recovery={{ dirty: true, onReload, onCancel }}
    />,
  );
  const accept = screen.getByRole('button', { name: '接受挑战' });
  await act(async () => fireEvent.click(accept));
  expect(screen.getByRole('status').textContent).toContain('挑战尚未启动');
  fireEvent.click(screen.getByRole('button', { name: '重新读取' }));
  expect(screen.getByText(/将丢失当前未保存的进度/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '取消重新读取' }));
  expect(onReload).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '重新读取' }));
  const confirm = screen.getByRole('button', { name: '确认重新读取' });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  fireEvent.click(screen.getByRole('button', { name: '取消' }));
  expect(onCancel).not.toHaveBeenCalled();
  expect(onReload).toHaveBeenCalledOnce();
  await act(async () => finish());
  fireEvent.click(accept);
  expect(onAccept).toHaveBeenCalledOnce();
  expect(onDecline).not.toHaveBeenCalled();
});

test.each(['checkpoint-unconfirmed', 'rejected'] as const)(
  'checkpoint %s blocks repeat acceptance and decline while App checks the result',
  async (result) => {
    const onAccept = vi.fn(async () => {
      if (result === 'rejected') throw new Error('unknown checkpoint result');
      return result;
    });
    const onDecline = vi.fn();
    render(
      <ChallengeInvite
        invitation={{ courseName: '数学', game: { kind: '2048', targetTile: 512 } }}
        onAccept={onAccept}
        onDecline={onDecline}
      />,
    );
    const accept = screen.getByRole('button', { name: '接受挑战' });
    await act(async () => fireEvent.click(accept));
    expect(screen.getByRole('status').textContent).toContain('挑战启动状态无法确认');
    fireEvent.click(accept);
    fireEvent.click(screen.getByRole('button', { name: '放弃挑战' }));
    expect(onAccept).toHaveBeenCalledOnce();
    expect(onDecline).not.toHaveBeenCalled();
  },
);

test.each(['completed', 'failed'] as const)(
  'save panel accepts direct %s verification only for the matching request',
  async (outcome) => {
    const actions = props();
    const onSave = vi.fn<(id: string) => Promise<void>>().mockRejectedValue(new Error('unknown'));
    const panel = { ...actions, onSave };
    const view = render(
      <SavePanel {...panel} view={{ ...base, status: 'saved' }} resolution={null} />,
    );
    const saveButton = screen.getByRole('button', { name: '手动保存' });
    await act(async () => fireEvent.click(saveButton));
    const id = onSave.mock.calls[0]![0];
    view.rerender(
      <SavePanel
        {...panel}
        view={{ ...base, status: 'save-failed' }}
        resolution={{ requestId: 'old', outcome }}
      />,
    );
    expect(screen.getByRole('status').textContent).toContain('核实');
    fireEvent.click(saveButton);
    expect(onSave).toHaveBeenCalledOnce();
    view.rerender(
      <SavePanel
        {...panel}
        view={{ ...base, status: 'save-failed' }}
        resolution={{ requestId: id, outcome }}
      />,
    );
    if (outcome === 'completed') {
      expect(screen.getByRole('status').textContent).toContain('已核实操作完成');
      expect(onSave).toHaveBeenCalledOnce();
      return;
    }
    expect(screen.getByText('操作未提交，请重试。')).toBeTruthy();
    await act(async () => {
      fireEvent.click(saveButton);
      fireEvent.click(saveButton);
    });
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave.mock.calls[1]![0]).not.toBe(id);
    expect(screen.getByRole('status').textContent).toContain('核实');
  },
);

test('reward save accepts direct failure then completion without repeating a confirmed save', async () => {
  const onRetrySave = vi
    .fn<(id: string) => Promise<void>>()
    .mockRejectedValue(new Error('unknown'));
  const result = {
    score: 8,
    outcome: 'success' as const,
    rewards: [{ label: '知识', value: 20 }],
    onRetrySave,
    onClose: vi.fn(),
  };
  const view = render(
    <ChallengeResultView {...result} saveStatus="save-failed" resolution={null} />,
  );
  await act(async () => fireEvent.click(screen.getByText('重试保存')));
  const id = onRetrySave.mock.calls[0]![0];
  view.rerender(
    <ChallengeResultView
      {...result}
      saveStatus="saved"
      resolution={{ requestId: 'old', outcome: 'failed' }}
    />,
  );
  expect(screen.queryByText('重试保存')).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('核实');
  view.rerender(
    <ChallengeResultView
      {...result}
      saveStatus="save-failed"
      resolution={{ requestId: id, outcome: 'failed' }}
    />,
  );
  const retry = screen.getByText('重试保存');
  await act(async () => {
    fireEvent.click(retry);
    fireEvent.click(retry);
  });
  expect(onRetrySave).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('重试保存')).toBeNull();
  view.rerender(
    <ChallengeResultView
      {...result}
      saveStatus="save-failed"
      resolution={{ requestId: onRetrySave.mock.calls[1]![0], outcome: 'completed' }}
    />,
  );
  view.rerender(<ChallengeResultView {...result} saveStatus="save-failed" resolution={null} />);
  expect(screen.getByText('已保存')).toBeTruthy();
  expect(screen.getByText('知识 +20')).toBeTruthy();
  expect(screen.queryByText('重试保存')).toBeNull();
  expect(onRetrySave).toHaveBeenCalledTimes(2);
});

test.each([
  [{ kind: 'snake' as const }, '收集10个病毒，无时间限制'],
  [{ kind: 'word-whack' as const }, '45秒结束时达到10分'],
])('V1 invitation displays the formal goal', (game, goal) => {
  render(
    <ChallengeInvite
      invitation={{ courseName: '课堂', game }}
      onAccept={vi.fn()}
      onDecline={vi.fn()}
    />,
  );
  expect(screen.getByText(goal)).toBeTruthy();
});
