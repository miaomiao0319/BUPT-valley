import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';

// Node strips TypeScript directly; resolve source .js imports to .ts only in this test process.
// Vite/TypeScript resolve the same specifiers without this hook.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier.startsWith('.') &&
      specifier.endsWith('.js') &&
      context.parentURL?.includes('/gameplay/')
    ) {
      return nextResolve(specifier.replace(/\.js$/, '.ts'), context);
    }
    return nextResolve(specifier, context);
  },
});
const {
  createV1Gameplay,
  createP1Gameplay,
  createGameplay,
  actionStamp,
  termTimetable,
  eventBoard,
  pendingLesson,
  validateSnapshot,
  isFeatured,
} = await import('./index.ts');
const take = (r) => {
  assert.equal(r.ok, true, JSON.stringify(r.error));
  return r.data;
};
const make = (seed = 42) => take(createV1Gameplay({ seed }));
const s = (g) => g.stateReader.getState();
const at = (locationId) => ({ locationId }),
  dorm = at('north-dorm-a'),
  cafe = at('flavor');
const tick = (g, min) => take(g.advanceTime(min * 1000));
const sleep = (g) => take(g.commands.sleep(dorm, s(g).clock));
const restore = (g) => take(g.restoreSnapshot(JSON.parse(JSON.stringify(s(g))), true));
const reject = (g, f, code) => {
  const before = s(g);
  assert.equal(f().error.code, code);
  assert.equal(s(g), before);
};
const set = (g, resources) =>
  take(
    g.restoreSnapshot({ ...g.getSnapshot(), resources: { ...s(g).resources, ...resources } }, true),
  );
const sign = (g, x) => take(g.commands.checkIn(x.sessionId, at(x.locationId)));
const lesson = (g, x, action = 'study') =>
  take(g.commands.chooseLesson(x.sessionId, action, s(g).semester.semesterId));
for (const minutes of [30, 60, 120])
  test('rest ' + minutes + ' consumes time once and expires attendance', () => {
    const g = make();
    set(g, { energy: 10 });
    const stamp = actionStamp(s(g));
    const call = () => g.commands.rest(dorm, minutes, stamp);
    take(call());
    assert.equal(s(g).clock.minuteOfDay, 480 + minutes);
    assert.equal(s(g).resources.energy, 10 + minutes / 2);
    assert.equal(s(g).resources.hunger, 70 - Math.floor(minutes / 12));
    reject(g, call, 'STALE_CLOCK');
    if (minutes === 120) assert.equal(s(g).courses.records[0].attendance, 'absent');
    restore(g);
  });
