import {
  createRandomState,
  deriveRandomSeed,
  nextInt,
  shuffle,
} from '../random/RandomGenerator.js';
import { applyResourceDelta } from '../resources/resourceSystem.js';
import {
  deepFreeze,
  fail,
  ok,
  type CourseSession,
  type DeepReadonly,
  type InteractionContext,
  type Result,
  type Rules,
  type Snapshot,
  type State,
  type SemesterResult,
} from './model.js';
import { checkInStart, checkInEnd, defaultTimetable, isObject } from './timetable.js';

export const P1_RULES = deepFreeze({
  makeupCost: 60,
  snakeTarget: 10,
  wordTarget: 10,
  wordSeconds: 45,
  noticeMinutes: 10,
});
export function campusTimetable(): import('./index.js').Timetable {
  const table = defaultTimetable();
  table.names.push(
    { courseId: 'computer', name: '计算机基础' },
    { courseId: 'english', name: '英语' },
  );
  for (const s of table.sessions) {
    if (s.day % 2 === 0) {
      s.courseId = s.courseId === 'math' ? 'computer' : 'english';
      s.sessionId = 'd' + s.day + '-' + s.courseId;
      s.locationId = 'teaching';
    }
  }
  return table as import('./index.js').Timetable;
}
export type Campus = {
  randomCalls: boolean;
  redeemed: boolean;
  makeup: string | null;
  leave: string | null;
  decisions: { id: string; choice: 'join' | 'ignore' }[];
};
export const freshCampus = (randomCalls = true): Campus => ({
  randomCalls,
  redeemed: false,
  makeup: null,
  leave: null,
  decisions: [],
});
export function windowFor(
  session: DeepReadonly<CourseSession>,
  rules: DeepReadonly<Rules>,
  seed: number,
  term: number,
  randomCalls: boolean,
) {
  const first = randomCalls ? Math.max(480, checkInStart(session)) : checkInStart(session);
  const last = checkInEnd(session, rules);
  const length = Math.min(rules.checkInWindowMinutes, last - first);
  const rng = createRandomState(deriveRandomSeed(seed, 'call:' + term + ':' + session.sessionId));
  const start = randomCalls ? nextInt(rng, first, last - length + 1).value : first;
  return {
    notice: Math.max(0, start - P1_RULES.noticeMinutes),
    start,
    end: randomCalls ? start + length : last,
  };
}
export function attendanceInfo(s: Snapshot, sessionId: string) {
  const i = s.courses.timetable.sessions.findIndex((v) => v.sessionId === sessionId);
  if (i < 0) return null;
  const session = s.courses.timetable.sessions[i]!;
  const window = windowFor(
    session,
    s.rules,
    s.random.seed,
    s.semester.semesterNumber,
    s.campus?.randomCalls === true,
  );
  const status =
    s.campus?.leave === sessionId
      ? 'leave'
      : s.campus?.makeup === sessionId
        ? 'made-up'
        : s.courses.records[i]!.attendance;
  const today =
    s.semester.status === 'active' && session.day === s.clock.day && status === 'pending';
  return {
    ...window,
    status,
    notified: today && s.clock.minuteOfDay >= window.notice && s.clock.minuteOfDay < window.end,
    open: today && s.clock.minuteOfDay >= window.start && s.clock.minuteOfDay < window.end,
  };
}
const templates = deepFreeze([
  { key: 'guide', title: '给新生指路', place: 'teaching', exp: 5, coins: 0 },
  { key: 'books', title: '整理共享书架', place: 'teaching', exp: 6, coins: 0 },
  { key: 'tray', title: '协助回收餐盘', place: 'cafeteria', exp: 5, coins: 2 },
  { key: 'lost', title: '归还遗失的校园卡', place: 'cafeteria', exp: 5, coins: 0 },
  { key: 'relay', title: '为接力赛计时', place: 'activity', exp: 6, coins: 1 },
  { key: 'fair', title: '协助社团招新', place: 'activity', exp: 5, coins: 3 },
  { key: 'recycle', title: '回收宿舍纸箱', place: 'dorm', exp: 5, coins: 3 },
  { key: 'green', title: '认养宿舍绿植', place: 'dorm', exp: 5, coins: 0 },
] as const);
export function eventPlan(s: Snapshot) {
  const rng = createRandomState(
    deriveRandomSeed(s.random.seed, 'events:' + s.semester.semesterNumber),
  );
  const locations = {
    teaching: 'teaching',
    cafeteria: s.rules.cafeteriaLocationId,
    activity: s.rules.activityLocationId,
    dorm: s.rules.dormLocationId,
  };
  let stream = rng;
  let previous: string[] = [];
  const plan = [];
  for (let day = 1; day <= 7; day++) {
    const draw = shuffle(
      stream,
      templates.filter((t) => !previous.includes(t.key)),
    );
    stream = draw.next;
    const pair = draw.value.slice(0, 2);
    previous = pair.map((t) => t.key);
    for (const [index, t] of pair.entries()) {
      const modern = s.modelVersion === 4 && !s.legacyTerm;
      const global = modern && index === 0;
      const startsAt = modern
        ? (global ? 540 : 780) +
          nextInt(
            createRandomState(
              deriveRandomSeed(
                s.random.seed,
                'slot:' + s.semester.semesterNumber + ':' + day + ':' + index,
              ),
            ),
            0,
            91,
          ).value
        : 0;
      plan.push({
        ...t,
        day,
        id: s.semester.semesterId + ':' + day + ':' + t.key,
        global,
        startsAt,
        expiresAt: 1440,
        locationId: global ? 'global' : locations[t.place],
        ...(global ? { title: day % 2 ? '参与校园线上问卷' : '参与校园知识投票' } : {}),
      });
    }
  }
  return plan;
}
export function eventBoard(s: Snapshot) {
  if (!s.campus || s.semester.status !== 'active') return [];
  return eventPlan(s).filter(
    (e) =>
      e.day === s.clock.day &&
      e.startsAt <= s.clock.minuteOfDay &&
      !s.campus!.decisions.some((d) => d.id === e.id),
  );
}
export function eventMarkers(s: Snapshot) {
  return eventBoard(s)
    .filter((e) => !e.global)
    .map(({ id, locationId, day, startsAt, expiresAt }) => ({
      id,
      locationId,
      day,
      startsAt,
      expiresAt,
      active: true,
      remainingMinutes: expiresAt - s.clock.minuteOfDay,
    }));
}
export const outfits = deepFreeze([
  { id: 'default', name: '校园常服', cost: 0 },
  { id: 'hoodie', name: '邮苑卫衣', cost: 30 },
  { id: 'scholar', name: '学霸礼服', cost: 0 },
  { id: 'friend', name: '毛爪外套', cost: 0 },
  { id: 'volunteer', name: '志愿者马甲', cost: 0 },
]);
function allTerms(s: Snapshot) {
  return [...s.semester.history, ...(s.semester.result ? [s.semester.result] : [])];
}
function eligible(s: Snapshot, id: string) {
  if (id === 'scholar') return s.achievements.badges.some((b) => b.badgeId.startsWith('course:'));
  if (id === 'friend') return Math.max(s.pets.catAffinity, s.pets.dogAffinity) >= 80;
  if (id === 'volunteer')
    return s.days.some((d) => d.activities > 0) || s.semester.history.some((t) => t.activities > 0);
  return id === 'default' || id === 'hoodie';
}
export function growth(s: Snapshot) {
  const terms = allTerms(s);
  const badges = new Set(s.achievements.badges.map((b) => b.badgeId));
  for (const id of ['cat', 'dog'] as const) {
    if (s.pets.photoBadge[id]) badges.add('photo:' + id);
    if ((id === 'cat' ? s.pets.catAffinity : s.pets.dogAffinity) === 100)
      badges.add('friend:' + id);
  }
  return {
    badges: [...badges],
    terms: terms.map(evaluate),
    wardrobe: outfits.map((o) => ({
      ...o,
      owned: s.inventory.outfitIds.includes(o.id),
      eligible: eligible(s, o.id),
      equipped: s.profile.equippedOutfitId === o.id,
    })),
  };
}
function evaluate(t: DeepReadonly<SemesterResult>) {
  const average = Math.round(t.courses.reduce((n, c) => n + c.knowledge, 0) / t.courses.length);
  const attended = t.courses.reduce((n, c) => n + c.attended, 0);
  const total = t.courses.reduce((n, c) => n + c.total, 0);
  return {
    ...t,
    average,
    attendanceRate: total ? Math.round((100 * attended) / total) : null,
    evaluation: t.courses.every((c) => c.knowledge === 100) ? '全科达成' : '继续修读',
  };
}

