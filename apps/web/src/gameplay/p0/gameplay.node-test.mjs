import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';

// Node strips TypeScript directly; resolve source .js imports to .ts only in this test process.
// Vite/TypeScript resolve the same specifiers without this hook.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && specifier.endsWith('.js') && context.parentURL?.includes('/gameplay/')) {
      return nextResolve(specifier.replace(/\.js$/, '.ts'), context);
    }
    return nextResolve(specifier, context);
  },
});
const { createGameplay, defaultTimetable, validateSnapshot } = await import('./index.ts');
const take = (r) => { assert.equal(r.ok, true, JSON.stringify(r)); return r.data; };
const error = (r, code) => { assert.equal(r.ok, false); assert.equal(r.error.code, code); };
const newGame = (config = {}, options = {}) => {
  let id = 0;
  return take(createGameplay({ seed: 123, ...config }, { idFactory: () => 'id-' + ++id, ...options }));
};
const state = (g) => g.stateReader.getState();
const ctx = (locationId) => ({ locationId });
const dorm = ctx('north-dorm-a');
const food = ctx('flavor');
const activity = ctx('activity');
const wait = (g, minutes) => take(g.advanceTime(minutes * 1000));
const goTo = (g, day, minute) => {
  const c = state(g).clock;
  const delta = (day - c.day) * 1440 + minute - c.minuteOfDay;
  assert.ok(delta >= 0);
  wait(g, delta);
};
const sessionFor = (g, record) => state(g).courses.timetable.sessions.find((s) => s.sessionId === record.sessionId);
const enterCourse = (g, session) => {
  goTo(g, session.day, session.startMinute);
  return take(g.commands.checkIn(session.sessionId, ctx(session.locationId)));
};
const firstChallenge = (g, preferred) => {
  const s = state(g).courses.timetable.sessions.find((session, i) =>
    state(g).courses.records[i].selected && (!preferred || session.courseId === preferred));
  assert.ok(s);
  enterCourse(g, s);
  return take(g.commands.acceptChallenge(s.sessionId));
};
const result = (c, outcome = 'success', status = c.gameId === 'runner' ? 'timeout' : 'completed') => ({
  challengeId: c.challengeId, courseId: c.courseId, courseSessionId: c.courseSessionId, gameId: c.gameId,
  outcome, status, elapsedMs: c.gameId === 'runner' && status === 'timeout' ? c.durationSeconds * 1000 : 100,
  score: c.gameId === 'runner' ? 10 : 4096,
});
const confirmed = (g, c) => take(g.commands.confirmChallengeCheckpoint(c.challengeId));
const sleep = (g) => take(g.commands.sleep(dorm, state(g).clock));
const roundtrip = (g) => {
  const snap = JSON.parse(JSON.stringify(g.getSnapshot()));
  take(validateSnapshot(snap));
  return snap;
};

test('initial state, default 14 sessions and 3 deterministic challenges', () => {
  const a = newGame(), b = newGame();
  assert.deepEqual(state(a).resources, {energy:80,hunger:70,coins:50,campusExp:0});
  assert.deepEqual(state(a).clock, {day:1,minuteOfDay:480,fractionalMinute:0});
  assert.equal(state(a).courses.records.length, 14);
  assert.equal(state(a).courses.records.filter((r) => r.selected).length, 3);
  assert.deepEqual(state(a).courses.records, state(b).courses.records);
  roundtrip(a);
});

test('reader immutable, no write access, snapshot copy detached, observer errors isolated', () => {
  const a = newGame();
  assert.equal(a.stateReader.setState, undefined);
  assert.throws(() => { state(a).resources.energy = 0; }, TypeError);
  const old = state(a);
  const snap = a.getSnapshot(); snap.resources.energy = 0;
  assert.equal(state(a).resources.energy, 80);
  let calls = 0;
  const off = a.stateReader.subscribe(() => { calls++; throw Error('UI failed'); });
  wait(a, 1); off(); wait(a, 1);
  assert.equal(calls, 1);
  assert.equal(old.clock.minuteOfDay, 480);
  assert.equal(state(a).clock.minuteOfDay, 482);
});

