import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  AccountPanel,
  CloudPanel,
  type AccountClient,
  type ApiResult,
  type SyncRow,
} from './AccountCloud';

afterEach(cleanup);
const user = { userId: 'u', username: 'demo' };
const save = { saveId: 'save', name: '示例存档', revision: 1, updatedAt: '昨天' };
const row: SyncRow = { saveId: save.saveId, local: save, status: 'local-only' };

test('validates credentials and serializes login without retaining the password field', async () => {
  let finish!: (value: ApiResult<{ user: typeof user; csrfToken: string }>) => void;
  const login = vi.fn<AccountClient['login']>(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const client: AccountClient = { login, register: vi.fn(), logout: vi.fn(), me: vi.fn() };
  const onSession = vi.fn();
  render(
    <AccountPanel
      client={client}
      session={{ kind: 'guest' }}
      onSession={onSession}
      onLocal={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByText('登录'));
  expect(login).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('用户名'), { target: { value: 'demo' } });
  const password = screen.getByLabelText('密码') as HTMLInputElement;
  fireEvent.change(password, { target: { value: 'sample-password' } });
  fireEvent.click(screen.getByText('登录'));
  fireEvent.submit(password.form!);
  expect(login).toHaveBeenCalledOnce();
  expect(password.value).toBe('');
  await act(async () => finish({ ok: true, data: { user, csrfToken: 'mock' } }));
  expect(onSession).toHaveBeenCalledWith({ kind: 'account', user });
});

test('registration returns to login and logout requires confirmation', async () => {
  const client: AccountClient = {
    login: vi.fn(),
    me: vi.fn(),
    register: vi.fn().mockResolvedValue({ ok: true, data: user }),
    logout: vi.fn().mockResolvedValue({ ok: true, data: undefined }),
  };
  const onSession = vi.fn();
  const view = render(
    <AccountPanel
      client={client}
      session={{ kind: 'guest' }}
      onSession={onSession}
      onLocal={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByText('去注册'));
  fireEvent.change(screen.getByLabelText('用户名'), { target: { value: 'demo' } });
  fireEvent.change(screen.getByLabelText('密码'), { target: { value: 'sample-password' } });
  await act(async () => fireEvent.click(screen.getByText('注册')));
  expect(screen.getByText('注册成功，请登录。')).toBeTruthy();
  expect(onSession).not.toHaveBeenCalled();
  view.rerender(
    <AccountPanel
      client={client}
      session={{ kind: 'account', user }}
      onSession={onSession}
      onLocal={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByText('退出登录'));
  expect(client.logout).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByText('确认退出')));
  expect(onSession).toHaveBeenCalledWith({ kind: 'guest' });
});

test('an ambiguous upload stays locked across a new local revision and only offers verification', async () => {
  let loseResponse!: (error: Error) => void;
  const onAction = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          loseResponse = reject;
        }),
    )
    .mockResolvedValueOnce({ status: 'failed' });
  const view = render(<CloudPanel account={user} rows={[row]} onAction={onAction} />);
  const upload = screen.getByRole('button', { name: '上传' }) as HTMLButtonElement;
  fireEvent.click(upload);
  expect(screen.getByText('同步中')).toBeTruthy();
  expect(upload.disabled).toBe(true);
  fireEvent.click(upload);
  expect(onAction).toHaveBeenCalledOnce();
  await act(async () => loseResponse(new Error('lost response')));
  view.rerender(
    <CloudPanel
      account={user}
      rows={[{ ...row, local: { ...save, revision: 2 }, dirty: true }]}
      onAction={onAction}
    />,
  );
  expect(screen.queryByText('上传')).toBeNull();
  await act(async () => fireEvent.click(screen.getByText('核实同步结果')));
  expect(onAction).toHaveBeenLastCalledWith({
    ownerId: 'u',
    saveId: 'save',
    action: 'verify',
    localRevision: 2,
  });
  fireEvent.click(screen.getByText('重试同步'));
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(onAction).toHaveBeenCalledTimes(2);
});

