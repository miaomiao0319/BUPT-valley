import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Dialog } from './CampusOverlays';
import './account-cloud.css';

// UI ports matched to C's PR #16. App owns the client, cookies and account scope.
export type Account = { userId: string; username: string };
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; details?: unknown }; requestId?: string };
export interface AccountClient {
  login(
    username: string,
    password: string,
  ): Promise<ApiResult<{ user: Account; csrfToken: string }>>;
  register(username: string, password: string): Promise<ApiResult<Account>>;
  logout(): Promise<ApiResult<void>>;
  me(): Promise<ApiResult<Account>>;
}
export type Session =
  { kind: 'guest' | 'checking' | 'expired' } | { kind: 'account'; user: Account };

function errorText(code: string) {
  switch (code) {
    case 'SESSION_EXPIRED':
    case 'UNAUTHORIZED':
      return '会话已过期，请重新登录。';
    case 'INVALID_CREDENTIALS':
      return '用户名或密码不正确。';
    case 'USERNAME_TAKEN':
      return '该用户名已被使用。';
    case 'NETWORK_ERROR':
    case 'REQUEST_TIMEOUT':
      return '网络连接失败，请检查网络后重试。';
    case 'SERVICE_UNAVAILABLE':
    case 'INTERNAL_ERROR':
      return '服务暂不可用，请稍后重试。';
    default:
      return '操作失败，请检查输入或稍后重试。';
  }
}

type AccountPanelProps = {
  client: AccountClient;
  session: Session;
  sessionKey?: string;
  onSession: (session: Session) => void;
  onLocal: () => void;
};

export function AccountPanel(props: AccountPanelProps) {
  const { session } = props;
  return (
    <AccountSession
      key={JSON.stringify([
        session.kind,
        session.kind === 'account' && session.user.userId,
        props.sessionKey,
      ])}
      {...props}
    />
  );
}

function AccountSession({ client, session, onSession, onLocal }: AccountPanelProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const generation = useRef(0);
  useLayoutEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [logout, setLogout] = useState(false);
  const disabled = busy || session.kind === 'checking';
  async function execute(action: (isCurrent: () => boolean) => Promise<void>) {
    if (lock.current || disabled) return;
    lock.current = true;
    setBusy(true);
    setNotice('');
    setError('');
    const requestGeneration = generation.current;
    const isCurrent = () => generation.current === requestGeneration;
    try {
      await action(isCurrent);
    } catch {
      if (isCurrent()) setError(errorText('NETWORK_ERROR'));
    } finally {
      if (isCurrent()) {
        lock.current = false;
        setBusy(false);
      }
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || disabled) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const username = String(data.get('username') ?? '').trim();
    const password = String(data.get('password') ?? '');
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username) || password.length < 15 || password.length > 128) {
      setError('用户名需为 3–24 位字母、数字或下划线，密码需为 15–128 字符。');
      return;
    }
    void execute(async (isCurrent) => {
      // Clear the password field before waiting for the client.
      const field = form.elements.namedItem('password') as HTMLInputElement | null;
      if (field) field.value = '';
      if (mode === 'register') {
        const result = await client.register(username, password);
        if (!isCurrent()) return;
        if (result.ok) {
          setMode('login');
          setNotice('注册成功，请登录。');
        } else setError(errorText(result.error.code));
      } else {
        const result = await client.login(username, password);
        if (!isCurrent()) return;
        if (result.ok) onSession({ kind: 'account', user: result.data.user });
        else
          setError(
            result.error.code === 'UNAUTHORIZED'
              ? errorText('INVALID_CREDENTIALS')
              : errorText(result.error.code),
          );
      }
    });
  }
  return (
    <section className="account-cloud-card" aria-label="账号">
      <h2>账号</h2>
      {session.kind === 'checking' && <p role="status">正在检查会话</p>}
      {session.kind === 'expired' && <p role="alert">{errorText('SESSION_EXPIRED')}</p>}
      {session.kind === 'account' ? (
        <>
          <p>已登录：{session.user.username}</p>
          <button disabled={disabled} onClick={() => setLogout(true)}>
            退出登录
          </button>
        </>
      ) : (
        <>
          <p>游客模式可继续本地游戏。</p>
          <button disabled={disabled} onClick={onLocal}>
            本地游戏
          </button>
          <form noValidate onSubmit={submit}>
            <label>
              用户名
              <input name="username" autoComplete="username" disabled={disabled} />
            </label>
            <label>
              密码
              <input
                name="password"
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                disabled={disabled}
              />
            </label>
            <button disabled={disabled} type="submit">
              {busy ? (mode === 'login' ? '登录中' : '注册中') : mode === 'login' ? '登录' : '注册'}
            </button>
            <button
              disabled={disabled}
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setNotice('');
                setError('');
              }}
            >
              {mode === 'login' ? '去注册' : '返回登录'}
            </button>
          </form>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && !logout && <p role="alert">{error}</p>}
      {logout && session.kind === 'account' && (
        <Dialog title="确认退出登录" onClose={busy ? undefined : () => setLogout(false)}>
          <p>退出后将回到游客模式。</p>
          {error && <p role="alert">{error}</p>}
          <button
            disabled={busy}
            onClick={() =>
              void execute(async (isCurrent) => {
                const result = await client.logout();
                if (!isCurrent()) return;
                if (result.ok) {
                  setLogout(false);
                  onSession({ kind: 'guest' });
                } else if (['SESSION_EXPIRED', 'UNAUTHORIZED'].includes(result.error.code)) {
                  setLogout(false);
                  onSession({ kind: 'expired' });
                } else setError(errorText(result.error.code));
              })
            }
          >
            {busy ? '正在退出' : '确认退出'}
          </button>
        </Dialog>
      )}
    </section>
  );
}