export function campusCommands(active: () => Result<State>, publish: (s: State) => void) {
  function change(fn: (s: State, c: Campus) => Result<void>) {
    const check = active();
    if (!check.ok) return check;
    const s = check.data;
    if (!s.campus) return fail('P1_DISABLED');
    if (s.resources.energy === 0) return fail('INSUFFICIENT_ENERGY');
    const result = fn(s, s.campus);
    if (result.ok) publish(s);
    return result;
  }
  function pay(s: State, coins: number, campusExp: number) {
    const tx = applyResourceDelta(s.resources, { coins, campusExp });
    if (!tx.ok) return fail(tx.error.code);
    s.resources = tx.data.after;
    return ok(undefined);
  }
  return {
    redeemMakeupCard: () =>
      change((s, c) => {
        if (c.redeemed) return fail('CARD_ALREADY_REDEEMED');
        const result = pay(s, 0, -P1_RULES.makeupCost);
        if (result.ok) c.redeemed = true;
        return result;
      }),
    useMakeupCard: (id: string) =>
      change((s, c) => {
        if (!c.redeemed || c.makeup !== null) return fail('NO_MAKEUP_CARD');
        if (attendanceInfo(s, id)?.status !== 'absent') return fail('NOT_ABSENT');
        c.makeup = id;
        return ok(undefined);
      }),
    requestLeave: (id: string) =>
      change((s, c) => {
        if (c.leave !== null) return fail('LEAVE_USED');
        const info = attendanceInfo(s, id);
        const session = s.courses.timetable.sessions.find((v) => v.sessionId === id);
        if (
          !session ||
          !info ||
          info.status !== 'pending' ||
          session.day < s.clock.day ||
          (session.day === s.clock.day && s.clock.minuteOfDay >= info.start)
        )
          return fail('LEAVE_CLOSED');
        c.leave = id;
        return ok(undefined);
      }),
    resolveEvent: (id: string, choice: 'join' | 'ignore', context: InteractionContext) =>
      change((s, c) => {
        if (choice !== 'join' && choice !== 'ignore') return fail('INVALID_CHOICE');
        const event = eventBoard(s).find((e) => e.id === id);
        if (!event) return fail('EVENT_CLOSED');
        if (choice === 'join') {
          if (!event.global && context?.locationId !== event.locationId)
            return fail('WRONG_LOCATION');
          const result = pay(s, event.coins, event.exp);
          if (!result.ok) return result;
        }
        c.decisions.push({ id, choice });
        return ok(undefined);
      }),
    buyOutfit: (id: string, context: InteractionContext) =>
      change((s) => {
        const item = outfits.find((o) => o.id === id);
        if (!item) return fail('UNKNOWN_OUTFIT');
        if (s.inventory.outfitIds.includes(id)) return fail('ALREADY_OWNED');
        if (!eligible(s, id)) return fail('OUTFIT_LOCKED');
        if (item.cost > 0 && context?.locationId !== s.rules.activityLocationId)
          return fail('WRONG_LOCATION');
        const result = pay(s, -item.cost, 0);
        if (result.ok) s.inventory.outfitIds.push(id);
        return result;
      }),
    equipOutfit: (id: string) =>
      change((s) => {
        if (!s.inventory.outfitIds.includes(id)) return fail('OUTFIT_NOT_OWNED');
        s.profile.equippedOutfitId = id;
        return ok(undefined);
      }),
  };
}
export function validCampus(s: State) {
  const c = s.campus;
  if (
    !c ||
    !isObject(c) ||
    Object.keys(c).length !== 5 ||
    typeof c.randomCalls !== 'boolean' ||
    typeof c.redeemed !== 'boolean' ||
    !Array.isArray(c.decisions) ||
    c.decisions.length > 14
  )
    return false;
  // A migrated P0 term keeps its original non-random attendance windows.
  if (
    !c.randomCalls &&
    s.courses.timetable.names.some((n) => n.courseId !== 'math' && n.courseId !== 'pe')
  )
    return false;
  const record = (id: string) => s.courses.records.find((r) => r.sessionId === id);
  if (
    c.makeup !== null &&
    (!c.redeemed || record(c.makeup)?.attendance !== 'absent' || c.makeup === c.leave)
  )
    return false;
  if (c.leave !== null && (!record(c.leave) || record(c.leave)?.attendance === 'attended'))
    return false;
  const plan = eventPlan(s);
  const seen = new Set<string>();
  for (const d of c.decisions) {
    if (
      !isObject(d) ||
      Object.keys(d).length !== 2 ||
      typeof d.id !== 'string' ||
      !plan.some(
        (e) =>
          e.id === d.id &&
          (e.day < s.clock.day ||
            (e.day === s.clock.day &&
              (s.semester.status === 'completed' || e.startsAt <= s.clock.minuteOfDay))),
      ) ||
      seen.has(d.id) ||
      (d.choice !== 'join' && d.choice !== 'ignore')
    )
      return false;
    seen.add(d.id);
  }
  return (
    s.inventory.outfitIds.includes('default') &&
    s.inventory.outfitIds.every((id) => eligible(s, id))
  );
}

// D supplies one boolean per distinct word hit in chronological order.
export function wordScore(hits: readonly boolean[]): Result<number> {
  if (!Array.isArray(hits) || hits.length > P1_RULES.wordSeconds) return fail('INVALID_HITS');
  let score = 0;
  for (const hit of hits) {
    if (typeof hit !== 'boolean') return fail('INVALID_HITS');
    score = Math.max(0, score + (hit ? 1 : -1));
  }
  return ok(score);
}
