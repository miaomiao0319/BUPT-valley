import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { P1_RULES, type P1ChallengeConfig } from '../gameplay/p0';
import './campus.css';

// Presentation-only inputs and callbacks until the shared App ports are frozen.
export type SaveStatus =
  | 'idle'
  | 'saving'
  | 'saved'
  | 'save-failed'
  | 'loading'
  | 'load-failed'
  | 'conflict'
  | 'verifying';
export type SaveErrorCode =
  | 'SAVE_NOT_FOUND'
  | 'SAVE_ID_CONFLICT'
  | 'SAVE_CONFLICT'
  | 'INVALID_SAVE_DATA'
  | 'UNSUPPORTED_SAVE_VERSION'
  | 'VALIDATION_ERROR'
  | 'INTERNAL_ERROR';

const saveErrorText: Record<SaveErrorCode, string> = {
  SAVE_NOT_FOUND: '找不到该存档，请重新查询。',
  SAVE_ID_CONFLICT: '该存档 ID 已被使用，请检查现有存档。',
  SAVE_CONFLICT: '存档已在其他会话更新。',
  INVALID_SAVE_DATA: '存档数据损坏或无效。',
  UNSUPPORTED_SAVE_VERSION: '该存档版本不兼容。',
  VALIDATION_ERROR: '存档请求无效。',
  INTERNAL_ERROR: '存储操作失败，请查看当前操作状态。',
};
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
  lastSavedAt?: number | null;
  challengeActive: boolean;
  saves: readonly SaveSummary[];
  errorCode?: SaveErrorCode;
}
type SaveOperation = () => Promise<void> | void;

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose?: (() => void) | undefined;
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
        if (event.key === 'Escape') onClose?.();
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
          {onClose && <button onClick={onClose}>关闭</button>}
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
  onShop,
  onWardrobe,
  onAvatar,
  onPractice,
  onAccount,
  soundEnabled,
  onToggleSound,
  onClose,
  challengeActive,
  saveStatus = 'idle',
}: {
  onResume: () => void;
  onSave: () => void;
  onLoad: () => void;
  onShop?: () => void;
  onWardrobe?: () => void;
  onAvatar?: () => void;
  onPractice?: () => void;
  onAccount?: () => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onClose: () => void;
  challengeActive: boolean;
  saveStatus?: SaveStatus;
}) {
  const saveBlocked =
    challengeActive || ['saving', 'loading', 'verifying', 'conflict'].includes(saveStatus);
  return (
    <Dialog title="游戏菜单" onClose={onClose}>
      <div className="campus-actions">
        <button onClick={onResume}>继续游戏</button>
        <button disabled={saveBlocked} onClick={onSave}>
          保存游戏
        </button>
        <button disabled={challengeActive} onClick={onLoad}>
          读取存档
        </button>
        {onShop && (
          <button disabled={challengeActive} onClick={onShop}>
            服装商店
          </button>
        )}
        {onWardrobe && (
          <button disabled={challengeActive} onClick={onWardrobe}>
            我的衣柜
          </button>
        )}
        {onAvatar && (
          <button disabled={challengeActive} onClick={onAvatar}>
            更换形象
          </button>
        )}
        {onPractice && (
          <button disabled={challengeActive} onClick={onPractice}>
            小游戏练习
          </button>
        )}
        {onAccount && (
          <button disabled={challengeActive} onClick={onAccount}>
            账号与云存档
          </button>
        )}
        {onToggleSound && (
          <button type="button" onClick={onToggleSound}>
            音效：{soundEnabled ? '开' : '关'}
          </button>
        )}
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
  verifying: '正在核实保存结果',
};

export function SaveIndicator({
  status,
  dirty,
  lastSavedAt,
}: Pick<SaveView, 'status' | 'dirty' | 'lastSavedAt'>) {
  if (status === 'idle' && !dirty) return null;
  return (
    <p role="status">
      {status !== 'idle' && statusText[status]}
      {dirty && (status === 'idle' ? '有未保存进度' : ' · 有未保存进度')}
      {lastSavedAt != null &&
        ` · 最近保存 ${new Date(lastSavedAt).toLocaleTimeString('zh-CN', { hour12: false })}`}
    </p>
  );
}

export type StartupView =
  | { status: 'querying' }
  | { status: 'ready'; latestSave?: SaveSummary }
  | { status: 'failed'; errorCode: SaveErrorCode };

export type OperationResolution = { requestId: string; outcome: 'failed' | 'completed' };

type SaveRequest = (requestId: string) => Promise<void> | void;

function useSaveRequest(status: SaveStatus, resolution: OperationResolution | null | undefined) {
  const scope = useId();
  const sequence = useRef(0);
  const lock = useRef(false);
  const [request, setRequest] = useState<{
    id: string;
    phase: 'pending' | 'unknown' | OperationResolution['outcome'];
  } | null>(null);

  if (request?.phase === 'unknown') {
    if (resolution?.requestId === request.id) {
      setRequest({ id: request.id, phase: resolution.outcome });
    } else if (resolution === undefined && status === 'verifying') {
      // Legacy callers transfer the lock by publishing the verifying state.
      setRequest(null);
    }
  }

  async function run(operation: SaveRequest) {
    if (lock.current || request?.phase === 'unknown') return;
    lock.current = true;
    const id = `${scope}:${++sequence.current}`;
    setRequest({ id, phase: 'pending' });
    try {
      await operation(id);
      setRequest(null);
    } catch {
      setRequest({ id, phase: 'unknown' });
    } finally {
      lock.current = false;
    }
  }
  return { phase: request?.phase, run };
}

export function GameStartScreen({
  view,
  onNewGame,
  onContinue,
  onManageSaves,
  onRetryQuery,
  resolution,
}: {
  view: StartupView;
  onNewGame: (requestId: string) => Promise<'completed' | 'failed'>;
  onContinue: (saveId: string, requestId: string) => Promise<'completed' | 'failed'>;
  onManageSaves: () => void;
  onRetryQuery: () => void;
  resolution?: OperationResolution | null;
}) {
  const lock = useRef(false);
  const scope = useId();
  const sequence = useRef(0);
  const requestId = useRef('');
  const [request, setRequest] = useState<'creating' | 'loading' | 'verifying' | 'completed' | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const [activeId, setActiveId] = useState('');
  const verified =
    request === 'verifying' && resolution?.requestId === activeId ? resolution.outcome : null;
  const displayRequest =
    verified === 'failed' ? null : verified === 'completed' ? 'completed' : request;
  async function run(
    kind: 'creating' | 'loading',
    operation: (id: string) => Promise<'completed' | 'failed'>,
  ) {
    if (lock.current && !(verified === 'failed' && requestId.current === activeId)) return;
    lock.current = true;
    const id = `${scope}:${++sequence.current}`;
    requestId.current = id;
    setActiveId(id);
    setFailed(false);
    setRequest(kind);
    try {
      if ((await operation(id)) === 'failed' && id === requestId.current) {
        lock.current = false;
        setFailed(true);
        setRequest(null);
      }
    } catch {
      if (id === requestId.current) setRequest('verifying');
    }
  }
  const latest = view.status === 'ready' ? view.latestSave : undefined;
  const busy = displayRequest !== null || view.status === 'querying';
  return (
    <Dialog title="邮苑物语">
      {view.status === 'querying' && <p role="status">正在查询存档</p>}
      {view.status === 'failed' && <p role="alert">{saveErrorText[view.errorCode]}</p>}
      {(failed || verified === 'failed') && view.status !== 'failed' && (
        <p role="alert">未能启动游戏，请重试。</p>
      )}
      {view.status === 'ready' &&
        (latest ? (
          <div className="campus-card">
            <strong>{latest.name}</strong>
            <p>
              {latest.semester} · 第{latest.day}天 · {latest.time}
            </p>
            <p>保存时间 {latest.updatedAt}</p>
          </div>
        ) : (
          <p>没有可继续的存档。</p>
        ))}
      {displayRequest && (
        <p role="status">
          {displayRequest === 'creating'
            ? '正在创建新游戏'
            : displayRequest === 'loading'
              ? '正在读取存档'
              : displayRequest === 'completed'
                ? '已核实成功，正在进入游戏'
                : '正在等待应用核实操作结果'}
        </p>
      )}
      <div className="campus-actions">
        <button disabled={busy} onClick={() => void run('creating', onNewGame)}>
          开始新游戏
        </button>
        <button
          disabled={busy || !latest}
          onClick={() => {
            if (latest) void run('loading', (id) => onContinue(latest.id, id));
          }}
        >
          继续游戏
        </button>
        <button disabled={busy} onClick={onManageSaves}>
          存档管理
        </button>
        {view.status === 'failed' && (
          <button disabled={busy} onClick={onRetryQuery}>
            重新查询
          </button>
        )}
      </div>
    </Dialog>
  );
}

type ConflictRecovery = {
  dirty: boolean;
  onReload: SaveOperation;
  onCancel: () => void;
};

function ConflictActions({
  dirty,
  onReload,
  onCancel,
  busy,
  canReload,
}: ConflictRecovery & {
  busy: boolean;
  canReload: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const unavailable = busy || !canReload;
  if (confirm && (unavailable || !dirty)) setConfirm(false);
  return (
    <>
      <div className="campus-actions">
        <button disabled={unavailable} onClick={() => (dirty ? setConfirm(true) : void onReload())}>
          重新读取
        </button>
        <button
          disabled={busy}
          onClick={() => {
            setConfirm(false);
            onCancel();
          }}
        >
          取消
        </button>
      </div>
      {confirm && !unavailable && (
        <div className="campus-confirm" role="group" aria-label="确认重新读取">
          <p>重新读取存档将丢失当前未保存的进度，确定继续吗？</p>
          <button
            onClick={() => {
              setConfirm(false);
              void onReload();
            }}
          >
            确认重新读取
          </button>
          <button onClick={() => setConfirm(false)}>取消重新读取</button>
        </div>
      )}
    </>
  );
}
export function SavePanel({
  view,
  onSave,
  onLoad,
  onDelete,
  onReload,
  onCancelConflict,
  onClose,
  resolution,
}: {
  view: SaveView;
  onSave?: SaveRequest;
  onLoad: (save: SaveSummary, requestId: string) => Promise<void> | void;
  onDelete: (save: SaveSummary, requestId: string) => Promise<void> | void;
  onReload: SaveRequest;
  onCancelConflict: () => void;
  onClose: () => void;
  resolution?: OperationResolution | null;
}) {
  const request = useSaveRequest(view.status, resolution);
  const [confirmation, setConfirmation] = useState<{
    kind: 'load' | 'delete';
    save: SaveSummary;
  } | null>(null);
  const verifying = view.status === 'verifying' || request.phase === 'unknown';
  const busy =
    request.phase === 'pending' ||
    verifying ||
    view.status === 'saving' ||
    view.status === 'loading';
  const disabled = busy || view.challengeActive || view.status === 'conflict';
  const target = confirmation && view.saves.find((save) => save.id === confirmation.save.id);
  const validConfirmation =
    confirmation && !disabled && target?.revision === confirmation.save.revision
      ? confirmation
      : null;
  // Discard an obsolete confirmation rather than letting it reappear after recovery.
  if (confirmation && !validConfirmation) {
    setConfirmation(null);
  }
  function run(operation: SaveRequest) {
    if (!busy && !view.challengeActive) return request.run(operation);
  }
  return (
    <Dialog title="存档管理" onClose={busy ? undefined : onClose}>
      {request.phase === 'completed' && !busy ? (
        <p role="status">已核实操作完成{view.dirty && ' · 有未保存进度'}</p>
      ) : (
        <SaveIndicator
          status={verifying ? 'verifying' : view.status}
          dirty={view.dirty}
          lastSavedAt={view.lastSavedAt}
        />
      )}
      {request.phase === 'failed' && !busy && <p role="alert">操作未提交，请重试。</p>}
      {view.errorCode && <p role="alert">{saveErrorText[view.errorCode]}</p>}
      {view.challengeActive && <p>挑战期间无法保存、读取或删除。</p>}
      {view.status === 'conflict' ? (
        <ConflictActions
          dirty={view.dirty}
          busy={busy}
          canReload={!view.challengeActive}
          onReload={() => run(onReload)}
          onCancel={onCancelConflict}
        />
      ) : (
        <>
          {onSave && (
            <button disabled={disabled} onClick={() => void run(onSave)}>
              手动保存
            </button>
          )}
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
          {validConfirmation.kind === 'load' && view.dirty && (
            <p>读取存档将丢失当前未保存的进度。</p>
          )}
          <button
            onClick={() => {
              const item = validConfirmation;
              setConfirmation(null);
              void run((id) =>
                item.kind === 'load' ? onLoad(item.save, id) : onDelete(item.save, id),
              );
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
  game:
    | { kind: '2048'; targetTile: number }
    | { kind: 'runner'; durationSeconds: number }
    | { kind: 'snake' }
    | { kind: 'word-whack' };
};
export function invitationForChallenge(
  courseName: string,
  config: Readonly<P1ChallengeConfig>,
): ChallengeInvitation {
  switch (config.gameId) {
    case '2048':
      return { courseName, game: { kind: '2048', targetTile: config.target2048 } };
    case 'runner':
      if (config.durationSeconds === null) throw new Error('Runner requires a duration');
      return { courseName, game: { kind: 'runner', durationSeconds: config.durationSeconds } };
    default:
      return { courseName, game: { kind: config.gameId } };
  }
}
export type ChallengeAcceptance =
  'started' | 'checkpoint-failed' | 'checkpoint-conflict' | 'checkpoint-unconfirmed';

export function ChallengeInvite({
  invitation,
  onAccept,
  onDecline,
  recovery,
  resolution,
}: {
  invitation: ChallengeInvitation;
  onAccept: (requestId: string) => ChallengeAcceptance | Promise<ChallengeAcceptance>;
  onDecline: () => void;
  recovery?: ConflictRecovery;
  resolution?: OperationResolution | null;
}) {
  const locked = useRef(false);
  const scope = useId();
  const sequence = useRef(0);
  const requestId = useRef('');
  const recoveryLock = useRef(false);
  const [recovering, setRecovering] = useState(false);
  const [acceptState, setAcceptState] = useState<
    'idle' | 'pending' | 'failed' | 'started' | 'unknown' | 'conflict'
  >('idle');
  const [activeId, setActiveId] = useState('');
  const verified =
    (acceptState === 'unknown' || acceptState === 'conflict') &&
    !recovering &&
    resolution?.requestId === activeId
      ? resolution.outcome
      : null;
  const displayState =
    verified === 'failed' ? 'failed' : verified === 'completed' ? 'started' : acceptState;
  async function accept() {
    if (locked.current && !(verified === 'failed' && requestId.current === activeId)) return;
    locked.current = true;
    const id = `${scope}:${++sequence.current}`;
    requestId.current = id;
    setActiveId(id);
    setAcceptState('pending');
    try {
      const result = await onAccept(id);
      if (id !== requestId.current) return;
      if (result === 'checkpoint-failed') {
        locked.current = false;
        setAcceptState('failed');
      } else if (result === 'checkpoint-conflict') setAcceptState('conflict');
      else setAcceptState(result === 'started' ? 'started' : 'unknown');
    } catch {
      if (id === requestId.current) setAcceptState('unknown');
    }
  }
  async function recover(operation: SaveOperation) {
    if (recoveryLock.current) return;
    recoveryLock.current = true;
    const id = requestId.current;
    setRecovering(true);
    try {
      await operation();
    } catch {
      if (id === requestId.current) setAcceptState('unknown');
    } finally {
      recoveryLock.current = false;
      setRecovering(false);
    }
  }
  function choose(action: () => void) {
    if (!locked.current || (verified === 'failed' && requestId.current === activeId)) {
      locked.current = true;
      requestId.current = '';
      action();
    }
  }
  const game = invitation.game;
  const info = {
    '2048': [
      '2048',
      game.kind === '2048' ? `合成一个${game.targetTile}方块` : '',
      '使用方向键移动方块。',
    ],
    runner: [
      '火柴人跑酷',
      game.kind === 'runner' ? `坚持${game.durationSeconds}秒而不碰撞障碍物` : '',
      '按空格键跳跃。',
    ],
    snake: [
      '病毒清除贪吃蛇',
      `收集${P1_RULES.snakeTarget}个病毒，无时间限制`,
      '使用方向键移动，避开墙壁、障碍和蛇身。',
    ],
    'word-whack': [
      '英语单词分类打地鼠',
      `${P1_RULES.wordSeconds}秒结束时达到${P1_RULES.wordTarget}分`,
      '点击目标类别的单词。答对加1分，答错扣1分，最低0分。',
    ],
  }[game.kind];
  const disabled = displayState !== 'idle' && displayState !== 'failed';
  return (
    <Dialog title="课堂挑战" onClose={disabled ? undefined : () => choose(onDecline)}>
      <p>
        {invitation.courseName} · {info[0]}
      </p>
      <p>{info[1]}</p>
      <p>{info[2]}</p>
      <div className="campus-actions">
        <button disabled={disabled} onClick={() => void accept()}>
          接受挑战
        </button>
        <button disabled={disabled} onClick={() => choose(onDecline)}>
          放弃挑战
        </button>
      </div>
      {displayState === 'pending' && <p role="status">正在保存挑战检查点</p>}
      {displayState === 'started' && <p role="status">挑战已启动</p>}
      {displayState === 'failed' && <p role="status">保存检查点失败，请重试或关闭邀请。</p>}
      {displayState === 'unknown' && <p role="status">挑战启动状态无法确认，请等待应用处理。</p>}
      {displayState === 'conflict' && (
        <>
          <p role="status">
            {recovering ? '正在处理存档冲突' : '存档发生版本冲突，挑战尚未启动。'}
          </p>
          {recovery && (
            <ConflictActions
              dirty={recovery.dirty}
              busy={recovering}
              canReload
              onReload={() => recover(recovery.onReload)}
              onCancel={() => void recover(recovery.onCancel)}
            />
          )}
        </>
      )}
    </Dialog>
  );
}

export function ChallengeResultView({
  score,
  gameId,
  outcome,
  rewards,
  saveStatus,
  onRetrySave,
  onClose,
  resolution,
}: {
  score: number;
  gameId?: P1ChallengeConfig['gameId'];
  outcome: 'success' | 'failure';
  rewards: readonly { label: string; value: number }[];
  saveStatus: 'idle' | 'saving' | 'saved' | 'save-failed' | 'verifying' | 'conflict';
  onRetrySave: SaveRequest;
  onClose: () => void;
  resolution?: OperationResolution | null;
}) {
  const request = useSaveRequest(saveStatus, resolution);
  const retrying = request.phase === 'pending';
  const displayStatus =
    request.phase === 'unknown'
      ? 'verifying'
      : request.phase === 'completed' && (saveStatus === 'save-failed' || saveStatus === 'idle')
        ? 'saved'
        : request.phase === 'failed' && (saveStatus === 'idle' || saveStatus === 'saved')
          ? 'save-failed'
          : saveStatus;
  return (
    <Dialog title="挑战结果" onClose={onClose}>
      <p>{outcome === 'success' ? '挑战成功' : '挑战失败'}</p>
      <p>
        {gameId === 'snake'
          ? '已清除病毒'
          : gameId === 'word-whack'
            ? '单词挑战得分'
            : '小游戏表现'}{' '}
        {score}
      </p>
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
      {(displayStatus === 'saving' || retrying) && <p role="status">保存中</p>}
      {displayStatus === 'saved' && !retrying && <p role="status">已保存</p>}
      {displayStatus === 'verifying' && <p role="status">正在核实保存结果，奖励仍显示在这里。</p>}
      {displayStatus === 'conflict' && (
        <p role="status">存档版本冲突，奖励仍显示在这里。请在存档管理中处理冲突。</p>
      )}
      {displayStatus === 'save-failed' && !retrying && (
        <p role="status">保存失败，奖励仍显示在这里。</p>
      )}
      {(displayStatus === 'save-failed' || retrying) && (
        <button disabled={retrying} onClick={() => void request.run(onRetrySave)}>
          重试保存
        </button>
      )}
    </Dialog>
  );
}
