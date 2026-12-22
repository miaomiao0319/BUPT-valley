import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';

// Independent B-domain tests: no App/World, UI, or actual storage.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && specifier.endsWith('.js') &&
        context.parentURL?.includes('/gameplay/')) {
      return nextResolve(specifier.replace(/\.js$/, '.ts'), context);
    }
    return nextResolve(specifier, context);
  },
});

const { createGameplay, validateSnapshot } = await import('./index.ts');
const take = (r) => {
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.data;
};
const rejects = (g, run, code) => {
  const before = g.stateReader.getState();
  const result = run();
  assert.equal(result.ok, false);
  assert.equal(result.error.code, code);
  assert.equal(g.stateReader.getState(), before, 'rejected command must not publish');
};
const make = (seed = 123) => {
  let id = 0;
  return take(createGameplay({ seed }, { idFactory: () => 'v0-' + ++id }));
};
const state = (g) => g.stateReader.getState();
const context = (locationId) => ({ locationId });
const dorm = (g) => context(state(g).rules.dormLocationId);
const cafe = (g) => context(state(g).rules.cafeteriaLocationId);
const activity = (g) => context(state(g).rules.activityLocationId);
const advanceTo = (g, day, minute) => {
  const s = state(g);
  const delta = (day - s.clock.day) * 1440 + minute - s.clock.minuteOfDay;
  assert.ok(delta >= 0);
  take(g.advanceTime(delta * 1000 / s.rules.gameMinutesPerRealSecond));
};
const snapshotOK = (g) => take(validateSnapshot(JSON.parse(JSON.stringify(g.getSnapshot()))));
const overwriteResources = (g, values) => {
  const snapshot = g.getSnapshot();
  snapshot.resources = { ...snapshot.resources, ...values };
  take(g.restoreSnapshot(snapshot, true));
};
const classRecord = (g, sessionId) =>
  state(g).courses.records.find((record) => record.sessionId === sessionId);
const progress = (g, courseId) =>
  state(g).courses.progress.find((entry) => entry.courseId === courseId).knowledge;
const attend = (g, session) => {
  advanceTo(g, session.day, session.startMinute);
  return take(g.commands.checkIn(session.sessionId, context(session.locationId)));
};

test('V0: full-energy rest rejects but full-energy sleep ends the day once', () => {
  const g = make();
  const events = [];
  g.subscribeEvents((e) => events.push(e.type));
  const t = state(g).clock;
  take(g.commands.rest(dorm(g)));
  assert.deepEqual(state(g).clock, t);
  assert.equal(state(g).resources.energy, 100);
  assert.equal(state(g).days[0].rests, 1);
  assert.equal(state(g).days[0].slept, false);
  rejects(g, () => g.commands.rest(dorm(g)), 'ALREADY_FULL');
  const resources = state(g).resources;
  const result = take(g.commands.sleep(dorm(g), t));
  assert.equal(result.clock.day, 2);
  assert.equal(result.clock.minuteOfDay, 480);
  assert.equal(result.semesterResult, null);
  assert.deepEqual(state(g).resources, resources);
  assert.equal(state(g).days[0].rests, 1);
  assert.equal(state(g).days[0].slept, true);
  assert.equal(state(g).days[1].rests, 0);
  assert.equal(state(g).days[1].slept, false);
  assert.deepEqual(events, ['game.dayEnded', 'game.dayStarted']);
  rejects(g, () => g.commands.sleep(dorm(g), t), 'STALE_CLOCK');
  snapshotOK(g);
});