test('meal charges once after decay, rejects unaffordable or invalid actions atomically', () => {
  const g = make(),
    c = g.commands;
  reject(g, () => c.rest(dorm, 45), 'INVALID_DURATION');
  reject(g, () => c.buyFood('meal', dorm), 'WRONG_LOCATION');
  set(g, { coins: 9 });
  reject(g, () => c.buyFood('meal', cafe), 'INSUFFICIENT_COINS');
  set(g, { hunger: 2, coins: 10 });
  const stamp = actionStamp(s(g));
  take(c.buyFood('meal', cafe, stamp));
  assert.equal(s(g).resources.hunger, 35);
  assert.equal(s(g).resources.coins, 0);
  assert.equal(s(g).clock.minuteOfDay, 540);
  reject(g, () => c.buyFood('meal', cafe, stamp), 'STALE_CLOCK');
});
test('fractional updates, restore, fast-forward and zero delta preserve hunger and energy accounting', () => {
  const a = make(),
    b = make();
  tick(a, 180);
  tick(b, 11.5);
  restore(b);
  tick(b, 0);
  for (let i = 0; i < 337; i++) tick(b, 0.5);
  assert.deepEqual(s(a).resources, s(b).resources);
  assert.equal(s(a).resources.hunger, 55);
  assert.equal(s(a).resources.energy, 71);
  tick(a, 1600);
  assert.equal(s(a).resources.hunger, 0);
  assert.equal(s(a).resources.energy, 0);
});
test('midnight, sleeping and final boundary settle exactly once', () => {
  const g = make();
  tick(g, 930);
  set(g, { hunger: 90 });
  take(g.commands.rest(dorm, 60));
  assert.equal(s(g).clock.day, 2);
  assert.equal(s(g).clock.minuteOfDay, 30);
  assert.equal(s(g).resources.hunger, 85);
  sleep(g);
  assert.equal(s(g).resources.hunger, 47);
  assert.equal(s(g).resources.energy, 100);
  assert.equal(s(g).clock.day, 2);
  tick(g, 5 * 1440 + 900);
  set(g, { hunger: 90, energy: 100 });
  reject(g, () => g.commands.rest(dorm, 120), 'ALREADY_FULL');
  const receipts = [];
  g.subscribeEvents((e) => receipts.push(e));
  take(g.commands.buyFood('meal', cafe));
  tick(g, 100);
  assert.equal(receipts.filter((e) => e.type === 'semester.completed').length, 1);
  restore(g);
});
test('late meals cannot cross the semester boundary', () => {
  const g = make();
  tick(g, 7 * 1440 - 480 - 30);
  set(g, { energy: 50 });
  reject(g, () => g.commands.buyFood('meal', cafe), 'TERM_OVERRUN');
});
test('pending choice survives reload, freezes time, leaving gives only attendance', () => {
  const g = make();
  tick(g, 60);
  const x = termTimetable().sessions[0],
    initial = s(g).resources;
  assert.equal(sign(g, x).knowledgeGained, 0);
  assert.equal(sign(g, x).duplicate, true);
  tick(g, 120);
  restore(g);
  assert.equal(pendingLesson(s(g)), x.sessionId);
  reject(g, () => g.commands.acceptChallenge(x.sessionId), 'CHALLENGE_NOT_OFFERED');
  assert.equal(lesson(g, x, 'leave').offer, false);
  assert.equal(s(g).clock.minuteOfDay, 540);
  assert.deepEqual(s(g).resources, initial);
  assert.equal(s(g).courses.progress[0].knowledge, 0);
  reject(
    g,
    () => g.commands.chooseLesson(x.sessionId, 'study', s(g).semester.semesterId),
    'NO_PENDING_LESSON',
  );
  restore(g);
});
test('insufficient energy leaves choice open and no partial learning gain', () => {
  const g = make();
  tick(g, 60);
  set(g, { energy: 14 });
  const x = termTimetable().sessions[0];
  sign(g, x);
  reject(
    g,
    () => g.commands.chooseLesson(x.sessionId, 'study', s(g).semester.semesterId),
    'INSUFFICIENT_ENERGY',
  );
  lesson(g, x, 'leave');
});
test('two timed events, different scopes, map eligibility, replay and expiration', () => {
  const g = make(),
    events = [];
  g.subscribeEvents((e) => events.push(e));
  assert.equal(eventBoard(s(g)).length, 0);
  tick(g, 420);
  const [a, b] = eventBoard(s(g));
  assert(a.global && !b.global);
  assert(b.startsAt - a.startsAt >= 120);
  assert.equal(events.filter((e) => e.type === 'campus.activated').length, 2);
  take(g.commands.resolveEvent(a.id, 'join', at('anywhere')));
  reject(g, () => g.commands.resolveEvent(b.id, 'join', at('wrong')), 'WRONG_LOCATION');
  restore(g);
  assert.deepEqual(eventBoard(s(g)), [b]);
  reject(g, () => g.commands.resolveEvent(a.id, 'join', at('anywhere')), 'EVENT_CLOSED');
  sleep(g);
  assert.equal(eventBoard(s(g)).length, 0);
  assert(events.some((e) => e.type === 'campus.expired' && e.id === b.id));
  reject(g, () => g.commands.resolveEvent(b.id, 'join', at(b.locationId)), 'EVENT_CLOSED');
});
test('128 seeds guarantee daily opportunities and all four games without ordinary offers', () => {
  for (let i = 0; i < 128; i++) {
    const { records, timetable } = s(make(i)).courses;
    const chosen = timetable.sessions.filter((_, j) => records[j].selected);
    assert.equal(new Set(chosen.map((x) => x.day)).size, 7);
    assert.equal(new Set(chosen.map((x) => x.courseId)).size, 4);
    assert(chosen.every((x) => isFeatured(x.courseId)));
    assert.deepEqual(records, s(make(i)).courses.records);
  }
});
test('eight courses, seven days, checkpoint, rewards, events, history and new term', () => {
  const g = make(),
    c = g.commands,
    table = termTimetable();
  assert.equal(table.sessions.length, 17);
  for (let day = 1; day <= 7; day++) {
    for (const x of table.sessions.filter((x) => x.day === day)) {
      tick(g, x.startMinute - s(g).clock.minuteOfDay);
      sign(g, x);
      const before = s(g).resources.energy;
      const r = lesson(g, x);
      assert.equal(s(g).clock.minuteOfDay, x.startMinute + 90);
      assert.equal(s(g).resources.energy, before - 15);
      take(validateSnapshot(s(g)));
      if (!r.offer) continue;
      const h = take(c.acceptChallenge(x.sessionId));
      take(validateSnapshot(s(g)));
      const paused = s(g);
      tick(g, 100);
      assert.equal(s(g), paused);
      take(c.confirmChallengeCheckpoint(h.challengeId));
      const result = {
        ...h,
        outcome: 'success',
        status: h.durationSeconds ? 'timeout' : 'completed',
        elapsedMs: h.durationSeconds ? 45000 : 3000,
        score: h.gameId === '2048' ? 4096 : 10,
      };
      assert.equal(take(c.settleMiniGame(result)).campusExpGained, 8);
      const end = s(g);
      take(c.settleMiniGame(result));
      assert.equal(end, s(g));
    }
    for (const e of eventBoard(s(g))) take(c.resolveEvent(e.id, 'join', at(e.locationId)));
    sleep(g);
    restore(g);
  }
  assert.equal(s(g).semester.result.courses.length, 8);
  assert(s(g).semester.result.courses.every((x) => x.knowledge === 100 && x.attended === x.total));
  assert(s(g).semester.result.badges.includes('semester:all-complete'));
  take(c.startNextSemester());
  restore(g);
  assert.equal(s(g).semester.history.length, 1);
});
test('old terms keep progress; only next term switches to eight courses', () => {
  for (const factory of [createGameplay, createP1Gameplay]) {
    const old = take(factory({ seed: 1 })),
      g = make();
    tick(old, 60);
    sign(old, s(old).courses.timetable.sessions[0]);
    take(g.restoreSnapshot(old.getSnapshot(), true));
    restore(g);
    assert.deepEqual(s(g).courses.progress, s(old).courses.progress);
    assert.equal(s(g).legacyTerm, true);
    assert.equal(s(g).modelVersion, 4);
    assert(!old.restoreSnapshot(g.getSnapshot(), true).ok);
    tick(g, 11000);
    take(g.commands.startNextSemester());
    restore(g);
    assert.equal(s(g).courses.progress.length, 8);
    assert.equal(s(g).legacyTerm, false);
  }
});
test('malformed v4 and forged rewards are rejected before publication', () => {
  const g = make();
  tick(g, 60);
  const x = termTimetable().sessions[0];
  sign(g, x);
  lesson(g, x);
  for (const mutate of [
    (s) => s.courses.records[0].studyKnowledge++,
    (s) => (s.courses.records[0].lesson = 'leave'),
    (s) => (s.modelVersion = 3),
    (s) => (s.legacyTerm = true),
    (s) => (s.courses.records[0].selected = !s.courses.records[0].selected),
  ]) {
    const before = s(g),
      copy = g.getSnapshot();
    mutate(copy);
    assert(!g.restoreSnapshot(copy, true).ok);
    assert.equal(s(g), before);
  }
});
test('fractional frame accumulation reaches the same 12-minute boundary', () => {
  const g = make();
  for (let i = 0; i < 120; i++) tick(g, 0.1);
  assert.equal(s(g).clock.minuteOfDay, 492);
  assert.equal(s(g).resources.hunger, 69);
});
test('map exposes only active location ids; resolved markers disappear immediately', async () => {
  const { eventMarkers } = await import('./index.ts');
  const g = make();
  tick(g, 180);
  assert.deepEqual(eventMarkers(s(g)), []);
  tick(g, 240);
  const [marker] = eventMarkers(s(g));
  assert.equal(marker.remainingMinutes, 540);
  assert(!('title' in marker));
  take(g.commands.resolveEvent(marker.id, 'join', at(marker.locationId)));
  restore(g);
  assert.deepEqual(eventMarkers(s(g)), []);
});
test('multi-day jump: activate, expire, midnight, activate in chronological order', () => {
  const g = make(),
    log = [];
  g.subscribeEvents((e) => log.push(e.type));
  tick(g, 1440 + 420);
  assert.deepEqual(log, [
    'campus.activated',
    'campus.activated',
    'campus.expired',
    'campus.expired',
    'game.dayEnded',
    'game.dayStarted',
    'campus.activated',
    'campus.activated',
  ]);
});
test('invalid custom schedules cannot remove daily guarantee or overlap', () => {
  const table = termTimetable();
  table.sessions[1].startMinute = 540;
  table.sessions[1].endMinute = 630;
  assert.equal(createV1Gameplay({ timetable: table }).error.code, 'TIMETABLE_OVERLAP');
  const invalid = termTimetable();
  invalid.sessions[3].courseId = 'art';
  assert.equal(createV1Gameplay({ timetable: invalid }).error.code, 'MISSING_DAILY_CHALLENGE');
});
test('checkpoint reload interrupts after study and retains earned knowledge', () => {
  const g = make();
  tick(g, 1440 + 60);
  set(g, { energy: 80 });
  const x = termTimetable().sessions[3];
  sign(g, x);
  assert(lesson(g, x).offer);
  const h = take(g.commands.acceptChallenge(x.sessionId));
  restore(g);
  assert.equal(s(g).courses.records[3].challengeStatus, 'interrupted');
  assert.equal(s(g).courses.progress.find((p) => p.courseId === 'computer').knowledge, 30);
  assert(!g.commands.confirmChallengeCheckpoint(h.challengeId).ok);
  restore(g);
});
test('v1 legacy migration retains pet affinity and does not rewrite past attendance', () => {
  const g = make(),
    o = take(createGameplay({ seed: 1 })).getSnapshot();
  take(g.restoreSnapshot({ ...o, modelVersion: 1, pets: { catAffinity: 36 } }, true));
  assert.equal(s(g).pets.catAffinity, 36);
  assert.equal(s(g).legacyTerm, true);
  restore(g);
});