export type SaveVersion = { saveId: string; name: string; updatedAt: string; revision: number };
export type SyncStatus =
  'local-only' | 'saving' | 'syncing' | 'synced' | 'failed' | 'pending' | 'conflict';
export type SyncRow = {
  saveId: string;
  local?: SaveVersion;
  cloud?: SaveVersion;
  status: SyncStatus;
  dirty?: boolean;
};
export type SyncAction = 'upload' | 'download' | 'verify' | 'use-cloud' | 'overwrite-cloud';
export type SyncCommand = {
  ownerId: string;
  saveId: string;
  action: SyncAction;
  localRevision?: number;
  remoteRevision?: number;
};

const stateText: Record<SyncStatus, string> = {
  'local-only': '仅本地',
  saving: '保存中',
  syncing: '同步中',
  synced: '已同步',
  failed: '同步失败',
  pending: '待核实',
  conflict: '版本冲突',
};
const actionText: Record<SyncAction, string> = {
  upload: '上传',
  download: '下载',
  verify: '核实同步结果',
  'use-cloud': '使用云端版本',
  'overwrite-cloud': '用本地版本更新云端',
};
const versionKey = (row: SyncRow) =>
  JSON.stringify([row.local?.revision, row.cloud?.revision, row.status, !!row.dirty]);

export function CloudPanel({
  account,
  rows,
  onAction,
}: {
  account: Account;
  rows: readonly SyncRow[];
  onAction: (command: SyncCommand) => Promise<{ status: SyncStatus; errorCode?: string }>;
}) {
  return <CloudAccount key={account.userId} account={account} rows={rows} onAction={onAction} />;
}

