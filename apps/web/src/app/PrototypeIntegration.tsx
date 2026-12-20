import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  createGameplay,
  checkInStart,
  checkInEnd,
  prepareRecovery,
  type ChallengeConfig,
  type RewardResult,
  type Snapshot,
} from '../gameplay/p0';
import { createLocalSaveRepository } from '../infrastructure/localSaveRepository';
import { MiniGameManager, defaultChallengeOptions } from '../minigames/MiniGameManager';
import { MiniGameHost } from '../minigames/MiniGameHost';
import { CampusUI, type CampusData } from '../ui/CampusUI';
import type { GameApplication } from './GameApplication';

const saveId = 'integration-playtest';
const time = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** Temporary composition of existing candidate interfaces; no shared contract is implied. */
export function PrototypeIntegration({ application }: { application: GameApplication }) {
  const [gameplay] = useState(() => {
    const result = createGameplay({ rules: { checkInWindowMinutes: 11 } });
    if (!result.ok) throw new Error('Unable to initialize gameplay');
    return result.data;
  });
  const [manager] = useState(() => new MiniGameManager());
  const [repository] = useState(() => createLocalSaveRepository());
  const [, setRevision] = useState<number | null>(null);
  const revisionRef = useRef<number | null>(null);
  const pendingWrite = useRef<Parameters<typeof repository.save>[0] | null>(null);
  const uncertainWrite = useRef(false);
  const saveQueued = useRef(false);
  const [status, setStatus] = useState('尚未保存');
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveErrorRef = useRef<string | null>(null);
  const [confirmReload, setConfirmReload] = useState(false);
  const [deferSaveRecovery, setDeferSaveRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [gameOpen, setGameOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [offer, setOffer] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<Readonly<ChallengeConfig> | null>(null);
  const challengeRef = useRef<Readonly<ChallengeConfig> | null>(null);
  const [reward, setReward] = useState<Readonly<RewardResult> | null>(null);
  const [challengeSave, setChallengeSave] = useState<'idle' | 'saving' | 'failed' | 'saved'>(
    'idle',
  );
  const releaseLock = useRef<(() => void) | null>(null);
  const repositoryGeneration = useRef(0);
  const challengePhase = useRef<'none' | 'checkpoint' | 'playing' | 'reward' | 'error'>('none');
  const [showTasks, setShowTasks] = useState(false);
  const snapshot = useSyncExternalStore(
    gameplay.stateReader.subscribe,
    gameplay.stateReader.getState,
  );
  useSyncExternalStore(manager.subscribe, manager.getRevision);
  const location = useSyncExternalStore(
    application.subscribeInteractionLocation,
    application.getInteractionLocation,
  );
  const mode = useSyncExternalStore(application.subscribeMode, application.getMode);

  useEffect(() => {
    application.setGameplayClock(gameplay);
    return () => application.setGameplayClock(undefined);
  }, [application, gameplay]);

  useEffect(() => {
    const lifecycle = repositoryGeneration;
    const generation = ++lifecycle.current;
    return () => {
      releaseLock.current?.();
      releaseLock.current = null;
      queueMicrotask(() => {
        if (lifecycle.current === generation) repository.close();
      });
    };
  }, [repository]);

  useEffect(() =>
    gameplay.subscribeEvents((event) => {
      if (event.type === 'game.dayEnded' || event.type === 'semester.completed') {
        queueMicrotask(() => {
          void autoSave();
        });
      }
    }),
  );

  useEffect(() => {
    let pausedByFocus = false;
    const synchronize = () => {
      if (application.isFocusPaused()) {
        if (manager.getState() === 'running') {
          pausedByFocus = true;
          manager.pause();
        }
      } else if (pausedByFocus) {
        pausedByFocus = false;
        if (manager.getState() === 'paused') manager.resume();
      }
    };
    const unsubscribe = application.subscribeFocusPause(synchronize);
    const unsubscribeManager = manager.subscribe(synchronize);
    synchronize();
    return () => {
      unsubscribe();
      unsubscribeManager();
    };
  }, [application, manager]);

  const writeCheckpoint = useCallback(async () => {
    const world = application.getWorldSnapshot();
    if (!world) {
      saveErrorRef.current = 'WORLD_NOT_READY';
      setSaveError('WORLD_NOT_READY');
      setStatus('保存失败：场景未就绪');
      return false;
    }
    const request = pendingWrite.current ?? {
      saveId,
      name: '联调试玩',
      expectedRevision: revisionRef.current,
      data: {
        schemaVersion: 1,
        contentVersion: 'integration-playtest-1',
        appWriteId: crypto.randomUUID(),
        world,
        game: gameplay.getSnapshot(),
      },
    };
    pendingWrite.current = request;
    setStatus('保存中');
    const result = await repository.save(request);
    if (!result.ok) {
      if (result.error.code === 'INTERNAL_ERROR') uncertainWrite.current = true;
      saveErrorRef.current = result.error.code;
      setSaveError(result.error.code);
      setStatus(
        result.error.code === 'SAVE_CONFLICT' || result.error.code === 'SAVE_ID_CONFLICT'
          ? '存档冲突，请先读取'
          : `保存失败：${result.error.code}`,
      );
      return false;
    }
    revisionRef.current = result.data.revision;
    pendingWrite.current = null;
    uncertainWrite.current = false;
    setSaveError(null);
    saveErrorRef.current = null;
    setRevision(result.data.revision);
    setStatus('上次保存成功');
    return true;
  }, [application, gameplay, repository]);

  async function autoSave() {
    if (busyRef.current || saveErrorRef.current) {
      saveQueued.current = true;
      return;
    }
    saveQueued.current = false;
    if (!navigator.locks) {
      saveErrorRef.current = 'LOCK_UNAVAILABLE';
      setSaveError('LOCK_UNAVAILABLE');
      setStatus('保存失败：浏览器不支持独占锁');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    const previousMode = application.getMode();
    if (previousMode === 'EXPLORING') application.setMode('LOADING');
    try {
      await navigator.locks.request(
        'campus-tales-integration-save',
        { ifAvailable: true },
        async (lock) => {
          if (!lock) {
            saveErrorRef.current = 'LOCK_UNAVAILABLE';
            setSaveError('LOCK_UNAVAILABLE');
            setStatus('保存失败：存档正被其他页面使用');
            return;
          }
          await writeCheckpoint();
        },
      );
    } catch {
      if (pendingWrite.current) uncertainWrite.current = true;
      saveErrorRef.current = 'INTERNAL_ERROR';
      setSaveError('INTERNAL_ERROR');
      setStatus('保存失败，请核对后重试');
    } finally {
      if (previousMode === 'EXPLORING') application.setMode('EXPLORING');
      busyRef.current = false;
      setBusy(false);
      if (saveQueued.current && !saveErrorRef.current)
        queueMicrotask(() => {
          void autoSave();
        });
    }
  }

  async function retryAutoSave() {
    if (busyRef.current || !navigator.locks) return;
    try {
      await navigator.locks.request(
        'campus-tales-integration-save',
        { ifAvailable: true },
        async (lock) => {
          if (!lock) {
            setStatus('存档正被其他页面使用');
            return;
          }
          if (pendingWrite.current) await retryCheckedCheckpoint();
          else {
            busyRef.current = true;
            setBusy(true);
            try {
              await writeCheckpoint();
            } finally {
              busyRef.current = false;
              setBusy(false);
            }
          }
        },
      );
      if (saveQueued.current && !saveErrorRef.current)
        queueMicrotask(() => {
          void autoSave();
        });
    } catch {
      setStatus('核对失败，请重试');
    }
  }

  const saveChallenge = useCallback(async () => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setChallengeSave('saving');
    let saved = false;
    try {
      saved = await writeCheckpoint();
    } catch {
      if (pendingWrite.current) uncertainWrite.current = true;
      saveErrorRef.current = 'INTERNAL_ERROR';
      setSaveError('INTERNAL_ERROR');
      setStatus('保存失败');
    }
    setChallengeSave(saved ? 'saved' : 'failed');
    busyRef.current = false;
    setBusy(false);
    return saved;
  }, [writeCheckpoint]);

  async function launchCheckpoint() {
    const current = challengeRef.current;
    if (!current || challengePhase.current !== 'checkpoint') return;
    const saved = await saveChallenge();
    if (!saved) return;
    startSavedChallenge();
  }

  function startSavedChallenge() {
    const current = challengeRef.current;
    if (!current || challengePhase.current !== 'checkpoint') return;
    const confirmed = gameplay.commands.confirmChallengeCheckpoint(current.challengeId);
    if (!confirmed.ok) {
      setChallengeSave('failed');
      setStatus(`启动失败：${confirmed.error.code}`);
      return;
    }
    try {
      manager.initialize({
        challengeId: current.challengeId,
        courseId: current.courseId,
        courseSessionId: current.courseSessionId,
        gameId: current.gameId,
        options: {
          ...defaultChallengeOptions,
          seed: current.randomSeed,
          target: current.target2048,
          duration: current.durationSeconds ?? defaultChallengeOptions.duration,
        },
      });
      application.setMode('EXPLORING');
      application.setMode('MINIGAME');
      challengePhase.current = 'playing';
      setChallengeSave('idle');
      manager.start();
      setGameOpen(true);
      setOffer(null);
    } catch {
      challengePhase.current = 'checkpoint';
      if (application.getMode() === 'MINIGAME') {
        application.setMode('EXPLORING');
        application.setMode('DIALOGUE');
      }
      setChallengeSave('failed');
      setStatus('挑战启动失败，请读取已保存的检查点');
    }
  }

  async function retryCheckedCheckpoint() {
    const pending = pendingWrite.current;
    if (!pending || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const latest = await repository.load(saveId);
      if (!latest.ok && latest.error.code !== 'SAVE_NOT_FOUND') {
        setStatus(`核对失败：${latest.error.code}`);
        return;
      }
      if (
        uncertainWrite.current &&
        latest.ok &&
        latest.data.revision === (pending.expectedRevision ?? 0) + 1 &&
        JSON.stringify(latest.data.data) === JSON.stringify(pending.data)
      ) {
        revisionRef.current = latest.data.revision;
        setRevision(latest.data.revision);
        pendingWrite.current = null;
        uncertainWrite.current = false;
        saveErrorRef.current = null;
        setSaveError(null);
        setStatus('上次保存成功');
        if (challengePhase.current === 'checkpoint') startSavedChallenge();
        else if (challengePhase.current === 'reward') {
          setChallengeSave('saved');
          releaseLock.current?.();
          releaseLock.current = null;
        }
      } else if (
        (latest.ok && latest.data.revision === pending.expectedRevision) ||
        (!latest.ok && latest.error.code === 'SAVE_NOT_FOUND' && pending.expectedRevision === null)
      ) {
        uncertainWrite.current = false;
        busyRef.current = false;
        setBusy(false);
        if (challengePhase.current === 'checkpoint') await launchCheckpoint();
        else {
          const saved = await saveChallenge();
          if (saved) {
            releaseLock.current?.();
            releaseLock.current = null;
          }
        }
      } else {
        setSaveError('SAVE_CONFLICT');
        saveErrorRef.current = 'SAVE_CONFLICT';
        setStatus('存档冲突，请先读取');
      }
    } catch {
      setStatus('核对失败，请重试');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  useEffect(
    () =>
      manager.onFinished((result) => {
        if (challengePhase.current !== 'playing') return;
        const settled = gameplay.commands.settleMiniGame(
          result as Parameters<typeof gameplay.commands.settleMiniGame>[0],
        );
        challengePhase.current = 'reward';
        if (!settled.ok) {
          challengePhase.current = 'error';
          setStatus(`结算失败：${settled.error.code}`);
          setChallengeSave('failed');
          return;
        }
        setReward(settled.data);
        void saveChallenge().then((saved) => {
          if (saved) {
            releaseLock.current?.();
            releaseLock.current = null;
          }
        });
      }),
    [manager, gameplay, saveChallenge],
  );

  function currentLocation(): string | null {
    return application.getInteractionLocation()?.businessLocationId ?? null;
  }

  function checkIn() {
    if (application.getMode() !== 'EXPLORING' || busyRef.current || saveErrorRef.current) return;
    const locationId = currentLocation();
    const now = gameplay.stateReader.getState();
    const session = now.courses.timetable.sessions.find(
      (s) =>
        s.day === now.clock.day &&
        s.locationId === locationId &&
        checkInStart(s) <= now.clock.minuteOfDay &&
        checkInEnd(s, now.rules) > now.clock.minuteOfDay &&
        now.courses.records.find((r) => r.sessionId === s.sessionId)?.attendance === 'pending',
    );
    if (!locationId || !session) {
      setNotice('请在上课时间到对应教学地点签到');
      return;
    }
    const result = gameplay.commands.checkIn(session.sessionId, { locationId });
    if (!result.ok) {
      setNotice(`签到失败：${result.error.code}`);
      return;
    }
    setNotice(`签到成功，知识 +${result.data.knowledgeGained}`);
    if (result.data.offer) {
      setOffer(session.sessionId);
      application.setMode('DIALOGUE');
    }
    void autoSave();
  }

  function lifeAction(action: 'meal' | 'rest') {
    if (application.getMode() !== 'EXPLORING' || busyRef.current || saveErrorRef.current) return;
    const locationId = currentLocation();
    if (!locationId) {
      setNotice('请先接近对应地点');
      return;
    }
    const result =
      action === 'meal'
        ? gameplay.commands.buyFood('meal', { locationId })
        : gameplay.commands.rest({ locationId });
    setNotice(
      result.ok ? (action === 'meal' ? '用餐成功' : '休息成功') : `操作失败：${result.error.code}`,
    );
    if (result.ok) void autoSave();
  }

  useEffect(() => {
    const unsubscribe = application.onInteractionRequested((target) => {
      if (target.action === 'checkIn') checkIn();
      else lifeAction(target.action);
    });
    const keydown = (event: KeyboardEvent) => {
      if (
        event.repeat ||
        event.key.toLowerCase() !== 'e' ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        (event.target instanceof HTMLElement && event.target.isContentEditable)
      )
        return;
      if (application.requestInteraction()) event.preventDefault();
    };
    window.addEventListener('keydown', keydown);
    return () => {
      unsubscribe();
      window.removeEventListener('keydown', keydown);
    };
  });

  function acceptOffer() {
    if (!offer || busyRef.current || saveErrorRef.current || !navigator.locks) {
      if (!navigator.locks) setStatus('浏览器不支持独占锁');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    void navigator.locks
      .request('campus-tales-integration-save', { ifAvailable: true }, async (lock) => {
        if (!lock) {
          setStatus('存档正被其他页面使用');
          busyRef.current = false;
          setBusy(false);
          return;
        }
        const accepted = gameplay.commands.acceptChallenge(offer);
        if (!accepted.ok) {
          setStatus(`挑战失败：${accepted.error.code}`);
          busyRef.current = false;
          setBusy(false);
          return;
        }
        challengeRef.current = accepted.data;
        setChallenge(accepted.data);
        challengePhase.current = 'checkpoint';
        busyRef.current = false;
        setBusy(false);
        await new Promise<void>((resolve) => {
          releaseLock.current = resolve;
          void launchCheckpoint();
        });
      })
      .catch(() => {
        busyRef.current = false;
        setBusy(false);
        setStatus('存档锁获取失败');
      });
  }

  // The challenge holds the Web Lock until settlement. Reuse it for recovery;
  // attempting to acquire it again here would deadlock against our own session.
  async function reloadAfterConflict() {
    if (busyRef.current || !navigator.locks) return;
    busyRef.current = true;
    setBusy(true);
    const previousMode = application.getMode();
    const recover = async () => {
      const loaded = await repository.load(saveId);
      if (!loaded.ok) {
        setStatus(`读取失败：${loaded.error.code}`);
        return false;
      }
      if (loaded.data.data.contentVersion !== 'integration-playtest-1') {
        setStatus('读取失败：内容版本不兼容');
        return false;
      }
      const prepared = prepareRecovery(loaded.data.data.game);
      if (!prepared.ok) {
        setStatus(`读取失败：${prepared.error.code}`);
        return false;
      }
      const oldWorld = application.getWorldSnapshot();
      if (!oldWorld) {
        setStatus('读取失败：场景未就绪');
        return false;
      }
      if (previousMode !== 'EXPLORING') application.setMode('EXPLORING');
      if (!application.setMode('LOADING')) {
        setStatus('读取失败：当前状态无法恢复');
        return false;
      }
      if (!application.restoreWorldSnapshot(loaded.data.data.world)) {
        application.setMode('EXPLORING');
        if (previousMode !== 'EXPLORING') application.setMode(previousMode);
        setStatus('读取失败：位置无效');
        return false;
      }
      const restored = gameplay.restoreSnapshot(prepared.data, true);
      if (!restored.ok) {
        application.restoreWorldSnapshot(oldWorld);
        application.setMode('EXPLORING');
        if (previousMode !== 'EXPLORING') application.setMode(previousMode);
        setStatus(`读取失败：${restored.error.code}`);
        return false;
      }
      revisionRef.current = loaded.data.revision;
      pendingWrite.current = null;
      uncertainWrite.current = false;
      saveQueued.current = false;
      setRevision(loaded.data.revision);
      setSaveError(null);
      saveErrorRef.current = null;
      const interrupted = (loaded.data.data.game as unknown as Snapshot).courses.records.some(
        (record) =>
          record.challengeStatus === 'in-progress' || record.challengeStatus === 'offered',
      );
      const persisted = !interrupted || (await writeCheckpoint());
      setStatus(persisted ? '已读取本地存档' : '已读取，但中断状态保存失败');
      challengePhase.current = 'none';
      challengeRef.current = null;
      setChallenge(null);
      setOffer(null);
      setReward(null);
      setGameOpen(false);
      setChallengeSave('idle');
      setConfirmReload(false);
      application.setMode('EXPLORING');
      releaseLock.current?.();
      releaseLock.current = null;
      return true;
    };
    try {
      if (releaseLock.current) await recover();
      else
        await navigator.locks.request(
          'campus-tales-integration-save',
          { ifAvailable: true },
          async (lock) => {
            if (!lock) {
              setStatus('存档正被其他页面使用');
              return;
            }
            await recover();
          },
        );
    } catch {
      setStatus('读取失败，请重试');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function leaveFailedCheckpoint() {
    const current = challengeRef.current;
    // Conflicts prove this attempted write was not committed. For an unknown I/O
    // outcome, recovery must read the slot before abandoning the reservation.
    if (
      !current ||
      uncertainWrite.current ||
      !['SAVE_CONFLICT', 'SAVE_ID_CONFLICT'].includes(saveError ?? '')
    )
      return;
    const abandoned = gameplay.commands.abandonPendingChallenge(
      current.challengeId,
      'player-abandoned',
    );
    if (!abandoned.ok) {
      setStatus(`退出失败：${abandoned.error.code}`);
      return;
    }
    challengePhase.current = 'none';
    pendingWrite.current = null;
    challengeRef.current = null;
    setChallenge(null);
    setOffer(null);
    setChallengeSave('idle');
    setStatus('存档冲突：当前进度未保存，请读取存档后再保存');
    setDeferSaveRecovery(true);
    releaseLock.current?.();
    releaseLock.current = null;
    application.setMode('EXPLORING');
  }

  const names = new Map(snapshot.courses.timetable.names.map((item) => [item.courseId, item.name]));
  const courses = snapshot.courses.timetable.sessions.map((session) => ({
    id: session.sessionId,
    day: session.day,
    name: names.get(session.courseId) ?? session.courseId,
    time: time(session.startMinute),
    place: session.locationId === 'teaching' ? '教学实验综合楼' : '学生活动中心',
    attendance: ({ pending: '未签到', attended: '已签到', absent: '缺勤' } as const)[
      snapshot.courses.records.find((record) => record.sessionId === session.sessionId)
        ?.attendance ?? 'pending'
    ],
  }));
  const next = courses.find(
    (course, i) =>
      course.day === snapshot.clock.day &&
      snapshot.courses.timetable.sessions[i]!.startMinute >= snapshot.clock.minuteOfDay,
  );
  const data: CampusData = {
    semester: `第${snapshot.semester.semesterNumber}学期`,
    day: snapshot.clock.day,
    weekday: `星期${'一二三四五六日'[(snapshot.clock.day - 1) % 7]}`,
    time: time(snapshot.clock.minuteOfDay),
    location: '沙河校区',
    ...snapshot.resources,
    experience: snapshot.resources.campusExp,
    saveStatus: status,
    courses,
    nextCourse: next ? `${next.name} ${next.time}` : '今天暂无',
    progress: snapshot.courses.progress.map((item) => ({
      name: names.get(item.courseId) ?? item.courseId,
      knowledge: item.knowledge,
      mastered: item.knowledge >= 100,
    })),
  };

  function start(gameId: '2048' | 'runner') {
    if (busyRef.current || application.getMode() !== 'EXPLORING') return;
    const id = crypto.randomUUID();
    manager.initialize({
      challengeId: id,
      courseId: 'practice',
      courseSessionId: id,
      gameId,
      options: { ...defaultChallengeOptions, seed: crypto.getRandomValues(new Uint32Array(1))[0]! },
    });
    if (!application.setMode('MINIGAME')) return;
    setGameOpen(true);
    manager.start();
  }
  function closeGame() {
    if (manager.getState() === 'running' || manager.getState() === 'paused') manager.abort();
    if (challengePhase.current !== 'none' && challengeSave !== 'saved') return;
    setGameOpen(false);
    challengePhase.current = 'none';
    challengeRef.current = null;
    setChallenge(null);
    setReward(null);
    setChallengeSave('idle');
    application.setMode('EXPLORING');
  }

  async function storage(action: 'save' | 'load') {
    if (busyRef.current || application.getMode() !== 'EXPLORING') return;
    if (saveErrorRef.current) {
      setDeferSaveRecovery(false);
      return;
    }
    if (action === 'save') await autoSave();
    else await reloadAfterConflict();
  }

  const currentClass =
    location?.action === 'checkIn' &&
    snapshot.courses.timetable.sessions.find(
      (session) =>
        session.day === snapshot.clock.day &&
        session.locationId === location.businessLocationId &&
        checkInStart(session) <= snapshot.clock.minuteOfDay &&
        checkInEnd(session, snapshot.rules) > snapshot.clock.minuteOfDay &&
        snapshot.courses.records.find((record) => record.sessionId === session.sessionId)
          ?.attendance === 'pending',
    );

  const saveRecovery = (
    <>
      <p>{status}。当前进度尚未确认保存。</p>
      <button disabled={busy} onClick={() => void retryAutoSave()}>
        核对后重试保存
      </button>
      {!confirmReload ? (
        <button disabled={busy} onClick={() => setConfirmReload(true)}>
          读取最新存档
        </button>
      ) : (
        <>
          <p>读取将放弃当前尚未保存的进度。</p>
          <button disabled={busy} onClick={() => void reloadAfterConflict()}>
            确认读取并放弃当前进度
          </button>
          <button disabled={busy} onClick={() => setConfirmReload(false)}>
            取消读取
          </button>
        </>
      )}
    </>
  );

  return (
    <>
      <div className="prototype-hud">
        <CampusUI
          data={data}
          onPanelChange={(open) => application.setMode(open ? 'PAUSED' : 'EXPLORING')}
          onAction={(action) =>
            action === 'tasks'
              ? setShowTasks((value) => !value)
              : setNotice('使用右侧保存、读取和签到按钮')
          }
        />
      </div>
      <div
        className="prototype-actions"
        onKeyDown={(event) => event.stopPropagation()}
        onKeyUp={(event) => event.stopPropagation()}
      >
        <strong>联调试玩</strong>
        {saveError && <button onClick={() => setDeferSaveRecovery(false)}>处理未保存进度</button>}
        <button disabled={busy || gameOpen} onClick={() => start('2048')}>
          练习 2048
        </button>
        <button disabled={busy || gameOpen} onClick={() => start('runner')}>
          练习跑酷
        </button>
        <button disabled={busy || gameOpen} onClick={() => void storage('save')}>
          保存
        </button>
        <button disabled={busy || gameOpen} onClick={() => void storage('load')}>
          读取
        </button>
        <span role="status">{notice}</span>
        {showTasks && (
          <div>
            今日任务：签到 {snapshot.days[snapshot.clock.day - 1]?.attended ? '已完成' : '未完成'} ·
            吃饭 {snapshot.days[snapshot.clock.day - 1]?.meals ? '已完成' : '未完成'} · 休息{' '}
            {snapshot.days[snapshot.clock.day - 1]?.rests ? '已完成' : '未完成'}
          </div>
        )}
      </div>
      {location && mode === 'EXPLORING' && !busy && !gameOpen && !offer && (
        <div className="prototype-interaction" role="status">
          <strong>{location.name}</strong>
          <span>已进入交互范围</span>
          {location.action === 'checkIn' && (
            <span>{currentClass ? '当前有课程可以签到' : '当前没有可签到的课程'}</span>
          )}
          {notice && <span>{notice}</span>}
          <button onClick={() => application.requestInteraction()}>
            <kbd>E</kbd>{' '}
            {location.action === 'checkIn'
              ? '课程签到'
              : location.action === 'meal'
                ? '用餐'
                : '休息'}
          </button>
        </div>
      )}
      {offer && (
        <div className="prototype-game">
          <div className="prototype-game-card">
            <h2>课堂挑战</h2>
            <p>
              {challenge ? '先保存挑战检查点，保存成功后开始。' : '签到成功，是否接受课堂挑战？'}
            </p>
            {!challenge && (
              <>
                <button disabled={busy || !!saveError} onClick={acceptOffer}>
                  接受挑战
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    const result = gameplay.commands.skipChallenge(offer);
                    if (result.ok) {
                      setOffer(null);
                      application.setMode('EXPLORING');
                      if (!saveErrorRef.current) void autoSave();
                    } else setStatus(`操作失败：${result.error.code}`);
                  }}
                >
                  放弃挑战
                </button>
              </>
            )}
            {!challenge && saveError && saveRecovery}
            {challenge && challengeSave === 'failed' && (
              <>
                <p>{status}</p>
                <button disabled={busy} onClick={() => void retryCheckedCheckpoint()}>
                  核对后重试保存
                </button>
                <p>读取存档会放弃本次尚未保存的进度。</p>
                {!confirmReload ? (
                  <button disabled={busy} onClick={() => setConfirmReload(true)}>
                    读取最新存档
                  </button>
                ) : (
                  <>
                    <button disabled={busy} onClick={() => void reloadAfterConflict()}>
                      确认读取并放弃当前进度
                    </button>
                    <button disabled={busy} onClick={() => setConfirmReload(false)}>
                      取消读取
                    </button>
                  </>
                )}
                {!uncertainWrite.current &&
                  ['SAVE_CONFLICT', 'SAVE_ID_CONFLICT'].includes(saveError ?? '') && (
                    <button disabled={busy} onClick={leaveFailedCheckpoint}>
                      放弃挑战并返回校园
                    </button>
                  )}
              </>
            )}
          </div>
        </div>
      )}
      {saveError && !offer && !gameOpen && !deferSaveRecovery && (
        <div className="prototype-game">
          <div className="prototype-game-card">
            <h2>存档未完成</h2>
            {saveRecovery}
            <button disabled={busy} onClick={() => setDeferSaveRecovery(true)}>
              稍后处理，返回校园
            </button>
          </div>
        </div>
      )}
      {gameOpen && (
        <div className="prototype-game">
          <div className="prototype-game-card">
            <p>{challenge ? '课堂正式挑战' : '练习模式：结果不计入课程奖励'}</p>
            <MiniGameHost manager={manager} focusManagedExternally />
            {reward && (
              <p>
                结算：知识 +{reward.knowledgeGained}，校园经验 +{reward.campusExpGained}；
                {challengeSave === 'saved'
                  ? '已保存到本地'
                  : challengeSave === 'saving'
                    ? '保存中'
                    : '保存失败'}
              </p>
            )}
            {challenge && !reward && challengeSave === 'failed' && (
              <>
                <p>{status}，可以读取最近一次保存的检查点。</p>
                {!confirmReload ? (
                  <button disabled={busy} onClick={() => setConfirmReload(true)}>
                    读取最新存档
                  </button>
                ) : (
                  <>
                    <button disabled={busy} onClick={() => void reloadAfterConflict()}>
                      确认读取并放弃当前进度
                    </button>
                    <button disabled={busy} onClick={() => setConfirmReload(false)}>
                      取消读取
                    </button>
                  </>
                )}
              </>
            )}
            {reward && challengeSave === 'failed' && (
              <>
                <p>奖励尚未保存。读取存档将放弃本次未保存的奖励。</p>
                <button disabled={busy} onClick={() => void retryCheckedCheckpoint()}>
                  核对后重试保存奖励
                </button>
                {!confirmReload ? (
                  <button disabled={busy} onClick={() => setConfirmReload(true)}>
                    读取最新存档
                  </button>
                ) : (
                  <>
                    <button disabled={busy} onClick={() => void reloadAfterConflict()}>
                      确认读取并放弃当前进度
                    </button>
                    <button disabled={busy} onClick={() => setConfirmReload(false)}>
                      取消读取
                    </button>
                  </>
                )}
              </>
            )}
            <button onClick={closeGame}>返回校园</button>
          </div>
        </div>
      )}
    </>
  );
}
