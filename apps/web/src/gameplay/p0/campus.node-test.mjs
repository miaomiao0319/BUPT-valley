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
  createGameplay,
  createP1Gameplay,
  attendanceInfo,
  eventBoard,
  growth,
  gameIdFor,
  wordScore,
  campusTimetable,
} = await import('./index.ts');
const { validMiniGameResult, rewardFor } = await import('./settlement.ts');
const take = (r) => {
  assert.equal(r.ok, true, JSON.stringify(r.error));
  return r.data;
};
const make = (seed = 1) => take(createP1Gameplay({ seed }));
const state = (g) => g.stateReader.getState();
const ctx = (locationId) => ({ locationId });
const sleep = (g) => take(g.commands.sleep(ctx('north-dorm-a'), state(g).clock));
const go = (g, day, minute) => {
  const c = state(g).clock;
  take(g.advanceTime(((day - c.day) * 1440 + minute - c.minuteOfDay) * 1000));
};
const reject = (g, fn, code) => {
  const before = state(g);
  assert.equal(fn().error.code, code);
  assert.equal(state(g), before);
};
const round = (g) => take(g.restoreSnapshot(JSON.parse(JSON.stringify(g.getSnapshot())), true));
const config = (gameId) => ({
  challengeId: 'c',
  courseSessionId: 's',
  gameId,
  courseId: gameId === 'snake' ? 'computer' : 'english',
});
test('four courses, fixed plan, three challenges with both scarce courses covered', () => {
  const g = make();
  const { timetable: t, records } = state(g).courses;
  assert.deepEqual(
    t.names.map((n) => t.sessions.filter((v) => v.courseId === n.courseId).length),
    [4, 4, 3, 3],
  );
  assert.deepEqual(
    t.names.map((n) => gameIdFor(n.courseId)),
    ['2048', 'runner', 'snake', 'word-whack'],
  );
  assert.equal(records.filter((r) => r.selected).length, 3);
  for (const id of ['computer', 'english'])
    assert(t.sessions.some((v, i) => v.courseId === id && records[i].selected));
  round(g);
  assert.deepEqual(state(g).courses.records, records);
  const bad = campusTimetable();
  bad.sessions[1].startMinute = 550;
  reject(g, () => g.commands.editTimetable(bad), 'TIMETABLE_OVERLAP');
});
test('random call notice, boundaries, location and replay stability', () => {
  const g = make(),
    id = 'd1-math';
  const w = attendanceInfo(state(g), id);
  assert.equal(w.end - w.start, 60);
  assert.deepEqual(w, attendanceInfo(state(make()), id));
  assert(
    new Set(Array.from({ length: 12 }, (_, i) => attendanceInfo(state(make(i)), id).start)).size >
      1,
  );
  go(g, 1, w.notice);
  assert(attendanceInfo(state(g), id).notified);
  reject(g, () => g.commands.checkIn(id, ctx('teaching')), 'ATTENDANCE_CLOSED');
  round(g);
  go(g, 1, w.start);
  reject(g, () => g.commands.checkIn(id, ctx('activity')), 'WRONG_LOCATION');
  take(g.commands.checkIn(id, ctx('teaching')));
  const before = state(g);
  assert(take(g.commands.checkIn(id, ctx('teaching'))).duplicate);
  assert.equal(state(g), before);
  const h = make();
  go(h, 1, w.end);
  assert.equal(attendanceInfo(state(h), id).status, 'absent');
  round(h);
});
test('leave exempts one future class, makeup costs 60 and changes attendance only', () => {
  const g = make(),
    c = g.commands;
  reject(g, () => c.redeemMakeupCard(), 'INSUFFICIENT_CAMPUS_EXP');
  take(c.requestLeave('d1-pe'));
  reject(g, () => c.requestLeave('d1-math'), 'LEAVE_USED');
  go(g, 1, 900);
  reject(g, () => c.checkIn('d1-pe', ctx('activity')), 'ATTENDANCE_CLOSED');
  const s = g.getSnapshot();
  s.resources.campusExp = 65;
  take(g.restoreSnapshot(s, true));
  take(c.redeemMakeupCard());
  assert.equal(state(g).resources.campusExp, 5);
  reject(g, () => c.redeemMakeupCard(), 'CARD_ALREADY_REDEEMED');
  reject(g, () => c.useMakeupCard('d1-pe'), 'NOT_ABSENT');
  take(c.useMakeupCard('d1-math'));
  round(g);
  assert.equal(attendanceInfo(state(g), 'd1-math').status, 'made-up');
  assert.equal(state(g).courses.progress[0].knowledge, 0);
  reject(g, () => c.useMakeupCard('d1-math'), 'NO_MAKEUP_CARD');
  go(g, 8, 0);
  round(g);
  const [math, pe] = state(g).semester.result.courses;
  assert.equal(math.attended, 1);
  assert.equal(pe.total, 3);
  take(c.startNextSemester());
  assert.equal(state(g).campus.redeemed, false);
  assert.equal(state(g).campus.leave, null);
  round(g);
});
test('events persist decisions, guard location and cooldown, never repay or advance challenge rng', () => {
  const g = make(),
    rng = state(g).random;
  let yesterday = [];
  for (let day = 1; day <= 7; day++) {
    const board = eventBoard(state(g));
    assert.equal(board.length, 2);
    assert(board.every((e) => !yesterday.includes(e.key)));
    yesterday = board.map((e) => e.key);
    const [a, b] = board;
    const resolve = () => g.commands.resolveEvent(a.id, 'join', ctx(a.locationId));
    reject(g, () => g.commands.resolveEvent(a.id, 'join', ctx('away')), 'WRONG_LOCATION');
    const before = state(g).resources;
    take(resolve());
    take(g.commands.resolveEvent(b.id, 'ignore', ctx('away')));
    assert.equal(state(g).resources.campusExp, before.campusExp + a.exp);
    assert.equal(state(g).resources.coins, before.coins + a.coins);
    round(g);
    reject(g, resolve, 'EVENT_CLOSED');
    assert.equal(eventBoard(state(g)).length, 0);
    sleep(g);
  }
  assert.deepEqual(state(g).random, rng);
  assert.equal(eventBoard(state(g)).length, 0);
});
test('wardrobe ownership, job and activity limits, photo collection and long-term carry', () => {
  const g = make(),
    c = g.commands,
    place = ctx('activity');
  reject(g, () => c.equipOutfit('hoodie'), 'OUTFIT_NOT_OWNED');
  reject(g, () => c.buyOutfit('volunteer', place), 'OUTFIT_LOCKED');
  take(c.buyOutfit('hoodie', place));
  assert.equal(state(g).resources.coins, 20);
  reject(g, () => c.buyOutfit('hoodie', place), 'ALREADY_OWNED');
  take(c.campusPartTime(place));
  take(c.campusActivity(place));
  assert.equal(state(g).resources.coins, 40);
  reject(g, () => c.campusActivity(place), 'DAILY_LIMIT');
  reject(g, () => c.campusPartTime(place), 'DAILY_LIMIT');
  take(c.buyOutfit('volunteer', place));
  take(c.equipOutfit('volunteer'));
  const s = g.getSnapshot();
  s.pets.catAffinity = 100;
  take(g.restoreSnapshot(s, true));
  take(c.petAction('photo', 'cat', { ...place, nearbyPetId: 'cat' }));
  take(c.buyOutfit('friend', place));
  go(g, 8, 0);
  take(c.startNextSemester());
  round(g);
  assert.equal(state(g).profile.equippedOutfitId, 'volunteer');
  const info = growth(state(g));
  assert(info.badges.includes('photo:cat'));
  assert(info.badges.includes('friend:cat'));
  assert.equal(info.terms[0].jobs, 1);
  assert.equal(info.terms[0].evaluation, '继续修读');
});
test('formal word scoring and game-specific time/outcome boundaries', () => {
  assert.equal(take(wordScore([false, true, true, false])), 1);
  assert(!wordScore([0]).ok);
  for (const game of ['snake', 'word-whack']) {
    const word = game === 'word-whack';
    const win = {
      ...config(game),
      score: 10,
      elapsedMs: word ? 45000 : 3000,
      outcome: 'success',
      status: word ? 'timeout' : 'completed',
    };
    const valid = (r) => validMiniGameResult({ ...win, ...r }, config(game));
    assert(valid({}));
    assert(!valid({ score: 9 }));
    assert(!valid({ elapsedMs: word ? 30000 : 100 }));
    assert(!valid({ outcome: 'failure' }));
    assert(!valid({ score: -1 }));
    assert(!valid({ score: 1000 }));
    const loss = { ...win, outcome: 'failure', score: 9 };
    assert(valid(loss));
    assert.equal(rewardFor(loss).campusExp, 2);
    for (const status of ['aborted', 'error'])
      assert.equal(rewardFor({ ...loss, status }).campusExp, 0);
  }
});
test('v1/v2 upgrade keeps old timetable for current term, v3 prevents stale P0 restore', () => {
  for (const version of [1, 2]) {
    const old = take(createGameplay({ seed: 1 }));
    const g = make();
    const s = old.getSnapshot();
    s.modelVersion = version;
    if (version === 1) s.pets = { catAffinity: 10 };
    take(g.restoreSnapshot(s, true));
    round(g);
    assert.equal(state(g).modelVersion, 3);
    assert.equal(state(g).campus.randomCalls, false);
    reject(old, () => old.restoreSnapshot(g.getSnapshot(), true), 'P1_DISABLED');
    go(g, 8, 0);
    take(g.commands.startNextSemester());
    assert.equal(state(g).courses.progress.length, 4);
    round(g);
  }
});
test('invalid campus ledger and illegal wardrobe reject without mutation', () => {
  const g = make();
  const e = eventBoard(state(g))[0];
  take(g.commands.resolveEvent(e.id, 'ignore', ctx('away')));
  for (const mutate of [
    (s) => s.campus.decisions.push(s.campus.decisions[0]),
    (s) => (s.campus.makeup = 'd1-math'),
    (s) => (s.campus.leave = 'bad'),
    (s) => s.inventory.outfitIds.push('friend'),
    (s) => (s.campus.redeemed = 1),
  ]) {
    const s = g.getSnapshot();
    mutate(s);
    reject(g, () => g.restoreSnapshot(s, true), 'INVALID_CAMPUS');
  }
});
test('32 seeds: seven days, all regular classes, full wins vs normal failures, event-funded makeup', () => {
  const games = new Set();
  for (let i = 0; i < 32; i++)
    for (const win of [true, false]) {
      const g = make(i),
        c = g.commands;
      for (let day = 1; day <= 7; day++) {
        for (const e of eventBoard(state(g))) take(c.resolveEvent(e.id, 'join', ctx(e.locationId)));
        for (const s of state(g).courses.timetable.sessions.filter((x) => x.day === day)) {
          go(g, day, s.startMinute);
          if (!take(c.checkIn(s.sessionId, ctx(s.locationId))).offer) continue;
          const challenge = take(c.acceptChallenge(s.sessionId));
          games.add(challenge.gameId);
          const timed = challenge.durationSeconds !== null;
          const result = {
            ...challenge,
            outcome: win ? 'success' : 'failure',
            status: timed && (win || challenge.gameId === 'word-whack') ? 'timeout' : 'completed',
            elapsedMs: timed ? 45000 : 3000,
            score: win ? (challenge.gameId === '2048' ? 4096 : 10) : 0,
          };
          reject(g, () => c.settleMiniGame(result), 'CHECKPOINT_REQUIRED');
          take(c.confirmChallengeCheckpoint(challenge.challengeId));
          const reward = take(c.settleMiniGame(result));
          assert.equal(reward.campusExpGained, win ? 8 : 2);
          const before = state(g);
          take(c.settleMiniGame(result));
          assert.equal(state(g), before);
        }
        if (day === 6) take(c.redeemMakeupCard());
        sleep(g);
      }
      round(g);
      const t = growth(state(g)).terms[0];
      assert.equal(t.attendanceRate, 100);
      assert.equal(t.evaluation, win ? '全科达成' : '继续修读');
      assert.equal(t.badges.length, win ? 5 : 3);
      take(c.startNextSemester());
      take(c.buyOutfit('scholar', ctx('activity')));
      round(g);
    }
  assert.equal(games.size, 4);
});
test('an 08:00 start preserves the full playable window and blocks late leave', () => {
  const t = campusTimetable();
  t.sessions[0].startMinute = 480;
  t.sessions[0].endMinute = 540;
  const g = take(createP1Gameplay({ timetable: t, seed: 3 }));
  const w = attendanceInfo(state(g), 'd1-math');
  assert.equal(w.start, 480);
  assert.equal(w.end, 540);
  reject(g, () => g.commands.requestLeave('d1-math'), 'LEAVE_CLOSED');
  go(g, 1, 539);
  take(g.commands.checkIn('d1-math', ctx('teaching')));
});
test('event and outfit operations cannot bypass checkpoint or zero energy', () => {
  const g = make();
  const s = g.getSnapshot();
  s.resources.energy = 0;
  take(g.restoreSnapshot(s, true));
  reject(g, () => g.commands.buyOutfit('hoodie', ctx('activity')), 'INSUFFICIENT_ENERGY');
  const h = make();
  const row = state(h).courses.timetable.sessions.find(
    (v, i) => state(h).courses.records[i].selected,
  );
  go(h, row.day, row.startMinute);
  take(h.commands.checkIn(row.sessionId, ctx(row.locationId)));
  const e = eventBoard(state(h))[0];
  reject(h, () => h.commands.resolveEvent(e.id, 'join', ctx(e.locationId)), 'CHALLENGE_BUSY');
  take(h.commands.acceptChallenge(row.sessionId));
  reject(h, () => h.commands.buyOutfit('hoodie', ctx('activity')), 'CHALLENGE_BUSY');
  round(h);
  assert.equal(
    state(h).courses.records.find((r) => r.sessionId === row.sessionId).challengeStatus,
    'interrupted',
  );
});
test('card, shop and event rollback, no event carry-over', () => {
  const g = make();
  const e = eventBoard(state(g))[0];
  reject(g, () => g.commands.resolveEvent(e.id, 'gift', ctx(e.locationId)), 'INVALID_CHOICE');
  reject(g, () => g.commands.buyOutfit('hoodie', ctx('teaching')), 'WRONG_LOCATION');
  const s = g.getSnapshot();
  s.resources.coins = 29;
  s.resources.campusExp = 59;
  take(g.restoreSnapshot(s, true));
  reject(g, () => g.commands.buyOutfit('hoodie', ctx('activity')), 'INSUFFICIENT_COINS');
  reject(g, () => g.commands.redeemMakeupCard(), 'INSUFFICIENT_CAMPUS_EXP');
  sleep(g);
  reject(g, () => g.commands.resolveEvent(e.id, 'join', ctx(e.locationId)), 'EVENT_CLOSED');
});
