import {
  endPetDay,
  initialPets,
  interact,
  type PetAction,
  type PetContext,
  type PetId,
} from './pets.js';
import {
  advanceClock,
  createInitialClock,
  isLateReturnWindow,
  sleepUntilMorning,
} from '../clock/clock.js';
import { createRandomState, nextUint32 } from '../random/RandomGenerator.js';
import {
  applyResourceAction,
  applyResourceDelta,
  createInitialResources,
  type ResourceActionId,
  type ResourceDelta,
} from '../resources/resourceSystem.js';
import {
  clone,
  dayRecord,
  deepFreeze,
  DEFAULT_RULES,
  fail,
  gameIdFor,
  ok,
  type ChallengeConfig,
  type GameplayEvent,
  type InteractionContext,
  type MiniGameResult,
  type NewGameConfig,
  type Result,
  type RewardResult,
  type Snapshot,
  type State,
  type Timetable,
} from './model.js';
import { prepareRecovery, validateSnapshot } from './snapshot.js';
import {
  validCampus,
  attendanceInfo,
  campusCommands,
  campusTimetable,
  freshCampus,
} from './campus.js';
import {
  gameDuration,
  makeSemesterResult,
  rewardFor,
  sameResult,
  validMiniGameResult,
} from './settlement.js';
import { createMemoryStore, type Listener, type StoreFactory } from './store.js';
import {
  defaultTimetable,
  isText,
  planCourses,
  validRules,
  validateTimetable,
} from './timetable.js';

type Options = {
  storeFactory?: StoreFactory;
  idFactory?: () => string;
  onObserverError?: (error: unknown) => void;
};
const isBusy = (state: Snapshot) =>
  state.courses.records.some(
    (r) => r.challengeStatus === 'offered' || r.challengeStatus === 'in-progress',
  );
const currentDay = (state: State) => state.days[state.clock.day - 1]!;
const mutable = (snapshot: Snapshot): State => clone(snapshot) as State;

/** Every expired class is finalized once, including classes skipped by sleep or large deltas. */
function expireClasses(state: State, all = false) {
  for (const [i, session] of state.courses.timetable.sessions.entries()) {
    const record = state.courses.records[i]!;
    if (record.attendance !== 'pending') continue;
    if (
      all ||
      session.day < state.clock.day ||
      (session.day === state.clock.day &&
        state.clock.minuteOfDay >= attendanceInfo(state, session.sessionId)!.end)
    ) {
      record.attendance = 'absent';
      if (record.selected) record.challengeStatus = 'missed';
    }
  }
}
function finishSemester(state: State, events: GameplayEvent[]) {
  if (state.semester.status === 'completed') return;
  expireClasses(state, true);
  state.semester.status = 'completed';
  const result = makeSemesterResult(state);
  state.semester.result = result;
  state.achievements.badges.push(
    ...result.badges.map((badgeId) => ({
      semesterId: result.semesterId,
      badgeId,
    })),
  );
  events.push({ type: 'semester.completed', result });
}
function recordTransitions(
  state: State,
  transitions: readonly { dayEnded: number; dayStarted: number | null }[],
  events: GameplayEvent[],
) {
  for (const t of transitions) {
    endPetDay(state.pets, events);
    events.push({ type: 'game.dayEnded', semesterId: state.semester.semesterId, day: t.dayEnded });
    if (t.dayStarted !== null) {
      state.days.push(dayRecord(t.dayStarted));
      events.push({
        type: 'game.dayStarted',
        semesterId: state.semester.semesterId,
        day: t.dayStarted,
      });
    }
  }
}

function createState(config: NewGameConfig, id: () => string): Result<State> {
  const rules = { ...DEFAULT_RULES, ...config.rules };
  if (!validRules(rules)) return fail('INVALID_RULES');
  const table = validateTimetable(config.timetable ?? defaultTimetable());
  if (!table.ok) return table;
  const nickname = config.nickname ?? '北邮er';
  const model = config.baseModelId ?? 'default';
  if (!isText(nickname) || !isText(model)) return fail('INVALID_PROFILE');
  try {
    const seed = config.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!;
    const playerId = id();
    const semesterId = id();
    if (!isText(playerId) || !isText(semesterId) || playerId === semesterId)
      return fail('INVALID_ID');
    return ok({
      modelVersion: 2,
      profile: {
        playerId,
        nickname: nickname.trim(),
        baseModelId: model,
        equippedOutfitId: 'default',
      },
      clock: { ...createInitialClock(), fractionalMinute: 0 },
      resources: createInitialResources(),
      rules: { ...rules },
      semester: {
        semesterId,
        semesterNumber: 1,
        status: 'active',
        result: null,
        history: [],
        randomStartState: seed,
        usedChallengeIds: [],
      },
      courses: planCourses(table.data, seed, 1),
      days: [dayRecord(1)],
      inventory: { outfitIds: ['default'] },
      pets: initialPets(),
      achievements: { badges: [] },
      random: createRandomState(seed),
    });
  } catch {
    return fail('INVALID_INITIALIZATION');
  }
}