test('an ambiguous conflict overwrite only permits verifying until App reports a definite outcome', async () => {
  const onAction = vi
    .fn()
    .mockRejectedValueOnce(new Error('lost response'))
    .mockResolvedValueOnce({ status: 'pending' })
    .mockResolvedValueOnce({ status: 'synced' });
  const conflict: SyncRow = { ...row, cloud: { ...save, revision: 4 }, status: 'conflict' };
  render(<CloudPanel account={user} rows={[conflict]} onAction={onAction} />);
  fireEvent.click(screen.getByText('用本地版本更新云端'));
  await act(async () => fireEvent.click(screen.getByText('确认操作')));
  expect(screen.getByText('待核实')).toBeTruthy();
  expect(screen.queryByText('用本地版本更新云端')).toBeNull();
  expect(screen.queryByText('使用云端版本')).toBeNull();
  expect(screen.queryByText('下载')).toBeNull();
  expect(screen.queryByText('同步到云端')).toBeNull();
  await act(async () => fireEvent.click(screen.getByText('核实同步结果')));
  expect(screen.getByText('待核实')).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByText('核实同步结果')));
  expect(screen.getByText('已同步')).toBeTruthy();
  expect(onAction.mock.calls.map(([command]) => command.action)).toEqual([
    'overwrite-cloud',
    'verify',
    'verify',
  ]);
});

test.each(['login', 'register', 'logout'] as const)(
  'ignores late %s after session replacement or unmount',
  async (operation) => {
    let finish!: () => void;
    const pending = <T,>(data: T) =>
      new Promise<ApiResult<T>>((resolve) => {
        finish = () => resolve({ ok: true, data });
      });
    const client: AccountClient = {
      login: vi.fn(() => pending({ user, csrfToken: 'mock' })),
      register: vi.fn(() => pending(user)),
      logout: vi.fn(() => pending(undefined)),
      me: vi.fn(),
    };
    const onSession = vi.fn();
    const props = { client, onSession, onLocal: vi.fn() };
    const view = render(
      <AccountPanel
        {...props}
        session={operation === 'logout' ? { kind: 'account', user } : { kind: 'guest' }}
      />,
    );
    if (operation === 'logout') {
      fireEvent.click(screen.getByText('退出登录'));
      fireEvent.click(screen.getByText('确认退出'));
    } else {
      if (operation === 'register') fireEvent.click(screen.getByText('去注册'));
      fireEvent.change(screen.getByLabelText('用户名'), { target: { value: 'demo' } });
      fireEvent.change(screen.getByLabelText('密码'), { target: { value: 'sample-password' } });
      fireEvent.click(screen.getByText(operation === 'login' ? '登录' : '注册'));
    }
    expect(client[operation]).toHaveBeenCalledOnce();
    if (operation === 'logout') view.unmount();
    else view.rerender(<AccountPanel {...props} session={{ kind: 'expired' }} />);
    await act(async () => finish());
    expect(onSession).not.toHaveBeenCalled();
    expect(screen.queryByText('注册成功，请登录。')).toBeNull();
    if (operation !== 'logout') expect(screen.getByText('会话已过期，请重新登录。')).toBeTruthy();
  },
);

test('conflict confirmation invalidates on version or account changes', async () => {
  const onAction = vi.fn().mockResolvedValue({ status: 'synced' });
  const conflict: SyncRow = { ...row, cloud: { ...save, revision: 4 }, status: 'conflict' };
  const view = render(<CloudPanel account={user} rows={[conflict]} onAction={onAction} />);
  fireEvent.click(screen.getByText('使用云端版本'));
  const newer = { ...conflict, cloud: { ...save, revision: 5 } };
  view.rerender(<CloudPanel account={user} rows={[newer]} onAction={onAction} />);
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByText('用本地版本更新云端'));
  view.rerender(
    <CloudPanel account={{ ...user, userId: 'other' }} rows={[newer]} onAction={onAction} />,
  );
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(onAction).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('用本地版本更新云端'));
  await act(async () => fireEvent.click(screen.getByText('确认操作')));
  expect(onAction).toHaveBeenCalledWith({
    ownerId: 'other',
    saveId: 'save',
    action: 'overwrite-cloud',
    localRevision: 1,
    remoteRevision: 5,
  });
});