test('reentrant command from observer rejects', () => {
  const g = newGame();
  const off = g.stateReader.subscribe(() => error(g.commands.rest(dorm), 'REENTRANT_COMMAND'));
  wait(g, 1); off();
  assert.equal(state(g).resources.energy, 80);
});

test('timetable rejects overlap and duplicate id; edits lock after play', () => {
  const g = newGame();
  const table = defaultTimetable();
  table.sessions[1].startMinute = 550;
  error(g.commands.editTimetable(table), 'TIMETABLE_OVERLAP');
  table.sessions[1].startMinute = 900;
  table.sessions[1].sessionId = table.sessions[0].sessionId;
  error(g.commands.editTimetable(table), 'INVALID_SESSION');
  table.sessions[1].sessionId = 'new-pe';
  take(g.commands.editTimetable(table));
  wait(g, 1);
  error(g.commands.editTimetable(defaultTimetable()), 'TIMETABLE_LOCKED');
});

test('necessary challenge opportunities prioritized; impossible timetable warns', () => {
  const g = newGame();
  const table = defaultTimetable();
  for (const s of table.sessions) if (s.day > 1) s.courseId = 'math';
  const warnings = take(g.commands.editTimetable(table));
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /体育/);
  assert.equal(state(g).courses.records[1].selected, true);
  roundtrip(g);
});

test('check-in rejects wrong location, early or late time, and duplicate does not charge', () => {
  const g = newGame();
  const s = state(g).courses.timetable.sessions[0];
  error(g.commands.checkIn(s.sessionId, ctx(s.locationId)), 'ATTENDANCE_CLOSED');
  goTo(g, 1, 540);
  error(g.commands.checkIn(s.sessionId, dorm), 'WRONG_LOCATION');
  const r = take(g.commands.checkIn(s.sessionId, ctx(s.locationId)));
  assert.equal(r.knowledgeGained, 30);
  const before = state(g);
  assert.equal(take(g.commands.checkIn(s.sessionId, ctx(s.locationId))).duplicate, true);
  assert.equal(state(g), before);
  assert.equal(state(g).resources.energy, 65);
  assert.equal(state(g).resources.hunger, 65);
  if (r.offer) take(g.commands.skipChallenge(s.sessionId));
  goTo(g, 1, 960);
  error(g.commands.checkIn('d1-pe', activity), 'ATTENDANCE_CLOSED');
  roundtrip(g);
});

test('playtest attendance window includes 08:50 through 09:10 and saves early attendance', () => {
  for (const minute of [529, 530, 539, 540, 550, 551]) {
    const g = newGame({ rules: { checkInWindowMinutes: 11 } });
    goTo(g, 1, minute);
    const result = g.commands.checkIn('d1-math', ctx('teaching'));
    if (minute >= 530 && minute <= 550) {
      take(result);
      roundtrip(g);
    } else error(result, 'ATTENDANCE_CLOSED');
  }
});

test('ordinary missed course never re-rolls challenge', () => {
  const g = newGame();
  const selected = state(g).courses.records.find((r) => r.selected);
  const s = sessionFor(g, selected);
  goTo(g, s.day, s.endMinute);
  const after = state(g).courses.records.find((r) => r.sessionId === s.sessionId);
  assert.equal(after.attendance, 'absent');
  assert.equal(after.challengeStatus, 'missed');
  const h = newGame();
  take(h.restoreSnapshot(roundtrip(g), true));
  assert.deepEqual(h.getSnapshot(), g.getSnapshot());
});

