import type { Snapshot } from '../p0';
import { campusEvents, type Outfit } from '../../ui/CampusCollection';
import type { Action, AttendanceNotice, BoardItem } from '../../ui/CampusFeatures';

export interface OutfitSpec {
  id: string;
  name: string;
  color: string;
  trimColor: string;
  price: number;
  condition: string;
  isUnlocked: (snapshot: Snapshot, p1: P1State) => boolean;
}

export const OUTFIT_CATALOG: readonly OutfitSpec[] = [
  {
    id: 'uniform',
    name: '默认校服',
    color: '#f0e8d7',
    trimColor: '#684752',
    price: 0,
    condition: '初始自带',
    isUnlocked: () => true,
  },
  {
    id: 'bupt-hoodie',
    name: '邮苑蓝卫衣',
    color: '#4f78a8',
    trimColor: '#223a54',
    price: 35,
    condition: '校园经验达到 20',
    isUnlocked: (s) => s.resources.campusExp >= 20,
  },
  {
    id: 'sakura-sport',
    name: '校园运动套装',
    color: '#d47f92',
    trimColor: '#5c2f3b',
    price: 45,
    condition: '任一课程知识达到 60',
    isUnlocked: (s) => s.courses.progress.some((p) => p.knowledge >= 60),
  },
  {
    id: 'ginkgo-coat',
    name: '银杏秋日风衣',
    color: '#d9a441',
    trimColor: '#6e4b1c',
    price: 55,
    condition: '校园经验达到 50',
    isUnlocked: (s) => s.resources.campusExp >= 50,
  },
  {
    id: 'scholar-gown',
    name: '学术荣誉外套',
    color: '#2f5d50',
    trimColor: '#d6aa6f',
    price: 80,
    condition: '获得任意奖章或校园经验达到 100',
    isUnlocked: (s, p1) =>
      s.achievements.badges.length > 0 ||
      s.resources.campusExp >= 100 ||
      p1.completedEvents.length >= 3,
  },
];

export function findOutfitSpec(outfitId: string): OutfitSpec {
  return OUTFIT_CATALOG.find((item) => item.id === outfitId) ?? OUTFIT_CATALOG[0]!;
}

export interface RollCallRecord {
  id: string;
  day: number;
  courseName: string;
  deadlineMinute: number;
  status: 'pending' | 'attended' | 'expired';
}

export interface P1State {
  makeupCards: number;
  leaveSlips: number;
  ownedOutfits: string[];
  equippedOutfitId: string;
  completedEvents: string[];
  correctedSessionIds: string[];
  excusedSessionIds: string[];
  rollCalls: RollCallRecord[];
  bonusCoinsDelta: number;
  bonusExpDelta: number;
  bonusEnergyDelta: number;
  bonusHungerDelta: number;
  eventsParticipated: number;
}

export function createInitialP1State(initialOutfitId = 'uniform'): P1State {
  const validInitial = OUTFIT_CATALOG.some((o) => o.id === initialOutfitId)
    ? initialOutfitId
    : 'uniform';
  const owned = validInitial === 'uniform' ? ['uniform'] : ['uniform', validInitial];
  return {
    makeupCards: 1,
    leaveSlips: 2,
    ownedOutfits: owned,
    equippedOutfitId: validInitial,
    completedEvents: [],
    correctedSessionIds: [],
    excusedSessionIds: [],
    rollCalls: [],
    bonusCoinsDelta: 0,
    bonusExpDelta: 0,
    bonusEnergyDelta: 0,
    bonusHungerDelta: 0,
    eventsParticipated: 0,
  };
}

