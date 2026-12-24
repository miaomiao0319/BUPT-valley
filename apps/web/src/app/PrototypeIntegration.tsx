import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  actionStamp,
  attendanceInfo,
  createV1Gameplay,
  eventBoard,
  eventMarkers,
  gameIdFor,
  isFeatured,
  P1_RULES,
  pendingLesson,
  prepareRecovery,
  petInfo,
  TERM_RULES,
  type P1ChallengeConfig,
  type PetAction,
  type PetId,
  type RewardResult,
  type Snapshot,
} from '../gameplay/p0';
import type { Session } from '../ui/AccountCloud';
import {
  createDefaultAccountServices,
  createOwnerSaveRepository,
  type AccountServices,
} from './AccountCloudCoordinator';
import { AccountCloudModal } from './AccountCloudModal';
import { Avatar3DPreview } from './Avatar3DPreview';
import { AvatarSwitchModal } from './AvatarSwitchModal';
import { NewGameSetupModal, type NewGameSetupResult } from './NewGameSetupModal';
import { PLAYER_AVATARS, type PlayerAvatarId } from '../world/PlayerAvatarCatalog';
import { createSoundEffects } from '../infrastructure/soundEffects';
import { MiniGameManager, defaultChallengeOptions } from '../minigames/MiniGameManager';
import { MiniGameHost } from '../minigames/MiniGameHost';
import { CampusUI, type CampusData } from '../ui/CampusUI';
import { AttendancePanel, CampusBoard, type CommandResult } from '../ui/CampusFeatures';
import { OutfitPanel } from '../ui/CampusCollection';
import {
  buildAttendanceView,
  buildBoardItems,
  buildOutfitView,
  buildSemesterSummary,
  findOutfitStyle,
  placeLabel,
} from '../gameplay/p1/p1Features';
import type { GameApplication } from './GameApplication';
import {
  buildPetView,
  petErrorMessage,
  PetInteractionPanel,
  type PetPanelComponent,
} from './PetBridge';

import {
  GameStartScreen,
  GameMenu,
  SavePanel,
  ChallengeInvite,
  ChallengeResultView,
  type SaveSummary,
  type SaveView,
  type StartupView,
} from '../ui/CampusOverlays';
const time = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
export const AUTO_SAVE_INTERVAL_MS = 30_000;
const savedAtText = (value: number) =>
  new Date(value).toLocaleTimeString('zh-CN', { hour12: false });
function sameCheckpointData(saved: unknown, world: unknown, game: Snapshot): boolean {
  const data = saved as { world?: unknown; game?: unknown };
  return (
    world !== null &&
    world !== undefined &&
    JSON.stringify(data.world) === JSON.stringify(world) &&
    JSON.stringify(data.game) === JSON.stringify(game)
  );
}

function persistedFingerprint(s: Snapshot): string {
  return JSON.stringify({
    d: s.clock.day,
    m: s.clock.minuteOfDay,
    r: s.resources,
    c: s.courses,
    p: s.pets,
    k: s.campus,
    i: s.inventory,
    u: s.profile,
    s: s.semester,
  });
}