test('challenge checkpoint required, clock paused, duplicate result exactly once', () => {
  const g = newGame();
  const events = [];
  g.subscribeEvents((e) => events.push(e.type));
  const c = firstChallenge(g);
  const before = state(g);
  wait(g, 80);
  assert.equal(state(g), before);
  error(g.commands.settleMiniGame(result(c)), 'CHECKPOINT_REQUIRED');
  error(g.commands.rest(dorm), 'CHALLENGE_BUSY');
  confirmed(g, c); confirmed(g, c);
  const reward = take(g.commands.settleMiniGame(result(c)));
  assert.equal(reward.knowledgeGained, 20);
  assert.equal(reward.campusExpGained, 8);
  const committed = state(g);
  assert.deepEqual(take(g.commands.settleMiniGame(result(c))), reward);
  assert.equal(state(g), committed);
  error(g.commands.settleMiniGame({...result(c), score: result(c).score + 1}), 'RESULT_CONFLICT');
  error(g.commands.acceptChallenge(c.courseSessionId), 'CHALLENGE_NOT_OFFERED');
  assert.equal(events.filter((e) => e === 'course.started').length, 1);
  assert.equal(events.filter((e) => e === 'course.completed').length, 1);
  roundtrip(g);
});

test('2048 unlimited, raw score validated and outcome/status combinations', () => {
  // choose a deterministic seed with math selected
  let g;
  for (let seed = 0; seed < 100; seed++) {
    g = newGame({seed});
    if (state(g).courses.records.some((r, i) => r.selected && state(g).courses.timetable.sessions[i].courseId === 'math')) break;
  }
  const c = firstChallenge(g, 'math');
  assert.equal(c.durationSeconds, null);
  confirmed(g, c);
  error(g.commands.settleMiniGame({...result(c), score: 0}), 'INVALID_RESULT');
  error(g.commands.settleMiniGame(result(c, 'success', 'timeout')), 'INVALID_RESULT');
  const r = take(g.commands.settleMiniGame({...result(c), elapsedMs: 120000}));
  assert.equal(r.campusExpGained, 8);
});

test('runner timeout success requires exact duration, collision at finish is failure', () => {
  let g;
  for (let seed = 0; seed < 100; seed++) {
    g = newGame({seed});
    if (state(g).courses.records.some((r, i) => r.selected && state(g).courses.timetable.sessions[i].courseId === 'pe')) break;
  }
  const c = firstChallenge(g, 'pe');
  assert.equal(c.durationSeconds, 45);
  confirmed(g, c);
  error(g.commands.settleMiniGame({...result(c), elapsedMs: 44999}), 'INVALID_RESULT');
  error(g.commands.settleMiniGame({...result(c), elapsedMs: 45001}), 'INVALID_RESULT');
  const r = take(g.commands.settleMiniGame({...result(c, 'failure', 'completed'), elapsedMs: 45000}));
  assert.equal(r.knowledgeGained, 0);
  assert.equal(r.campusExpGained, 2);
  roundtrip(g);
});

for (const status of ['aborted', 'error']) {
  test(status + ' has no reward, sign-in retained', () => {
    const g = newGame();
    const c = firstChallenge(g);
    confirmed(g, c);
    const r = take(g.commands.settleMiniGame(result(c, 'failure', status)));
    assert.equal(r.knowledgeGained, 0);
    assert.equal(r.campusExpGained, 0);
    assert.equal(state(g).resources.energy, 65);
    assert.equal(state(g).courses.progress.find((p) => p.courseId === c.courseId).knowledge, 30);
    roundtrip(g);
  });
}

test('restore requires save ownership, interrupts accepted challenge without reward or retry', () => {
  const g = newGame();
  const c = firstChallenge(g);
  const checkpoint = roundtrip(g);
  confirmed(g, c);
  const h = newGame();
  error(h.restoreSnapshot(checkpoint, false), 'SAVE_OWNERSHIP_REQUIRED');
  take(h.restoreSnapshot(checkpoint, true));
  assert.equal(state(h).courses.records.find((r) => r.sessionId === c.courseSessionId).challengeStatus, 'interrupted');
  error(h.commands.settleMiniGame(result(c)), 'CHALLENGE_NOT_ACTIVE');
  error(h.commands.acceptChallenge(c.courseSessionId), 'CHALLENGE_NOT_OFFERED');
  assert.equal(state(h).resources.campusExp, 0);
  assert.equal(state(h).resources.energy, 65);
  roundtrip(h);
});

