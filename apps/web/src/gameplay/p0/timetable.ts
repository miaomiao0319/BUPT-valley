import { TERM_RULES, isFeatured, termSelection } from './term.js';
import { createRandomState, deriveRandomSeed, shuffle } from '../random/RandomGenerator.js';
import {
  clone,
  fail,
  ok,
  type CourseId,
  type CourseSession,
  type DeepReadonly,
  type Result,
  type Rules,
  type SessionRecord,
  type Timetable,
} from './model.js';

export const isText = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= 120;
export const isInt = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
export const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
export const isCourseId = (v: unknown): v is CourseId =>
  typeof v === 'string' && Object.hasOwn(TERM_RULES.courses, v);

export function defaultTimetable(): Timetable {
  return {
    names: [
      { courseId: 'math', name: '高等数学' },
      { courseId: 'pe', name: '体育' },
    ],
    sessions: Array.from({ length: 7 }, (_, i) => [
      {
        sessionId: `d${i + 1}-math`,
        courseId: 'math' as const,
        day: i + 1,
        startMinute: 540,
        endMinute: 600,
        locationId: 'teaching',
        kind: 'regular' as const,
      },
      {
        sessionId: `d${i + 1}-pe`,
        courseId: 'pe' as const,
        day: i + 1,
        startMinute: 900,
        endMinute: 960,
        locationId: 'activity',
        kind: 'regular' as const,
      },
    ]).flat(),
  };
}

export function validRules(v: unknown): v is Rules {
  return (
    isObject(v) &&
    typeof v.gameMinutesPerRealSecond === 'number' &&
    Number.isFinite(v.gameMinutesPerRealSecond) &&
    v.gameMinutesPerRealSecond > 0 &&
    v.gameMinutesPerRealSecond <= 60 &&
    isInt(v.checkInWindowMinutes, 1, 120) &&
    isInt(v.runnerDurationSeconds, 1, 300) &&
    isInt(v.target2048, 16, 2048) &&
    (v.target2048 & (v.target2048 - 1)) === 0 &&
    isText(v.dormLocationId) &&
    isText(v.cafeteriaLocationId) &&
    isText(v.activityLocationId) &&
    new Set([v.dormLocationId, v.cafeteriaLocationId, v.activityLocationId]).size === 3
  );
}

export function validateTermTimetable(value: unknown) {
  return validateTimetable(value, true);
}
export function validateTimetable(value: unknown, modern = false): Result<Timetable> {
  if (!isObject(value) || !Array.isArray(value.names) || !Array.isArray(value.sessions)) {
    return fail('INVALID_TIMETABLE');
  }
  if (
    value.names.length < 1 ||
    value.names.length > (modern ? 8 : 4) ||
    (modern && value.names.length !== 8) ||
    value.sessions.length > (modern ? 21 : 14)
  ) {
    return fail('INVALID_TIMETABLE');
  }
  const names: Timetable['names'] = [];
  const sessions: CourseSession[] = [];
  for (const name of value.names) {
    if (
      !isObject(name) ||
      !isCourseId(name.courseId) ||
      (!modern && !isFeatured(name.courseId)) ||
      !isText(name.name) ||
      names.some((n) => n.courseId === name.courseId)
    )
      return fail('INVALID_COURSE');
    names.push({ courseId: name.courseId, name: name.name.trim() });
  }
  for (const s of value.sessions) {
    if (
      !isObject(s) ||
      !isText(s.sessionId) ||
      !isCourseId(s.courseId) ||
      !names.some((n) => n.courseId === s.courseId) ||
      !isInt(s.day, 1, 7) ||
      !isInt(s.startMinute, 480, 1319) ||
      !isInt(s.endMinute, s.startMinute + 1, 1320) ||
      !isText(s.locationId) ||
      s.kind !== 'regular' ||
      sessions.some((other) => other.sessionId === s.sessionId)
    )
      return fail('INVALID_SESSION');
    sessions.push({
      sessionId: s.sessionId,
      courseId: s.courseId,
      day: s.day,
      startMinute: s.startMinute,
      endMinute: s.endMinute,
      locationId: s.locationId,
      kind: 'regular',
    });
  }
  sessions.sort((a, b) => a.day - b.day || a.startMinute - b.startMinute);
  for (let day = 1; day <= 7; day++) {
    const list = sessions.filter((s) => s.day === day);
    if (modern && !list.some((s) => isFeatured(s.courseId))) return fail('MISSING_DAILY_CHALLENGE');
    if (list.length < (modern ? 2 : 1) || list.length > (modern ? 3 : 2))
      return fail('INVALID_DAILY_SESSION_COUNT');
    if (list.some((s, i) => i > 0 && list[i - 1]!.endMinute + (modern ? 60 : 0) > s.startMinute)) {
      return fail('TIMETABLE_OVERLAP');
    }
  }
  if (names.some((n) => !sessions.some((s) => s.courseId === n.courseId))) {
    return fail('EMPTY_COURSE');
  }
  if (modern) {
    for (const n of names)
      if (
        sessions.filter((s) => s.courseId === n.courseId).length <
        (n.courseId === 'computer' ? 3 : 2)
      )
        return fail('INSUFFICIENT_COURSES');
    if (
      sessions.some(
        (s) =>
          s.endMinute - s.startMinute !== 90 ||
          s.locationId !== (s.courseId === 'pe' ? 'activity' : 'teaching'),
      )
    )
      return fail('INVALID_SESSION');
  }
  return ok({ names, sessions });
}

