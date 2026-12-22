export {
  attendanceInfo,
  eventBoard,
  growth,
  campusTimetable,
  P1_RULES,
  outfits,
} from './campus.js';
export { gameIdFor } from './model.js';
export type { ChallengeConfig as P1ChallengeConfig } from './model.js';
export type ChallengeConfig = import('./model.js').ChallengeConfig & { gameId: '2048' | 'runner' };
export { createGameplay, createP1Gameplay } from './gameplay.js';
export { createMemoryStore } from './store.js';
export type { StateReader, StoreFactory } from './store.js';
export { DEFAULT_RULES, taskCount } from './model.js';
export type {
  Snapshot,
  NewGameConfig,
  Timetable,
  InteractionContext,
  MiniGameResult,
  RewardResult,
  SemesterResult,
} from './model.js';
export { checkInStart, checkInEnd, defaultTimetable, validateTimetable } from './timetable.js';
export { validateSnapshot, prepareRecovery } from './snapshot.js';
export { PET_RULES, petInfo } from './pets.js';
export type { PetAction, PetContext, PetId, PetState } from './pets.js';
export { wordScore } from './campus.js';