test('unlaunched challenge can be abandoned without refund or retry', () => {
  const g = newGame();
  const c = firstChallenge(g);
  take(g.commands.abandonPendingChallenge(c.challengeId, 'player-abandoned'));
  error(g.commands.confirmChallengeCheckpoint(c.challengeId), 'UNKNOWN_ACTIVE_CHALLENGE');
  assert.equal(state(g).resources.energy, 65);
  roundtrip(g);
});

test('rest, food, job and activity validate location, cost and daily limit', () => {
  const g = newGame();
  error(g.commands.buyFood('meal', dorm), 'WRONG_LOCATION');
  error(g.commands.buyFood('unknown', food), 'UNKNOWN_FOOD');
  const meal = take(g.commands.buyFood('meal', food));
  assert.equal(meal.actualDelta.hunger, 30);
  assert.equal(state(g).resources.coins, 40);
  take(g.commands.campusPartTime(activity));
  error(g.commands.campusPartTime(activity), 'DAILY_LIMIT');
  take(g.commands.campusActivity(activity));
  error(g.commands.campusActivity(activity), 'DAILY_LIMIT');
  take(g.commands.rest(dorm));
  assert.equal(state(g).resources.energy, 82);
  roundtrip(g);
});

test('zero energy blocks all activities, movement/dorm entry and sleep still work', () => {
  const g = newGame();
  const snap = g.getSnapshot(); snap.resources.energy = 0;
  take(g.restoreSnapshot(snap, true));
  error(g.commands.rest(dorm), 'INSUFFICIENT_ENERGY');
  error(g.commands.buyFood('meal', food), 'INSUFFICIENT_ENERGY');
  error(g.commands.campusPartTime(activity), 'INSUFFICIENT_ENERGY');
  assert.equal(take(g.commands.enterLocation(dorm)).mustSleep, true);
  sleep(g);
  assert.equal(state(g).resources.energy, 100);
  assert.deepEqual(state(g).clock, {day:2,minuteOfDay:480,fractionalMinute:0});
  roundtrip(g);
});

test('22:00 only late-return threshold; midnight updates day and late-return once/day', () => {
  const g = newGame();
  goTo(g, 1, 1320);
  assert.equal(take(g.commands.enterLocation(dorm)).lateReturn, true);
  assert.equal(take(g.commands.enterLocation(dorm)).lateReturn, false);
  wait(g, 120);
  assert.equal(state(g).clock.day, 2);
  assert.equal(state(g).clock.minuteOfDay, 0);
  assert.equal(take(g.commands.enterLocation(dorm)).lateReturn, true);
  sleep(g);
  assert.equal(state(g).clock.day, 2);
  assert.equal(state(g).clock.minuteOfDay, 480);
  roundtrip(g);
});

test('duplicate sleep click rejects, daily counters reset', () => {
  const g = newGame();
  take(g.commands.campusPartTime(activity));
  const expected = state(g).clock;
  sleep(g);
  error(g.commands.sleep(dorm, expected), 'STALE_CLOCK');
  take(g.commands.campusPartTime(activity));
  assert.equal(state(g).days[0].jobs, 1);
  assert.equal(state(g).days[1].jobs, 1);
  roundtrip(g);
});

test('fractional minute survives JSON and no offline time passes', () => {
  const g = newGame();
  take(g.advanceTime(250));
  const h = newGame();
  take(h.restoreSnapshot(roundtrip(g), true));
  take(h.advanceTime(750));
  assert.equal(state(h).clock.minuteOfDay, 481);
  assert.equal(state(h).clock.fractionalMinute, 0);
});

