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
const { createGameplay, petInfo } = await import('./index.ts');
const take = (r) => { assert.equal(r.ok, true, JSON.stringify(r)); return r.data; };
const make = () => {
  let n = 0;
  return take(createGameplay({ seed: 12 }, { idFactory: () => 'pet-' + ++n }));
};
const state = (g) => g.stateReader.getState();
const act = (g, action, id = 'cat', context = { locationId: 'flavor', nearbyPetId: id }) =>
  g.commands.petAction(action, id, context);
const sleep = (g) => take(g.commands.sleep({ locationId: 'north-dorm-a' }, state(g).clock));
const edit = (g, change) => {
  const s = g.getSnapshot();
  change(s);
  take(g.restoreSnapshot(s, true));
};
const reject = (g, operation, code) => {
  const before = state(g);
  assert.equal(operation().error.code, code);
  assert.equal(state(g), before);
};
test('legacy cat-only save preserves affinity and initializes dog and supplies', () => {
  const g = make();
  edit(g, (s) => { s.modelVersion = 1; s.pets = { catAffinity: 44 }; });
  assert.equal(state(g).pets.catAffinity, 44);
  assert.deepEqual(state(g).pets.food, { cat: 0, dog: 0 });
  assert.equal(state(g).pets.dogAffinity, 0);
});
test('buy requires trusted shop and sufficient coins, rejects invalid IDs', () => {
  const g = make();
  reject(g, () => act(g, 'buy', 'cat', { locationId: 'teaching' }), 'WRONG_LOCATION');
  reject(g, () => act(g, 'buy', 'fox'), 'UNKNOWN_PET');
  edit(g, (s) => { s.resources.coins = 2; });
  reject(g, () => act(g, 'buy'), 'INSUFFICIENT_COINS');
});
test('food is species-specific and feeding needs the correct nearby animal', () => {
  const g = make();
  take(act(g, 'buy'));
  assert.equal(state(g).resources.coins, 47);
  reject(g, () => act(g, 'feed', 'dog'), 'PET_FOOD_REQUIRED');
  reject(g, () => act(g, 'feed', 'cat', { locationId: 'activity', nearbyPetId: 'dog' }), 'PET_NOT_NEARBY');
  const r = take(act(g, 'feed'));
  assert.equal(r.affinity, 10);
  assert.equal(r.food, 0);
  assert.equal(state(g).pets.dogAffinity, 0);
});
test('daily limit is per animal, saved, and cleared on sleep without losing supplies', () => {
  const g = make();
  for (let i = 0; i < 3; i++) take(act(g, 'buy'));
  take(act(g, 'feed'));
  take(act(g, 'feed'));
  const restored = make();
  take(restored.restoreSnapshot(JSON.parse(JSON.stringify(g.getSnapshot())), true));
  reject(restored, () => act(restored, 'feed'), 'DAILY_LIMIT');
  take(act(restored, 'buy', 'dog'));
  take(act(restored, 'feed', 'dog'));
  sleep(restored);
  assert.deepEqual(state(restored).pets.fed, { cat: 0, dog: 0 });
  assert.equal(take(act(restored, 'feed')).affinity, 30);
  assert.equal(state(restored).pets.dogAffinity, 10);
});
test('cap at 100 and never spend food when full', () => {
  const g = make();
  edit(g, (s) => { s.pets.catAffinity = 99; s.pets.food.cat = 20; });
  reject(g, () => act(g, 'buy'), 'PET_FOOD_FULL');
  assert.equal(take(act(g, 'feed')).affinity, 100);
  reject(g, () => act(g, 'feed'), 'PET_AFFINITY_FULL');
  assert.equal(state(g).pets.food.cat, 19);
});
for (const [action, threshold] of [['stroke', 30], ['follow', 60], ['photo', 80]]) {
  test(action + ' exact unlock boundary and higher levels retain capabilities', () => {
    const g = make();
    edit(g, (s) => { s.pets.dogAffinity = threshold - 1; });
    reject(g, () => act(g, action, 'dog'), 'PET_AFFINITY_LOW');
    edit(g, (s) => { s.pets.dogAffinity = threshold; });
    const result = take(act(g, action, 'dog'));
    assert.equal(result.canStroke, true);
    if (threshold >= 60) assert.equal(result.canFollow, true);
    if (threshold === 80) assert.equal(result.photoBadge, true);
    const old = state(g);
    take(act(g, action, 'dog'));
    assert.equal(state(g), old);
  });
}
test('single follower, ordered switch, idempotent follow, manual dismissal', () => {
  const g = make();
  edit(g, (s) => { s.pets.catAffinity = 60; s.pets.dogAffinity = 62; });
  const events = [];
  g.subscribeEvents((e) => events.push([e.petId, e.following]));
  take(act(g, 'follow'));
  take(act(g, 'follow'));
  take(act(g, 'follow', 'dog'));
  reject(g, () => act(g, 'dismiss'), 'PET_NOT_FOLLOWING');
  take(act(g, 'dismiss', 'dog'));
  assert.deepEqual(events, [['cat', true], ['cat', false], ['dog', true], ['dog', false]]);
  assert.equal(state(g).pets.following, null);
});
test('real three-day progression, restore follower, midnight cancels once', () => {
  const g = make();
  for (let day = 1; day <= 3; day++) {
    if (day > 1) sleep(g);
    for (let j = 0; j < 2; j++) {
      take(act(g, 'buy'));
      take(act(g, 'feed'));
    }
  }
  take(act(g, 'follow'));
  const h = make();
  take(h.restoreSnapshot(g.getSnapshot(), true));
  assert.equal(petInfo(state(h).pets, 'cat').following, true);
  const events = [];
  h.subscribeEvents((e) => { if (e.type === 'pet.followChanged') events.push(e); });
  take(h.advanceTime(2400000));
  assert.equal(state(h).pets.following, null);
  assert.equal(events.length, 1);
  assert.equal(events[0].following, false);
  assert.equal(state(h).pets.catAffinity, 60);
});
test('semester end clears following, keeps photo badge, food and affinity', () => {
  const g = make();
  take(g.advanceTime(6 * 1440000));
  edit(g, (s) => { s.pets.dogAffinity = 80; });
  take(act(g, 'photo', 'dog'));
  take(act(g, 'buy', 'dog'));
  take(act(g, 'follow', 'dog'));
  sleep(g);
  assert.equal(state(g).pets.following, null);
  take(g.restoreSnapshot(g.getSnapshot(), true));
  take(g.commands.startNextSemester());
  assert.equal(state(g).pets.photoBadge.dog, true);
  assert.equal(state(g).pets.food.dog, 1);
  assert.equal(state(g).pets.dogAffinity, 80);
});
test('malformed pet saves reject atomically', () => {
  const g = make();
  for (const change of [
    (p) => { p.food.dog = -1; }, (p) => { p.fed.cat = 3; },
    (p) => { p.following = 'dog'; }, (p) => { p.photoBadge.cat = true; },
    (p) => { p.dogAffinity = ['60']; }, (p) => { delete p.food; },
  ]) {
    const s = g.getSnapshot();
    change(s.pets);
    reject(g, () => g.restoreSnapshot(s, true), 'INVALID_PET_STATE');
  }
});
test('zero energy and ongoing challenges prevent spending or feeding', () => {
  const g = make();
  edit(g, (s) => { s.resources.energy = 0; });
  reject(g, () => act(g, 'buy'), 'INSUFFICIENT_ENERGY');
  const h = make();
  const i = state(h).courses.records.findIndex((r) => r.selected);
  const session = state(h).courses.timetable.sessions[i];
  take(h.advanceTime(((session.day - 1) * 1440 + session.startMinute - 480) * 1000));
  take(h.commands.checkIn(session.sessionId, { locationId: session.locationId }));
  reject(h, () => act(h, 'buy'), 'CHALLENGE_BUSY');
});

