import { P1_RULES } from './campus.js';
import {
  gameIdFor,
  taskCount,
  type ChallengeConfig,
  type DeepReadonly,
  type MiniGameResult,
  type SemesterResult,
  type State,
} from './model.js';
import { isInt, isObject } from './timetable.js';

export function validMiniGameResult(
  value: unknown,
  challenge: DeepReadonly<ChallengeConfig>,
): value is MiniGameResult {
  if (
    !isObject(value) ||
    value.challengeId !== challenge.challengeId ||
    value.courseId !== challenge.courseId ||
    value.courseSessionId !== challenge.courseSessionId ||
    value.gameId !== challenge.gameId ||
    !isInt(value.score) ||
    !isInt(value.elapsedMs)
  )
    return false;
  if (value.outcome !== 'success' && value.outcome !== 'failure') return false;
  if (challenge.gameId === 'word-whack' || challenge.gameId === 'snake') {
    const word = challenge.gameId === 'word-whack';
    const limit = P1_RULES.wordSeconds * 1000;
    const slots = Math.min(P1_RULES.wordSeconds, 1 + Math.floor(value.elapsedMs / 1000));
    if (
      word
        ? value.elapsedMs > limit || value.score > slots
        : value.score > Math.min(P1_RULES.snakeTarget, Math.floor(value.elapsedMs / 150))
    )
      return false;
    if (value.status === 'aborted' || value.status === 'error') return value.outcome === 'failure';
    if (
      word
        ? value.status !== 'timeout' || value.elapsedMs !== limit
        : value.status !== 'completed' || value.elapsedMs < 150
    )
      return false;
    return (
      (value.outcome === 'success') ===
      value.score >= (word ? P1_RULES.wordTarget : P1_RULES.snakeTarget)
    );
  }
  if (challenge.gameId === 'runner') {
    const duration = (challenge.durationSeconds ?? 0) * 1000;
    if (value.elapsedMs > duration) return false;
    if (value.outcome === 'success')
      return value.status === 'timeout' && value.elapsedMs === duration;
  } else if (value.outcome === 'success') {
    return value.status === 'completed' && value.score >= challenge.target2048;
  }
  return value.status === 'completed' || value.status === 'aborted' || value.status === 'error';
}

export function rewardFor(result: DeepReadonly<MiniGameResult>) {
  return result.outcome === 'success'
    ? { knowledge: 20, campusExp: 8 }
    : {
        knowledge: 0,
        campusExp: result.status === 'completed' || result.status === 'timeout' ? 2 : 0,
      };
}

export function gameDuration(id: ChallengeConfig['gameId'], runner: number) {
  return id === 'runner' ? runner : id === 'word-whack' ? P1_RULES.wordSeconds : null;
}
export function validChallenge(
  v: unknown,
  session: DeepReadonly<State['courses']['timetable']['sessions'][number]>,
  rules: DeepReadonly<State['rules']>,
): v is ChallengeConfig {
  return (
    isObject(v) &&
    typeof v.challengeId === 'string' &&
    v.challengeId.length > 0 &&
    v.challengeId.length <= 120 &&
    v.courseId === session.courseId &&
    v.courseSessionId === session.sessionId &&
    v.gameId === gameIdFor(session.courseId) &&
    v.kind === 'regular' &&
    v.difficulty === 1 &&
    v.scoreRulesVersion === 1 &&
    isInt(v.randomSeed, 0, 0xffffffff) &&
    v.target2048 === rules.target2048 &&
    v.durationSeconds === gameDuration(gameIdFor(session.courseId), rules.runnerDurationSeconds)
  );
}

export function makeSemesterResult(state: SnapshotLike): SemesterResult {
  const courses = state.courses.progress.map((p) => {
    const sessions = state.courses.timetable.sessions.filter(
      (s) => s.courseId === p.courseId && s.sessionId !== state.campus?.leave,
    );
    return {
      courseId: p.courseId,
      name: state.courses.timetable.names.find((n) => n.courseId === p.courseId)!.name,
      knowledge: p.knowledge,
      attended: sessions.filter((s) => {
        const attendance = state.courses.records.find(
          (r) => r.sessionId === s.sessionId,
        )?.attendance;
        return (
          state.campus?.makeup === s.sessionId ||
          attendance === 'attended' ||
          // A's version-2 prototype recorded excused lessons as attended in its summary.
          // Preserve that result for migrated terms; new P1 leave uses campus.leave.
          (state.campus?.randomCalls !== true && attendance === 'excused')
        );
      }).length,
      total: sessions.length,
    };
  });
  const badges = courses.filter((c) => c.knowledge === 100).map((c) => `course:${c.courseId}`);
  badges.push(
    courses.every((c) => c.knowledge === 100) ? 'semester:all-complete' : 'semester:repeat',
  );
  return {
    semesterId: state.semester.semesterId,
    semesterNumber: state.semester.semesterNumber,
    courses,
    badges,
    tasksCompleted: state.days.reduce((sum, day) => sum + taskCount(day), 0),
    visitedLocations: new Set(state.days.flatMap((d) => d.visitedLocations)).size,
    activities: state.days.reduce((sum, day) => sum + day.activities, 0),
    jobs: state.days.reduce((sum, day) => sum + day.jobs, 0),
  };
}
type SnapshotLike = DeepReadonly<State>;

export function sameResult(a: DeepReadonly<MiniGameResult>, b: DeepReadonly<MiniGameResult>) {
  return (
    a.challengeId === b.challengeId &&
    a.courseId === b.courseId &&
    a.courseSessionId === b.courseSessionId &&
    a.gameId === b.gameId &&
    a.score === b.score &&
    a.elapsedMs === b.elapsedMs &&
    a.outcome === b.outcome &&
    a.status === b.status
  );
}
