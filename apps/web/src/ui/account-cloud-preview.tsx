import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  AccountPanel,
  CloudPanel,
  type AccountClient,
  type ApiResult,
  type Session,
  type SyncRow,
} from './AccountCloud';
import { GameStartScreen, SavePanel, type SaveSummary } from './CampusOverlays';

const wait = () => new Promise<void>((resolve) => window.setTimeout(resolve, 500));
const ok = <T,>(data: T): ApiResult<T> => ({ ok: true, data });
const fail = (code: string): ApiResult<never> => ({ ok: false, error: { code, message: '' } });
const local: SaveSummary = {
  id: 'demo',
  name: '校园生活',
  revision: 2,
  semester: '第一学期',
  day: 1,
  time: '08:00',
  updatedAt: '2026-12-20 10:00',
};
const initial: SyncRow = {
  saveId: 'demo',
  local: { saveId: 'demo', name: '校园生活', revision: 2, updatedAt: '2026-12-20 10:00' },
  status: 'local-only',
};
type Scenario =
  'success' | 'credentials' | 'unavailable' | 'failure' | 'pending' | 'conflict' | 'expired';

function Preview() {
  const [session, setSession] = useState<Session>({ kind: 'guest' });
  const [scenario, setScenario] = useState<Scenario>('success');
  const [row, setRow] = useState(initial);
  const [screen, setScreen] = useState<'account' | 'start' | 'saves'>('account');
  const [notice, setNotice] = useState('');
  const client: AccountClient = {
    async register(username) {
      await wait();
      return scenario === 'unavailable'
        ? fail('SERVICE_UNAVAILABLE')
        : ok({ userId: username, username });
    },
    async login(username) {
      await wait();
      if (scenario === 'credentials') return fail('UNAUTHORIZED');
      if (scenario === 'unavailable') return fail('SERVICE_UNAVAILABLE');
      return ok({ user: { userId: username, username }, csrfToken: 'mock' });
    },
    async logout() {
      await wait();
      return ok(undefined);
    },
    async me() {
      return session.kind === 'account' ? ok(session.user) : fail('UNAUTHORIZED');
    },
  };
  function changeSession(next: Session) {
    setSession(next);
    setRow(initial);
  }
  function enterLocal() {
    setScreen('account');
    setNotice('已模拟进入本地游戏。');
    return Promise.resolve('completed' as const);
  }
  return (
    <main className="account-cloud-preview">
      <h1>账号与云存档</h1>
      <p>独立 Mock 试玩。请使用虚构账号与密码。</p>
      <label>
        模拟结果{' '}
        <select value={scenario} onChange={(event) => setScenario(event.target.value as Scenario)}>
          <option value="success">成功</option>
          <option value="credentials">登录失败</option>
          <option value="unavailable">服务不可用</option>
          <option value="failure">同步明确失败</option>
          <option value="pending">同步结果不明</option>
          <option value="conflict">版本冲突</option>
          <option value="expired">会话过期</option>
        </select>
      </label>
      <AccountPanel
        client={client}
        session={session}
        onSession={changeSession}
        onLocal={() => setScreen('start')}
      />
      {notice && <p role="status">{notice}</p>}
      {session.kind === 'account' && (
        <CloudPanel
          account={session.user}
          rows={[row]}
          onAction={async (command) => {
            await wait();
            if (scenario === 'expired') {
              changeSession({ kind: 'expired' });
              return { status: 'failed', errorCode: 'SESSION_EXPIRED' };
            }
            if (scenario === 'pending') return { status: 'pending', errorCode: 'REQUEST_TIMEOUT' };
            if (scenario === 'failure' || scenario === 'unavailable')
              return { status: 'failed', errorCode: 'NETWORK_ERROR' };
            if (scenario === 'conflict') {
              setRow({
                ...row,
                status: 'conflict',
                cloud: {
                  saveId: 'demo',
                  name: '外部更新',
                  revision: 4,
                  updatedAt: '2026-12-21 10:00',
                },
              });
              return { status: 'conflict' };
            }
            const source =
              command.action === 'download' || command.action === 'use-cloud'
                ? row.cloud
                : row.local;
            if (source)
              setRow({
                ...row,
                local: { ...source, revision: row.local?.revision ?? 1 },
                cloud: { ...source, revision: (row.cloud?.revision ?? 0) + 1 },
                status: 'synced',
                dirty: false,
              });
            return { status: 'synced' };
          }}
        />
      )}
      {screen === 'start' && (
        <GameStartScreen
          view={{ status: 'ready', latestSave: local }}
          onNewGame={enterLocal}
          onContinue={enterLocal}
          onManageSaves={() => setScreen('saves')}
          onRetryQuery={() => {}}
        />
      )}
      {screen === 'saves' && (
        <SavePanel
          view={{ status: 'idle', dirty: false, challengeActive: false, saves: [local] }}
          onLoad={() => {
            void enterLocal();
          }}
          onDelete={() => {
            setNotice('Mock 预览保留示例存档。');
            setScreen('account');
          }}
          onReload={() => {}}
          onCancelConflict={() => {}}
          onClose={() => setScreen('start')}
        />
      )}
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing preview root');
createRoot(root).render(<Preview />);