export function restoreP1State(raw: unknown): P1State {
  const fallback = createInitialP1State();
  if (!raw || typeof raw !== 'object') return fallback;
  const r = raw as Partial<P1State>;
  const ownedOutfits = Array.isArray(r.ownedOutfits)
    ? Array.from(
        new Set([
          'uniform',
          ...r.ownedOutfits.filter(
            (id): id is string =>
              typeof id === 'string' && OUTFIT_CATALOG.some((item) => item.id === id),
          ),
        ]),
      )
    : fallback.ownedOutfits;
  const equippedOutfitId =
    typeof r.equippedOutfitId === 'string' && ownedOutfits.includes(r.equippedOutfitId)
      ? r.equippedOutfitId
      : 'uniform';
  return {
    makeupCards:
      typeof r.makeupCards === 'number' && Number.isInteger(r.makeupCards) && r.makeupCards >= 0
        ? r.makeupCards
        : fallback.makeupCards,
    leaveSlips:
      typeof r.leaveSlips === 'number' && Number.isInteger(r.leaveSlips) && r.leaveSlips >= 0
        ? r.leaveSlips
        : fallback.leaveSlips,
    ownedOutfits,
    equippedOutfitId,
    completedEvents: Array.isArray(r.completedEvents)
      ? r.completedEvents.filter((x): x is string => typeof x === 'string')
      : [],
    correctedSessionIds: Array.isArray(r.correctedSessionIds)
      ? r.correctedSessionIds.filter((x): x is string => typeof x === 'string')
      : [],
    excusedSessionIds: Array.isArray(r.excusedSessionIds)
      ? r.excusedSessionIds.filter((x): x is string => typeof x === 'string')
      : [],
    rollCalls: Array.isArray(r.rollCalls)
      ? r.rollCalls.filter(
          (rc): rc is RollCallRecord =>
            Boolean(rc) &&
            typeof rc === 'object' &&
            typeof rc.id === 'string' &&
            typeof rc.day === 'number' &&
            typeof rc.courseName === 'string' &&
            typeof rc.deadlineMinute === 'number' &&
            (rc.status === 'pending' || rc.status === 'attended' || rc.status === 'expired'),
        )
      : [],
    bonusCoinsDelta: typeof r.bonusCoinsDelta === 'number' ? r.bonusCoinsDelta : 0,
    bonusExpDelta: typeof r.bonusExpDelta === 'number' ? r.bonusExpDelta : 0,
    bonusEnergyDelta: typeof r.bonusEnergyDelta === 'number' ? r.bonusEnergyDelta : 0,
    bonusHungerDelta: typeof r.bonusHungerDelta === 'number' ? r.bonusHungerDelta : 0,
    eventsParticipated:
      typeof r.eventsParticipated === 'number' && r.eventsParticipated >= 0
        ? r.eventsParticipated
        : 0,
  };
}

export function effectiveCoins(snapshot: Snapshot, p1: P1State): number {
  return Math.max(0, snapshot.resources.coins + p1.bonusCoinsDelta);
}

export function effectiveCampusExp(snapshot: Snapshot, p1: P1State): number {
  return Math.max(0, snapshot.resources.campusExp + p1.bonusExpDelta);
}