test('V0: sleep closes only current unfinished sessions and resets new-day task counters', () => {
  const g = make();
  const first = state(g).courses.timetable.sessions.find((s) => s.day === 1);
  assert.ok(first);
  const attended = attend(g, first);
  if (attended.offer) take(g.commands.skipChallenge(first.sessionId));
  take(g.commands.buyFood('meal', cafe(g)));
  take(g.commands.campusPartTime(activity(g)));
  take(g.commands.rest(dorm(g)));
  const previousResources = state(g).resources;
  const previousProgress = state(g).courses.progress;
  const previousDay = state(g).days[0];
  take(g.commands.sleep(dorm(g), state(g).clock));
  assert.equal(classRecord(g, first.sessionId).attendance, 'attended');
  for (const session of state(g).courses.timetable.sessions) {
    if (session.sessionId === first.sessionId) continue;
    assert.equal(classRecord(g, session.sessionId).attendance, session.day === 1 ? 'absent' : 'pending');
    if (session.day === 1 && classRecord(g, session.sessionId).selected) {
      assert.equal(classRecord(g, session.sessionId).challengeStatus, 'missed');
    }
  }
  assert.deepEqual(state(g).courses.progress, previousProgress);
  assert.deepEqual(state(g).resources, { ...previousResources, energy: 100 });
  assert.deepEqual(state(g).days[0], { ...previousDay, slept: true });
  assert.deepEqual(state(g).days[1], {
    day: 2, attended: 0, meals: 0, rests: 0, activities: 0, jobs: 0,
    lateReturn: false, slept: false, visitedLocations: [],
  });
  snapshotOK(g);
});

test('V0: late return not day-end; sleeping after midnight does not roll a second day', () => {
  const g = make();
  const events = [];
  g.subscribeEvents((e) => events.push(e.type));
  advanceTo(g, 1, 1320);
  assert.equal(take(g.commands.enterLocation(dorm(g))).lateReturn, true);
  assert.equal(take(g.commands.enterLocation(dorm(g))).lateReturn, false);
  assert.equal(state(g).clock.day, 1);
  assert.equal(events.filter((e) => e === 'game.dayEnded').length, 0);
  advanceTo(g, 2, 120);
  assert.equal(state(g).days.length, 2);
  const newDay = state(g).days[1];
  take(g.commands.sleep(dorm(g), state(g).clock));
  assert.equal(state(g).clock.day, 2);
  assert.equal(state(g).clock.minuteOfDay, 480);
  assert.deepEqual(state(g).days[1], { ...newDay, slept: true });
  assert.equal(events.filter((e) => e === 'game.dayEnded').length, 1);
  assert.equal(events.filter((e) => e === 'game.dayStarted').length, 1);
  snapshotOK(g);
});

test('V0: sleep on day seven at full energy completes semester, no day eight or duplicate awards', () => {
  const g = make();
  overwriteResources(g, { energy: 100 });
  advanceTo(g, 7, 480);
  let completed = 0;
  g.subscribeEvents((e) => { if (e.type === 'semester.completed') completed++; });
  const t = state(g).clock;
  const r = take(g.commands.sleep(dorm(g), t));
  assert.equal(r.clock.day, 7);
  assert.equal(state(g).days.length, 7);
  assert.equal(state(g).semester.status, 'completed');
  assert.ok(r.semesterResult);
  const before = state(g);
  rejects(g, () => g.commands.sleep(dorm(g), t), 'SEMESTER_COMPLETED');
  take(g.advanceTime(100000));
  assert.equal(state(g), before);
  assert.equal(completed, 1);
  snapshotOK(g);
  take(g.commands.startNextSemester());
  assert.equal(state(g).clock.day, 1);
  assert.equal(state(g).semester.semesterNumber, 2);
  assert.deepEqual(state(g).achievements, before.achievements);
  snapshotOK(g);
});