test('complete seven-day full attendance and all challenges, one semester reward, next term', () => {
  const g = newGame();
  let completions = 0;
  g.subscribeEvents((e) => { if (e.type === 'semester.completed') completions++; });
  for (let day = 1; day <= 7; day++) {
    for (const s of state(g).courses.timetable.sessions.filter((s) => s.day === day)) {
      const r = enterCourse(g, s);
      if (r.offer) {
        const c = take(g.commands.acceptChallenge(s.sessionId));
        roundtrip(g);
        confirmed(g, c);
        take(g.commands.settleMiniGame(result(c)));
      }
      roundtrip(g);
    }
    sleep(g);
    roundtrip(g);
  }
  assert.equal(state(g).semester.status, 'completed');
  assert.equal(state(g).clock.day, 7);
  assert.equal(state(g).semester.result.badges.length, 3);
  assert.ok(state(g).semester.result.badges.includes('semester:all-complete'));
  assert.equal(state(g).resources.campusExp, 24);
  assert.equal(completions, 1);
  wait(g, 100000);
  assert.equal(completions, 1);
  const h = newGame({seed: 77}, {idFactory: (() => { let n = 0; return () => 'restored-' + ++n; })()});
  take(h.restoreSnapshot(roundtrip(g), true));
  assert.deepEqual(state(h).achievements, state(g).achievements);
  take(h.commands.startNextSemester());
  assert.equal(state(h).semester.semesterNumber, 2);
  assert.equal(state(h).courses.progress[0].knowledge, 0);
  assert.equal(state(h).achievements.badges.length, 3);
  assert.equal(state(h).resources.campusExp, 24);
  roundtrip(h);
});

test('large delta finishes once, missed courses earn repeat souvenir and can continue', () => {
  const g = newGame();
  wait(g, 100000);
  assert.deepEqual(state(g).semester.result.badges, ['semester:repeat']);
  assert.ok(state(g).courses.records.every((r) => r.attendance === 'absent'));
  roundtrip(g);
  take(g.commands.startNextSemester());
  roundtrip(g);
});

test('corrupt schema, resource, duplicate sessions, challenge reward and bad history rejected atomically', () => {
  const g = newGame();
  const c = firstChallenge(g); confirmed(g, c); take(g.commands.settleMiniGame(result(c)));
  for (const corrupt of [
    (s) => { s.modelVersion = 3; },
    (s) => { s.resources.coins = -1; },
    (s) => { s.clock.fractionalMinute = 1; },
    (s) => { s.courses.records[0].sessionId = 'fake'; },
    (s) => { s.courses.progress[0].knowledge = 99; },
    (s) => { s.courses.records.find((r) => r.reward).reward.campusExpGained = 99; },
    (s) => { s.random.state = (s.random.state + 1) >>> 0; },
    (s) => { s.achievements.badges.push({semesterId:'fake', badgeId:'fake'}); },
  ]) {
    const s = g.getSnapshot(); corrupt(s);
    const before = state(g);
    assert.equal(g.restoreSnapshot(s, true).ok, false);
    assert.equal(state(g), before);
  }
});

test('processed result and reward survive restore; duplicate only reads original receipt', () => {
  const g = newGame();
  const c = firstChallenge(g); confirmed(g, c);
  const reward = take(g.commands.settleMiniGame(result(c)));
  const h = newGame();
  take(h.restoreSnapshot(roundtrip(g), true));
  const before = state(h);
  assert.deepEqual(take(h.commands.settleMiniGame(result(c))), reward);
  assert.equal(state(h), before);
});

test('configured check-in window is 60 real seconds at default speed and closes exactly at end', () => {
  const g = newGame();
  goTo(g, 1, 599);
  const r = take(g.commands.checkIn('d1-math', ctx('teaching')));
  assert.equal(r.knowledgeGained, 30);
  if (r.offer) take(g.commands.skipChallenge('d1-math'));
  const h = newGame();
  goTo(h, 1, 600);
  error(h.commands.checkIn('d1-math', ctx('teaching')), 'ATTENDANCE_CLOSED');
});

