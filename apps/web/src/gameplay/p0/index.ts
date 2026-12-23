export {
  attendanceInfo,
  eventBoard,
  eventMarkers,
  growth,
  campusTimetable,
  P1_RULES,
  outfits,
} from './campus.js';
export { gameIdFor } from './model.js';
export type { ChallengeConfig as P1ChallengeConfig } from './model.js';
export type ChallengeConfig = import('./model.js').ChallengeConfig & { gameId: '2048' | 'runner' };
export type Timetable = Omit<import('./model.js').Timetable, 'sessions'> & {
  sessions: (import('./model.js').CourseSession & { courseId: import('./model.js').FeaturedId })[];
};
export { termTimetable, TERM_RULES, pendingLesson, isFeatured, actionStamp } from './term.js';
export { BASE_MODEL_IDS, createV1Gameplay, createGameplay, createP1Gameplay } from './gameplay.js';
export { createMemoryStore } from './store.js';
export type { StateReader, StoreFactory } from './store.js';
export { DEFAULT_RULES, taskCount } from './model.js';
export type {
  Snapshot,
  NewGameConfig,
  Timetable as V1Timetable,
  CourseId,
  InteractionContext,
  MiniGameResult,
  RewardResult,
  SemesterResult,
} from './model.js';
export {
  validateTermTimetable,
  checkInStart,
  checkInEnd,
  defaultTimetable,
  validateTimetable,
} from './timetable.js';
export { validateSnapshot, prepareRecovery } from './snapshot.js';
export { PET_RULES, petInfo } from './pets.js';
export type { PetAction, PetContext, PetId, PetState } from './pets.js';
export { wordScore } from './campus.js';