test('base model: six catalog choices persist in v3 and v4 without changing other state', async () => {
  const { BASE_MODEL_IDS } = await import('./index.ts');
  assert.deepEqual(BASE_MODEL_IDS, [
    'girl-linxi',
    'girl-suwan',
    'girl-xiaotao',
    'boy-chenyu',
    'boy-linmo',
    'boy-luoyang',
  ]);
  for (const factory of [createP1Gameplay, createV1Gameplay]) {
    const g = take(factory({ seed: 42 })),
      c = g.commands;
    take(c.buyOutfit('hoodie', at('activity')));
    take(c.equipOutfit('hoodie'));
    tick(g, 60);
    const x = s(g).courses.timetable.sessions[0];
    sign(g, x);
    if (pendingLesson(s(g))) lesson(g, x);
    if (s(g).courses.records[0].challengeStatus === 'offered') take(c.skipChallenge(x.sessionId));
    for (const id of BASE_MODEL_IDS) {
      const expected = g.getSnapshot();
      expected.profile.baseModelId = id;
      assert.deepEqual(take(c.setBaseModel(id)), { baseModelId: id, changed: true });
      assert.deepEqual(s(g), expected);
      restore(g);
      assert.deepEqual(s(g), expected);
    }
  }
});
test('base model: repeated selection and malformed inputs never emit a second update', () => {
  const g = make();
  let count = 0;
  g.stateReader.subscribe(() => count++);
  take(g.commands.setBaseModel('boy-linmo'));
  const saved = s(g);
  assert.equal(take(g.commands.setBaseModel('boy-linmo')).changed, false);
  for (const id of ['default', '', 'unknown', ' girl-suwan', null, 1, ['girl-suwan'], {}])
    reject(g, () => g.commands.setBaseModel(id), 'UNKNOWN_BASE_MODEL');
  assert.equal(count, 1);
  assert.equal(saved, s(g));
});
test('base model: pending lesson, challenge and semester end block changes', () => {
  const g = make(),
    change = () => g.commands.setBaseModel('girl-suwan');
  tick(g, 1500);
  set(g, { energy: 80 });
  const x = termTimetable().sessions[3];
  sign(g, x);
  reject(g, change, 'CHALLENGE_BUSY');
  lesson(g, x);
  reject(g, change, 'CHALLENGE_BUSY');
  const h = take(g.commands.acceptChallenge(x.sessionId));
  reject(g, change, 'CHALLENGE_BUSY');
  take(g.commands.confirmChallengeCheckpoint(h.challengeId));
  reject(g, change, 'CHALLENGE_BUSY');
  restore(g);
  take(change());
  tick(g, 11000);
  reject(g, () => g.commands.setBaseModel('girl-linxi'), 'SEMESTER_COMPLETED');
  take(g.commands.startNextSemester());
  assert.equal(s(g).profile.baseModelId, 'girl-suwan');
});
test('base model: migration preserves legacy fallback until an explicit valid selection', () => {
  for (const baseModelId of ['default', 'retired-avatar']) {
    const old = take(createGameplay({ baseModelId }));
    const g = make();
    take(g.restoreSnapshot(old.getSnapshot(), true));
    assert.equal(s(g).profile.baseModelId, baseModelId);
    take(g.commands.setBaseModel('boy-chenyu'));
    restore(g);
    assert.equal(s(g).profile.baseModelId, 'boy-chenyu');
  }
});