test('V0: correct dorm ID, wrong location, full energy and zero energy are distinct', () => {
  const g = make();
  overwriteResources(g, { energy: 100 });
  assert.equal(state(g).rules.dormLocationId, 'north-dorm-a');
  rejects(g, () => g.commands.rest(context('north-dorm-a')), 'ALREADY_FULL');
  rejects(g, () => g.commands.rest(context('not-the-dorm')), 'WRONG_LOCATION');
  rejects(g, () => g.commands.sleep(context('not-the-dorm'), state(g).clock), 'WRONG_LOCATION');
  overwriteResources(g, { energy: 0 });
  rejects(g, () => g.commands.rest(dorm(g)), 'INSUFFICIENT_ENERGY');
  rejects(g, () => g.commands.buyFood('meal', cafe(g)), 'INSUFFICIENT_ENERGY');
  take(g.commands.sleep(dorm(g), state(g).clock));
  assert.equal(state(g).resources.energy, 100);
  snapshotOK(g);
});

test('V0: meal errors preserve resources and activity counters', () => {
  const g = make();
  rejects(g, () => g.commands.buyFood('meal', dorm(g)), 'WRONG_LOCATION');
  rejects(g, () => g.commands.buyFood('unknown-meal', cafe(g)), 'UNKNOWN_FOOD');
  overwriteResources(g, { hunger: 100 });
  rejects(g, () => g.commands.buyFood('meal', cafe(g)), 'ALREADY_FULL');
  overwriteResources(g, { hunger: 40, coins: 0 });
  rejects(g, () => g.commands.buyFood('meal', cafe(g)), 'INSUFFICIENT_COINS');
  assert.equal(state(g).days[0].meals, 0);
  snapshotOK(g);
});

test('V0: sign-in differentiates unknown class, wrong location, window and energy failures', () => {
  const g = make();
  const s = state(g).courses.timetable.sessions[0];
  const location = context(s.locationId);
  rejects(g, () => g.commands.checkIn('wrong-id', location), 'UNKNOWN_SESSION');
  rejects(g, () => g.commands.checkIn(s.sessionId, location), 'ATTENDANCE_CLOSED');
  advanceTo(g, s.day, s.startMinute);
  rejects(g, () => g.commands.checkIn(s.sessionId, dorm(g)), 'WRONG_LOCATION');
  overwriteResources(g, { energy: 14 });
  rejects(g, () => g.commands.checkIn(s.sessionId, location), 'INSUFFICIENT_ENERGY');
  overwriteResources(g, { energy: 100 });
  const beforeAttendance = state(g).resources;
  const first = take(g.commands.checkIn(s.sessionId, location));
  assert.equal(first.knowledgeGained, 30);
  assert.deepEqual(state(g).resources, {
    ...beforeAttendance, energy: beforeAttendance.energy - 15,
    hunger: Math.max(0, beforeAttendance.hunger - 5),
  });
  const before = state(g);
  const duplicate = take(g.commands.checkIn(s.sessionId, location));
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.offer, false);
  assert.equal(state(g), before);
  snapshotOK(g);
  if (first.offer) take(g.commands.skipChallenge(s.sessionId));
  const later = state(g).courses.timetable.sessions.find((session) => session.day === 1 && session.sessionId !== s.sessionId);
  assert.ok(later);
  advanceTo(g, later.day, later.endMinute);
  rejects(g, () => g.commands.checkIn(later.sessionId, context(later.locationId)), 'ATTENDANCE_CLOSED');
  snapshotOK(g);
});

test('V0: ordinary unselected class gives attendance knowledge without offering a challenge', () => {
  const g = make();
  const s = state(g).courses.timetable.sessions.find(
    (session) => !classRecord(g, session.sessionId).selected,
  );
  assert.ok(s);
  const attended = attend(g, s);
  assert.equal(attended.offer, false);
  assert.equal(attended.knowledgeGained, 30);
  assert.equal(progress(g, s.courseId), 30);
  assert.equal(state(g).resources.campusExp, 0);
  rejects(g, () => g.commands.acceptChallenge(s.sessionId), 'CHALLENGE_NOT_OFFERED');
  snapshotOK(g);
});

