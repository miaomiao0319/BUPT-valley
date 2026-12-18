import { useEffect, useRef, useState, type ReactNode } from 'react';
import './campus.css';

// Presentation-only inputs and callbacks until the shared App ports are frozen.
export type SaveStatus =
  'idle' | 'saving' | 'saved' | 'save-failed' | 'loading' | 'load-failed' | 'conflict';
export interface SaveSummary {
  id: string;
  name: string;
  semester: string;
  day: number;
  time: string;
  updatedAt: string;
  revision: number;
}
export interface SaveView {
  status: SaveStatus;
  dirty: boolean;
  challengeActive: boolean;
  saves: readonly SaveSummary[];
}
type SaveOperation = () => Promise<void> | void;

function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root.current?.focus();
    return () => previous?.focus({ preventScroll: true });
  }, []);
  return (
    <div
      className="campus-ui campus-overlay"
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') onClose();
        if (event.key === 'Tab') {
          const controls = root.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
          );
          if (!controls?.length) {
            event.preventDefault();
            root.current?.focus();
          } else if (
            event.shiftKey &&
            (document.activeElement === controls[0] || document.activeElement === root.current)
          ) {
            event.preventDefault();
            controls[controls.length - 1]?.focus();
          } else if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) {
            event.preventDefault();
            controls[0]?.focus();
          }
        }
      }}
      onKeyUp={(event) => event.stopPropagation()}
    >
      <section
        ref={root}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="campus-dialog"
      >
        <div className="campus-panel-head">
          <h2>{title}</h2>
          <button onClick={onClose}>关闭</button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function InteractionHint({
  location,
  action,
  keyLabel,
}: {
  location: string;
  action?: string;
  keyLabel?: string;
}) {
  return (
    <div className="campus-ui campus-hint">
      <div className="campus-card">
        <strong>{location}</strong>
        {action && (
          <p>
            {keyLabel && <kbd>{keyLabel}</kbd>} {action}
          </p>
        )}
      </div>
    </div>
  );
}

export function GameMenu({
  onResume,
  onSave,
  onLoad,
  onClose,
  challengeActive,
}: {
  onResume: () => void;
  onSave: () => void;
  onLoad: () => void;
  onClose: () => void;
  challengeActive: boolean;
}) {
  return (
    <Dialog title="游戏菜单" onClose={onClose}>
      <div className="campus-actions">
        <button onClick={onResume}>继续游戏</button>
        <button disabled={challengeActive} onClick={onSave}>
          保存游戏
        </button>
        <button disabled={challengeActive} onClick={onLoad}>
          读取存档
        </button>
      </div>
      {challengeActive && <p>挑战期间无法操作存档。</p>}
    </Dialog>
  );
}

