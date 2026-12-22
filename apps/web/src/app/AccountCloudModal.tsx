import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccountPanel,
  CloudPanel,
  type Session,
  type SyncCommand,
  type SyncRow,
} from '../ui/AccountCloud';
import {
  executeSyncCommand,
  listGuestLocalSaves,
  loadAccountSyncRows,
  type AuthClient,
  type CloudSaveRepository,
  type GuestSaveItem,
  type SaveSyncService,
  type ScopedLocalSaveRepository,
} from './AccountCloudCoordinator';

const formatClock = (minuteOfDay: number) =>
  `${String(Math.floor(minuteOfDay / 60)).padStart(2, '0')}:${String(minuteOfDay % 60).padStart(2, '0')}`;

export interface AccountCloudModalProps {
  auth: AuthClient;
  cloud: CloudSaveRepository;
  syncService: SaveSyncService;
  localRepo: ScopedLocalSaveRepository;
  databaseBase?: string;
  session: Session;
  sessionKey: string;
  activeSaveId?: string;
  activeDirty?: boolean;
  onSession: (next: Session) => void;
  onSessionExpired: () => void;
  onLocalChanged: () => void | Promise<void>;
  onClose: () => void;
}

export function AccountCloudModal({
  auth,
  cloud,
  syncService,
  localRepo,
  databaseBase,
  session,
  sessionKey,
  activeSaveId,
  activeDirty,
  onSession,
  onSessionExpired,
  onLocalChanged,
  onClose,
}: AccountCloudModalProps) {
  const [rows, setRows] = useState<SyncRow[]>([]);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [guestSaves, setGuestSaves] = useState<GuestSaveItem[]>([]);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const requestSeq = useRef(0);

  const account = session.kind === 'account' ? session.user : null;

  const refreshCloud = useCallback(async () => {
    if (!account) {
      setRows([]);
      setCloudError(null);
      return;
    }
    const seq = ++requestSeq.current;
    setLoadingCloud(true);
    setCloudError(null);
    const [syncResult, guestResult] = await Promise.all([
      loadAccountSyncRows({
        ownerId: account.userId,
        localRepo,
        cloudRepo: cloud,
        syncService,
        ...(activeSaveId ? { activeSaveId } : {}),
        ...(activeDirty ? { activeDirty } : {}),
        onSessionExpired,
        onLocalChanged,
      }),
      listGuestLocalSaves(databaseBase),
    ]);
    if (seq !== requestSeq.current) return;
    setLoadingCloud(false);
    if (syncResult.ok) {
      setRows(syncResult.rows);
    } else {
      setCloudError(
        syncResult.errorCode === 'NETWORK_ERROR' || syncResult.errorCode === 'REQUEST_TIMEOUT'
          ? '无法连接云端服务，本地账号存档仍可正常使用。'
          : `云存档列表加载失败（${syncResult.errorCode}）。`,
      );
    }
    if (guestResult.ok) {
      setGuestSaves(guestResult.data);
    } else {
      setGuestSaves([]);
    }
  }, [
    account,
    activeDirty,
    activeSaveId,
    cloud,
    databaseBase,
    localRepo,
    onLocalChanged,
    onSessionExpired,
    syncService,
  ]);

  useEffect(() => {
    let live = true;
    queueMicrotask(() => {
      if (live) void refreshCloud();
    });
    return () => {
      live = false;
    };
  }, [refreshCloud]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleCloudAction(command: SyncCommand) {
    if (!account) return { status: 'failed' as const, errorCode: 'UNAUTHORIZED' };
    const result = await executeSyncCommand(
      {
        ownerId: account.userId,
        localRepo,
        cloudRepo: cloud,
        syncService,
        ...(activeSaveId ? { activeSaveId } : {}),
        ...(activeDirty ? { activeDirty } : {}),
        onSessionExpired,
        onLocalChanged,
      },
      command,
    );
    await refreshCloud();
    return result;
  }

  async function handleCopyGuestSave(item: GuestSaveItem) {
    if (!account || copyingId) return;
    setCopyingId(item.saveId);
    setCopyNotice(null);
    try {
      const copied = await localRepo.copyGuestSave(item.saveId, crypto.randomUUID());
      if (copied.ok) {
        setCopyNotice(`已复制「${item.name}」到当前账号（原游客本地存档已保留）。`);
        await onLocalChanged();
        await refreshCloud();
      } else {
        setCopyNotice(`复制失败：${copied.error.code}`);
      }
    } finally {
      setCopyingId(null);
    }
  }

  return (
    <div
      className="account-cloud-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="账号与云存档"
    >
      <div className="account-cloud-modal">
        <header className="account-cloud-modal-header">
          <div>
            <h2>账号与云存档</h2>
            <p>
              {account
                ? `当前已登录：${account.username} · 本地存档已与游客隔离`
                : '当前为游客本地模式，登录后可跨设备同步存档'}
            </p>
          </div>
          <div className="account-cloud-modal-actions">
            {account && (
              <button
                type="button"
                className="account-cloud-btn"
                disabled={loadingCloud}
                onClick={() => void refreshCloud()}
              >
                {loadingCloud ? '刷新中...' : '刷新云端'}
              </button>
            )}
            <button type="button" className="account-cloud-btn" onClick={onClose}>
              返回
            </button>
          </div>
        </header>

        <div className="account-cloud-modal-body">
          <AccountPanel
            client={auth}
            session={session}
            sessionKey={sessionKey}
            onSession={onSession}
            onLocal={() => {
              if (session.kind !== 'guest') onSession({ kind: 'guest' });
              onClose();
            }}
          />

          {account && (
            <>
              {cloudError && (
                <p className="account-cloud-banner" role="alert">
                  {cloudError}
                </p>
              )}
              <CloudPanel account={account} rows={rows} onAction={handleCloudAction} />

              {guestSaves.length > 0 && (
                <section className="account-cloud-card" aria-label="导入游客本地存档">
                  <h2>导入游客本地存档</h2>
                  <p>
                    游客存档与账号存档相互独立。你可以手动复制一份游客存档到当前账号，原游客存档不会被删除或修改。
                  </p>
                  {copyNotice && <p role="status">{copyNotice}</p>}
                  {guestSaves.map((item) => (
                    <article key={item.saveId}>
                      <h3>{item.name}</h3>
                      <p>
                        第{item.semesterNumber}学期 · 第{item.day}天 {formatClock(item.minuteOfDay)}{' '}
                        · 版本 {item.revision} · {item.updatedAt}
                      </p>
                      <button
                        type="button"
                        disabled={copyingId !== null}
                        onClick={() => void handleCopyGuestSave(item)}
                      >
                        {copyingId === item.saveId ? '复制中...' : '复制到当前账号'}
                      </button>
                    </article>
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