function CloudAccount({ account, rows, onAction }: Parameters<typeof CloudPanel>[0]) {
  const [confirm, setConfirm] = useState<{ command: SyncCommand; version: string } | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const lock = useRef(false);
  const [feedback, setFeedback] = useState<
    Record<string, { version: string; status: SyncStatus; errorCode?: string }>
  >({});
  const current = confirm && rows.find((row) => row.saveId === confirm.command.saveId);
  const valid = confirm && current && versionKey(current) === confirm.version;
  if (confirm && !valid) setConfirm(null);

  async function run(command: SyncCommand, version: string) {
    if (lock.current) return;
    lock.current = true;
    setRunning(command.saveId);
    setConfirm(null);
    try {
      const result = await onAction(command);
      setFeedback((previous) => ({ ...previous, [command.saveId]: { ...result, version } }));
    } catch {
      setFeedback((previous) => ({
        ...previous,
        [command.saveId]: { version, status: 'pending', errorCode: 'NETWORK_ERROR' },
      }));
    } finally {
      lock.current = false;
      setRunning(null);
    }
  }

  function request(row: SyncRow, action: SyncAction) {
    const command: SyncCommand = {
      ownerId: account.userId,
      saveId: row.saveId,
      action,
      ...(row.local && { localRevision: row.local.revision }),
      ...(row.cloud && { remoteRevision: row.cloud.revision }),
    };
    const version = versionKey(row);
    if (action !== 'verify' && (row.dirty || action !== 'upload' || row.cloud)) {
      setConfirm({ command, version });
    } else void run(command, version);
  }

  return (
    <section className="account-cloud-card" aria-label="云存档">
      <h2>存档与同步</h2>
      {rows.length === 0 && <p>当前账号没有存档。</p>}
      {rows.map((row) => {
        const last = feedback[row.saveId];
        const report =
          last && (last.version === versionKey(row) || last.status === 'pending') ? last : null;
        const status =
          row.status === 'saving' || row.status === 'syncing'
            ? row.status
            : (report?.status ?? row.status);
        const busy = running !== null || status === 'saving' || status === 'syncing';
        return (
          <article key={row.saveId}>
            <h3>{row.local?.name ?? row.cloud?.name}</h3>
            <p role="status">
              {running === row.saveId ? '同步中' : stateText[status]}
              {row.dirty && ' · 有未保存进度'}
            </p>
            <p>
              本地：
              {row.local
                ? `${row.local.name} · 版本 ${row.local.revision} · ${row.local.updatedAt}`
                : '无'}
            </p>
            <p>
              云端：
              {row.cloud
                ? `${row.cloud.name} · 版本 ${row.cloud.revision} · ${row.cloud.updatedAt}`
                : '无或已删除'}
            </p>
            {report?.errorCode && <p role="alert">{errorText(report.errorCode)}</p>}
            {status === 'pending' ? (
              <button disabled={busy} onClick={() => request(row, 'verify')}>
                {actionText.verify}
              </button>
            ) : status === 'conflict' ? (
              row.cloud && (
                <>
                  <button disabled={busy} onClick={() => request(row, 'use-cloud')}>
                    {actionText['use-cloud']}
                  </button>
                  {row.local && (
                    <button disabled={busy} onClick={() => request(row, 'overwrite-cloud')}>
                      {actionText['overwrite-cloud']}
                    </button>
                  )}
                </>
              )
            ) : (
              <>
                {row.local && (
                  <button disabled={busy} onClick={() => request(row, 'upload')}>
                    {status === 'failed' ? '重试同步' : row.cloud ? '同步到云端' : '上传'}
                  </button>
                )}
                {row.cloud && (
                  <button disabled={busy} onClick={() => request(row, 'download')}>
                    下载
                  </button>
                )}
              </>
            )}
            {status === 'conflict' && !row.cloud && (
              <p>云端版本已不存在。保留本地进度，请联系应用层另存为新存档。</p>
            )}
          </article>
        );
      })}
      {valid && (
        <Dialog title="确认存档操作" onClose={() => setConfirm(null)}>
          <p>确定{actionText[confirm.command.action]}？应用将核对版本和账号。</p>
          <p>此操作可能替换存档或影响未保存进度，请先确认已保留需要的内容。</p>
          <button onClick={() => void run(confirm.command, confirm.version)}>确认操作</button>
          <button onClick={() => setConfirm(null)}>取消</button>
        </Dialog>
      )}
    </section>
  );
}