function selectedGame(gameId) {
  const courseId = gameId === '2048' ? 'math' : 'pe';
  for (let seed = 0; seed < 100; seed++) {
    const g = make(seed);
    const s = state(g).courses.timetable.sessions.find(
      (session) => session.courseId === courseId && classRecord(g, session.sessionId).selected,
    );
    if (s) return { g, s };
  }
  throw Error('Expected a seed with selected class ' + gameId);
}
for (const gameId of ['2048', 'runner']) {
  for (const outcome of ['success', 'failure']) {
    test('V0: ' + gameId + ' ' + outcome + ' rewards independent from attendance', () => {
      const { g, s } = selectedGame(gameId);
      const events = [];
      g.subscribeEvents((e) => events.push(e.type));
      const signIn = attend(g, s);
      assert.equal(signIn.offer, true);
      assert.equal(signIn.knowledgeGained, 30);
      assert.equal(progress(g, s.courseId), 30);
      const resAfterAttendance = state(g).resources;
      const id = take(g.commands.acceptChallenge(s.sessionId));
      assert.equal(id.gameId, gameId);
      assert.deepEqual(state(g).resources, resAfterAttendance);
      const beforeRetry = state(g);
      const retry = take(g.commands.retryChallengeCheckpoint(id.challengeId));
      assert.deepEqual(retry, id);
      assert.equal(state(g), beforeRetry);
      const result = {
        challengeId: id.challengeId, courseId: id.courseId, courseSessionId: id.courseSessionId,
        gameId, outcome,
        status: outcome === 'success' && gameId === 'runner' ? 'timeout' : 'completed',
        elapsedMs: gameId === 'runner' && outcome === 'success' ? id.durationSeconds * 1000 : 100,
        score: gameId === '2048' && outcome === 'success' ? id.target2048 : 0,
      };
      rejects(g, () => g.commands.settleMiniGame(result), 'CHECKPOINT_REQUIRED');
      take(g.commands.confirmChallengeCheckpoint(id.challengeId));
      take(g.commands.confirmChallengeCheckpoint(id.challengeId));
      const r = take(g.commands.settleMiniGame(result));
      assert.equal(r.knowledgeGained, outcome === 'success' ? 20 : 0);
      assert.equal(r.campusExpGained, outcome === 'success' ? 8 : 2);
      assert.equal(progress(g, s.courseId), outcome === 'success' ? 50 : 30);
      assert.deepEqual(state(g).resources, { ...resAfterAttendance, campusExp: r.campusExpGained });
      const settled = state(g);
      assert.deepEqual(take(g.commands.settleMiniGame(result)), r);
      assert.equal(state(g), settled);
      rejects(g, () => g.commands.settleMiniGame({ ...result, score: result.score + 1 }), 'RESULT_CONFLICT');
      assert.equal(events.filter((e) => e === 'course.started').length, 1);
      assert.equal(events.filter((e) => e === 'course.completed').length, 1);
      snapshotOK(g);
    });
  }
}

test('V0: absent elapsed ticks and challenge-busy time do not advance or change resources', () => {
  const { g, s } = selectedGame('2048');
  advanceTo(g, s.day, s.startMinute);
  const before = state(g);
  take(g.advanceTime(0));
  assert.equal(state(g), before);
  take(g.commands.checkIn(s.sessionId, context(s.locationId)));
  const busy = state(g);
  assert.equal(classRecord(g, s.sessionId).challengeStatus, 'offered');
  take(g.advanceTime(600000));
  assert.equal(state(g), busy);
  rejects(g, () => g.commands.rest(dorm(g)), 'CHALLENGE_BUSY');
  take(g.commands.skipChallenge(s.sessionId));
  // Only App's active elapsed time is supplied when resuming, never hidden wall time.
  take(g.advanceTime(1000 / state(g).rules.gameMinutesPerRealSecond));
  assert.equal(state(g).clock.minuteOfDay, s.startMinute + 1);
  assert.deepEqual(state(g).resources, busy.resources);
  snapshotOK(g);
});