export function formatMinute(minute: number): string {
  const safe = Math.max(0, Math.min(1439, Math.floor(minute)));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

export function syncRollCallsForClock(snapshot: Snapshot, p1: P1State): P1State {
  const { day, minuteOfDay } = snapshot.clock;
  let changed = false;
  const rollCalls = p1.rollCalls.map((rc) => {
    if (rc.status === 'pending' && (day > rc.day || minuteOfDay > rc.deadlineMinute)) {
      changed = true;
      return { ...rc, status: 'expired' as const };
    }
    return rc;
  });

  // Trigger a deterministic random roll-call during today's first regular class window
  const names = new Map(snapshot.courses.timetable.names.map((n) => [n.courseId, n.name]));
  const todaySessions = snapshot.courses.timetable.sessions.filter((s) => s.day === day);
  const target = todaySessions[0];
  if (target) {
    const id = `rc-s${snapshot.semester.semesterNumber}-d${day}-${target.sessionId}`;
    const alreadyExists = rollCalls.some((rc) => rc.id === id);
    if (!alreadyExists && minuteOfDay >= target.startMinute && minuteOfDay <= target.endMinute) {
      changed = true;
      rollCalls.push({
        id,
        day,
        courseName: names.get(target.courseId) ?? target.courseId,
        deadlineMinute: Math.min(1430, target.startMinute + 45),
        status: 'pending',
      });
    }
  }

  return changed ? { ...p1, rollCalls } : p1;
}

export function buildAttendanceView(
  snapshot: Snapshot,
  p1: P1State,
  atTeachingBuilding: boolean,
): {
  notices: AttendanceNotice[];
  exchange: Action;
  corrections: Action[];
  leave: Action[];
} {
  const coins = effectiveCoins(snapshot, p1);
  const names = new Map(snapshot.courses.timetable.names.map((n) => [n.courseId, n.name]));
  const notices: AttendanceNotice[] = p1.rollCalls
    .filter((rc) => rc.day === snapshot.clock.day)
    .map((rc) => ({
      id: `rollcall:${rc.id}`,
      course: rc.courseName,
      deadline: formatMinute(rc.deadlineMinute),
      status: rc.status,
      ...(rc.status === 'pending' && !atTeachingBuilding
        ? { unavailableReason: '需前往教学楼或活动中心完成点名签到' }
        : {}),
    }));

  const exchange: Action = {
    id: 'exchange:card',
    label: '兑换补签卡（25 邮币）',
    confirm: '确认花费 25 邮币兑换 1 张补签卡？',
    repeatable: true,
    revision: `${coins}:${p1.makeupCards}`,
    ...(coins < 25 ? { reason: '邮币不足（需 25 邮币）' } : {}),
  };

  const corrections: Action[] = [];
  const leave: Action[] = [];
  for (const [index, session] of snapshot.courses.timetable.sessions.entries()) {
    const record = snapshot.courses.records[index];
    if (!record) continue;
    const courseName = names.get(session.courseId) ?? session.courseId;
    if (
      record.attendance === 'absent' &&
      !p1.correctedSessionIds.includes(session.sessionId) &&
      !p1.excusedSessionIds.includes(session.sessionId)
    ) {
      corrections.push({
        id: `correct:${session.sessionId}`,
        label: `补签 · 第${session.day}天 ${courseName}`,
        confirm: `确认消耗 1 张补签卡补签「第${session.day}天 ${courseName}」？`,
        ...(p1.makeupCards < 1 ? { reason: '补签卡不足' } : {}),
      });
    }
    if (
      record.attendance === 'pending' &&
      !p1.excusedSessionIds.includes(session.sessionId) &&
      (session.day > snapshot.clock.day ||
        (session.day === snapshot.clock.day && session.startMinute >= snapshot.clock.minuteOfDay))
    ) {
      leave.push({
        id: `leave:${session.sessionId}`,
        label: `请假 · 第${session.day}天 ${courseName}`,
        confirm: `确认使用 1 张请假条请假「第${session.day}天 ${courseName}」？（剩余 ${p1.leaveSlips} 张）`,
        ...(p1.leaveSlips < 1 ? { reason: '本学期请假条已用完' } : {}),
      });
    }
  }

  return { notices, exchange, corrections, leave };
}

export function buildOutfitView(snapshot: Snapshot, p1: P1State): Outfit[] {
  return OUTFIT_CATALOG.map((spec) => ({
    id: spec.id,
    name: spec.name,
    color: spec.color,
    price: spec.price,
    condition: spec.condition,
    unlocked: spec.isUnlocked(snapshot, p1),
    owned: p1.ownedOutfits.includes(spec.id),
    equipped: p1.equippedOutfitId === spec.id,
  }));
}

export function buildBoardItems(snapshot: Snapshot, p1: P1State): BoardItem[] {
  const dayPrefix = `d${snapshot.clock.day}:`;
  return campusEvents.map((event) => {
    const key = `${dayPrefix}${event.id}`;
    const done = p1.completedEvents.includes(key);
    const needsEnergy = event.id === 'green-campus' || event.id === 'parcel-help';
    const lowEnergy = needsEnergy && snapshot.resources.energy < 10;
    const primary = event.options[0]!;
    return {
      id: event.id,
      title: `${event.title}（${event.place}）`,
      category:
        event.id === 'parcel-help' || event.id === 'library-help'
          ? '兼职'
          : event.id === 'course-question'
            ? '任务'
            : '活动',
      description: `${event.description} 预计：${primary.effect}`,
      status: done ? 'completed' : lowEnergy ? 'blocked' : 'available',
      ...(lowEnergy ? { reason: '体力不足（至少需要 10 点）' } : {}),
      ...(!done && !lowEnergy
        ? {
            action: {
              id: `event:${event.id}`,
              label: primary.label,
              confirm: `确认参与「${event.title}」？（${primary.effect}）`,
            },
          }
        : {}),
    };
  });
}

export interface P1CommandOutcome {
  ok: boolean;
  message: string;
  nextState: P1State;
  equippedSpec?: OutfitSpec;
}

export function applyP1Command(
  commandId: string,
  snapshot: Snapshot,
  p1: P1State,
  atTeachingBuilding: boolean,
): P1CommandOutcome {
  if (commandId.startsWith('rollcall:')) {
    const rcId = commandId.slice('rollcall:'.length);
    const target = p1.rollCalls.find((rc) => rc.id === rcId);
    if (!target || target.status !== 'pending') {
      return { ok: false, message: '该点名已结束或不存在。', nextState: p1 };
    }
    if (!atTeachingBuilding) {
      return { ok: false, message: '请先前往教学楼或活动中心完成点名签到。', nextState: p1 };
    }
    return {
      ok: true,
      message: `已完成「${target.courseName}」随机点名签到，校园经验 +10。`,
      nextState: {
        ...p1,
        bonusExpDelta: p1.bonusExpDelta + 10,
        rollCalls: p1.rollCalls.map((rc) =>
          rc.id === rcId ? { ...rc, status: 'attended' as const } : rc,
        ),
      },
    };
  }

  if (commandId === 'exchange:card') {
    const coins = effectiveCoins(snapshot, p1);
    if (coins < 25) {
      return { ok: false, message: '邮币不足，兑换补签卡需要 25 邮币。', nextState: p1 };
    }
    return {
      ok: true,
      message: '已兑换 1 张补签卡。',
      nextState: {
        ...p1,
        makeupCards: p1.makeupCards + 1,
        bonusCoinsDelta: p1.bonusCoinsDelta - 25,
      },
    };
  }

  if (commandId.startsWith('correct:')) {
    const sessionId = commandId.slice('correct:'.length);
    if (p1.makeupCards < 1) {
      return { ok: false, message: '补签卡不足。', nextState: p1 };
    }
    if (p1.correctedSessionIds.includes(sessionId)) {
      return { ok: false, message: '该课程已完成补签。', nextState: p1 };
    }
    return {
      ok: true,
      message: '补签成功，已消除本次缺勤记录（经验 +5）。',
      nextState: {
        ...p1,
        makeupCards: p1.makeupCards - 1,
        bonusExpDelta: p1.bonusExpDelta + 5,
        correctedSessionIds: [...p1.correctedSessionIds, sessionId],
      },
    };
  }

  if (commandId.startsWith('leave:')) {
    const sessionId = commandId.slice('leave:'.length);
    if (p1.leaveSlips < 1) {
      return { ok: false, message: '本学期请假条已用完。', nextState: p1 };
    }
    if (p1.excusedSessionIds.includes(sessionId)) {
      return { ok: false, message: '该节课程已办理请假。', nextState: p1 };
    }
    return {
      ok: true,
      message: '请假条已登记，该节课程将记为已请假。',
      nextState: {
        ...p1,
        leaveSlips: p1.leaveSlips - 1,
        excusedSessionIds: [...p1.excusedSessionIds, sessionId],
      },
    };
  }

  if (commandId.startsWith('event:')) {
    const eventId = commandId.slice('event:'.length);
    const event = campusEvents.find((item) => item.id === eventId);
    if (!event) return { ok: false, message: '未知校园事件。', nextState: p1 };
    const key = `d${snapshot.clock.day}:${eventId}`;
    if (p1.completedEvents.includes(key)) {
      return { ok: false, message: '今天已参与过该事件。', nextState: p1 };
    }
    const expGain =
      eventId === 'lost-card' || eventId === 'parcel-help'
        ? 15
        : eventId === 'cat-encounter'
          ? 5
          : 10;
    const coinGain = eventId === 'parcel-help' || eventId === 'library-help' ? 12 : 5;
    return {
      ok: true,
      message: `已完成「${event.title}」，校园经验 +${expGain}，邮币 +${coinGain}。`,
      nextState: {
        ...p1,
        completedEvents: [...p1.completedEvents, key],
        eventsParticipated: p1.eventsParticipated + 1,
        bonusExpDelta: p1.bonusExpDelta + expGain,
        bonusCoinsDelta: p1.bonusCoinsDelta + coinGain,
      },
    };
  }

  if (commandId.startsWith('buy:')) {
    const outfitId = commandId.slice('buy:'.length);
    const spec = OUTFIT_CATALOG.find((item) => item.id === outfitId);
    if (!spec) return { ok: false, message: '未找到该服装。', nextState: p1 };
    if (p1.ownedOutfits.includes(outfitId)) {
      return { ok: false, message: '已拥有该服装。', nextState: p1 };
    }
    if (!spec.isUnlocked(snapshot, p1)) {
      return { ok: false, message: `尚未解锁：${spec.condition}。`, nextState: p1 };
    }
    const coins = effectiveCoins(snapshot, p1);
    if (coins < spec.price) {
      return { ok: false, message: '邮币余额不足。', nextState: p1 };
    }
    return {
      ok: true,
      message: `已购买并装备「${spec.name}」！`,
      nextState: {
        ...p1,
        ownedOutfits: [...p1.ownedOutfits, outfitId],
        equippedOutfitId: outfitId,
        bonusCoinsDelta: p1.bonusCoinsDelta - spec.price,
      },
      equippedSpec: spec,
    };
  }

  if (commandId.startsWith('equip:')) {
    const outfitId = commandId.slice('equip:'.length);
    const spec = OUTFIT_CATALOG.find((item) => item.id === outfitId);
    if (!spec || !p1.ownedOutfits.includes(outfitId)) {
      return { ok: false, message: '尚未拥有该服装。', nextState: p1 };
    }
    return {
      ok: true,
      message: `已换上「${spec.name}」。`,
      nextState: {
        ...p1,
        equippedOutfitId: outfitId,
      },
      equippedSpec: spec,
    };
  }

  return { ok: false, message: '不支持的操作指令。', nextState: p1 };
}

export function gradeForKnowledge(knowledge: number): string {
  if (knowledge >= 95) return 'A+';
  if (knowledge >= 85) return 'A';
  if (knowledge >= 70) return 'B';
  if (knowledge >= 50) return 'C';
  return 'D';
}

export function buildSemesterEvaluation(snapshot: Snapshot, p1: P1State) {
  const result = snapshot.semester.result;
  const courseGrades: Record<string, string> = {};
  let avgKnowledge = 0;
  if (result && result.courses.length > 0) {
    for (const c of result.courses) {
      courseGrades[c.courseId] = gradeForKnowledge(c.knowledge);
      avgKnowledge += c.knowledge;
    }
    avgKnowledge /= result.courses.length;
  }
  const evaluation =
    avgKnowledge >= 90
      ? '卓越邮苑之星：学业与校园生活全面开花！'
      : avgKnowledge >= 75
        ? '优秀北邮学子：稳扎稳打，保持节奏！'
        : avgKnowledge >= 55
          ? '稳健成长中：多参与课程挑战与校园活动会更出色。'
          : '初入邮苑：下学期记得按时签到并体验更多活动！';

  const anyPetBestFriend = snapshot.pets.catAffinity >= 80 || snapshot.pets.dogAffinity >= 80;
  const achievements = [
    {
      id: 'ach-first-class',
      name: '邮苑第一课',
      condition: '完成至少 1 次课程签到',
      unlocked: snapshot.courses.records.some((r) => r.attendance === 'attended'),
    },
    {
      id: 'ach-event-helper',
      name: '热心志愿星',
      condition: '在公告板参与至少 2 次校园事件',
      unlocked: p1.eventsParticipated >= 2,
    },
    {
      id: 'ach-pet-friend',
      name: '校园撸猫达人',
      condition: '任意校园宠物好感度达到 80',
      unlocked: anyPetBestFriend,
    },
    {
      id: 'ach-fashion',
      name: '沙河穿搭达人',
      condition: '在服装商店收藏至少 2 套服装',
      unlocked: p1.ownedOutfits.length >= 2,
    },
    {
      id: 'ach-honor',
      name: '满绩学霸',
      condition: '单学期全部课程知识达到 100',
      unlocked: snapshot.achievements.badges.some((b) => b.badgeId === 'semester:all-complete'),
    },
  ];

  return { courseGrades, evaluation, achievements };
}