export function PrototypeIntegration({
  application,
  debug = false,
  PetPanel = PetInteractionPanel,
  accountServices,
}: {
  application: GameApplication;
  debug?: boolean;
  PetPanel?: PetPanelComponent;
  accountServices?: AccountServices;
}) {
  const slot = useRef({ id: debug ? 'integration-playtest' : '', name: debug ? '联调试玩' : '' });
  const [started, setStarted] = useState(debug);
  const [panel, setPanel] = useState<
    | 'menu'
    | 'saves'
    | 'sleep'
    | 'account'
    | 'setup'
    | 'board'
    | 'shop'
    | 'wardrobe'
    | 'avatar'
    | 'practice'
    | null
  >(null);
  const [sound] = useState(() => createSoundEffects());
  const [soundEnabled, setSoundEnabled] = useState(() => sound.getSettings().soundEnabled);
  const [services] = useState<AccountServices>(
    () => accountServices ?? createDefaultAccountServices(),
  );
  const [accountSession, setAccountSession] = useState<Session>({ kind: 'guest' });
  const [sessionEpoch, setSessionEpoch] = useState(0);
  const ownerId = accountSession.kind === 'account' ? accountSession.user.userId : null;
  const ownerRef = useRef<string | null>(ownerId);
  ownerRef.current = ownerId;
  const [startup, setStartup] = useState<StartupView>({ status: 'querying' });
  const [saves, setSaves] = useState<SaveSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [readError, setReadError] = useState<SaveView['errorCode']>();
  const [dirty, setDirtyState] = useState(false);
  const dirtyRef = useRef(false);
  const setDirty = useCallback((next: boolean) => {
    dirtyRef.current = next;
    setDirtyState(next);
  }, []);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const stateVersionRef = useRef(0);
  const suppressDirtyRef = useRef(false);
  const lastObservedRef = useRef<string>('');
  const autoSaveRef = useRef<() => Promise<void>>(async () => {});
  const [resultClosed, setResultClosed] = useState(false);
  const sleepTime = useRef({ day: 0, minuteOfDay: 0 });
  const [lifeConfirm, setLifeConfirm] = useState<{
    kind: 'rest' | 'meal';
    locationId: string;
    stamp: string;
    duration: 30 | 60 | 120;
    error: string;
  } | null>(null);
  const [lessonChoice, setLessonChoice] = useState<{
    sessionId: string;
    semesterId: string;
    error: string;
  } | null>(null);
  const [lessonHidden, setLessonHidden] = useState(false);
  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const [eventPopupId, setEventPopupId] = useState<string | null>(null);
  const [gameplay] = useState(() => {
    const result = createV1Gameplay();
    if (!result.ok) throw new Error('Unable to initialize gameplay');
    return result.data;
  });
  const [manager] = useState(() => new MiniGameManager());
  const [repository, setRepository] = useState(() =>
    createOwnerSaveRepository(null, () => ownerRef.current, services.databaseBase),
  );
  const activeRepoRef = useRef(repository);
  activeRepoRef.current = repository;
  const [syncService] = useState(() =>
    services.createSyncService(() => {
      const uid = ownerRef.current;
      const csrf = services.auth.getCsrfToken();
      return uid && csrf ? { userId: uid, csrfToken: csrf } : null;
    }),
  );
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
  const [challenge, setChallenge] = useState<Readonly<P1ChallengeConfig> | null>(null);
  const challengeRef = useRef<Readonly<P1ChallengeConfig> | null>(null);
  const [reward, setReward] = useState<Readonly<RewardResult> | null>(null);
  const [challengeSave, setChallengeSave] = useState<'idle' | 'saving' | 'failed' | 'saved'>(
    'idle',
  );
  const releaseLock = useRef<(() => void) | null>(null);
  const repositoryGeneration = useRef(0);
  const challengePhase = useRef<'none' | 'checkpoint' | 'playing' | 'reward' | 'error'>('none');
  const [campusUiKey, setCampusUiKey] = useState(0);
  const [showTasks, setShowTasks] = useState(false);
  const [petFeedback, setPetFeedback] = useState('');
  const [bestFriendUnlocked, setBestFriendUnlocked] = useState<{
    petId: PetId;
    title: string;
  } | null>(null);
  const [dormCutscene, setDormCutscene] = useState<{
    dormId: string;
    dormName: string;
    day: number;
    stage: 'enter-roam' | 'bed-sit' | 'night-bed' | 'sleeping' | 'morning-wake' | 'morning-roam';
    atDoor?: boolean;
    inDorm3D?: boolean;
    bedStep?: 'choose' | 'nap' | 'sleep';
    napDuration?: 30 | 60 | 120;
    bedFeedback?: string;
  } | null>(null);
  const [inCanteen, setInCanteen] = useState(false);
  const snapshot = useSyncExternalStore(
    gameplay.stateReader.subscribe,
    gameplay.stateReader.getState,
  );
  useSyncExternalStore(manager.subscribe, manager.getRevision);
  const location = useSyncExternalStore(
    application.subscribeInteractionLocation,
    application.getInteractionLocation,
  );
  const nearbyPet = useSyncExternalStore(
    application.subscribeNearbyPet ?? (() => () => {}),
    application.getNearbyPet ?? (() => null),
  );
  const photoPetId = useSyncExternalStore(
    application.subscribePhotoPet ?? (() => () => {}),
    application.getPhotoPetId ?? (() => null),
  );
  const nearDormBed = useSyncExternalStore(
    application.subscribeNearDormBed ?? (() => () => {}),
    application.isNearDormBed ?? (() => false),
  );
  const mode = useSyncExternalStore(application.subscribeMode, application.getMode);

  useEffect(() => {
    application.setGameplayClock(gameplay);
    application.syncFollowingPet?.(gameplay.stateReader.getState().pets.following, {
      reposition: true,
      resetHome: true,
    });
    return () => application.setGameplayClock(undefined);
  }, [application, gameplay]);

  useEffect(() => {
    if (!dormCutscene) return;
    if (dormCutscene.stage === 'night-bed') {
      const timer = window.setTimeout(() => {
        application.setDormPhase?.('morning-wake');
        setDormCutscene((cur) => (cur ? { ...cur, stage: 'sleeping' } : null));
      }, 1250);
      return () => window.clearTimeout(timer);
    }
    if (dormCutscene.stage === 'sleeping') {
      const timer = window.setTimeout(() => {
        setDormCutscene((cur) => (cur ? { ...cur, stage: 'morning-wake' } : null));
      }, 1450);
      return () => window.clearTimeout(timer);
    }
  }, [application, dormCutscene]);

  useEffect(() => {
    if (!application.onDormExitRequested) return;
    return application.onDormExitRequested((dormId) => {
      setDormCutscene((cur) =>
        cur && cur.dormId === dormId && (cur.stage === 'enter-roam' || cur.stage === 'morning-roam')
          ? { ...cur, atDoor: true }
          : cur,
      );
    });
  }, [application]);

  useEffect(() => {
    if (!application.onDormBedClicked) return;
    return application.onDormBedClicked((dormId) => {
      setDormCutscene((cur) => {
        if (
          !cur ||
          cur.dormId !== dormId ||
          (cur.stage !== 'enter-roam' && cur.stage !== 'morning-roam')
        ) {
          return cur;
        }
        application.setDormPhase?.('bed-sit');
        return {
          ...cur,
          stage: 'bed-sit',
          atDoor: false,
          bedStep: 'choose',
          napDuration: cur.napDuration ?? 60,
          bedFeedback: '',
        };
      });
    });
  }, [application]);

  useEffect(() => {
    const unsubEnter = application.onCanteenEnterRequested?.((canteenId) => {
      if (application.getMode() !== 'EXPLORING' || application.isFocusPaused()) return;
      if (application.enterCanteen?.(canteenId)) {
        setInCanteen(true);
      }
    });
    const unsubExit = application.onCanteenExitRequested?.((canteenId) => {
      setInCanteen(false);
      application.exitCanteen?.(canteenId);
    });
    return () => {
      unsubEnter?.();
      unsubExit?.();
    };
  }, [application]);

  useEffect(() => {
    const lifecycle = repositoryGeneration;
    const generation = ++lifecycle.current;
    const activeRepo = repository;
    return () => {
      releaseLock.current?.();
      releaseLock.current = null;
      queueMicrotask(() => {
        if (lifecycle.current === generation || activeRepoRef.current !== activeRepo) {
          activeRepo.close();
        }
      });
    };
  }, [repository]);

  const syncGeneration = useRef(0);
  useEffect(() => {
    const lifecycle = syncGeneration;
    const generation = ++lifecycle.current;
    return () => {
      queueMicrotask(() => {
        if (lifecycle.current === generation) syncService.close();
      });
    };
  }, [syncService]);

  const handleSessionChange = useCallback(
    (next: Session) => {
      const nextOwner = next.kind === 'account' ? next.user.userId : null;
      const prevOwner = ownerRef.current;
      setAccountSession(next);
      setSessionEpoch((n) => n + 1);
      if (nextOwner !== prevOwner) {
        ownerRef.current = nextOwner;
        setRepository(
          createOwnerSaveRepository(nextOwner, () => ownerRef.current, services.databaseBase),
        );
        slot.current = {
          id: debug ? 'integration-playtest' : '',
          name: debug ? '联调试玩' : '',
        };
        revisionRef.current = null;
        setRevision(null);
        pendingWrite.current = null;
        uncertainWrite.current = false;
        saveQueued.current = false;
        saveErrorRef.current = null;
        setSaveError(null);
        setReadError(undefined);
        dirtyRef.current = false;
        setDirty(false);
        setLastSavedAt(null);
        setStatus('尚未保存');
        setConfirmReload(false);
        setDeferSaveRecovery(false);
        setStartup({ status: 'querying' });
        setSaves([]);
        if (!debug) {
          setStarted(false);
          application.setMode('MENU');
        }
      }
    },
    [application, debug, services.databaseBase, setDirty],
  );

  useEffect(() => {
    if (debug) return;
    if (!accountServices && typeof globalThis.fetch !== 'function') return;
    let live = true;
    void (async () => {
      try {
        const me = await services.auth.me();
        if (!live || !me.ok) return;
        const csrf = await services.auth.refreshCsrf();
        if (!live || !csrf.ok) return;
        handleSessionChange({ kind: 'account', user: me.data });
      } catch {
        // Keep offline guest mode silently when backend is unavailable.
      }
    })();
    return () => {
      live = false;
    };
  }, [accountServices, debug, handleSessionChange, services.auth]);

  const syncCampusEvents = useCallback(() => {
    const latest = gameplay.stateReader.getState();
    application.setEventMarkers?.(started ? eventMarkers(latest) : []);
    const activeEvents = eventBoard(latest);
    setEventPopupId((cur) => {
      if (cur && activeEvents.some((item) => item.id === cur)) return cur;
      if (
        !started ||
        application.getMode() !== 'EXPLORING' ||
        busyRef.current ||
        saveErrorRef.current ||
        challengeRef.current ||
        pendingLesson(latest) !== null
      ) {
        return null;
      }
      const unseen = activeEvents.find((item) => !seenEventIdsRef.current.has(item.id));
      if (!unseen) return null;
      seenEventIdsRef.current.add(unseen.id);
      return unseen.id;
    });
  }, [application, gameplay, started]);

  useEffect(() => {
    application.setEventMarkers?.(started ? eventMarkers(snapshot) : []);
  }, [application, snapshot, started]);

  useEffect(
    () =>
      application.subscribeMode(() => {
        if (application.getMode() === 'EXPLORING') syncCampusEvents();
      }),
    [application, syncCampusEvents],
  );

  useEffect(() =>
    gameplay.subscribeEvents((event) => {
      if (event.type === 'dorm.lateReturn') setNotice('已过 22:00，请尽早休息');
      if (event.type === 'campus.activated' || event.type === 'campus.expired') {
        syncCampusEvents();
      }
      if (event.type === 'pet.followChanged') {
        application.syncFollowingPet?.(gameplay.stateReader.getState().pets.following);
      }
      if (event.type === 'game.dayEnded' || event.type === 'semester.completed') {
        application.exitPhotoMode?.();
        application.syncFollowingPet?.(gameplay.stateReader.getState().pets.following, {
          resetHome: true,
        });
        scheduleDaySave();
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
    const savingVersion = stateVersionRef.current;
    const request = pendingWrite.current ?? {
      saveId: slot.current.id,
      name: slot.current.name,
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
    const savedAt = Date.parse(result.data.updatedAt);
    const stillCurrent = sameCheckpointData(
      request.data,
      application.getWorldSnapshot(),
      gameplay.getSnapshot(),
    );
    revisionRef.current = result.data.revision;
    pendingWrite.current = null;
    uncertainWrite.current = false;
    setSaveError(null);
    saveErrorRef.current = null;
    setRevision(result.data.revision);
    setLastSavedAt(Number.isNaN(savedAt) ? Date.now() : savedAt);
    if (stateVersionRef.current === savingVersion) {
      lastObservedRef.current = persistedFingerprint(gameplay.stateReader.getState());
      setDirty(false);
    } else {
      setDirty(true);
    }
    setStatus(stillCurrent ? '上次保存成功' : '上次保存成功（有新进度待保存）');
    return true;
  }, [application, gameplay, repository, setDirty]);

  const dailyPending = useRef(false);
  function scheduleDaySave() {
    if (dailyPending.current) return;
    dailyPending.current = true;
    queueMicrotask(() => {
      if (!dailyPending.current) return;
      dailyPending.current = false;
      void autoSave();
    });
  }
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
        'campus-tales-integration-save:' + slot.current.id,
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
        'campus-tales-integration-save:' + slot.current.id,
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
      manager.initializeFormal(current);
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
      const latest = await repository.load(slot.current.id);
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
        const stillCurrent = sameCheckpointData(
          pending.data,
          application.getWorldSnapshot(),
          gameplay.getSnapshot(),
        );
        const savedAt = Date.parse(latest.data.updatedAt);
        revisionRef.current = latest.data.revision;
        setRevision(latest.data.revision);
        pendingWrite.current = null;
        uncertainWrite.current = false;
        saveErrorRef.current = null;
        setSaveError(null);
        setLastSavedAt(Number.isNaN(savedAt) ? Date.now() : savedAt);
        lastObservedRef.current = persistedFingerprint(gameplay.stateReader.getState());
        setDirty(!stillCurrent);
        setStatus(stillCurrent ? '上次保存成功' : '上次保存成功（有新进度待保存）');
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
        if (
          challengePhase.current !== 'checkpoint' &&
          !sameCheckpointData(pending.data, application.getWorldSnapshot(), gameplay.getSnapshot())
        ) {
          // The old pending write was not committed; never let its stale snapshot
          // overwrite progress that happened while recovery was blocked.
          pendingWrite.current = null;
        }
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
        if (
          challengePhase.current !== 'playing' ||
          challengeRef.current?.challengeId !== result.challengeId
        )
          return;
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
        setResultClosed(false);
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

  function enterChallengeDialogue(sessionId: string) {
    setPanel(null);
    setCampusUiKey((n) => n + 1);
    if (application.getMode() === 'MENU') {
      application.setMode('EXPLORING');
    }
    application.setMode('DIALOGUE');
    setOffer(sessionId);
  }

  function openLessonChoice(sessionId: string, semesterId: string) {
    setPanel(null);
    setCampusUiKey((n) => n + 1);
    if (application.getMode() === 'MENU') {
      application.setMode('EXPLORING');
    }
    application.setMode('DIALOGUE');
    setLessonChoice({ sessionId, semesterId, error: '' });
    setLessonHidden(false);
  }

  function checkIn() {
    if (application.getMode() !== 'EXPLORING' || busyRef.current || saveErrorRef.current) return;
    const locationId = currentLocation();
    const now = gameplay.stateReader.getState();
    const session = now.courses.timetable.sessions.find(
      (s) =>
        s.day === now.clock.day &&
        s.locationId === locationId &&
        attendanceInfo(now, s.sessionId)?.open === true,
    );
    if (!locationId || !session) {
      setNotice('请在点名签到窗口内到对应教学地点签到');
      return;
    }
    const result = gameplay.commands.checkIn(session.sessionId, { locationId });
    if (!result.ok) {
      setNotice(lifeError(result.error.code));
      return;
    }
    const after = gameplay.stateReader.getState();
    if (after.modelVersion === 4 && !after.legacyTerm) {
      setNotice(result.data.duplicate ? '已完成本场签到' : '签到成功，请选择继续听课或离开教室');
      const pending = pendingLesson(after);
      if (pending) openLessonChoice(pending, after.semester.semesterId);
    } else {
      setNotice(`签到成功，知识 +${result.data.knowledgeGained}`);
      if (result.data.offer) {
        enterChallengeDialogue(session.sessionId);
      }
    }
    void autoSave();
  }

  function handleChooseLesson(choice: 'study' | 'leave') {
    if (!lessonChoice || busyRef.current || saveErrorRef.current) return;
    const { sessionId, semesterId } = lessonChoice;
    const result = gameplay.commands.chooseLesson(sessionId, choice, semesterId);
    if (!result.ok) {
      sound.play('fail');
      setLessonChoice((cur) => (cur ? { ...cur, error: lifeError(result.error.code) } : null));
      return;
    }
    setLessonChoice(null);
    setLessonHidden(false);
    if (choice === 'study') {
      sound.play('reward');
      setNotice(`听课完成，知识 +${result.data.knowledgeGained}`);
      if (result.data.offer) {
        enterChallengeDialogue(sessionId);
      } else {
        application.setMode('EXPLORING');
      }
    } else {
      setNotice('已离开教室（保留出勤记录）');
      application.setMode('EXPLORING');
    }
    void autoSave();
  }

  function lifeAction(action: 'meal' | 'rest', explicitLocationId?: string) {
    if (application.getMode() !== 'EXPLORING' || busyRef.current || saveErrorRef.current) return;
    const locationId = explicitLocationId ?? currentLocation();
    if (!locationId) {
      setNotice('请先接近对应地点');
      return;
    }
    const now = gameplay.stateReader.getState();
    if (action === 'rest') {
      const here = application.getInteractionLocation();
      if (here && application.enterDormRoom?.(here.id, 'enter-roam')) {
        setDormCutscene({
          dormId: here.id,
          dormName: here.name,
          day: now.clock.day,
          stage: 'enter-roam',
          atDoor: false,
          inDorm3D: true,
          bedStep: 'choose',
          napDuration: 60,
          bedFeedback: '',
        });
        return;
      }
      if (here) {
        // Headless fallback (e.g. unit tests without WebGL dorm interior): open bedside choice directly.
        application.setMode('MENU');
        setDormCutscene({
          dormId: here.id,
          dormName: here.name,
          day: now.clock.day,
          stage: 'bed-sit',
          atDoor: false,
          inDorm3D: false,
          bedStep: 'choose',
          napDuration: 60,
          bedFeedback: '',
        });
        return;
      }
    }
    if (now.modelVersion === 4 && !now.legacyTerm) {
      application.setMode('MENU');
      setLifeConfirm({
        kind: action,
        locationId,
        stamp: actionStamp(now),
        duration: 60,
        error: '',
      });
      return;
    }
    const result =
      action === 'meal'
        ? gameplay.commands.buyFood('meal', { locationId })
        : gameplay.commands.rest({ locationId });
    setNotice(
      result.ok ? (action === 'meal' ? '用餐成功' : '休息成功') : lifeError(result.error.code),
    );
    if (result.ok) {
      if (action === 'meal') sound.play('reward');
      void autoSave();
    }
  }

  function confirmLifeAction() {
    if (!lifeConfirm || busyRef.current || saveErrorRef.current) return;
    const result =
      lifeConfirm.kind === 'meal'
        ? gameplay.commands.buyFood(
            'meal',
            { locationId: lifeConfirm.locationId },
            lifeConfirm.stamp,
          )
        : gameplay.commands.rest(
            { locationId: lifeConfirm.locationId },
            lifeConfirm.duration,
            lifeConfirm.stamp,
          );
    if (!result.ok) {
      const msg = lifeError(result.error.code);
      sound.play('fail');
      setNotice(msg);
      setLifeConfirm((cur) => (cur ? { ...cur, error: msg } : null));
      return;
    }
    const delta = result.data.actualDelta;
    const msg =
      lifeConfirm.kind === 'meal'
        ? `用餐成功，饱腹 ${delta.hunger >= 0 ? '+' : ''}${delta.hunger}，邮币 ${delta.coins}`
        : `休息 ${lifeConfirm.duration} 分钟，体力 +${delta.energy}`;
    sound.play('reward');
    setNotice(msg);
    setLifeConfirm(null);
    application.setMode('EXPLORING');
    void autoSave();
  }

  function handleSwitchBaseModel(baseModelId: PlayerAvatarId) {
    if (busyRef.current || saveErrorRef.current) {
      return { ok: false, message: '当前正在保存中，请稍后再试。' };
    }
    const result = gameplay.commands.setBaseModel(baseModelId);
    if (!result.ok) {
      const msg = lifeError(result.error.code);
      sound.play('fail');
      setNotice(msg);
      return { ok: false, message: msg };
    }
    if (!result.data.changed) {
      return { ok: true, message: '当前已是该角色形象。' };
    }
    const spec = PLAYER_AVATARS.find((item) => item.id === baseModelId);
    const label = spec?.name ?? baseModelId;
    sound.play('reward');
    setNotice(`已切换角色形象为「${label}」`);
    void autoSave();
    return { ok: true, message: `已切换为「${label}」并保存。` };
  }

  function handlePetAction(action: PetAction, petId: PetId) {
    if (
      application.getMode() !== 'EXPLORING' ||
      application.isFocusPaused() ||
      busyRef.current ||
      saveErrorRef.current ||
      challengeRef.current
    )
      return;
    if (action !== 'dismiss' && application.getPhotoPetId() !== null) return;
    const locationId = application.getInteractionLocation()?.businessLocationId ?? 'shahe-campus';
    const trustedNearby = application.getNearbyPet()?.id;
    const context = trustedNearby ? { locationId, nearbyPetId: trustedNearby } : { locationId };
    const before = petInfo(gameplay.stateReader.getState().pets, petId);
    const result = gameplay.commands.petAction(action, petId, context);
    if (!result.ok) {
      setPetFeedback(petErrorMessage(result.error.code));
      return;
    }
    const after = result.data;
    const petName = petId === 'cat' ? '校园小猫' : '校园小狗';
    if (before.affinity < 100 && after.affinity === 100 && after.title) {
      setBestFriendUnlocked({ petId, title: after.title });
    }
    switch (action) {
      case 'buy':
        setPetFeedback(`已购买${petId === 'cat' ? '猫粮' : '狗粮'}（当前 ${after.food} 份）`);
        void autoSave();
        break;
      case 'feed':
        application.playPetReaction(petId, 'eat');
        setPetFeedback(
          `投喂${petName}成功，好感 +${after.affinity - before.affinity}（${after.affinity}/100）`,
        );
        void autoSave();
        break;
      case 'stroke':
        application.playPetReaction(petId, 'stroke');
        if (after.affinity > before.affinity) {
          setPetFeedback(
            `抚摸${petName}成功，好感 +${after.affinity - before.affinity}（${after.affinity}/100）`,
          );
          void autoSave();
        } else {
          setPetFeedback(`抚摸了${petName}（今日已获得抚摸好感）`);
        }
        break;
      case 'follow':
        application.syncFollowingPet(gameplay.stateReader.getState().pets.following);
        setPetFeedback(`${petName}开始跟随你`);
        if (!before.following) void autoSave();
        break;
      case 'dismiss':
        application.syncFollowingPet(gameplay.stateReader.getState().pets.following);
        setPetFeedback(`已停止${petName}跟随`);
        void autoSave();
        break;
      case 'photo':
        application.enterPhotoMode(petId);
        setPetFeedback(
          before.photoBadge ? `已进入与${petName}的合照模式` : `与${petName}合照成功，获得永久徽章`,
        );
        if (!before.photoBadge) void autoSave();
        break;
      case 'special':
        if (after.special === 'head-bump' || after.special === 'high-five') {
          application.playPetReaction(petId, after.special);
        }
        setPetFeedback(petId === 'cat' ? '校园小猫开心地蹭了蹭你的头' : '校园小狗开心地和你击掌');
        break;
    }
  }

  useEffect(() => {
    const unsubscribe = application.onInteractionRequested((target) => {
      if (target.action === 'checkIn') checkIn();
      else lifeAction(target.action);
    });
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (application.getPhotoPetId() !== null) {
          event.preventDefault();
          application.exitPhotoMode();
          return;
        }
        if (
          started &&
          !busyRef.current &&
          !gameOpen &&
          !offer &&
          !lifeConfirm &&
          !dormCutscene &&
          !inCanteen &&
          !lessonChoice &&
          !eventPopupId &&
          panel === null &&
          application.getMode() === 'EXPLORING'
        ) {
          event.preventDefault();
          application.setMode('MENU');
          setPanel('menu');
          return;
        }
      }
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

  function acceptOffer(): Promise<'started' | 'checkpoint-failed'> {
    return new Promise((done) => {
      if (!offer || busyRef.current || saveErrorRef.current || !navigator.locks) {
        if (!navigator.locks) setStatus('浏览器不支持独占锁');
        done('checkpoint-failed');
        return;
      }
      busyRef.current = true;
      setBusy(true);
      void navigator.locks
        .request(
          'campus-tales-integration-save:' + slot.current.id,
          { ifAvailable: true },
          async (lock) => {
            if (!lock) {
              setStatus('存档正被其他页面使用');
              busyRef.current = false;
              setBusy(false);
              done('checkpoint-failed');
              return;
            }
            const accepted = gameplay.commands.acceptChallenge(offer);
            if (!accepted.ok) {
              setStatus(`挑战失败：${accepted.error.code}`);
              busyRef.current = false;
              setBusy(false);
              done('checkpoint-failed');
              return;
            }
            challengeRef.current = accepted.data;
            setChallenge(accepted.data);
            challengePhase.current = 'checkpoint';
            busyRef.current = false;
            setBusy(false);
            await new Promise<void>((resolve) => {
              releaseLock.current = resolve;
              void launchCheckpoint().finally(() =>
                done(challengePhase.current === 'playing' ? 'started' : 'checkpoint-failed'),
              );
            });
          },
        )
        .catch(() => {
          busyRef.current = false;
          setBusy(false);
          setStatus('存档锁获取失败');
          done('checkpoint-failed');
        });
    });
  }

  // The challenge holds the Web Lock until settlement. Reuse it for recovery;
  // attempting to acquire it again here would deadlock against our own session.
  async function reloadAfterConflict(id = slot.current.id, expected?: number) {
    if (busyRef.current || !navigator.locks) return;
    busyRef.current = true;
    setBusy(true);
    const previousMode = application.getMode();
    const recover = async () => {
      const loaded = await repository.load(id);
      if (loaded.ok && expected !== undefined && expected !== loaded.data.revision) {
        setReadError('SAVE_CONFLICT');
        setStatus('存档已更新，请重新选择');
        return false;
      }
      if (!loaded.ok) {
        setReadError(loaded.error.code === 'UNAUTHORIZED' ? 'INTERNAL_ERROR' : loaded.error.code);
        setStatus(`读取失败：${loaded.error.code}`);
        return false;
      }
      if (loaded.data.data.contentVersion !== 'integration-playtest-1') {
        setReadError('UNSUPPORTED_SAVE_VERSION');
        setStatus('读取失败：内容版本不兼容');
        return false;
      }
      const prepared = prepareRecovery(loaded.data.data.game);
      if (!prepared.ok) {
        setReadError('INVALID_SAVE_DATA');
        setStatus(`读取失败：${prepared.error.code}`);
        return false;
      }
      const oldWorld = application.getWorldSnapshot();
      if (!oldWorld) {
        setStatus('读取失败：场景未就绪');
        return false;
      }
      if (previousMode !== 'EXPLORING' && previousMode !== 'MENU') application.setMode('EXPLORING');
      if (!application.setMode('LOADING')) {
        setStatus('读取失败：当前状态无法恢复');
        return false;
      }
      if (!application.restoreWorldSnapshot(loaded.data.data.world)) {
        application.setMode('EXPLORING');
        if (previousMode !== 'EXPLORING') application.setMode(previousMode);
        setReadError('INVALID_SAVE_DATA');
        setStatus('读取失败：位置无效');
        return false;
      }
      suppressDirtyRef.current = true;
      let restored;
      try {
        restored = gameplay.restoreSnapshot(prepared.data, true);
      } finally {
        suppressDirtyRef.current = false;
      }
      if (!restored.ok) {
        application.restoreWorldSnapshot(oldWorld);
        application.setMode('EXPLORING');
        if (previousMode !== 'EXPLORING') application.setMode(previousMode);
        setStatus(`读取失败：${restored.error.code}`);
        return false;
      }
      slot.current = { id, name: loaded.data.name };
      const restoredState = gameplay.stateReader.getState();
      lastObservedRef.current = persistedFingerprint(restoredState);
      const restoredProfile = restoredState.profile;
      application.setPlayerBaseModel?.(restoredProfile.baseModelId);
      const restoredOutfit = findOutfitStyle(restoredProfile.equippedOutfitId);
      application.setPlayerOutfit?.(restoredOutfit.color, restoredOutfit.trimColor);
      application.exitPhotoMode?.();
      application.syncFollowingPet?.(restoredState.pets.following, {
        reposition: true,
        resetHome: true,
      });
      const loadedSavedAt = Date.parse(loaded.data.updatedAt);
      setLastSavedAt(Number.isNaN(loadedSavedAt) ? Date.now() : loadedSavedAt);
      dirtyRef.current = false;
      setDirty(false);
      setReadError(undefined);
      setStarted(true);
      setPanel(null);
      setShowTasks(false);
      setNotice('');
      setPetFeedback('');
      setBestFriendUnlocked(null);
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
      const loadedVersion = (loaded.data.data.game as { modelVersion?: number }).modelVersion;
      const needsUpgrade = loadedVersion === 1 || loadedVersion === 2 || loadedVersion === 3;
      let persisted = true;
      if (interrupted || needsUpgrade) {
        try {
          persisted = await writeCheckpoint();
        } catch {
          persisted = false;
          uncertainWrite.current = !!pendingWrite.current;
          saveErrorRef.current = 'INTERNAL_ERROR';
          setSaveError('INTERNAL_ERROR');
        }
      }
      setStatus(persisted ? '已读取本地存档' : '已读取，但恢复后保存失败');
      challengePhase.current = 'none';
      challengeRef.current = null;
      setChallenge(null);
      setOffer(null);
      setReward(null);
      setGameOpen(false);
      setChallengeSave('idle');
      setConfirmReload(false);
      setLifeConfirm(null);
      seenEventIdsRef.current.clear();
      setEventPopupId(null);
      const restoredPending = pendingLesson(restoredState);
      if (restoredPending) {
        setLessonChoice({
          sessionId: restoredPending,
          semesterId: restoredState.semester.semesterId,
          error: '',
        });
        setLessonHidden(false);
        application.setMode('EXPLORING');
        application.setMode('DIALOGUE');
      } else {
        setLessonChoice(null);
        setLessonHidden(false);
        application.setMode('EXPLORING');
      }
      releaseLock.current?.();
      releaseLock.current = null;
      return true;
    };
    try {
      if (releaseLock.current) return await recover();
      else
        return await navigator.locks.request(
          'campus-tales-integration-save:' + id,
          { ifAvailable: true },
          async (lock) => {
            if (!lock) {
              setStatus('存档正被其他页面使用');
              return;
            }
            return await recover();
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

  const listSequence = useRef(0);
  const refresh = useCallback(async () => {
    const seq = ++listSequence.current;
    const rows = await repository.list();
    if (seq !== listSequence.current) return;
    if (!rows.ok) {
      setStartup({ status: 'failed', errorCode: 'INTERNAL_ERROR' });
      setReadError('INTERNAL_ERROR');
      return;
    }
    const items = rows.data
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((row) => ({
        id: row.saveId,
        name: row.name,
        revision: row.revision,
        semester: '第' + row.summary.semesterNumber + '学期',
        day: row.summary.day,
        time: time(row.summary.minuteOfDay),
        updatedAt: new Date(row.updatedAt).toLocaleString('zh-CN'),
      }));
    setSaves(items);
    setStartup(items[0] ? { status: 'ready', latestSave: items[0] } : { status: 'ready' });
  }, [repository]);
  useEffect(() => {
    if (!started) {
      application.setMode('MENU');
      let live = true;
      queueMicrotask(() => {
        if (live) void refresh();
      });
      return () => {
        live = false;
      };
    }
  }, [application, started, refresh]);
  autoSaveRef.current = autoSave;
  useEffect(() => {
    lastObservedRef.current = persistedFingerprint(gameplay.stateReader.getState());
    return gameplay.stateReader.subscribe(() => {
      const nextFp = persistedFingerprint(gameplay.stateReader.getState());
      const prevFp = lastObservedRef.current;
      lastObservedRef.current = nextFp;
      if (suppressDirtyRef.current) return;
      if (prevFp && prevFp === nextFp) return;
      stateVersionRef.current += 1;
      setDirty(true);
    });
  }, [gameplay, setDirty]);
  useEffect(() => application.subscribeInteractionLocation(() => setNotice('')), [application]);
  useEffect(() => {
    if (!started) return;
    const triggerAutoSave = () => {
      if (
        !dirtyRef.current ||
        busyRef.current ||
        saveErrorRef.current ||
        challengeRef.current ||
        gameOpen ||
        offer ||
        application.getMode() !== 'EXPLORING'
      ) {
        return;
      }
      void autoSaveRef.current();
    };
    const timer = window.setInterval(triggerAutoSave, AUTO_SAVE_INTERVAL_MS);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') triggerAutoSave();
    };
    window.addEventListener('pagehide', triggerAutoSave);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', triggerAutoSave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [application, gameOpen, offer, started]);
  useEffect(() => {
    if (!started || !location || mode !== 'EXPLORING' || application.isFocusPaused()) return;
    gameplay.commands.enterLocation({ locationId: location.businessLocationId });
  }, [application, gameplay, location, started, mode]);
  async function loadSlot(id: string, rev?: number): Promise<'completed' | 'failed'> {
    setLoading(true);
    setReadError(undefined);
    try {
      if (await reloadAfterConflict(id, rev)) return 'completed';
      setReadError((prev) => prev ?? 'INTERNAL_ERROR');
      await refresh();
      return 'failed';
    } finally {
      setLoading(false);
    }
  }
  async function newGame(): Promise<'completed' | 'failed'> {
    if (busyRef.current) return 'failed';
    if (!debug) {
      const fresh = createV1Gameplay();
      if (fresh.ok) {
        suppressDirtyRef.current = true;
        try {
          gameplay.restoreSnapshot(fresh.data.getSnapshot(), true);
        } finally {
          suppressDirtyRef.current = false;
        }
        const freshState = gameplay.stateReader.getState();
        lastObservedRef.current = persistedFingerprint(freshState);
        application.setPlayerBaseModel?.(freshState.profile.baseModelId);
        const spec = findOutfitStyle(freshState.profile.equippedOutfitId);
        application.setPlayerOutfit?.(spec.color, spec.trimColor);
      }
    }
    setLifeConfirm(null);
    setLessonChoice(null);
    setLessonHidden(false);
    seenEventIdsRef.current.clear();
    setEventPopupId(null);
    if (!slot.current.id || (!debug && revisionRef.current !== null)) {
      slot.current = {
        id: crypto.randomUUID(),
        name: '沙河校区 · ' + new Date().toLocaleString('zh-CN'),
      };
      revisionRef.current = null;
      setRevision(null);
    }
    if (saveErrorRef.current) await retryAutoSave();
    else {
      setLastSavedAt(null);
      await autoSave();
    }
    if (revisionRef.current === null) {
      await refresh();
      return 'failed';
    }
    sound.play('start');
    setStarted(true);
    application.setMode('EXPLORING');
    return 'completed';
  }
  async function newGameWithSetup(setup: NewGameSetupResult): Promise<void> {
    if (busyRef.current) return;
    const fresh = createV1Gameplay({
      nickname: setup.nickname,
      baseModelId: setup.baseModelId,
      timetable: setup.timetable,
    });
    if (!fresh.ok) return;
    suppressDirtyRef.current = true;
    try {
      gameplay.restoreSnapshot(fresh.data.getSnapshot(), true);
    } finally {
      suppressDirtyRef.current = false;
    }
    const createdState = gameplay.stateReader.getState();
    lastObservedRef.current = persistedFingerprint(createdState);
    const createdProfile = createdState.profile;
    application.setPlayerBaseModel?.(createdProfile.baseModelId);
    const spec = findOutfitStyle(createdProfile.equippedOutfitId);
    application.setPlayerOutfit?.(spec.color, spec.trimColor);
    setLifeConfirm(null);
    setLessonChoice(null);
    setLessonHidden(false);
    seenEventIdsRef.current.clear();
    setEventPopupId(null);
    slot.current = {
      id: crypto.randomUUID(),
      name: `${setup.nickname} · 沙河校区`,
    };
    revisionRef.current = null;
    setRevision(null);
    setLastSavedAt(null);
    await autoSave();
    if (revisionRef.current === null) {
      await refresh();
      return;
    }
    sound.play('start');
    setPanel(null);
    setStarted(true);
    application.setMode('EXPLORING');
  }
  function resume() {
    setPanel(null);
    application.setMode('EXPLORING');
  }
  function manage() {
    setReadError(undefined);
    setPanel('saves');
    void refresh();
  }
  function lifeError(code: string) {
    const messages: Record<string, string> = {
      ALREADY_FULL: '已经满了，无需重复操作',
      INSUFFICIENT_COINS: '邮币不足',
      INSUFFICIENT_CAMPUS_EXP: '校园经验不足',
      INSUFFICIENT_ENERGY: '体力不足，请回宿舍睡觉',
      INSUFFICIENT_HUNGER: '饥饿值不足，请先去食堂用餐',
      STALE_CLOCK: '时间已变化，请重新确认',
      INVALID_DURATION: '休息时长无效',
      TERM_OVERRUN: '操作耗时将超过第 7 天午夜，请缩短时长或选择睡觉结算',
      NO_PENDING_LESSON: '当前没有待选择的课堂',
      UNKNOWN_BASE_MODEL: '无效的角色形象',
      SEMESTER_COMPLETED: '本学期已结算，无法执行此操作',
      WRONG_LOCATION: '请前往对应地点',
      DAILY_LIMIT: '今日已达上限',
      SESSION_NOT_FOUND: '课程场次不存在',
      ATTENDANCE_CLOSED: '当前不在该课程的点名签到窗口内',
      CHALLENGE_BUSY: '请先完成当前课堂选择或挑战',
      NOT_ABSENT: '该课程并非缺勤状态，无法补签',
      NOT_PENDING: '该课程非待签到状态，无法请假',
      SESSION_EXPIRED: '该课程签到窗口已过，无法请假',
      LEAVE_USED: '本学期请假次数已用完',
      LEAVE_CLOSED: '点名已开始或课程已过，无法请假',
      CARD_ALREADY_REDEEMED: '本学期已兑换过补签卡',
      NO_MAKEUP_CARD: '当前没有可用的补签卡',
      EVENT_CLOSED: '该校园事件已处理或已过期',
      OUTFIT_LOCKED: '该服装尚未满足解锁条件',
      OUTFIT_NOT_OWNED: '尚未拥有该服装',
      ALREADY_OWNED: '已拥有该服装',
      UNKNOWN_OUTFIT: '未找到该服装',
      P1_DISABLED: '当前存档模式不支持此操作',
    };
    return messages[code] ?? '操作失败：' + code;
  }
  function sleep() {
    const activeDorm = dormCutscene;
    const fromDormBed = activeDorm?.stage === 'bed-sit';
    if (
      (!fromDormBed && (panel !== 'sleep' || application.getMode() !== 'MENU')) ||
      busyRef.current ||
      application.isFocusPaused()
    )
      return;
    const here = application.getInteractionLocation();
    resume();
    if (here?.action !== 'rest' && !activeDorm) return;
    const businessLocationId =
      here?.businessLocationId ?? gameplay.stateReader.getState().rules.dormLocationId;
    const dormId = activeDorm?.dormId ?? here?.id ?? 'north-dorm-a';
    const dormName = activeDorm?.dormName ?? here?.name ?? '宿舍';
    const move = gameplay.commands.sleep({ locationId: businessLocationId }, sleepTime.current);
    if (!move.ok) {
      setNotice(lifeError(move.error.code));
      return;
    }
    application.exitPhotoMode?.();
    const nextState = gameplay.stateReader.getState();
    const nextFollowing = nextState.pets.following;
    application.syncFollowingPet?.(nextFollowing, {
      reposition: nextFollowing !== null,
      resetHome: nextFollowing === null,
    });
    sound.play('sleep');
    setNotice('已睡醒，体力恢复至 100');
    // Sleep publishes dayEnded synchronously. Consume that queued save before resuming input.
    dailyPending.current = false;
    void autoSave();
    if (nextState.semester.status === 'completed') {
      if (activeDorm) {
        setDormCutscene(null);
        application.exitDormRoom?.(dormId);
      }
      return;
    }
    if (activeDorm?.inDorm3D && application.setDormPhase) {
      application.setDormPhase('night-bed');
      setDormCutscene({
        dormId,
        dormName,
        day: nextState.clock.day,
        stage: 'night-bed',
        atDoor: false,
        inDorm3D: true,
      });
      return;
    }
    if (application.enterDormRoom?.(dormId, 'night-bed')) {
      setDormCutscene({
        dormId,
        dormName,
        day: nextState.clock.day,
        stage: 'night-bed',
        atDoor: false,
        inDorm3D: true,
      });
    } else if (activeDorm) {
      setDormCutscene(null);
    }
  }
  function confirmDormNap() {
    if (!dormCutscene || busyRef.current || saveErrorRef.current) return;
    const duration = dormCutscene.napDuration ?? 60;
    const now = gameplay.stateReader.getState();
    const here = application.getInteractionLocation();
    const dormLocationId = here?.businessLocationId ?? now.rules.dormLocationId;
    const result =
      now.modelVersion === 4 && !now.legacyTerm
        ? gameplay.commands.rest({ locationId: dormLocationId }, duration, actionStamp(now))
        : gameplay.commands.rest({ locationId: dormLocationId });
    if (!result.ok) {
      const msg = lifeError(result.error.code);
      sound.play('fail');
      setNotice(msg);
      setDormCutscene((cur) => (cur ? { ...cur, bedFeedback: msg } : null));
      return;
    }
    const delta = result.data.actualDelta;
    const msg = `小憩 ${duration} 分钟，体力 +${delta.energy}`;
    sound.play('reward');
    setNotice(msg);
    void autoSave();
    if (dormCutscene.inDorm3D) {
      application.setDormPhase?.('enter-roam');
      setDormCutscene((cur) =>
        cur
          ? {
              ...cur,
              stage: 'enter-roam',
              bedStep: 'choose',
              bedFeedback: msg,
            }
          : null,
      );
    } else {
      setDormCutscene(null);
      application.setMode('EXPLORING');
    }
  }
  const names = new Map(snapshot.courses.timetable.names.map((item) => [item.courseId, item.name]));
  const courses = snapshot.courses.timetable.sessions.map((session) => {
    const status = attendanceInfo(snapshot, session.sessionId)?.status ?? 'pending';
    const attendanceLabel =
      (
        {
          pending: '未签到',
          attended: '已签到',
          absent: '缺勤',
          excused: '已请假',
          leave: '已请假',
          'made-up': '已补签',
        } as Record<string, string>
      )[status] ?? '未签到';
    return {
      id: session.sessionId,
      day: session.day,
      name: names.get(session.courseId) ?? session.courseId,
      time: time(session.startMinute),
      place: session.locationId === 'teaching' ? '教学实验综合楼' : '学生活动中心',
      attendance: attendanceLabel,
      category: isFeatured(session.courseId) ? ('featured' as const) : ('regular' as const),
    };
  });
  const next = courses.find(
    (course, i) =>
      course.day === snapshot.clock.day &&
      snapshot.courses.timetable.sessions[i]!.startMinute >= snapshot.clock.minuteOfDay,
  );
  const currentCoins = snapshot.resources.coins;
  const currentExp = snapshot.resources.campusExp;
  const currentLocId = location?.businessLocationId ?? null;

  useEffect(() => {
    application.setPlayerBaseModel?.(snapshot.profile.baseModelId);
  }, [application, snapshot.profile.baseModelId]);

  useEffect(() => {
    const spec = findOutfitStyle(snapshot.profile.equippedOutfitId);
    application.setPlayerOutfit?.(spec.color, spec.trimColor);
  }, [application, snapshot.profile.equippedOutfitId]);

  useEffect(() => {
    application.setTimeOfDay?.(snapshot.clock.minuteOfDay);
  }, [application, snapshot.clock.minuteOfDay]);

  async function runP1Command(commandId: string): Promise<CommandResult> {
    const locationId = currentLocation() ?? 'shahe-campus';
    let okMessage: string | null = null;
    let errCode: string | null = null;

    if (commandId.startsWith('checkin:')) {
      const sessionId = commandId.slice('checkin:'.length);
      const res = gameplay.commands.checkIn(sessionId, { locationId });
      if (res.ok) {
        const after = gameplay.stateReader.getState();
        if (after.modelVersion === 4 && !after.legacyTerm) {
          okMessage = res.data.duplicate ? '已完成本场签到' : '签到成功，请选择继续听课或离开教室';
          const pending = pendingLesson(after);
          if (pending) {
            openLessonChoice(pending, after.semester.semesterId);
          }
        } else {
          okMessage = `签到成功，知识 +${res.data.knowledgeGained}`;
          if (res.data.offer) {
            enterChallengeDialogue(sessionId);
          }
        }
      } else {
        errCode = res.error.code;
      }
    } else if (commandId === 'exchange:card') {
      const res = gameplay.commands.redeemMakeupCard();
      if (res.ok) okMessage = `已消耗 ${P1_RULES.makeupCost} 校园经验兑换 1 张补签卡。`;
      else errCode = res.error.code;
    } else if (commandId.startsWith('correct:')) {
      const sessionId = commandId.slice('correct:'.length);
      const res = gameplay.commands.useMakeupCard(sessionId);
      if (res.ok) okMessage = '补签成功，该场缺勤已标记为已补签。';
      else errCode = res.error.code;
    } else if (commandId.startsWith('leave:')) {
      const sessionId = commandId.slice('leave:'.length);
      const res = gameplay.commands.requestLeave(sessionId);
      if (res.ok) okMessage = '请假申请成功，本场课程不计入出勤分母。';
      else errCode = res.error.code;
    } else if (commandId.startsWith('event:join:')) {
      const eventId = commandId.slice('event:join:'.length);
      const res = gameplay.commands.resolveEvent(eventId, 'join', { locationId });
      if (res.ok) okMessage = '已参与校园事件并领取奖励。';
      else errCode = res.error.code;
    } else if (commandId.startsWith('event:ignore:')) {
      const eventId = commandId.slice('event:ignore:'.length);
      const res = gameplay.commands.resolveEvent(eventId, 'ignore', { locationId });
      if (res.ok) okMessage = '已忽略该校园事件。';
      else errCode = res.error.code;
    } else if (commandId === 'activity:campus') {
      const res = gameplay.commands.campusActivity({ locationId });
      if (res.ok) okMessage = '已参加今日校园活动。';
      else errCode = res.error.code;
    } else if (commandId === 'activity:part-time') {
      const res = gameplay.commands.campusPartTime({ locationId });
      if (res.ok) okMessage = '已完成今日校园兼职。';
      else errCode = res.error.code;
    } else if (commandId.startsWith('buy:')) {
      const outfitId = commandId.slice('buy:'.length);
      const res = gameplay.commands.buyOutfit(outfitId, { locationId });
      if (res.ok) okMessage = '已获取该服装，可在衣柜中随时换装。';
      else errCode = res.error.code;
    } else if (commandId.startsWith('equip:')) {
      const outfitId = commandId.slice('equip:'.length);
      const res = gameplay.commands.equipOutfit(outfitId);
      if (res.ok) {
        const style = findOutfitStyle(outfitId);
        application.setPlayerOutfit?.(style.color, style.trimColor);
        okMessage = '已切换服装外观。';
      } else {
        errCode = res.error.code;
      }
    } else {
      sound.play('fail');
      return { ok: false, message: '不支持的操作指令。' };
    }

    if (errCode) {
      const msg = lifeError(errCode);
      sound.play('fail');
      setNotice(msg);
      return { ok: false, message: msg };
    }

    const message = okMessage ?? '操作成功';
    sound.play('reward');
    setNotice(message);
    stateVersionRef.current += 1;
    dirtyRef.current = true;
    setDirty(true);
    if (slot.current.id) void autoSave();
    return { ok: true, message };
  }

  const attendanceView = buildAttendanceView(snapshot, currentLocId);
  const boardItems = buildBoardItems(snapshot, currentLocId);
  const outfitItems = buildOutfitView(snapshot, currentLocId);
  const p1SessionId = `${slot.current.id || 'session'}:${snapshot.semester.semesterNumber}:${snapshot.clock.day}`;

  const data: CampusData = {
    semester: `第${snapshot.semester.semesterNumber}学期`,
    day: snapshot.clock.day,
    weekday: `星期${'一二三四五六日'[(snapshot.clock.day - 1) % 7]}`,
    time: time(snapshot.clock.minuteOfDay),
    location: location?.name ?? '沙河校区',
    ...snapshot.resources,
    coins: currentCoins,
    experience: currentExp,
    saveStatus: lastSavedAt ? `${status} · 最近保存 ${savedAtText(lastSavedAt)}` : status,
    courses,
    nextCourse: next ? `${next.name} ${next.time}` : '今天暂无',
    progress: snapshot.courses.progress.map((item) => ({
      name: names.get(item.courseId) ?? item.courseId,
      knowledge: item.knowledge,
      mastered: item.knowledge >= 100,
    })),
  };

  function start(gameId: '2048' | 'runner' | 'snake' | 'word-whack') {
    if (busyRef.current) return;
    if (application.getMode() === 'MENU') {
      setPanel(null);
      application.setMode('EXPLORING');
    }
    if (application.getMode() !== 'EXPLORING') return;
    const id = crypto.randomUUID();
    manager.initialize({
      challengeId: id,
      courseId: 'practice',
      courseSessionId: id,
      gameId,
      options: { ...defaultChallengeOptions, seed: crypto.getRandomValues(new Uint32Array(1))[0]! },
    });
    if (!application.setMode('MINIGAME')) return;
    sound.play('start');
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
        attendanceInfo(snapshot, session.sessionId)?.open === true,
    );

  useEffect(() => {
    if (snapshot.semester.result && !busy && !gameOpen && mode === 'EXPLORING')
      application.setMode('MENU');
  }, [snapshot.semester.result, busy, gameOpen, mode, application]);
  const session = snapshot.courses.timetable.sessions.find((s) => s.sessionId === offer);
  const finished = reward
    ? snapshot.courses.records.find((r) => r.sessionId === reward.courseSessionId)?.result
    : null;
  const semester = snapshot.semester.result;
  const conflict = saveError === 'SAVE_CONFLICT' || saveError === 'SAVE_ID_CONFLICT';
  const view: SaveView = {
    saves,
    dirty: dirty || !!saveError,
    lastSavedAt,
    challengeActive: !!challenge,
    status: loading
      ? 'loading'
      : busy
        ? 'saving'
        : conflict
          ? 'conflict'
          : saveError
            ? 'save-failed'
            : readError
              ? 'load-failed'
              : started && !dirty
                ? 'saved'
                : 'idle',
    ...(!loading && readError ? { errorCode: readError } : {}),
  };
  if (panel === 'saves')
    return (
      <SavePanel
        view={view}
        resolution={null}
        {...(started
          ? {
              onSave: async () => {
                setReadError(undefined);
                if (saveErrorRef.current) await retryAutoSave();
                else await autoSave();
                await refresh();
              },
            }
          : {})}
        onLoad={async (s) => {
          await loadSlot(s.id, s.revision);
        }}
        onReload={async () => {
          await loadSlot(slot.current.id);
        }}
        onCancelConflict={() => {
          setDeferSaveRecovery(true);
          resume();
        }}
        onDelete={async (s) => {
          if (started && s.id === slot.current.id) {
            window.alert('当前正在使用此存档，请先切换存档或在启动界面删除。');
            return;
          }
          const removed = await repository.delete(s.id, s.revision);
          setReadError(
            removed.ok
              ? undefined
              : removed.error.code === 'UNAUTHORIZED'
                ? 'INTERNAL_ERROR'
                : removed.error.code,
          );
          await refresh();
        }}
        onClose={() => {
          setReadError(undefined);
          if (started) resume();
          else setPanel(null);
        }}
      />
    );
  if (panel === 'account')
    return (
      <AccountCloudModal
        auth={services.auth}
        cloud={services.cloud}
        syncService={syncService}
        localRepo={repository}
        {...(services.databaseBase ? { databaseBase: services.databaseBase } : {})}
        session={accountSession}
        sessionKey={String(sessionEpoch)}
        {...(started && slot.current.id ? { activeSaveId: slot.current.id } : {})}
        {...(started && dirty ? { activeDirty: true } : {})}
        onSession={handleSessionChange}
        onSessionExpired={() => handleSessionChange({ kind: 'expired' })}
        onLocalChanged={refresh}
        onClose={() => {
          if (started) resume();
          else setPanel(null);
        }}
      />
    );
  if (panel === 'setup')
    return <NewGameSetupModal onConfirm={newGameWithSetup} onCancel={() => setPanel(null)} />;
  if (!started)
    return (
      <>
        <div className="account-start-bar" aria-label="账号状态">
          <span>
            {accountSession.kind === 'account'
              ? `已登录：${accountSession.user.username}`
              : accountSession.kind === 'expired'
                ? '登录已过期（本地模式）'
                : '游客模式（本地存档）'}
          </span>
          <button type="button" onClick={() => setPanel('setup')}>
            自定义建角与课表
          </button>
          <button type="button" onClick={() => setPanel('account')}>
            账号与云存档
          </button>
        </div>
        <GameStartScreen
          view={startup}
          onNewGame={newGame}
          onContinue={(id) => loadSlot(id, saves.find((s) => s.id === id)?.revision)}
          onManageSaves={manage}
          onRetryQuery={() => void refresh()}
        />
      </>
    );
  if (panel === 'board')
    return (
      <CampusBoard
        items={boardItems}
        onCommand={runP1Command}
        commandContext={{ sessionId: p1SessionId }}
        onClose={resume}
      />
    );
  if (panel === 'shop' || panel === 'wardrobe') {
    const currentAvatarSpec =
      PLAYER_AVATARS.find((item) => item.id === snapshot.profile.baseModelId) ?? PLAYER_AVATARS[0]!;
    return (
      <OutfitPanel
        items={outfitItems}
        balance={currentCoins}
        wardrobe={panel === 'wardrobe'}
        renderPreview={(outfit) => (
          <Avatar3DPreview
            baseModelId={currentAvatarSpec.id}
            outfitId={outfit.id}
            outfitColor={outfit.color}
            outfitTrimColor={outfit.trimColor}
            className="avatar-3d-preview"
            ariaLabel={`${currentAvatarSpec.name}试穿${outfit.name}3D预览`}
          />
        )}
        onCommand={runP1Command}
        commandContext={{ sessionId: p1SessionId }}
        onClose={resume}
      />
    );
  }
  if (panel === 'practice')
    return (
      <div className="prototype-game">
        <section className="prototype-game-card" role="dialog" aria-label="小游戏练习场">
          <h2>小游戏练习场</h2>
          <p>自由练习 4 款校园小游戏（练习模式不消耗体力或课程机会）。</p>
          <div className="practice-grid">
            <button type="button" onClick={() => start('2048')}>
              2048 数字合成
            </button>
            <button type="button" onClick={() => start('runner')}>
              校园跑酷
            </button>
            <button type="button" onClick={() => start('snake')}>
              校园贪吃蛇
            </button>
            <button type="button" onClick={() => start('word-whack')}>
              英语单词消消乐
            </button>
          </div>
          <button type="button" onClick={resume}>
            返回校园
          </button>
        </section>
      </div>
    );
  if (panel === 'avatar')
    return (
      <AvatarSwitchModal
        currentBaseModelId={snapshot.profile.baseModelId}
        currentOutfitId={snapshot.profile.equippedOutfitId}
        onSelect={handleSwitchBaseModel}
        onClose={resume}
      />
    );
  if (panel === 'menu')
    return (
      <GameMenu
        onResume={resume}
        onClose={resume}
        challengeActive={!!challenge || !!lessonChoice}
        saveStatus={view.status}
        onSave={manage}
        onLoad={manage}
        onAccount={() => setPanel('account')}
        onAvatar={() => setPanel('avatar')}
        onShop={() => setPanel('shop')}
        onWardrobe={() => setPanel('wardrobe')}
        onPractice={() => setPanel('practice')}
        soundEnabled={soundEnabled}
        onToggleSound={() => {
          const nextSettings = sound.setEnabled(!soundEnabled);
          setSoundEnabled(nextSettings.soundEnabled);
          if (nextSettings.soundEnabled) sound.play('click');
        }}
      />
    );
  if (lifeConfirm)
    return (
      <div className="prototype-game">
        <section
          className="prototype-game-card"
          role="dialog"
          aria-label={lifeConfirm.kind === 'meal' ? '用餐确认' : '休息确认'}
        >
          <h2>{lifeConfirm.kind === 'meal' ? '食堂用餐确认' : '宿舍休息确认'}</h2>
          {lifeConfirm.kind === 'meal' ? (
            <p>预计耗时 60 分钟，消耗 10 邮币，恢复 35 饱腹（先按 60 分钟结算自然饱腹消耗）。</p>
          ) : (
            <>
              <p>选择休息时长（当前体力 {snapshot.resources.energy}/100）：</p>
              <div className="prototype-practice-list" role="radiogroup" aria-label="休息时长">
                {([30, 60, 120] as const).map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    role="radio"
                    aria-checked={lifeConfirm.duration === minutes}
                    onClick={() =>
                      setLifeConfirm((cur) =>
                        cur ? { ...cur, duration: minutes, error: '' } : null,
                      )
                    }
                  >
                    休息 {minutes} 分钟（体力 +{minutes / 2}）
                  </button>
                ))}
              </div>
            </>
          )}
          {lifeConfirm.error && <p role="alert">{lifeConfirm.error}</p>}
          <div className="prototype-practice-list">
            <button
              type="button"
              onClick={() => {
                setLifeConfirm(null);
                resume();
              }}
            >
              取消
            </button>
            <button type="button" disabled={busy} onClick={confirmLifeAction}>
              {lifeConfirm.kind === 'meal' ? '确认用餐' : '确认休息'}
            </button>
          </div>
        </section>
      </div>
    );
  if (panel === 'sleep')
    return (
      <div className="prototype-game">
        <section className="prototype-game-card" role="dialog" aria-label="睡觉确认">
          <h2>回宿舍睡觉</h2>
          <p>
            第{sleepTime.current.day}天 · {time(sleepTime.current.minuteOfDay)}
          </p>
          <p>
            {sleepTime.current.minuteOfDay < 480
              ? '睡到今天 08:00'
              : sleepTime.current.day === 7
                ? '结束本学期并结算'
                : '睡到明天 08:00'}
            ，体力恢复至 100。错过的课程将记为缺勤。
          </p>
          <button onClick={resume}>取消</button>
          <button onClick={sleep}>确认睡觉</button>
        </section>
      </div>
    );
  if (dormCutscene) {
    const isDormRoaming =
      dormCutscene.stage === 'enter-roam' || dormCutscene.stage === 'morning-roam';
    const sitOnBed = () => {
      application.setDormPhase?.('bed-sit');
      setDormCutscene((cur) =>
        cur
          ? {
              ...cur,
              stage: 'bed-sit',
              atDoor: false,
              bedStep: 'choose',
              napDuration: cur.napDuration ?? 60,
              bedFeedback: '',
            }
          : null,
      );
    };
    const leaveBed = () => {
      if (dormCutscene.inDorm3D) {
        application.setDormPhase?.('enter-roam');
        setDormCutscene((cur) =>
          cur ? { ...cur, stage: 'enter-roam', bedStep: 'choose', bedFeedback: '' } : null,
        );
      } else {
        setDormCutscene(null);
        application.setMode('EXPLORING');
      }
    };
    return dormCutscene.stage === 'sleeping' ? (
      <div className="dorm-cutscene-blackout" role="status" aria-live="polite">
        <div className="dorm-cutscene-sleep-copy">
          <span className="dorm-sleep-moon" aria-hidden="true">
            ☾
          </span>
          <h2>正在睡觉...</h2>
          <p>
            {dormCutscene.dormName} · 即将迎来第 {dormCutscene.day} 天 08:00
          </p>
        </div>
      </div>
    ) : (
      <div className="dorm-cutscene-hud" role="dialog" aria-label="宿舍画面">
        {dormCutscene.stage === 'bed-sit' && (
          <section className="dorm-bed-modal" role="dialog" aria-label="床边休息与睡觉选择">
            {dormCutscene.bedStep === 'nap' ? (
              <>
                <h2>小憩 · 补充体力</h2>
                <p>
                  第{snapshot.clock.day}天 · {time(snapshot.clock.minuteOfDay)} · 当前体力{' '}
                  {snapshot.resources.energy}/100
                </p>
                <div className="dorm-bed-durations" role="radiogroup" aria-label="小憩时长">
                  {([30, 60, 120] as const).map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      role="radio"
                      aria-checked={(dormCutscene.napDuration ?? 60) === minutes}
                      onClick={() =>
                        setDormCutscene((cur) =>
                          cur ? { ...cur, napDuration: minutes, bedFeedback: '' } : null,
                        )
                      }
                    >
                      小憩 {minutes} 分钟（体力 +{minutes / 2}）
                    </button>
                  ))}
                </div>
                {dormCutscene.bedFeedback && <p role="alert">{dormCutscene.bedFeedback}</p>}
                <div className="dorm-bed-footer">
                  <button
                    type="button"
                    className="dorm-exit-btn dorm-exit-btn-secondary"
                    onClick={() =>
                      setDormCutscene((cur) =>
                        cur ? { ...cur, bedStep: 'choose', bedFeedback: '' } : null,
                      )
                    }
                  >
                    返回
                  </button>
                  <button
                    type="button"
                    className="dorm-exit-btn"
                    disabled={busy}
                    onClick={confirmDormNap}
                  >
                    确认小憩
                  </button>
                </div>
              </>
            ) : dormCutscene.bedStep === 'sleep' ? (
              <>
                <h2>晚安睡觉</h2>
                <p>
                  第{snapshot.clock.day}天 · {time(snapshot.clock.minuteOfDay)}
                </p>
                <p>
                  {snapshot.clock.minuteOfDay < 480
                    ? '睡到今天 08:00'
                    : snapshot.clock.day === 7
                      ? '结束本学期并结算'
                      : '睡到明天 08:00'}
                  ，体力恢复至 100。错过的课程将记为缺勤。
                </p>
                <div className="dorm-bed-footer">
                  <button
                    type="button"
                    className="dorm-exit-btn dorm-exit-btn-secondary"
                    onClick={() =>
                      setDormCutscene((cur) =>
                        cur ? { ...cur, bedStep: 'choose', bedFeedback: '' } : null,
                      )
                    }
                  >
                    返回
                  </button>
                  <button
                    type="button"
                    className="dorm-exit-btn"
                    disabled={busy || !!saveError}
                    onClick={() => {
                      const { day, minuteOfDay } = gameplay.stateReader.getState().clock;
                      sleepTime.current = { day, minuteOfDay };
                      sleep();
                    }}
                  >
                    确认晚安睡觉
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2>坐在床边 · {dormCutscene.dormName}</h2>
                <p>
                  第{snapshot.clock.day}天 · {time(snapshot.clock.minuteOfDay)} · 当前体力{' '}
                  {snapshot.resources.energy}/100
                </p>
                <div className="dorm-bed-mode-grid">
                  <button
                    type="button"
                    className="dorm-bed-choice-btn"
                    onClick={() =>
                      setDormCutscene((cur) =>
                        cur ? { ...cur, bedStep: 'nap', bedFeedback: '' } : null,
                      )
                    }
                  >
                    <strong>小憩</strong>
                    <span>休息一段时间补充体力（可选 30 / 60 / 120 分钟）</span>
                  </button>
                  <button
                    type="button"
                    className="dorm-bed-choice-btn"
                    disabled={!!saveError}
                    onClick={() =>
                      setDormCutscene((cur) =>
                        cur ? { ...cur, bedStep: 'sleep', bedFeedback: '' } : null,
                      )
                    }
                  >
                    <strong>晚安睡觉</strong>
                    <span>直接睡觉变到第二天 08:00，体力回满</span>
                  </button>
                </div>
                <div className="dorm-bed-footer">
                  <button
                    type="button"
                    className="dorm-exit-btn dorm-exit-btn-secondary"
                    onClick={leaveBed}
                  >
                    离开床边
                  </button>
                </div>
              </>
            )}
          </section>
        )}
        <div className="dorm-cutscene-bar">
          <div>
            <strong>
              {dormCutscene.stage === 'night-bed'
                ? `${dormCutscene.dormName} · 402 寝室 · 准备入睡`
                : dormCutscene.stage === 'morning-wake'
                  ? `天亮了 · 第 ${dormCutscene.day} 天 08:00`
                  : dormCutscene.stage === 'bed-sit'
                    ? `${dormCutscene.dormName} · 402 寝室 · 坐在床边`
                    : `${dormCutscene.dormName} · 402 寝室`}
            </strong>
            <span>
              {dormCutscene.stage === 'night-bed'
                ? '回到宿舍盖好被子躺下休息，今晚好好睡一觉...'
                : dormCutscene.stage === 'morning-wake'
                  ? '清晨阳光照进宿舍，站在窗边迎着晨光醒来！体力已恢复至 100。'
                  : dormCutscene.stage === 'bed-sit'
                    ? '已坐到床边，请选择「小憩」补充体力或「晚安睡觉」到第二天。'
                    : dormCutscene.atDoor
                      ? '已走到寝室门口，是否现在下楼出门？'
                      : nearDormBed
                        ? '已走到床边，点击床铺或右侧按钮坐到床上。'
                        : dormCutscene.bedFeedback
                          ? `${dormCutscene.bedFeedback} · 走到床边点击床可继续休息，走到门口可下楼。`
                          : '按 WASD / 方向键在宿舍内走动，走到床边点击床可小憩或睡觉，走到门口可选择下楼。'}
            </span>
          </div>
          {dormCutscene.stage === 'morning-wake' && (
            <button
              type="button"
              className="dorm-exit-btn"
              onClick={() => {
                application.setDormPhase?.('morning-roam');
                setDormCutscene((cur) =>
                  cur ? { ...cur, stage: 'morning-roam', atDoor: false } : null,
                );
              }}
            >
              在宿舍走动
            </button>
          )}
          {isDormRoaming && nearDormBed && !dormCutscene.atDoor && (
            <button type="button" className="dorm-exit-btn" onClick={sitOnBed}>
              坐到床上
            </button>
          )}
          {isDormRoaming && dormCutscene.atDoor && (
            <div className="dorm-exit-actions">
              <button
                type="button"
                className="dorm-exit-btn"
                onClick={() => {
                  const dormId = dormCutscene.dormId;
                  setDormCutscene(null);
                  application.exitDormRoom?.(dormId);
                }}
              >
                下楼出门
              </button>
              <button
                type="button"
                className="dorm-exit-btn dorm-exit-btn-secondary"
                onClick={() => {
                  setDormCutscene((cur) => (cur ? { ...cur, atDoor: false } : null));
                }}
              >
                留在宿舍
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }
  if (inCanteen)
    return (
      <div className="dorm-cutscene-hud" role="dialog" aria-label="学生餐厅室内">
        <div className="dorm-cutscene-bar">
          <div>
            <strong>学生餐厅 · 食堂一层大厅</strong>
            <span>
              按 WASD / 方向键在食堂内自由走动，走到南侧玻璃双开门即可走出食堂。
              {notice ? `（${notice}）` : ''}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="dorm-exit-btn"
              disabled={busy || !!saveError}
              onClick={() => lifeAction('meal', 'flavor')}
            >
              窗口用餐
            </button>
            <button
              type="button"
              className="dorm-exit-btn"
              onClick={() => {
                setInCanteen(false);
                application.exitCanteen?.('student');
              }}
            >
              走出食堂
            </button>
          </div>
        </div>
      </div>
    );
  if (semester && !saveError && !gameOpen) {
    const summary = buildSemesterSummary(snapshot);
    return (
      <div className="prototype-game">
        <section className="prototype-game-card" role="dialog" aria-label="学期结算">
          <h2>第{semester.semesterNumber}学期结算</h2>
          {summary.currentTerm && (
            <p>
              {summary.currentTerm.evaluation} · 平均知识 {summary.currentTerm.average}
              {summary.currentTerm.attendanceRate !== null
                ? ` · 出勤率 ${summary.currentTerm.attendanceRate}%`
                : ''}
            </p>
          )}
          {semester.courses.map((c) => (
            <p key={c.courseId}>
              {c.name} · 出勤 {c.attended}/{c.total} · 知识 {c.knowledge}
            </p>
          ))}
          <p>
            完成任务 {semester.tasksCompleted} · 到访地点 {semester.visitedLocations} · 校园活动{' '}
            {semester.activities} · 校园兼职 {semester.jobs}
          </p>
          <div aria-label="学期成就">
            {summary.badges.length > 0 ? (
              <p>已收集徽章：{summary.badges.map((b) => b.label).join(' · ')}</p>
            ) : (
              <p>本学期暂未解锁徽章</p>
            )}
          </div>
          <button
            disabled={busy}
            onClick={() => {
              if (busyRef.current) return;
              const next = gameplay.commands.startNextSemester();
              if (next.ok) {
                sound.play('success');
                resume();
                setNotice('新学期开始');
                void autoSave();
              } else setNotice(lifeError(next.error.code));
            }}
          >
            开始下一学期
          </button>
        </section>
      </div>
    );
  }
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
      <div className="prototype-hud" inert={mode !== 'EXPLORING' && mode !== 'MENU'}>
        <CampusUI
          key={campusUiKey}
          data={data}
          {...(!debug ? { saveFeedback: view } : {})}
          onPanelChange={(open) => application.setMode(open ? 'MENU' : 'EXPLORING')}
          onAction={(action) => {
            if (action === 'tasks') setShowTasks((v) => !v);
            else if (
              !busyRef.current &&
              (application.getMode() === 'EXPLORING' ||
                (application.getMode() === 'MENU' && panel === null))
            ) {
              if (application.getMode() === 'MENU') setCampusUiKey((k) => k + 1);
              application.setMode('MENU');
              setPanel('menu');
            }
          }}
          features={{
            notices: attendanceView.notices,
            attendance: (
              <AttendancePanel
                notices={attendanceView.notices}
                cards={attendanceView.cards}
                exchangeCondition={attendanceView.exchangeCondition}
                exchange={attendanceView.exchange}
                corrections={attendanceView.corrections}
                leave={attendanceView.leave}
                onCommand={runP1Command}
                commandContext={{ sessionId: p1SessionId }}
              />
            ),
            onBoard: () => {
              if (
                !busyRef.current &&
                (application.getMode() === 'EXPLORING' ||
                  (application.getMode() === 'MENU' && panel === null))
              ) {
                if (application.getMode() === 'MENU') setCampusUiKey((k) => k + 1);
                application.setMode('MENU');
                setPanel('board');
              }
            },
          }}
        />
      </div>
      {(debug || showTasks || !!saveError) && (
        <div
          className="prototype-actions"
          onKeyDown={(event) => event.stopPropagation()}
          onKeyUp={(event) => event.stopPropagation()}
        >
          {debug && <strong>联调试玩</strong>}
          {saveError && <button onClick={() => setDeferSaveRecovery(false)}>处理未保存进度</button>}
          {debug && (
            <>
              <button disabled={busy || gameOpen} onClick={() => start('2048')}>
                练习 2048
              </button>
              <button disabled={busy || gameOpen} onClick={() => start('runner')}>
                练习跑酷
              </button>
              <button disabled={busy || gameOpen} onClick={() => start('snake')}>
                练习贪吃蛇
              </button>
              <button disabled={busy || gameOpen} onClick={() => start('word-whack')}>
                练习单词消消乐
              </button>
              <button disabled={busy || gameOpen} onClick={() => void storage('save')}>
                保存
              </button>
              <button disabled={busy || gameOpen} onClick={() => void storage('load')}>
                读取
              </button>
              <span role="status">{notice}</span>
            </>
          )}
          {showTasks && (
            <div>
              今日任务：签到 {snapshot.days[snapshot.clock.day - 1]?.attended ? '已完成' : '未完成'}{' '}
              · 吃饭 {snapshot.days[snapshot.clock.day - 1]?.meals ? '已完成' : '未完成'} · 休息{' '}
              {snapshot.days[snapshot.clock.day - 1]?.rests ? '已完成' : '未完成'}
            </div>
          )}
        </div>
      )}
      {location && mode === 'EXPLORING' && !busy && !gameOpen && !offer && !photoPetId && (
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
                : '回宿舍'}
          </button>
          {location.id === 'student' && (
            <button
              onClick={() => {
                if (application.enterCanteen?.('student')) {
                  setInCanteen(true);
                }
              }}
            >
              进入食堂
            </button>
          )}
          {(() => {
            const locationEvent = eventBoard(snapshot).find(
              (item) => !item.global && item.locationId === location.businessLocationId,
            );
            return locationEvent ? (
              <button type="button" onClick={() => setEventPopupId(locationEvent.id)}>
                查看校园事件
              </button>
            ) : null;
          })()}
        </div>
      )}
      {mode === 'EXPLORING' && !gameOpen && !offer && !lessonChoice && (
        <PetPanel
          view={buildPetView({
            pets: snapshot.pets,
            nearbyPetId: nearbyPet?.id ?? null,
            canBuyFood: location?.businessLocationId === 'flavor',
            photoPetId,
            coins: snapshot.resources.coins,
            energy: snapshot.resources.energy,
            busy: busy || !!saveError,
            feedback: petFeedback,
            bestFriendUnlocked,
          })}
          onAction={handlePetAction}
          onExitPhoto={() => application.exitPhotoMode()}
          onDismissUnlock={() => setBestFriendUnlocked(null)}
        />
      )}
      {lessonChoice &&
        !lessonHidden &&
        (() => {
          const lessonSession = snapshot.courses.timetable.sessions.find(
            (item) => item.sessionId === lessonChoice.sessionId,
          );
          const courseId = lessonSession?.courseId;
          const courseName = courseId ? (names.get(courseId) ?? courseId) : '';
          const studyKnowledge =
            courseId && courseId in TERM_RULES.courses
              ? TERM_RULES.courses[courseId as keyof typeof TERM_RULES.courses][1]
              : 40;
          return (
            <div className="prototype-game">
              <section className="prototype-game-card" role="dialog" aria-label="课堂选择">
                <h2>{courseName} · 课堂选择</h2>
                <p>
                  已完成本场签到。继续听课将消耗 15 体力、推进 90 分钟，获得 +{studyKnowledge}{' '}
                  课程知识；离开教室将保留出勤记录，不消耗资源。
                </p>
                {lessonChoice.error && <p role="alert">{lessonChoice.error}</p>}
                <div className="prototype-practice-list">
                  <button type="button" disabled={busy} onClick={() => handleChooseLesson('study')}>
                    继续听课（-15 体力）
                  </button>
                  <button type="button" disabled={busy} onClick={() => handleChooseLesson('leave')}>
                    离开教室
                  </button>
                  <button type="button" onClick={() => setLessonHidden(true)}>
                    稍后决定
                  </button>
                </div>
              </section>
            </div>
          );
        })()}
      {lessonChoice && lessonHidden && (
        <div className="prototype-actions" role="status" aria-label="待选择课堂提醒">
          <button type="button" onClick={() => setLessonHidden(false)}>
            返回课堂选择
          </button>
        </div>
      )}
      {eventPopupId &&
        mode === 'EXPLORING' &&
        !lessonChoice &&
        !offer &&
        !challenge &&
        (() => {
          const activeEvent = eventBoard(snapshot).find((item) => item.id === eventPopupId);
          if (!activeEvent) return null;
          const canResolveHere = activeEvent.global || activeEvent.locationId === currentLocId;
          return (
            <div className="prototype-game">
              <section className="prototype-game-card" role="dialog" aria-label="校园随机事件">
                <h2>校园事件 · {activeEvent.title}</h2>
                <p>
                  {activeEvent.global
                    ? '全校线上事件，当前任意地点均可参与。'
                    : canResolveHere
                      ? `你已到达「${placeLabel(activeEvent.locationId)}」，可立即参与或忽略。`
                      : `该事件位于「${placeLabel(activeEvent.locationId)}」，可打开地图查看感叹号位置后前往参与。`}
                </p>
                <div className="prototype-practice-list">
                  {canResolveHere && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const res = gameplay.commands.resolveEvent(activeEvent.id, 'join', {
                            locationId: currentLocId ?? 'shahe-campus',
                          });
                          if (res.ok) {
                            sound.play('reward');
                            setNotice('已参与校园事件并领取奖励。');
                            setEventPopupId(null);
                            void autoSave();
                          } else {
                            setNotice(lifeError(res.error.code));
                          }
                        }}
                      >
                        参加事件
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const res = gameplay.commands.resolveEvent(activeEvent.id, 'ignore', {
                            locationId: currentLocId ?? 'shahe-campus',
                          });
                          if (res.ok) {
                            setNotice('已忽略该校园事件。');
                            setEventPopupId(null);
                            void autoSave();
                          } else {
                            setNotice(lifeError(res.error.code));
                          }
                        }}
                      >
                        忽略
                      </button>
                    </>
                  )}
                  <button type="button" onClick={() => setEventPopupId(null)}>
                    稍后再看
                  </button>
                </div>
              </section>
            </div>
          );
        })()}
      {offer && session && isFeatured(session.courseId) && !challenge && !busy && !saveError && (
        <ChallengeInvite
          key={offer}
          invitation={(() => {
            const courseName = names.get(session.courseId) ?? session.courseId;
            const gameId = gameIdFor(session.courseId);
            if (gameId === '2048') {
              return {
                courseName,
                game: { kind: '2048' as const, targetTile: snapshot.rules.target2048 },
              };
            }
            if (gameId === 'runner') {
              return {
                courseName,
                game: {
                  kind: 'runner' as const,
                  durationSeconds: snapshot.rules.runnerDurationSeconds,
                },
              };
            }
            return { courseName, game: { kind: gameId } };
          })()}
          onAccept={acceptOffer}
          onDecline={() => {
            const result = gameplay.commands.skipChallenge(offer);
            if (result.ok) {
              setOffer(null);
              resume();
              void autoSave();
            } else setStatus(lifeError(result.error.code));
          }}
        />
      )}
      {offer && (challenge || saveError || busy) && (
        <div className="prototype-game">
          <div className="prototype-game-card">
            <h2>课堂挑战</h2>
            <p>
              {challenge ? '先保存挑战检查点，保存成功后开始。' : '签到成功，是否接受课堂挑战？'}
            </p>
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
      {reward && finished && !resultClosed && (
        <ChallengeResultView
          key={reward.challengeId}
          resolution={null}
          gameId={finished.gameId}
          score={finished.score}
          outcome={finished.outcome}
          rewards={[
            { label: '知识', value: reward.knowledgeGained },
            { label: '校园经验', value: reward.campusExpGained },
          ]}
          saveStatus={
            challengeSave === 'failed' ? (conflict ? 'conflict' : 'save-failed') : challengeSave
          }
          onRetrySave={retryCheckedCheckpoint}
          onClose={() => {
            setResultClosed(true);
            if (challengeSave === 'saved') closeGame();
          }}
        />
      )}
      {gameOpen && (!reward || resultClosed) && (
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
