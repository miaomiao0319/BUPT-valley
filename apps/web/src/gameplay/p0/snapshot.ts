import { validCampus, windowFor } from './campus.js';
import { readPets } from './pets.js';
import { restoreRandomState, nextUint32 } from '../random/RandomGenerator.js';
import { validateResourceState } from '../resources/resourceSystem.js';
import { clone, fail, ok, type State, type Result, type Snapshot } from './model.js';
import {
  makeSemesterResult,
  rewardFor,
  validChallenge,
  validMiniGameResult,
} from './settlement.js';
import {
  isCourseId,
  isInt,
  isObject,
  isText,
  planCourses,
  validRules,
  validateTimetable,
} from './timetable.js';

function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (isObject(value)) {
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(value[k]))
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(value) ?? 'undefined';
}
const equal = (a: unknown, b: unknown) => canonical(a) === canonical(b);

/** Reject non-JSON types, cycles, prototype tricks and unbounded nesting before cloning. */
function jsonData(value: unknown, depth = 0): boolean {
  if (depth > 24) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) {
    return value.length <= 10000 && Array.from(value).every((v) => jsonData(v, depth + 1));
  }
  if (!isObject(value)) return false;
  return Reflect.ownKeys(value).every((key) => {
    if (typeof key !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(key))
      return false;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return (
      descriptor !== undefined && 'value' in descriptor && jsonData(descriptor.value, depth + 1)
    );
  });
}

function validSummary(v: unknown, p1: boolean): boolean {
  if (
    !isObject(v) ||
    !isText(v.semesterId) ||
    !isInt(v.semesterNumber, 1) ||
    !isInt(v.tasksCompleted, 0, 21) ||
    !isInt(v.visitedLocations, 0, 700) ||
    !isInt(v.activities, 0, 7) ||
    !isInt(v.jobs, 0, 7) ||
    !Array.isArray(v.courses) ||
    v.courses.length < 1 ||
    v.courses.length > (p1 ? 4 : 2) ||
    !Array.isArray(v.badges)
  )
    return false;
  const ids = new Set<string>();
  const badges: string[] = [];
  let complete = true;
  for (const c of v.courses) {
    if (
      !isObject(c) ||
      !isCourseId(c.courseId) ||
      ids.has(c.courseId) ||
      !isText(c.name) ||
      !isInt(c.knowledge, 0, 100) ||
      !isInt(c.total, p1 ? 0 : 1, 14) ||
      (!p1 && c.courseId !== 'math' && c.courseId !== 'pe') ||
      !isInt(c.attended, 0, c.total)
    )
      return false;
    ids.add(c.courseId);
    if (c.knowledge === 100) badges.push(`course:${c.courseId}`);
    else complete = false;
  }
  badges.push(complete ? 'semester:all-complete' : 'semester:repeat');
  return equal(v.badges, badges);
}

/**
 * Checks internal version, cross-references, chronology, rewards and the PRNG plan.
 * It is a consistency check for local saves, not anti-cheat authentication.
 */
