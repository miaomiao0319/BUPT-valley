import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  createGameplay,
  prepareRecovery,
  type ChallengeConfig,
  type RewardResult,
  type Snapshot,
} from '../gameplay/p0';
import { createLocalSaveRepository } from '../infrastructure/localSaveRepository';
import { MiniGameManager, defaultChallengeOptions } from '../minigames/MiniGameManager';
import { MiniGameHost } from '../minigames/MiniGameHost';
import { CampusUI, type CampusData } from '../ui/CampusUI';
import { sites, toWorld } from '../world/CampusLayout';
import type { GameApplication } from './GameApplication';

const saveId = 'integration-playtest';
const time = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** Temporary composition of existing candidate interfaces; no shared contract is implied. */
export function PrototypeIntegration({ application }: { application: GameApplication }) {
  const [gameplay] = useState(() => {
    const result = createGameplay();
    if (!result.ok) throw new Error('Unable to initialize gameplay');
    return result.data;
  });
  const [manager] = useState(() => new MiniGameManager());
  const [repository] = useState(() => createLocalSaveRepository());
  const [revision, setRevision] = useState<number | null>(null);
  const revisionRef = useRef<number | null>(null);
  const [status, setStatus] = useState('尚未保存');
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
  const challengePhase = useRef<'none' | 'checkpoint' | 'playing' | 'reward' | 'error'>('none');
  const [showTasks, setShowTasks] = useState(false);
  const snapshot = useSyncExternalStore(
    gameplay.stateReader.subscribe,
    gameplay.stateReader.getState,
  );
  useSyncExternalStore(manager.subscribe, manager.getRevision);

  useEffect(() => {
    application.setGameplayClock(gameplay);
    return () => application.setGameplayClock(undefined);
  }, [application, gameplay]);

  const writeCheckpoint = useCallback(async () => {
    const world = application.getWorldSnapshot();
    if (!world) {
      setStatus('保存失败：场景未就绪');
      return false;
    }
    const result = await repository.save({
      saveId,
      name: '联调试玩',
      expectedRevision: revisionRef.current,
      data: {
        schemaVersion: 1,
        contentVersion: 'integration-playtest-1',
        world,
        game: gameplay.getSnapshot(),
      },
    });
    if (!result.ok) {
      setStatus(
        result.error.code === 'SAVE_CONFLICT' || result.error.code === 'SAVE_ID_CONFLICT'
          ? '存档冲突，请先读取'
          : `保存失败：${result.error.code}`,
      );
      return false;
    }
    revisionRef.current = result.data.revision;
    setRevision(result.data.revision);
    setStatus('上次保存成功');
    return true;
  }, [application, gameplay, repository]);

  const saveChallenge = useCallback(async () => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setChallengeSave('saving');
    let saved = false;
    try {
      saved = await writeCheckpoint();
    } catch {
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
    const confirmed = gameplay.commands.confirmChallengeCheckpoint(current.challengeId);
    if (!confirmed.ok) {
      setStatus(`启动失败：${confirmed.error.code}`);
      return;
    }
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
    setGameOpen(true);
    setOffer(null);
    manager.start();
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
    const world = application.getWorldSnapshot();
    if (!world) return null;
    const [x, , z] = world.position;
    const nearby = sites
      .map((site) => {
        const [sx, sz] = toWorld(...site.approach);
        return { site, distance: Math.hypot(x - sx, z - sz) };
      })
      .sort((a, b) => a.distance - b.distance)[0];
    return nearby && nearby.distance < 9 ? nearby.site.id : null;
  }

  function checkIn() {
    if (application.getMode() !== 'EXPLORING') return;
    const locationId = currentLocation();
    const now = gameplay.stateReader.getState();
    const session = now.courses.timetable.sessions.find(
      (s) =>
        s.day === now.clock.day &&
        s.locationId === locationId &&
        s.startMinute <= now.clock.minuteOfDay &&
        s.endMinute > now.clock.minuteOfDay &&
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
  }

  function lifeAction(action: 'meal' | 'rest') {
    if (application.getMode() !== 'EXPLORING') return;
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
      result.ok
        ? action === 'meal'
          ? '用餐成功'
          : '休息成功'
        : `操作失败：${result.error.code}（请前往${action === 'meal' ? '风味餐厅' : '雁北园 A 区'}）`,
    );
  }

  function acceptOffer() {
    if (!offer || busyRef.current || !navigator.locks) {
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
    if (!navigator.locks) {
      setStatus('浏览器不支持独占锁，存取不可用');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    application.setMode('LOADING');
    setStatus(action === 'save' ? '保存中' : '读取中');
    try {
      await navigator.locks.request(
        'campus-tales-integration-save',
        { ifAvailable: true },
        async (lock) => {
          if (!lock) {
            setStatus('存档正被其他页面使用');
            return;
          }
          if (action === 'save') {
            const world = application.getWorldSnapshot();
            if (!world) {
              setStatus('保存失败：场景未就绪');
              return;
            }
            const result = await repository.save({
              saveId,
              name: '联调试玩',
              expectedRevision: revision,
              data: {
                schemaVersion: 1,
                contentVersion: 'integration-playtest-1',
                world,
                game: gameplay.getSnapshot(),
              },
            });
            if (!result.ok) {
              setStatus(
                result.error.code === 'SAVE_CONFLICT' || result.error.code === 'SAVE_ID_CONFLICT'
                  ? '存档冲突，请先读取'
                  : `保存失败：${result.error.code}`,
              );
              return;
            }
            setRevision(result.data.revision);
            revisionRef.current = result.data.revision;
            setStatus('上次保存成功');
          } else {
            const result = await repository.load(saveId);
            if (!result.ok) {
              setStatus(`读取失败：${result.error.code}`);
              return;
            }
            if (result.data.data.contentVersion !== 'integration-playtest-1') {
              setStatus('读取失败：内容版本不兼容');
              return;
            }
            const prepared = prepareRecovery(result.data.data.game);
            if (!prepared.ok) {
              setStatus(`读取失败：${prepared.error.code}`);
              return;
            }
            const previousWorld = application.getWorldSnapshot();
            if (!previousWorld || !application.restoreWorldSnapshot(result.data.data.world)) {
              setStatus('读取失败：位置无效');
              return;
            }
            const restored = gameplay.restoreSnapshot(prepared.data, true);
            if (!restored.ok) {
              application.restoreWorldSnapshot(previousWorld);
              setStatus(`读取失败：${restored.error.code}`);
              return;
            }
            setRevision(result.data.revision);
            revisionRef.current = result.data.revision;
            const recoveredChallenge = (
              result.data.data.game as unknown as Snapshot
            ).courses.records.some(
              (record) =>
                record.challengeStatus === 'in-progress' || record.challengeStatus === 'offered',
            );
            if (recoveredChallenge) {
              const saved = await writeCheckpoint();
              setStatus(saved ? '已恢复并保存中断状态' : '已恢复，但中断状态保存失败，请手动保存');
            } else setStatus('已读取本地存档');
          }
        },
      );
    } catch {
      setStatus(action === 'save' ? '保存失败' : '读取失败');
    } finally {
      application.setMode('EXPLORING');
      busyRef.current = false;
      setBusy(false);
    }
  }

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
        <button disabled={busy || gameOpen || !!offer} onClick={checkIn}>
          课程签到
        </button>
        <button disabled={busy || gameOpen || !!offer} onClick={() => lifeAction('meal')}>
          用餐
        </button>
        <button disabled={busy || gameOpen || !!offer} onClick={() => lifeAction('rest')}>
          休息
        </button>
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
      {offer && (
        <div className="prototype-game">
          <div className="prototype-game-card">
            <h2>课堂挑战</h2>
            <p>
              {challenge ? '先保存挑战检查点，保存成功后开始。' : '签到成功，是否接受课堂挑战？'}
            </p>
            {!challenge && (
              <>
                <button disabled={busy} onClick={acceptOffer}>
                  接受挑战
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    const result = gameplay.commands.skipChallenge(offer);
                    if (result.ok) {
                      setOffer(null);
                      application.setMode('EXPLORING');
                    } else setStatus(`操作失败：${result.error.code}`);
                  }}
                >
                  放弃挑战
                </button>
              </>
            )}
            {challenge && challengeSave === 'failed' && (
              <>
                <p>{status}</p>
                <button disabled={busy} onClick={() => void launchCheckpoint()}>
                  重试保存检查点
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {gameOpen && (
        <div className="prototype-game">
          <div className="prototype-game-card">
            <p>{challenge ? '课堂正式挑战' : '练习模式：结果不计入课程奖励'}</p>
            <MiniGameHost manager={manager} />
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
              <p>{status}，请刷新并恢复上次检查点。</p>
            )}
            {reward && challengeSave === 'failed' && (
              <button
                disabled={busy}
                onClick={() =>
                  void saveChallenge().then((saved) => {
                    if (saved) {
                      releaseLock.current?.();
                      releaseLock.current = null;
                    }
                  })
                }
              >
                重试保存奖励
              </button>
            )}
            <button onClick={closeGame}>返回校园</button>
          </div>
        </div>
      )}
    </>
  );
}