test('daily stroke bonus is independent, retained on restore and renewed after sleep', () => {
  const g = make();
  edit(g, (s) => { s.pets.catAffinity = 30; s.pets.dogAffinity = 30; });
  assert.equal(take(act(g, 'stroke')).affinity, 35);
  take(g.restoreSnapshot(JSON.parse(JSON.stringify(g.getSnapshot())), true));
  const saved = state(g);
  assert.equal(take(act(g, 'stroke')).affinity, 35);
  assert.equal(state(g), saved);
  assert.equal(take(act(g, 'stroke', 'dog')).affinity, 35);
  sleep(g);
  assert.equal(take(act(g, 'stroke')).affinity, 40);
});
test('midnight renews stroke bonus, same-day morning sleep does not reset twice', () => {
  const g = make();
  edit(g, (s) => { s.pets.dogAffinity = 55; });
  assert.equal(take(act(g, 'stroke', 'dog')).canFollow, true);
  take(g.advanceTime(960000));
  assert.equal(take(act(g, 'stroke', 'dog')).affinity, 65);
  sleep(g);
  assert.equal(take(act(g, 'stroke', 'dog')).affinity, 65);
});
test('legacy six-field pets upgrade and invalid stroke state is rejected', () => {
  const g = make();
  edit(g, (s) => { s.modelVersion = 1; delete s.pets.stroked; });
  assert.equal(state(g).pets.stroked.cat, false);
  for (const stroked of [{ cat: true, dog: false }, { cat: 1, dog: false }, {}]) {
    const s = g.getSnapshot();
    s.pets.stroked = stroked;
    reject(g, () => g.restoreSnapshot(s, true), 'INVALID_PET_STATE');
  }
});
test('special gated at 100, stroke clamps and special never pays a second reward', () => {
  const g = make();
  edit(g, (s) => { s.pets.catAffinity = 99; });
  reject(g, () => act(g, 'special'), 'PET_AFFINITY_LOW');
  assert.equal(take(act(g, 'stroke')).affinity, 100);
  const full = state(g);
  assert.equal(take(act(g, 'special')).special, 'head-bump');
  assert.equal(take(act(g, 'special')).title, '猫咪挚友');
  take(act(g, 'stroke'));
  assert.equal(state(g), full);
  reject(g, () => act(g, 'special', 'dog'), 'PET_AFFINITY_LOW');
});
test('feeding also unlocks title and interaction at 100', () => {
  const g = make();
  edit(g, (s) => { s.pets.dogAffinity = 95; });
  take(act(g, 'buy', 'dog'));
  assert.equal(take(act(g, 'feed', 'dog')).bestFriend, true);
  assert.equal(take(act(g, 'special', 'dog')).special, 'high-five');
});
test('both pets reach 100 from zero on day five with 48 coins and retain titles next term', () => {
  const g = make();
  for (const target of [20, 45, 70, 95, 100]) {
    for (const id of ['cat', 'dog']) {
      if (target < 100) for (let i = 0; i < 2; i++) {
        take(act(g, 'buy', id));
        take(act(g, 'feed', id));
      }
      if (target >= 30) take(act(g, 'stroke', id));
      assert.equal(petInfo(state(g).pets, id).affinity, target);
    }
    if (target < 100) sleep(g);
  }
  assert.equal(state(g).resources.coins, 2);
  assert.equal(state(g).clock.day, 5);
  for (let i = 0; i < 3; i++) sleep(g);
  take(g.restoreSnapshot(g.getSnapshot(), true));
  take(g.commands.startNextSemester());
  assert.equal(take(act(g, 'special')).title, '猫咪挚友');
  assert.equal(take(act(g, 'special', 'dog')).title, '汪星挚友');
});