const statusText: Record<SaveStatus, string> = {
  idle: '等待操作',
  saving: '保存中',
  saved: '已保存',
  'save-failed': '保存失败',
  loading: '读取中',
  'load-failed': '读取失败',
  conflict: '存档版本冲突',
};
export function SavePanel({
  view,
  onSave,
  onLoad,
  onDelete,
  onReload,
  onCancelConflict,
  onClose,
}: {
  view: SaveView;
  onSave: SaveOperation;
  onLoad: (save: SaveSummary) => Promise<void> | void;
  onDelete: (save: SaveSummary) => Promise<void> | void;
  onReload: SaveOperation;
  onCancelConflict: () => void;
  onClose: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [confirmReload, setConfirmReload] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    kind: 'load' | 'delete';
    save: SaveSummary;
  } | null>(null);
  const lock = useRef(false);
  const busy = pending || view.status === 'saving' || view.status === 'loading';
  const disabled = busy || view.challengeActive || view.status === 'conflict';
  if (
    confirmReload &&
    (view.status !== 'conflict' || view.challengeActive || !view.dirty || busy)
  ) {
    setConfirmReload(false);
  }
  const target = confirmation && view.saves.find((save) => save.id === confirmation.save.id);
  const validConfirmation =
    confirmation && !disabled && target?.revision === confirmation.save.revision
      ? confirmation
      : null;
  // Discard an obsolete confirmation rather than letting it reappear after recovery.
  if (confirmation && !validConfirmation) {
    setConfirmation(null);
  }
  async function run(operation: SaveOperation) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    try {
      await operation();
    } catch {
      /* App reports failures through view status. */
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return (
    <Dialog title="存档管理" onClose={onClose}>
      <p role="status">
        {statusText[view.status]}
        {view.dirty ? ' · 有未保存进度' : ''}
      </p>
      {view.challengeActive && <p>挑战期间无法保存、读取或删除。</p>}
      {view.status === 'conflict' ? (
        <div className="campus-actions">
          <button
            disabled={busy || view.challengeActive}
            onClick={() => (view.dirty ? setConfirmReload(true) : void run(onReload))}
          >
            重新读取
          </button>
          <button disabled={busy} onClick={onCancelConflict}>
            取消
          </button>
          {confirmReload && (
            <div className="campus-confirm" role="group" aria-label="确认重新读取">
              <p>重新读取存档将丢失当前未保存的进度，确定继续吗？</p>
              <button
                disabled={busy || view.challengeActive}
                onClick={() => {
                  setConfirmReload(false);
                  void run(onReload);
                }}
              >
                确认重新读取
              </button>
              <button onClick={() => setConfirmReload(false)}>取消重新读取</button>
            </div>
          )}
        </div>
      ) : (
        <>
          <button disabled={disabled} onClick={() => void run(onSave)}>
            手动保存
          </button>
          {view.saves.length === 0 && <p>暂无存档</p>}
          {view.saves.map((save) => (
            <div className="campus-card" key={save.id}>
              <strong>{save.name}</strong>
              <p>存档 ID：{save.id}</p>
              <p>
                {save.semester} · 第{save.day}天 · {save.time}
              </p>
              <p>保存时间 {save.updatedAt}</p>
              <div className="campus-actions">
                <button
                  disabled={disabled}
                  onClick={() => setConfirmation({ kind: 'load', save: { ...save } })}
                >
                  读取
                </button>
                <button
                  disabled={disabled}
                  onClick={() => setConfirmation({ kind: 'delete', save: { ...save } })}
                >
                  删除
                </button>
              </div>
            </div>
          ))}
        </>
      )}
      {validConfirmation && (
        <div className="campus-confirm" role="group" aria-label="确认操作">
          <p>
            确认{validConfirmation.kind === 'load' ? '读取' : '删除'}「{validConfirmation.save.name}
            」吗？
          </p>
          <button
            onClick={() => {
              const item = validConfirmation;
              setConfirmation(null);
              void run(() => (item.kind === 'load' ? onLoad(item.save) : onDelete(item.save)));
            }}
          >
            确认
          </button>
          <button onClick={() => setConfirmation(null)}>取消操作</button>
        </div>
      )}
    </Dialog>
  );
}

export type ChallengeInvitation = {
  courseName: string;
  game: { kind: '2048'; targetTile: number } | { kind: 'runner'; durationSeconds: number };
};
export function ChallengeInvite({
  invitation,
  onAccept,
  onDecline,
}: {
  invitation: ChallengeInvitation;
  onAccept: () => 'started' | 'checkpoint-failed' | Promise<'started' | 'checkpoint-failed'>;
  onDecline: () => void;
}) {
  const locked = useRef(false);
  const [acceptState, setAcceptState] = useState<
    'idle' | 'pending' | 'failed' | 'started' | 'unknown'
  >('idle');
  async function accept() {
    if (locked.current) return;
    locked.current = true;
    setAcceptState('pending');
    try {
      const result = await onAccept();
      if (result === 'checkpoint-failed') {
        locked.current = false;
        setAcceptState('failed');
      } else {
        setAcceptState('started');
      }
    } catch {
      setAcceptState('unknown');
    }
  }
  function choose(action: () => void) {
    if (!locked.current) {
      locked.current = true;
      action();
    }
  }
  const game = invitation.game;
  return (
    <Dialog title="课堂挑战" onClose={() => choose(onDecline)}>
      <p>
        {invitation.courseName} · {game.kind === '2048' ? '2048' : '火柴人跑酷'}
      </p>
      <p>
        {game.kind === '2048'
          ? `合成一个${game.targetTile}方块`
          : `坚持${game.durationSeconds}秒而不碰撞障碍物`}
      </p>
      <p>{game.kind === '2048' ? '使用方向键移动方块。' : '按空格键跳跃。'}</p>
      <div className="campus-actions">
        <button
          disabled={
            acceptState === 'pending' || acceptState === 'started' || acceptState === 'unknown'
          }
          onClick={() => void accept()}
        >
          接受挑战
        </button>
        <button
          disabled={
            acceptState === 'pending' || acceptState === 'started' || acceptState === 'unknown'
          }
          onClick={() => choose(onDecline)}
        >
          放弃挑战
        </button>
      </div>
      {acceptState === 'failed' && <p role="status">保存检查点失败，请重试或关闭邀请。</p>}
      {acceptState === 'unknown' && <p role="status">挑战启动状态无法确认，请等待应用处理。</p>}
    </Dialog>
  );
}

export function ChallengeResultView({
  score,
  outcome,
  rewards,
  saveStatus,
  onRetrySave,
  onClose,
}: {
  score: number;
  outcome: 'success' | 'failure';
  rewards: readonly { label: string; value: number }[];
  saveStatus: 'idle' | 'saving' | 'saved' | 'save-failed';
  onRetrySave: SaveOperation;
  onClose: () => void;
}) {
  const lock = useRef(false);
  const [retrying, setRetrying] = useState(false);
  async function retry() {
    if (lock.current || saveStatus !== 'save-failed') return;
    lock.current = true;
    setRetrying(true);
    try {
      await onRetrySave();
    } catch {
      /* App retains the failure status. */
    } finally {
      lock.current = false;
      setRetrying(false);
    }
  }
  return (
    <Dialog title="挑战结果" onClose={onClose}>
      <p>{outcome === 'success' ? '挑战成功' : '挑战失败'}</p>
      <p>小游戏表现 {score}</p>
      <h3>课程奖励</h3>
      {rewards.length ? (
        rewards.map((reward, index) => (
          <p key={index}>
            {reward.label} {reward.value >= 0 ? '+' : ''}
            {reward.value}
          </p>
        ))
      ) : (
        <p>暂无奖励</p>
      )}
      {(saveStatus === 'saving' || retrying) && <p role="status">保存中</p>}
      {saveStatus === 'saved' && !retrying && <p role="status">已保存</p>}
      {saveStatus === 'save-failed' && !retrying && (
        <p role="status">保存失败，奖励仍显示在这里。</p>
      )}
      {(saveStatus === 'save-failed' || retrying) && (
        <button disabled={retrying || saveStatus !== 'save-failed'} onClick={() => void retry()}>
          重试保存
        </button>
      )}
    </Dialog>
  );
}