export function validateSnapshot(input: unknown): Result<State> {
  try {
    if (
      !jsonData(input) ||
      !isObject(input) ||
      (input.modelVersion === 3 && !isObject(input.campus)) ||
      (input.modelVersion !== 1 && input.modelVersion !== 2 && input.modelVersion !== 3)
    )
      return fail('INVALID_SNAPSHOT');
    const {
      profile,
      clock,
      rules,
      resources,
      semester,
      courses,
      days,
      inventory,
      pets,
      achievements,
    } = input;
    if (
      !isObject(profile) ||
      !isText(profile.playerId) ||
      !isText(profile.nickname) ||
      !isText(profile.baseModelId) ||
      !isText(profile.equippedOutfitId) ||
      !isObject(clock) ||
      !isInt(clock.day, 1, 7) ||
      !isInt(clock.minuteOfDay, 0, 1439) ||
      typeof clock.fractionalMinute !== 'number' ||
      clock.fractionalMinute < 0 ||
      clock.fractionalMinute >= 1 ||
      !validRules(rules) ||
      !validateResourceState(resources).ok ||
      !isObject(semester) ||
      !isText(semester.semesterId) ||
      !isInt(semester.semesterNumber, 1, 500) ||
      !isInt(semester.randomStartState, 0, 0xffffffff) ||
      !Array.isArray(semester.usedChallengeIds) ||
      semester.usedChallengeIds.some((id) => !isText(id)) ||
      new Set(semester.usedChallengeIds).size !== semester.usedChallengeIds.length ||
      (semester.status !== 'active' && semester.status !== 'completed') ||
      !Array.isArray(semester.history) ||
      semester.history.length !== semester.semesterNumber - 1 ||
      !isObject(courses) ||
      !Array.isArray(courses.records) ||
      !Array.isArray(courses.progress) ||
      !Array.isArray(days) ||
      days.length !== clock.day ||
      !isObject(inventory) ||
      !Array.isArray(inventory.outfitIds) ||
      inventory.outfitIds.some((v) => !isText(v)) ||
      new Set(inventory.outfitIds).size !== inventory.outfitIds.length ||
      !inventory.outfitIds.includes(profile.equippedOutfitId) ||
      !isObject(pets) ||
      !isInt(pets.catAffinity, 0, 100) ||
      !isObject(achievements) ||
      !Array.isArray(achievements.badges)
    )
      return fail('INVALID_SNAPSHOT');
    if (
      semester.status === 'completed' &&
      (clock.day !== 7 || clock.minuteOfDay !== 0 || clock.fractionalMinute !== 0)
    ) {
      return fail('INVALID_SEMESTER_CLOCK');
    }
    const random = restoreRandomState(input.random);
    const table = validateTimetable(courses.timetable);
    if (!table.ok || !equal(table.data, courses.timetable)) return fail('INVALID_TIMETABLE');
    const plan = planCourses(table.data, random.seed, semester.semesterNumber);
    if (!equal(plan.warnings, courses.warnings) || courses.records.length !== plan.records.length) {
      return fail('INVALID_CHALLENGE_PLAN');
    }
    if (
      input.modelVersion !== 3 &&
      ('campus' in input ||
        table.data.names.some((n) => n.courseId !== 'math' && n.courseId !== 'pe'))
    )
      return fail('INVALID_SNAPSHOT');
    const randomCalls =
      input.modelVersion === 3 && isObject(input.campus) && input.campus.randomCalls === true;
    const knowledge = { math: 0, pe: 0, computer: 0, english: 0 };
    const challengeIds = new Set<string>();
    const att = Array<number>(7).fill(0);
    let active = 0;
    for (const [i, session] of table.data.sessions.entries()) {
      const r = courses.records[i];
      if (
        !isObject(r) ||
        r.sessionId !== session.sessionId ||
        r.selected !== plan.records[i]!.selected ||
        !isInt(r.checkInKnowledge, 0, 30)
      )
        return fail('INVALID_SESSION_RECORD');
      const window = windowFor(session, rules, random.seed, semester.semesterNumber, randomCalls);
      const expired =
        semester.status === 'completed' ||
        session.day < clock.day ||
        (session.day === clock.day && clock.minuteOfDay >= window.end);
      const future =
        session.day > clock.day ||
        (session.day === clock.day &&
          semester.status !== 'completed' &&
          clock.minuteOfDay < window.start);
      // Version-2 saves (and their migrated terms) may contain A's legacy excused record.
      // New P1 terms use campus.leave and campus.makeup instead.
      if (r.attendance === 'excused' && randomCalls) return fail('INVALID_ATTENDANCE');
      if (r.attendance === 'pending' || r.attendance === 'absent' || r.attendance === 'excused') {
        const expectedStatus =
          r.attendance === 'excused'
            ? r.selected
              ? 'skipped'
              : 'none'
            : r.selected
              ? expired
                ? 'missed'
                : 'planned'
              : 'none';
        if (
          (r.attendance === 'pending' && expired) ||
          (r.attendance === 'absent' && !expired) ||
          r.checkInKnowledge !== 0 ||
          r.challenge !== null ||
          r.result !== null ||
          r.reward !== null ||
          r.challengeStatus !== expectedStatus
        )
          return fail('INVALID_ATTENDANCE');
        continue;
      }
      if (r.attendance !== 'attended' || future) return fail('INVALID_ATTENDANCE');
      att[session.day - 1]! += 1;
      const id = session.courseId;
      const gain = Math.min(30, 100 - knowledge[id]);
      if (r.checkInKnowledge !== gain) return fail('INVALID_KNOWLEDGE');
      knowledge[id] += gain;
      if (
        r.challengeStatus === 'none' ||
        r.challengeStatus === 'skipped' ||
        r.challengeStatus === 'offered'
      ) {
        if (
          (r.challengeStatus === 'none') !== !r.selected ||
          r.challenge !== null ||
          r.result !== null ||
          r.reward !== null
        )
          return fail('INVALID_CHALLENGE');
        if (r.challengeStatus === 'offered') {
          if (expired) return fail('INVALID_CHALLENGE');
          active++;
        }
        continue;
      }
      if (
        !r.selected ||
        !validChallenge(r.challenge, session, rules) ||
        challengeIds.has(r.challenge.challengeId)
      ) {
        return fail('INVALID_CHALLENGE');
      }
      challengeIds.add(r.challenge.challengeId);
      if (r.challengeStatus === 'in-progress' || r.challengeStatus === 'interrupted') {
        if (r.result !== null || r.reward !== null) return fail('INVALID_CHALLENGE');
        if (r.challengeStatus === 'in-progress') {
          if (expired) return fail('INVALID_CHALLENGE');
          active++;
        }
        continue;
      }
      if (r.challengeStatus !== 'settled' || !validMiniGameResult(r.result, r.challenge)) {
        return fail('INVALID_CHALLENGE');
      }
      const reward = rewardFor(r.result);
      const extra = Math.min(reward.knowledge, 100 - knowledge[id]);
      knowledge[id] += extra;
      if (
        !equal(r.reward, {
          challengeId: r.challenge.challengeId,
          courseSessionId: session.sessionId,
          courseId: id,
          knowledgeGained: extra,
          campusExpGained: reward.campusExp,
          knowledgeAfter: knowledge[id],
        })
      )
        return fail('INVALID_REWARD');
    }
    // The seed ledger persists a start checkpoint for each current semester.
    let stream = { ...random, state: semester.randomStartState };
    if (semester.semesterNumber === 1 && stream.state !== random.seed)
      return fail('INVALID_RANDOM_SEQUENCE');
    const currentIds: string[] = [];
    for (const r of courses.records) {
      if (isObject(r) && isObject(r.challenge)) {
        const draw = nextUint32(stream);
        if (r.challenge.randomSeed !== draw.value) return fail('INVALID_RANDOM_SEQUENCE');
        currentIds.push(String(r.challenge.challengeId));
        stream = draw.next;
      }
    }
    const previousDraws = semester.usedChallengeIds.length - currentIds.length;
    const expectedStart = (random.seed + Math.imul(previousDraws, 0x6d2b79f5)) >>> 0;
    if (
      previousDraws < 0 ||
      semester.randomStartState !== expectedStart ||
      stream.state !== random.state ||
      !equal(
        semester.usedChallengeIds.slice(semester.usedChallengeIds.length - currentIds.length),
        currentIds,
      ) ||
      (semester.semesterNumber === 1 && semester.usedChallengeIds.length !== currentIds.length)
    ) {
      return fail('INVALID_RANDOM_SEQUENCE');
    }
    if (
      active > 1 ||
      !equal(
        courses.progress,
        table.data.names.map((n) => ({ courseId: n.courseId, knowledge: knowledge[n.courseId] })),
      )
    ) {
      return fail('INVALID_COURSE_STATE');
    }
    for (const [i, d] of days.entries()) {
      if (
        !isObject(d) ||
        d.day !== i + 1 ||
        d.attended !== att[i] ||
        !isInt(d.meals, 0, 1000) ||
        !isInt(d.rests, 0, 1000) ||
        !isInt(d.activities, 0, 1) ||
        !isInt(d.jobs, 0, 1) ||
        typeof d.lateReturn !== 'boolean' ||
        typeof d.slept !== 'boolean' ||
        !Array.isArray(d.visitedLocations) ||
        d.visitedLocations.length > 100 ||
        d.visitedLocations.some((id) => !isText(id)) ||
        new Set(d.visitedLocations).size !== d.visitedLocations.length
      )
        return fail('INVALID_DAY_RECORD');
    }
    const petState = readPets(pets, semester.status === 'completed', input.modelVersion === 1);
    if (!petState) return fail('INVALID_PET_STATE');
    const candidate = clone(input) as unknown as State;
    candidate.modelVersion = input.modelVersion === 3 ? 3 : 2;
    candidate.pets = petState;
    const history = candidate.semester.history;
    const seen = new Set([candidate.semester.semesterId]);
    for (const [i, entry] of history.entries()) {
      if (
        !validSummary(entry, candidate.modelVersion === 3) ||
        entry.semesterNumber !== i + 1 ||
        seen.has(entry.semesterId)
      ) {
        return fail('INVALID_SEMESTER_HISTORY');
      }
      seen.add(entry.semesterId);
    }
    if (candidate.semester.status === 'completed') {
      if (!equal(candidate.semester.result, makeSemesterResult(candidate)))
        return fail('INVALID_SEMESTER_RESULT');
    } else if (candidate.semester.result !== null) return fail('INVALID_SEMESTER_RESULT');
    const summaries = [
      ...history,
      ...(candidate.semester.result ? [candidate.semester.result] : []),
    ];
    if (
      !equal(
        candidate.achievements.badges,
        summaries.flatMap((s) =>
          s.badges.map((badgeId) => ({
            semesterId: s.semesterId,
            badgeId,
          })),
        ),
      )
    )
      return fail('INVALID_BADGES');
    if (candidate.modelVersion === 3 && !validCampus(candidate)) return fail('INVALID_CAMPUS');
    return ok(candidate);
  } catch {
    return fail('INVALID_SNAPSHOT');
  }
}

/** Called only once App has exclusive ownership of the save and prepared the world. */
export function prepareRecovery(input: unknown): Result<Snapshot> {
  const checked = validateSnapshot(input);
  if (!checked.ok) return checked;
  for (const r of checked.data.courses.records) {
    if (r.challengeStatus === 'in-progress') r.challengeStatus = 'interrupted';
    // Sign-in is retained, but a pending offer also must not reopen following a crash.
    if (r.challengeStatus === 'offered') r.challengeStatus = 'skipped';
  }
  return ok(checked.data);
}