/**
 * B-only write owner. All externally exposed state is deeply frozen. No world, UI,
 * browser clock or save repository imports. App coordinates durable checkpoints.
 */
export function createGameplay(config: NewGameConfig = {}, options: Options = {}) {
  const engine = createEngine(config, options, false);
  if (!engine.ok) return engine;
  const g = engine.data;
  return ok(
    Object.freeze({
      ...g,
      commands: Object.freeze({
        ...g.commands,
        acceptChallenge: (id: string) => {
          const r = g.commands.acceptChallenge(id);
          if (!r.ok) return r;
          const gameId = r.data.gameId;
          if (gameId !== 'runner' && gameId !== '2048') return fail('P1_DISABLED');
          return ok(Object.freeze({ ...r.data, gameId }));
        },
      }),
    }),
  );
}
export function createP1Gameplay(config: NewGameConfig = {}, options: Options = {}) {
  return createEngine(
    { ...config, timetable: config.timetable ?? campusTimetable() },
    options,
    true,
  );
}
function createEngine(config: NewGameConfig, options: Options, p1: boolean) {
  const allowed = (t: Timetable) =>
    p1 || t.names.every((n) => n.courseId === 'math' || n.courseId === 'pe');
  const id = options.idFactory ?? (() => crypto.randomUUID());
  const initial = createState(config, id);
  if (!initial.ok) return initial;
  if (!allowed(initial.data.courses.timetable)) return fail('P1_DISABLED');
  if (p1) {
    initial.data.modelVersion = 3;
    initial.data.campus = freshCampus();
  }
  const store = (options.storeFactory ?? createMemoryStore)(deepFreeze(initial.data));
  const eventListeners = new Set<(event: SnapshotEvent) => void>();
  const safeObserver = (fn: () => void) => {
    try {
      fn();
    } catch (error) {
      try {
        options.onObserverError?.(error);
      } catch {
        /* observers cannot alter commits */
      }
    }
  };
  let committing = false;
  // Runtime authorization: a restored challenge is never reauthorized or replayed.
  let confirmedChallengeId: string | null = null;
  const reader = Object.freeze({
    getState: () => store.getState(),
    getInitialState: () => store.getInitialState(),
    subscribe: (listener: Listener) =>
      store.subscribe((s, p) => safeObserver(() => listener(s, p))),
  });
  const publish = (next: State, events: GameplayEvent[] = []) => {
    committing = true;
    try {
      store.setState(deepFreeze(next), true);
      for (const event of events) {
        const frozen = deepFreeze(event);
        for (const listener of [...eventListeners]) safeObserver(() => listener(frozen));
      }
    } finally {
      committing = false;
    }
  };
  const active = (allowBusy = false): Result<State> => {
    if (committing) return fail('REENTRANT_COMMAND');
    const state = reader.getState();
    if (state.semester.status !== 'active') return fail('SEMESTER_COMPLETED');
    if (!allowBusy && isBusy(state)) return fail('CHALLENGE_BUSY');
    return ok(mutable(state));
  };
  const atLocation = (context: InteractionContext, locationId: string) =>
    context !== null && typeof context === 'object' && context.locationId === locationId;

  function advanceTime(realDeltaMs: number) {
    if (committing) return fail('REENTRANT_COMMAND');
    const current = reader.getState();
    if (!Number.isFinite(realDeltaMs) || realDeltaMs < 0) return fail('INVALID_DELTA');
    if (realDeltaMs === 0 || current.semester.status === 'completed' || isBusy(current))
      return ok(undefined);
    const advanced = advanceClock(
      current.clock,
      realDeltaMs,
      current.rules,
      current.clock.fractionalMinute,
    );
    if (!advanced.ok) return advanced;
    // Only clone the whole domain when an integer minute changes. Fractional ticks
    // preserve references to all non-clock data for selectors.
    if (
      advanced.data.clock.day === current.clock.day &&
      advanced.data.clock.minuteOfDay === current.clock.minuteOfDay &&
      !advanced.data.semesterEnded
    ) {
      if (advanced.data.fractionalMinute !== current.clock.fractionalMinute) {
        publish({
          ...current,
          clock: { ...advanced.data.clock, fractionalMinute: advanced.data.fractionalMinute },
        } as State);
      }
      return ok(undefined);
    }
    const next = mutable(current);
    next.clock = { ...advanced.data.clock, fractionalMinute: advanced.data.fractionalMinute };
    const events: GameplayEvent[] = [];
    recordTransitions(next, advanced.data.transitions, events);
    expireClasses(next, advanced.data.semesterEnded);
    if (advanced.data.semesterEnded) finishSemester(next, events);
    publish(next, events);
    return ok(undefined);
  }

  function editTimetable(table: Timetable) {
    const check = active();
    if (!check.ok) return check;
    const state = check.data;
    // Future-only editing is intentionally constrained to before play, so a challenge plan cannot reroll.
    if (
      state.clock.day !== 1 ||
      state.clock.minuteOfDay !== 480 ||
      state.clock.fractionalMinute !== 0 ||
      state.courses.records.some((r) => r.attendance !== 'pending') ||
      state.days.some(
        (d) =>
          d.attended || d.meals || d.rests || d.activities || d.jobs || d.visitedLocations.length,
      )
    ) {
      return fail('TIMETABLE_LOCKED');
    }
    const valid = validateTimetable(table);
    if (!valid.ok) return valid;
    if (!allowed(valid.data)) return fail('P1_DISABLED');
    if (state.campus?.randomCalls === false) state.campus.randomCalls = true;
    if (state.campus?.leave) return fail('TIMETABLE_LOCKED');
    state.courses = planCourses(valid.data, state.random.seed, state.semester.semesterNumber);
    publish(state);
    return ok(reader.getState().courses.warnings);
  }

  function checkIn(sessionId: string, context: InteractionContext) {
    if (committing) return fail('REENTRANT_COMMAND');
    const current = reader.getState();
    const existing = current.courses.records.find((r) => r.sessionId === sessionId);
    if (existing?.attendance === 'attended') {
      return ok({ knowledgeGained: existing.checkInKnowledge, offer: false, duplicate: true });
    }
    const check = active();
    if (!check.ok) return check;
    const state = check.data;
    const session = state.courses.timetable.sessions.find((s) => s.sessionId === sessionId);
    const record = state.courses.records.find((r) => r.sessionId === sessionId);
    if (!session || !record) return fail('UNKNOWN_SESSION');
    if (!atLocation(context, session.locationId)) return fail('WRONG_LOCATION');
    if (!attendanceInfo(state, sessionId)?.open) {
      return fail('ATTENDANCE_CLOSED');
    }
    const tx = applyResourceAction(state.resources, 'courseAttendance');
    if (!tx.ok) return tx;
    const progress = state.courses.progress.find((p) => p.courseId === session.courseId)!;
    const gain = Math.min(30, 100 - progress.knowledge);
    state.resources = tx.data.after;
    progress.knowledge += gain;
    record.attendance = 'attended';
    record.checkInKnowledge = gain;
    currentDay(state).attended++;
    if (record.selected) record.challengeStatus = 'offered';
    publish(state, record.selected ? [{ type: 'course.offered', courseSessionId: sessionId }] : []);
    return ok({ knowledgeGained: gain, offer: record.selected, duplicate: false });
  }

  function skipChallenge(sessionId: string) {
    const check = active(true);
    if (!check.ok) return check;
    const record = check.data.courses.records.find((r) => r.sessionId === sessionId);
    if (!record) return fail('UNKNOWN_SESSION');
    if (record.challengeStatus === 'skipped') return ok(undefined);
    if (record.challengeStatus !== 'offered') return fail('CHALLENGE_NOT_OFFERED');
    record.challengeStatus = 'skipped';
    publish(check.data);
    return ok(undefined);
  }

  function acceptChallenge(sessionId: string): Result<Readonly<ChallengeConfig>> {
    const check = active(true);
    if (!check.ok) return check;
    const state = check.data;
    const session = state.courses.timetable.sessions.find((s) => s.sessionId === sessionId);
    const record = state.courses.records.find((r) => r.sessionId === sessionId);
    if (!session || !record) return fail('UNKNOWN_SESSION');
    if (record.challengeStatus !== 'offered') return fail('CHALLENGE_NOT_OFFERED');
    let challengeId: string;
    try {
      challengeId = id();
    } catch {
      return fail('INVALID_ID');
    }
    if (
      !isText(challengeId) ||
      state.semester.usedChallengeIds.includes(challengeId) ||
      challengeId === state.profile.playerId ||
      challengeId === state.semester.semesterId
    )
      return fail('INVALID_ID');
    const random = nextUint32(state.random);
    const gameId = gameIdFor(session.courseId);
    const challenge: ChallengeConfig = {
      challengeId,
      courseId: session.courseId,
      courseSessionId: sessionId,
      gameId,
      kind: 'regular',
      difficulty: 1,
      randomSeed: random.value,
      durationSeconds: gameDuration(gameId, state.rules.runnerDurationSeconds),
      target2048: state.rules.target2048,
      scoreRulesVersion: 1,
    };
    state.random = random.next;
    state.semester.usedChallengeIds.push(challengeId);
    record.challenge = challenge;
    record.challengeStatus = 'in-progress';
    confirmedChallengeId = null;
    // No course.started event until App reports successful checkpoint persistence.
    publish(state);
    return ok(deepFreeze(challenge));
  }

  /** App calls this ONLY after the in-progress snapshot has been durably written. */
  function confirmChallengeCheckpoint(challengeId: string) {
    if (committing) return fail('REENTRANT_COMMAND');
    const record = reader
      .getState()
      .courses.records.find((r) => r.challenge?.challengeId === challengeId);
    if (!record || record.challengeStatus !== 'in-progress' || !record.challenge)
      return fail('UNKNOWN_ACTIVE_CHALLENGE');
    if (confirmedChallengeId === challengeId) return ok(record.challenge);
    confirmedChallengeId = challengeId;
    committing = true;
    try {
      const event = deepFreeze({ type: 'course.started' as const, challenge: record.challenge });
      for (const listener of [...eventListeners]) safeObserver(() => listener(event));
    } finally {
      committing = false;
    }
    return ok(record.challenge);
  }

  function settleMiniGame(result: MiniGameResult): Result<Readonly<RewardResult>> {
    if (committing) return fail('REENTRANT_COMMAND');
    if (!result || typeof result !== 'object') return fail('INVALID_RESULT');
    const check = active(true);
    // Duplicate settlement remains readable after the semester ends.
    const state = check.ok ? check.data : mutable(reader.getState());
    const record = state.courses.records.find(
      (r) => r.challenge?.challengeId === result.challengeId,
    );
    if (!record?.challenge || !validMiniGameResult(result, record.challenge))
      return fail('INVALID_RESULT');
    if (record.challengeStatus === 'settled' && record.result && record.reward) {
      return sameResult(record.result, result)
        ? ok(deepFreeze(record.reward))
        : fail('RESULT_CONFLICT');
    }
    if (!check.ok) return check;
    if (record.challengeStatus !== 'in-progress') return fail('CHALLENGE_NOT_ACTIVE');
    if (confirmedChallengeId !== result.challengeId) return fail('CHECKPOINT_REQUIRED');
    const rule = rewardFor(result);
    const progress = state.courses.progress.find((p) => p.courseId === result.courseId)!;
    const gain = Math.min(rule.knowledge, 100 - progress.knowledge);
    const tx = applyResourceDelta(state.resources, { campusExp: rule.campusExp });
    if (!tx.ok) return tx;
    state.resources = tx.data.after;
    progress.knowledge += gain;
    const reward: RewardResult = {
      challengeId: result.challengeId,
      courseSessionId: result.courseSessionId,
      courseId: result.courseId,
      knowledgeGained: gain,
      campusExpGained: tx.data.actualDelta.campusExp,
      knowledgeAfter: progress.knowledge,
    };
    record.result = {
      challengeId: result.challengeId,
      courseSessionId: result.courseSessionId,
      courseId: result.courseId,
      gameId: result.gameId,
      score: result.score,
      elapsedMs: result.elapsedMs,
      status: result.status,
      outcome: result.outcome,
    };
    record.reward = reward;
    record.challengeStatus = 'settled';
    confirmedChallengeId = null;
    publish(state, [{ type: 'course.completed', reward }]);
    return ok(deepFreeze(reward));
  }

  /** Save failure is retryable: keep exactly the same reservation and checkpoint. */
  function retryChallengeCheckpoint(challengeId: string): Result<Readonly<ChallengeConfig>> {
    if (committing) return fail('REENTRANT_COMMAND');
    const record = reader
      .getState()
      .courses.records.find((r) => r.challenge?.challengeId === challengeId);
    if (
      !record ||
      record.challengeStatus !== 'in-progress' ||
      !record.challenge ||
      confirmedChallengeId !== null
    ) {
      return fail('CHALLENGE_NOT_PENDING');
    }
    // No state write, new random draw, reward or course.started event.
    return ok(record.challenge);
  }

  /** Only an explicit player decision forfeits a reserved, not-yet-launched opportunity. */
  function abandonPendingChallenge(challengeId: string, reason: 'player-abandoned') {
    if (reason !== 'player-abandoned') return fail('EXPLICIT_ABANDON_REQUIRED');
    const check = active(true);
    if (!check.ok) return check;
    const record = check.data.courses.records.find((r) => r.challenge?.challengeId === challengeId);
    if (
      !record ||
      record.challengeStatus !== 'in-progress' ||
      confirmedChallengeId === challengeId
    ) {
      return fail('CHALLENGE_NOT_PENDING');
    }
    record.challengeStatus = 'interrupted';
    publish(check.data);
    return ok(undefined);
  }

  function resourceAction(action: ResourceActionId, context: InteractionContext, foodId = 'meal') {
    const check = active();
    if (!check.ok) return check;
    const state = check.data;
    const d = currentDay(state);
    const mapping = {
      cafeteriaMeal: [state.rules.cafeteriaLocationId, 'meals'],
      dormRest: [state.rules.dormLocationId, 'rests'],
      campusActivity: [state.rules.activityLocationId, 'activities'],
      campusPartTime: [state.rules.activityLocationId, 'jobs'],
    } as const;
    if (action === 'sleep' || action === 'courseAttendance') return fail('INVALID_ACTION');
    const target = mapping[action];
    if (!target || !atLocation(context, target[0])) return fail('WRONG_LOCATION');
    if (action === 'cafeteriaMeal' && foodId !== 'meal') return fail('UNKNOWN_FOOD');
    const counter = target[1];
    if (d[counter] >= (counter === 'activities' || counter === 'jobs' ? 1 : 1000))
      return fail('DAILY_LIMIT');
    if (action === 'dormRest' && state.resources.energy === 100) return fail('ALREADY_FULL');
    if (action === 'cafeteriaMeal' && state.resources.hunger === 100) return fail('ALREADY_FULL');
    const tx = applyResourceAction(state.resources, action);
    if (!tx.ok) return tx;
    state.resources = tx.data.after;
    d[counter]++;
    publish(state);
    return ok(tx.data);
  }

  /** Unified authoritative resource adjustment for P1 features (shop, cards, events, roll calls). */
  function adjustResources(delta: ResourceDelta) {
    // The formal P1 engine uses B’s campus commands, not the legacy App adapters.
    if (p1) return fail('LEGACY_COMMAND_DISABLED');
    const check = active();
    if (!check.ok) return check;
    const state = check.data;
    const tx = applyResourceDelta(state.resources, delta);
    if (!tx.ok) return tx;
    state.resources = tx.data.after;
    publish(state);
    return ok(tx.data);
  }

  function recomputeCourseKnowledge(state: State) {
    const knowledge = { math: 0, pe: 0, computer: 0, english: 0 };
    for (const [i, session] of state.courses.timetable.sessions.entries()) {
      const r = state.courses.records[i]!;
      if (r.attendance !== 'attended') continue;
      const id = session.courseId;
      const gain = Math.min(30, 100 - knowledge[id]);
      r.checkInKnowledge = gain;
      knowledge[id] += gain;
      if (r.challengeStatus === 'settled' && r.result && r.reward) {
        const reward = rewardFor(r.result);
        const extra = Math.min(reward.knowledge, 100 - knowledge[id]);
        knowledge[id] += extra;
        r.reward = { ...r.reward, knowledgeGained: extra, knowledgeAfter: knowledge[id] };
      }
    }
    for (const p of state.courses.progress) {
      p.knowledge = knowledge[p.courseId];
    }
  }

  /** Authoritatively convert an expired absent session into attended via makeup card. */
  function correctAbsence(sessionId: string, expBonus = 0) {
    // The formal P1 engine uses B’s campus commands, not the legacy App adapters.
    if (p1) return fail('LEGACY_COMMAND_DISABLED');
    const check = active();
    if (!check.ok) return check;
    const state = check.data;
    const index = state.courses.timetable.sessions.findIndex((s) => s.sessionId === sessionId);
    if (index === -1) return fail('SESSION_NOT_FOUND');
    const session = state.courses.timetable.sessions[index]!;
    const record = state.courses.records[index]!;
    if (record.attendance !== 'absent') return fail('NOT_ABSENT');
    const dayEntry = state.days[session.day - 1];
    if (!dayEntry) return fail('INVALID_DAY_RECORD');
    if (expBonus !== 0) {
      const tx = applyResourceDelta(state.resources, { campusExp: expBonus });
      if (!tx.ok) return tx;
      state.resources = tx.data.after;
    }
    record.attendance = 'attended';
    record.challengeStatus = record.selected ? 'skipped' : 'none';
    dayEntry.attended += 1;
    recomputeCourseKnowledge(state);
    publish(state);
    return ok(reader.getState());
  }

  /** Authoritatively mark an upcoming pending session as excused via leave slip. */
  function excuseAbsence(sessionId: string) {
    // The formal P1 engine uses B’s campus commands, not the legacy App adapters.
    if (p1) return fail('LEGACY_COMMAND_DISABLED');
    const check = active();
    if (!check.ok) return check;
    const state = check.data;
    const index = state.courses.timetable.sessions.findIndex((s) => s.sessionId === sessionId);
    if (index === -1) return fail('SESSION_NOT_FOUND');
    const session = state.courses.timetable.sessions[index]!;
    const record = state.courses.records[index]!;
    if (record.attendance !== 'pending') return fail('NOT_PENDING');
    const expired =
      session.day < state.clock.day ||
      (session.day === state.clock.day &&
        state.clock.minuteOfDay >= attendanceInfo(state, sessionId)!.end);
    if (expired) return fail('SESSION_EXPIRED');
    record.attendance = 'excused';
    record.challengeStatus = record.selected ? 'skipped' : 'none';
    record.checkInKnowledge = 0;
    record.challenge = null;
    record.result = null;
    record.reward = null;
    publish(state);
    return ok(reader.getState());
  }

  function petAction(action: PetAction, id: PetId, context: PetContext) {
    const check = active();
    if (!check.ok) return check;
    const state = check.data;
    const events: GameplayEvent[] = [];
    const result = interact(state, action, id, context, events);
    if (!result.ok) return result;
    if (
      action !== 'special' &&
      !(action === 'stroke' && state.pets.stroked[id] === reader.getState().pets.stroked[id]) &&
      !(action === 'follow' && events.length === 0) &&
      !(action === 'photo' && reader.getState().pets.photoBadge[id])
    )
      publish(state, events);
    return result;
  }

  function enterLocation(context: InteractionContext) {
    const check = active();
    if (!check.ok) return check;
    if (!context || !isText(context.locationId)) return fail('INVALID_LOCATION');
    const state = check.data;
    const day = currentDay(state);
    let changed = false;
    const events: GameplayEvent[] = [];
    if (!day.visitedLocations.includes(context.locationId) && day.visitedLocations.length < 100) {
      day.visitedLocations.push(context.locationId);
      changed = true;
    }
    if (
      atLocation(context, state.rules.dormLocationId) &&
      isLateReturnWindow(state.clock) &&
      !day.lateReturn
    ) {
      day.lateReturn = true;
      changed = true;
      events.push({ type: 'dorm.lateReturn', day: day.day });
    }
    if (changed) publish(state, events);
    return ok({ lateReturn: events.length > 0, mustSleep: state.resources.energy === 0 });
  }

  /** Caller captures expected day/minute on opening the confirmation; duplicate stale clicks reject. */
  function sleep(context: InteractionContext, expected: { day: number; minuteOfDay: number }) {
    const check = active();
    if (!check.ok) return check;
    const state = check.data;
    if (!atLocation(context, state.rules.dormLocationId)) return fail('WRONG_LOCATION');
    if (
      !expected ||
      expected.day !== state.clock.day ||
      expected.minuteOfDay !== state.clock.minuteOfDay
    )
      return fail('STALE_CLOCK');
    const moved = sleepUntilMorning(state.clock);
    if (!moved.ok) return moved;
    const tx = applyResourceAction(state.resources, 'sleep');
    if (!tx.ok) return tx;
    state.resources = tx.data.after;
    currentDay(state).slept = true;
    state.clock = { ...moved.data.clock, fractionalMinute: 0 };
    const events: GameplayEvent[] = [];
    recordTransitions(state, moved.data.transitions, events);
    expireClasses(state, moved.data.semesterEnded);
    if (moved.data.semesterEnded) finishSemester(state, events);
    publish(state, events);
    return ok({
      clock: reader.getState().clock,
      semesterResult: reader.getState().semester.result,
    });
  }

  function startNextSemester(timetable?: Timetable) {
    if (committing) return fail('REENTRANT_COMMAND');
    const state = mutable(reader.getState());
    if (state.semester.status !== 'completed' || !state.semester.result)
      return fail('SEMESTER_NOT_COMPLETED');
    if (state.semester.semesterNumber >= 500) return fail('SEMESTER_LIMIT');
    const table = validateTimetable(
      timetable ??
        (state.campus?.randomCalls === false ? campusTimetable() : state.courses.timetable),
    );
    if (!table.ok) return table;
    if (!allowed(table.data)) return fail('P1_DISABLED');
    if (p1) state.campus = freshCampus();
    let semesterId: string;
    try {
      semesterId = id();
    } catch {
      return fail('INVALID_ID');
    }
    if (
      !isText(semesterId) ||
      semesterId === state.semester.semesterId ||
      state.semester.history.some((s) => s.semesterId === semesterId) ||
      state.semester.usedChallengeIds.includes(semesterId) ||
      semesterId === state.profile.playerId
    )
      return fail('INVALID_ID');
    state.semester.history.push(state.semester.result);
    state.semester = {
      semesterId,
      semesterNumber: state.semester.semesterNumber + 1,
      status: 'active',
      result: null,
      history: state.semester.history,
      randomStartState: state.random.state,
      usedChallengeIds: state.semester.usedChallengeIds,
    };
    state.clock = { ...createInitialClock(), fractionalMinute: 0 };
    state.courses = planCourses(table.data, state.random.seed, state.semester.semesterNumber);
    state.days = [dayRecord(1)];
    // Candidate default: new term restores energy; all other personal resources carry over.
    state.resources = { ...state.resources, energy: 100 };
    publish(state);
    return ok(reader.getState());
  }

  function restoreSnapshot(input: unknown, exclusiveOwnership: boolean) {
    if (committing) return fail('REENTRANT_COMMAND');
    if (!exclusiveOwnership) return fail('SAVE_OWNERSHIP_REQUIRED');
    const prepared = prepareRecovery(input);
    if (!prepared.ok) return prepared;
    if (!p1 && prepared.data.modelVersion === 3) return fail('P1_DISABLED');
    const restored = mutable(prepared.data);
    if (p1 && restored.modelVersion === 2) {
      restored.modelVersion = 3;
      restored.campus = freshCampus(false);
      if (!validCampus(restored)) return fail('INVALID_CAMPUS');
    }
    confirmedChallengeId = null;
    publish(restored);
    return ok(reader.getState());
  }

  return ok(
    Object.freeze({
      stateReader: reader,
      getSnapshot: (): Snapshot => clone(reader.getState()),
      validateSnapshot,
      restoreSnapshot,
      advanceTime,
      subscribeEvents: (listener: (event: SnapshotEvent) => void) => {
        eventListeners.add(listener);
        return () => {
          eventListeners.delete(listener);
        };
      },
      commands: Object.freeze({
        ...campusCommands(active, publish),
        petAction,
        editTimetable,
        checkIn,
        skipChallenge,
        acceptChallenge,
        confirmChallengeCheckpoint,
        retryChallengeCheckpoint,
        abandonPendingChallenge,
        settleMiniGame,
        enterLocation,
        sleep,
        startNextSemester,
        adjustResources,
        correctAbsence,
        excuseAbsence,
        buyFood: (foodId: string, context: InteractionContext) =>
          resourceAction('cafeteriaMeal', context, foodId),
        rest: (context: InteractionContext) => resourceAction('dormRest', context),
        campusActivity: (context: InteractionContext) => resourceAction('campusActivity', context),
        campusPartTime: (context: InteractionContext) => resourceAction('campusPartTime', context),
      }),
    }),
  );
}
type SnapshotEvent = import('./model.js').DeepReadonly<GameplayEvent>;