test('v2 writes and v1 cat-only migration are detached and stable', () => {
  const g = make();
  assert.equal(g.getSnapshot().modelVersion, 2);
  const old = g.getSnapshot();
  old.modelVersion = 1;
  old.pets = { catAffinity: 44 };
  const before = JSON.parse(JSON.stringify(old));
  const upgraded = take(g.validateSnapshot(old));
  assert.equal(upgraded.modelVersion, 2);
  assert.equal(upgraded.pets.catAffinity, 44);
  assert.equal(upgraded.pets.dogAffinity, 0);
  take(g.restoreSnapshot(old, true));
  assert.deepEqual(old, before);
  assert.deepEqual(g.getSnapshot(), upgraded);
  assert.deepEqual(take(g.validateSnapshot(JSON.parse(JSON.stringify(upgraded)))), upgraded);
});

test('v1 full and six-field pet records preserve daily limits and reset on the next sleep', () => {
  const g = make();
  edit(g, (s) => { s.pets.catAffinity = 65; s.pets.food.cat = 3; });
  take(act(g, 'feed'));
  take(act(g, 'feed'));
  take(act(g, 'stroke'));
  take(act(g, 'follow'));
  const v1 = g.getSnapshot();
  v1.modelVersion = 1;
  const six = JSON.parse(JSON.stringify(v1));
  delete six.pets.stroked;
  const migrated = take(g.validateSnapshot(six));
  assert.equal(migrated.modelVersion, 2);
  assert.deepEqual(migrated.pets, { ...six.pets, stroked: { cat: false, dog: false } });
  assert.equal(Object.hasOwn(six.pets, 'stroked'), false);
  const restored = make();
  take(restored.restoreSnapshot(v1, true));
  const written = restored.getSnapshot();
  assert.equal(written.modelVersion, 2);
  assert.equal(v1.modelVersion, 1);
  assert.deepEqual(written.pets, v1.pets);
  take(restored.restoreSnapshot(JSON.parse(JSON.stringify(written)), true));
  reject(restored, () => act(restored, 'feed'), 'DAILY_LIMIT');
  take(act(restored, 'stroke'));
  assert.deepEqual(state(restored).pets, written.pets);
  sleep(restored);
  const next = restored.getSnapshot();
  assert.equal(next.clock.day, 2);
  assert.equal(next.modelVersion, 2);
  assert.deepEqual(next.pets, { ...written.pets, fed: { cat: 0, dog: 0 },
    stroked: { cat: false, dog: false }, following: null });
  take(restored.restoreSnapshot(next, true));
  assert.deepEqual(state(restored).pets, next.pets);
});

test('v2 cannot use v1 defaults to hide missing pet fields', () => {
  const g = make();
  const s = g.getSnapshot();
  delete s.pets.stroked;
  reject(g, () => g.restoreSnapshot(s, true), 'INVALID_PET_STATE');
  s.pets = { catAffinity: 45 };
  reject(g, () => g.restoreSnapshot(s, true), 'INVALID_PET_STATE');
  s.modelVersion = 1;
  s.pets.extra = true;
  reject(g, () => g.restoreSnapshot(s, true), 'INVALID_PET_STATE');
});

test('missing, mistyped and unsupported versions reject atomically', () => {
  const g = make();
  for (const version of [undefined, null, true, '1', '2', [1], [2], {}, 0, 1.5, 3]) {
    const s = g.getSnapshot();
    if (version === undefined) delete s.modelVersion;
    else s.modelVersion = version;
    reject(g, () => g.restoreSnapshot(s, true), 'INVALID_SNAPSHOT');
  }
});