/** Select once before play. Prioritize the minimum opportunities needed for 100 knowledge. */
export function planCourses(
  table: Timetable,
  seed: number,
  semesterNumber: number,
  modern = false,
) {
  let random = createRandomState(deriveRandomSeed(seed, `semester:${semesterNumber}:plan`));
  const chosen = modern ? termSelection(table, seed, semesterNumber) : new Set<string>();
  const warnings: string[] = [];
  if (!modern) {
    for (const name of table.names) {
      const sessions = table.sessions.filter((s) => s.courseId === name.courseId);
      const required = Math.max(0, Math.ceil((100 - sessions.length * 30) / 20));
      const draw = shuffle(random, sessions);
      random = draw.next;
      for (const s of draw.value.slice(0, required)) chosen.add(s.sessionId);
    }
    const desired = Math.round((table.sessions.length * 3) / 14);
    const draw = shuffle(
      random,
      table.sessions.filter((s) => !chosen.has(s.sessionId)),
    );
    for (const s of draw.value.slice(0, Math.max(0, desired - chosen.size)))
      chosen.add(s.sessionId);
    for (const name of table.names) {
      const sessions = table.sessions.filter((s) => s.courseId === name.courseId);
      const possible =
        sessions.length * 30 + sessions.filter((s) => chosen.has(s.sessionId)).length * 20;
      if (possible < 100) warnings.push(`${name.name}最多可达 ${possible} 知识，请调整课表。`);
    }
  }
  const records: SessionRecord[] = table.sessions.map((s) => ({
    sessionId: s.sessionId,
    attendance: 'pending',
    challengeStatus: chosen.has(s.sessionId) ? 'planned' : 'none',
    selected: chosen.has(s.sessionId),
    checkInKnowledge: 0,
    challenge: null,
    result: null,
    reward: null,
  }));
  return {
    timetable: clone(table),
    progress: table.names.map((n) => ({ courseId: n.courseId, knowledge: 0 })),
    records,
    warnings,
  };
}

export function checkInStart(session: DeepReadonly<CourseSession>) {
  return session.startMinute - 10;
}

export function checkInEnd(session: DeepReadonly<CourseSession>, rules: DeepReadonly<Rules>) {
  return Math.min(session.endMinute, session.startMinute + rules.checkInWindowMinutes);
}
