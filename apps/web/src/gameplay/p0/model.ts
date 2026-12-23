/** Internal P0 model. The shared TypeBox contract remains A/B/C/D's integration task. */
import type { PetId, PetState } from './pets.js';
import type { ResourceState } from '../resources/resourceSystem.js';
import type { RandomGeneratorState } from '../random/RandomGenerator.js';

export type DeepReadonly<T> = T extends object
  ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
  : T;

export type GameId = '2048' | 'runner' | 'snake' | 'word-whack';
export type FeaturedId = 'math' | 'pe' | 'computer' | 'english';
export type CourseId = FeaturedId | 'physics' | 'politics' | 'chinese' | 'art';
export type CourseSession = {
  sessionId: string;
  courseId: CourseId;
  day: number;
  startMinute: number;
  endMinute: number;
  locationId: string;
  kind: 'regular';
};
export type CourseName = { courseId: CourseId; name: string };
export type Timetable = { names: CourseName[]; sessions: CourseSession[] };
export type Rules = {
  gameMinutesPerRealSecond: number;
  checkInWindowMinutes: number;
  runnerDurationSeconds: number;
  target2048: number;
  dormLocationId: string;
  cafeteriaLocationId: string;
  activityLocationId: string;
};
export const DEFAULT_RULES: Readonly<Rules> = Object.freeze({
  gameMinutesPerRealSecond: 1,
  checkInWindowMinutes: 60,
  runnerDurationSeconds: 45,
  target2048: 2048,
  dormLocationId: 'north-dorm-a',
  cafeteriaLocationId: 'flavor',
  activityLocationId: 'activity',
});

export type ChallengeConfig = {
  challengeId: string;
  courseId: CourseId;
  courseSessionId: string;
  gameId: GameId;
  kind: 'regular';
  difficulty: 1;
  randomSeed: number;
  durationSeconds: number | null;
  target2048: number;
  scoreRulesVersion: 1;
};
export type MiniGameResult = {
  challengeId: string;
  courseId: CourseId;
  courseSessionId: string;
  gameId: GameId;
  outcome: 'success' | 'failure';
  status: 'completed' | 'timeout' | 'aborted' | 'error';
  elapsedMs: number;
  score: number;
};
export type RewardResult = {
  challengeId: string;
  courseSessionId: string;
  courseId: CourseId;
  knowledgeGained: number;
  campusExpGained: number;
  knowledgeAfter: number;
};
export type ChallengeStatus =
  'none' | 'planned' | 'offered' | 'in-progress' | 'skipped' | 'settled' | 'interrupted' | 'missed';
export type SessionRecord = {
  sessionId: string;
  attendance: 'pending' | 'attended' | 'absent' | 'excused';
  challengeStatus: ChallengeStatus;
  selected: boolean;
  lesson?: 'pending' | 'study' | 'leave';
  studyKnowledge?: number;
  checkInKnowledge: number;
  challenge: ChallengeConfig | null;
  result: MiniGameResult | null;
  reward: RewardResult | null;
};
export type CourseProgress = { courseId: CourseId; knowledge: number };
export type DayRecord = {
  day: number;
  attended: number;
  meals: number;
  rests: number;
  activities: number;
  jobs: number;
  lateReturn: boolean;
  slept: boolean;
  visitedLocations: string[];
};
export type SemesterResult = {
  semesterId: string;
  semesterNumber: number;
  courses: {
    courseId: CourseId;
    name: string;
    knowledge: number;
    attended: number;
    total: number;
  }[];
  badges: string[];
  tasksCompleted: number;
  visitedLocations: number;
  activities: number;
  jobs: number;
};
export type State = {
  modelVersion: 2 | 3 | 4;
  legacyTerm?: boolean;
  campus?: import('./campus.js').Campus;
  profile: {
    playerId: string;
    nickname: string;
    baseModelId: string;
    equippedOutfitId: string;
  };
  clock: { day: number; minuteOfDay: number; fractionalMinute: number };
  resources: ResourceState;
  rules: Rules;
  semester: {
    semesterId: string;
    semesterNumber: number;
    status: 'active' | 'completed';
    result: SemesterResult | null;
    history: SemesterResult[];
    randomStartState: number;
    usedChallengeIds: string[];
  };
  courses: {
    timetable: Timetable;
    progress: CourseProgress[];
    records: SessionRecord[];
    warnings: string[];
  };
  days: DayRecord[];
  inventory: { outfitIds: string[] };
  pets: PetState;
  achievements: { badges: { semesterId: string; badgeId: string }[] };
  random: RandomGeneratorState;
};
export type Snapshot = DeepReadonly<State>;

export type Result<T> = { ok: true; data: T } | { ok: false; error: { code: string } };
export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = (code: string): Result<never> => ({ ok: false, error: { code } });

/** Only App supplies trusted current world context, not a UI-provided location. */
export type InteractionContext = { locationId: string };
export type GameplayEvent =
  | { type: 'campus.activated' | 'campus.expired'; id: string; day: number }
  | { type: 'pet.followChanged'; petId: PetId; following: boolean }
  | { type: 'game.dayEnded' | 'game.dayStarted'; semesterId: string; day: number }
  | { type: 'course.offered'; courseSessionId: string }
  | { type: 'course.started'; challenge: ChallengeConfig }
  | { type: 'course.completed'; reward: RewardResult }
  | { type: 'dorm.lateReturn'; day: number }
  | { type: 'semester.completed'; result: SemesterResult };
export type NewGameConfig = {
  nickname?: string;
  baseModelId?: string;
  rules?: Partial<Rules>;
  timetable?: Timetable;
  seed?: number;
};
export const gameIdFor = (id: CourseId): GameId => {
  if (id !== 'math' && id !== 'pe' && id !== 'computer' && id !== 'english')
    throw new RangeError('No game for ordinary course');
  return ({ math: '2048', pe: 'runner', computer: 'snake', english: 'word-whack' } as const)[id];
};

export function deepFreeze<T>(value: T): DeepReadonly<T> {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value as DeepReadonly<T>;
}
export function clone<T>(value: T): T {
  return structuredClone(value);
}
export function dayRecord(day: number): DayRecord {
  return {
    day,
    attended: 0,
    meals: 0,
    rests: 0,
    activities: 0,
    jobs: 0,
    lateReturn: false,
    slept: false,
    visitedLocations: [],
  };
}
export const taskCount = (day: DeepReadonly<DayRecord>) =>
  Number(day.attended > 0) + Number(day.meals > 0) + Number(day.rests > 0);