test('restore of outstanding offer preserves sign-in and consumes pending opportunity', () => {
  const g = newGame();
  const r = state(g).courses.records.find((r) => r.selected);
  enterCourse(g, sessionFor(g, r));
  const h = newGame();
  take(h.restoreSnapshot(roundtrip(g), true));
  assert.equal(state(h).courses.records.find((item) => item.sessionId === r.sessionId).challengeStatus, 'skipped');
  assert.equal(state(h).resources.energy, 65);
  roundtrip(h);
});

test('settlement accepts only all four matching identifiers and fails without mutation', () => {
  const g = newGame();
  const c = firstChallenge(g); confirmed(g, c);
  const before = state(g);
  for (const key of ['challengeId', 'courseSessionId', 'courseId', 'gameId']) {
    error(g.commands.settleMiniGame({...result(c), [key]: 'wrong'}), 'INVALID_RESULT');
    assert.equal(state(g), before);
  }
  take(g.commands.settleMiniGame(result(c)));
});

test('new semester uses continuing random stream and rejects an old challenge identifier', () => {
  const g = newGame();
  const c = firstChallenge(g); confirmed(g, c); take(g.commands.settleMiniGame(result(c)));
  wait(g, 100000);
  take(g.commands.startNextSemester());
  const next = firstChallenge(g); confirmed(g, next);
  assert.notEqual(c.challengeId, next.challengeId);
  error(g.commands.settleMiniGame(result(c)), 'INVALID_RESULT');
  take(g.commands.settleMiniGame(result(next)));
  roundtrip(g);
});

test('fraction-only time updates retain reference stability for other domain selectors', () => {
  const g = newGame();
  const before = state(g);
  take(g.advanceTime(100));
  assert.equal(state(g).courses, before.courses);
  assert.equal(state(g).resources, before.resources);
});

test('injected store receives frozen transactional snapshots; read-only boundary remains', () => {
  let writes = 0;
  const factory = (initial) => {
    let current = initial;
    const listeners = new Set();
    return {
      getState: () => current,
      getInitialState: () => initial,
      subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
      setState: (next, replace) => {
        assert.equal(replace, true);
        assert.equal(Object.isFrozen(next.courses.records), true);
        const previous = current; current = next; writes++;
        for (const listener of listeners) listener(next, previous);
      },
    };
  };
  const g = newGame({}, {storeFactory: factory});
  wait(g, 1);
  assert.equal(writes, 1);
  assert.equal(g.stateReader.setState, undefined);
});

test('PR12: malformed semester status is rejected without replacing the current session', () => {
  const g = newGame();
  const before = state(g);
  let notifications = 0;
  const off = g.stateReader.subscribe(() => { notifications++; });
  for (const status of [
    ['active'], ['completed'], [], ['active', 'completed'], 0, true, null, {},
    { status: 'active' }, 'ACTIVE', 'unknown', '',
  ]) {
    const broken = g.getSnapshot();
    broken.semester.status = status;
    error(validateSnapshot(broken), 'INVALID_SNAPSHOT');
    error(g.restoreSnapshot(broken, true), 'INVALID_SNAPSHOT');
    assert.equal(state(g), before);
  }
  assert.equal(notifications, 0);
  off();
  sleep(g);
  assert.equal(state(g).clock.day, 2);
  roundtrip(g);
});

test('PR12: valid completed semester restores and malformed completed status is rejected', () => {
  const g = newGame();
  wait(g, 100000);
  const valid = roundtrip(g);
  assert.equal(valid.semester.status, 'completed');
  const h = newGame({}, { idFactory: (() => { let n = 0; return () => 'restored-' + ++n; })() });
  take(h.restoreSnapshot(valid, true));
  const before = state(h);
  const broken = h.getSnapshot();
  broken.semester.status = ['completed'];
  error(validateSnapshot(broken), 'INVALID_SNAPSHOT');
  error(h.restoreSnapshot(broken, true), 'INVALID_SNAPSHOT');
  assert.equal(state(h), before);
  take(h.commands.startNextSemester());
  assert.equal(state(h).semester.status, 'active');
  roundtrip(h);
});

