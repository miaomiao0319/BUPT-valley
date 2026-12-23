import { deepFreeze, type CourseId, type Timetable, type Snapshot } from './model.js';
import { createRandomState, deriveRandomSeed, nextInt } from '../random/RandomGenerator.js';

export const TERM_RULES = deepFreeze({
  rest: { 30: 15, 60: 30, 120: 60 },
  mealMinutes: 60,
  mealCost: 10,
  mealHunger: 35,
  studyMinutes: 90,
  studyEnergy: 15,
  hungerMinutes: 12,
  energyMinutes: 20,
  extraChallengePercent: 50,
  courses: {
    math: ['高等数学', 40],
    pe: ['大学体育', 40],
    english: ['大学英语', 40],
    computer: ['计算机基础', 30],
    physics: ['大学物理', 50],
    politics: ['思想政治理论', 50],
    chinese: ['大学语文', 50],
    art: ['艺术鉴赏', 50],
  } as const,
});
export const isFeatured = (id: CourseId) => ['math', 'pe', 'english', 'computer'].includes(id);
export function termTimetable(): Timetable {
  const week: (CourseId | null)[][] = [
    ['math', 'physics', 'english'],
    ['computer', null, 'politics'],
    ['chinese', 'pe', 'art'],
    ['math', null, 'physics'],
    ['english', 'politics', 'computer'],
    [null, 'pe', 'art'],
    ['chinese', 'computer', null],
  ];
  const names = (Object.keys(TERM_RULES.courses) as CourseId[]).map((courseId) => ({
    courseId,
    name: TERM_RULES.courses[courseId][0],
  }));
  const sessions: Timetable['sessions'] = [];
  week.forEach((row, i) =>
    row.forEach((courseId, j) => {
      if (!courseId) return;
      const startMinute = [540, 780, 960][j]!;
      sessions.push({
        courseId,
        day: i + 1,
        sessionId: 'd' + (i + 1) + '-' + courseId,
        startMinute,
        endMinute: startMinute + 90,
        locationId: courseId === 'pe' ? 'activity' : 'teaching',
        kind: 'regular',
      });
    }),
  );
  return { names, sessions };
}
export function termSelection(t: Timetable, seed: number, term: number) {
  const selected = new Set<string>();
  const pick = (key: string, n: number) =>
    nextInt(createRandomState(deriveRandomSeed(seed, 'term:' + term + ':' + key)), 0, n).value;
  const eligible = t.sessions.filter((s) => isFeatured(s.courseId));
  for (let day = 1; day <= 7; day++) {
    const pool = eligible.filter((s) => s.day === day);
    if (pool.length) selected.add(pool[pick('day:' + day, pool.length)]!.sessionId);
  }
  for (const id of ['math', 'pe', 'computer', 'english']) {
    const pool = eligible.filter((s) => s.courseId === id);
    if (pool.length && !pool.some((s) => selected.has(s.sessionId)))
      selected.add(pool[pick('course:' + id, pool.length)]!.sessionId);
  }
  for (const s of eligible)
    if (pick('extra:' + s.sessionId, 100) < TERM_RULES.extraChallengePercent)
      selected.add(s.sessionId);
  return selected;
}
export function pendingLesson(s: Snapshot) {
  return s.courses.records.find((r) => r.lesson === 'pending')?.sessionId ?? null;
}
export function actionStamp(s: Snapshot) {
  return JSON.stringify([s.semester.semesterId, s.clock.day, s.clock.minuteOfDay]);
}