test('PR12: repeated checkpoint save failures preserve the reservation and allow a single launch', () => {
  const g = newGame();
  const events = [];
  g.subscribeEvents((event) => events.push(event.type));
  const c = firstChallenge(g);
  const before = state(g);
  const checkpoint = roundtrip(g);
  let notifications = 0;
  const off = g.stateReader.subscribe(() => { notifications++; });
  for (let attempt = 0; attempt < 3; attempt++) {
    // Real C failure is reported by App; B only preserves/reuses the existing candidate.
    assert.deepEqual(take(g.commands.retryChallengeCheckpoint(c.challengeId)), c);
    assert.equal(state(g), before);
    assert.deepEqual(g.getSnapshot(), checkpoint);
    assert.equal(notifications, 0);
    error(g.commands.settleMiniGame(result(c)), 'CHECKPOINT_REQUIRED');
    error(g.commands.acceptChallenge(c.courseSessionId), 'CHALLENGE_NOT_OFFERED');
  }
  assert.equal(events.filter((e) => e === 'course.started').length, 0);
  confirmed(g, c);
  confirmed(g, c);
  assert.equal(events.filter((e) => e === 'course.started').length, 1);
  error(g.commands.retryChallengeCheckpoint(c.challengeId), 'CHALLENGE_NOT_PENDING');
  const reward = take(g.commands.settleMiniGame(result(c)));
  assert.equal(reward.campusExpGained, 8);
  assert.deepEqual(take(g.commands.settleMiniGame(result(c))), reward);
  assert.equal(events.filter((e) => e === 'course.completed').length, 1);
  off();
  roundtrip(g);
});

test('PR12: only an explicit player decision can forfeit a pending reservation', () => {
  const g = newGame();
  const c = firstChallenge(g);
  const before = state(g);
  error(g.commands.abandonPendingChallenge(c.challengeId), 'EXPLICIT_ABANDON_REQUIRED');
  error(g.commands.abandonPendingChallenge(c.challengeId, 'save-failed'), 'EXPLICIT_ABANDON_REQUIRED');
  error(g.commands.retryChallengeCheckpoint('stale-id'), 'CHALLENGE_NOT_PENDING');
  assert.equal(state(g), before);
  assert.deepEqual(take(g.commands.retryChallengeCheckpoint(c.challengeId)), c);
  take(g.commands.abandonPendingChallenge(c.challengeId, 'player-abandoned'));
  const record = state(g).courses.records.find((r) => r.sessionId === c.courseSessionId);
  assert.equal(record.challengeStatus, 'interrupted');
  assert.equal(record.attendance, 'attended');
  assert.equal(record.result, null);
  assert.equal(record.reward, null);
  assert.equal(state(g).resources.campusExp, 0);
  error(g.commands.retryChallengeCheckpoint(c.challengeId), 'CHALLENGE_NOT_PENDING');
  error(g.commands.confirmChallengeCheckpoint(c.challengeId), 'UNKNOWN_ACTIVE_CHALLENGE');
  error(g.commands.acceptChallenge(c.courseSessionId), 'CHALLENGE_NOT_OFFERED');
  roundtrip(g);
});

test('PR12: cannot abandon as unlaunched after checkpoint confirmation', () => {
  const g = newGame();
  const c = firstChallenge(g);
  confirmed(g, c);
  const before = state(g);
  error(g.commands.abandonPendingChallenge(c.challengeId, 'player-abandoned'), 'CHALLENGE_NOT_PENDING');
  assert.equal(state(g), before);
  take(g.commands.settleMiniGame(result(c, 'failure', 'aborted')));
  assert.equal(state(g).resources.campusExp, 0);
  roundtrip(g);
});
