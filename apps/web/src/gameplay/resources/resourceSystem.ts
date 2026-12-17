/**
 * Pure resource rules for B-P0-04.
 * This module does not own GameState or perform location/time checks.
 */

export const RESOURCE_LIMITS = Object.freeze({
  energy: Object.freeze({ min: 0, max: 100 }),
  hunger: Object.freeze({ min: 0, max: 100 }),
  coins: Object.freeze({ min: 0, max: Number.MAX_SAFE_INTEGER }),
  campusExp: Object.freeze({ min: 0, max: Number.MAX_SAFE_INTEGER }),
});

export interface ResourceState {
  readonly energy: number;
  readonly hunger: number;
  readonly coins: number;
  readonly campusExp: number;
}

export interface ResourceDelta {
  readonly energy?: number;
  readonly hunger?: number;
  readonly coins?: number;
  readonly campusExp?: number;
}

export type ResourceKey = keyof ResourceState;

export type ResourceErrorCode =
  | 'INVALID_RESOURCE_STATE'
  | 'INVALID_RESOURCE_DELTA'
  | 'UNKNOWN_RESOURCE_ACTION'
  | 'INSUFFICIENT_ENERGY'
  | 'INSUFFICIENT_COINS'
  | 'INSUFFICIENT_CAMPUS_EXP';

export type ResourceResult<T> =
  | { readonly ok: true; readonly data: T }
  | {
      readonly ok: false;
      readonly error: { readonly code: ResourceErrorCode; readonly message: string };
    };

export interface ResourceTransaction {
  readonly before: ResourceState;
  readonly after: ResourceState;
  readonly requestedDelta: Required<ResourceDelta>;
  readonly actualDelta: Required<ResourceDelta>;
  readonly clampedResources: readonly ResourceKey[];
}

export const INITIAL_RESOURCES: ResourceState = Object.freeze({
  energy: 80,
  hunger: 70,
  coins: 50,
  campusExp: 0,
});

/** Initial reference costs from the V1.1 resource table and confirmed B rules. */
export const RESOURCE_ACTION_DELTAS = Object.freeze({
  courseAttendance: Object.freeze({ energy: -15, hunger: -5, coins: 0, campusExp: 0 }),
  cafeteriaMeal: Object.freeze({ energy: 0, hunger: 35, coins: -10, campusExp: 0 }),
  campusActivity: Object.freeze({ energy: -10, hunger: -5, coins: 0, campusExp: 0 }),
  campusPartTime: Object.freeze({ energy: -18, hunger: -8, coins: 20, campusExp: 0 }),
  dormRest: Object.freeze({ energy: 30, hunger: -5, coins: 0, campusExp: 0 }),
});

export type ResourceActionId = keyof typeof RESOURCE_ACTION_DELTAS | 'sleep';

const RESOURCE_KEYS: readonly ResourceKey[] = ['energy', 'hunger', 'coins', 'campusExp'];

const ERROR_MESSAGES: Record<ResourceErrorCode, string> = {
  INVALID_RESOURCE_STATE: '资源状态不合法。',
  INVALID_RESOURCE_DELTA: '资源变化量不合法。',
  UNKNOWN_RESOURCE_ACTION: '未知的资源行为。',
  INSUFFICIENT_ENERGY: '体力不足，无法进行该活动。',
  INSUFFICIENT_COINS: '邮币不足，无法完成购买。',
  INSUFFICIENT_CAMPUS_EXP: '校园经验不足，无法完成兑换。',
};

function success<T>(data: T): ResourceResult<T> {
  return { ok: true, data };
}

function failure<T = never>(code: ResourceErrorCode): ResourceResult<T> {
  return { ok: false, error: { code, message: ERROR_MESSAGES[code] } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

function freezeResourceState(state: ResourceState): ResourceState {
  return Object.freeze({
    energy: state.energy,
    hunger: state.hunger,
    coins: state.coins,
    campusExp: state.campusExp,
  });
}

export function createInitialResources(): ResourceState {
  return freezeResourceState(INITIAL_RESOURCES);
}

export function validateResourceState(input: unknown): ResourceResult<ResourceState> {
  if (!isRecord(input)) {
    return failure('INVALID_RESOURCE_STATE');
  }

  const { energy, hunger, coins, campusExp } = input;
  if (
    !isSafeInteger(energy) ||
    energy < RESOURCE_LIMITS.energy.min ||
    energy > RESOURCE_LIMITS.energy.max ||
    !isSafeInteger(hunger) ||
    hunger < RESOURCE_LIMITS.hunger.min ||
    hunger > RESOURCE_LIMITS.hunger.max ||
    !isSafeInteger(coins) ||
    coins < RESOURCE_LIMITS.coins.min ||
    !isSafeInteger(campusExp) ||
    campusExp < RESOURCE_LIMITS.campusExp.min
  ) {
    return failure('INVALID_RESOURCE_STATE');
  }

  return success(freezeResourceState({ energy, hunger, coins, campusExp }));
}

function normalizeDelta(input: unknown): ResourceResult<Required<ResourceDelta>> {
  if (!isRecord(input)) {
    return failure('INVALID_RESOURCE_DELTA');
  }

  for (const key of Object.keys(input)) {
    if (!RESOURCE_KEYS.includes(key as ResourceKey)) {
      return failure('INVALID_RESOURCE_DELTA');
    }
    if (!isSafeInteger(input[key])) {
      return failure('INVALID_RESOURCE_DELTA');
    }
  }

  return success(
    Object.freeze({
      energy: (input.energy as number | undefined) ?? 0,
      hunger: (input.hunger as number | undefined) ?? 0,
      coins: (input.coins as number | undefined) ?? 0,
      campusExp: (input.campusExp as number | undefined) ?? 0,
    }),
  );
}

/**
 * Applies one atomic resource change.
 * Energy, coins and campusExp spending is rejected when insufficient.
 * Hunger consumption is clamped at zero; hunger depletion has no additional
 * activity penalty until that product rule is confirmed separately.
 */
export function applyResourceDelta(
  current: unknown,
  delta: unknown,
): ResourceResult<ResourceTransaction> {
  const validState = validateResourceState(current);
  if (!validState.ok) {
    return validState;
  }

  const validDelta = normalizeDelta(delta);
  if (!validDelta.ok) {
    return validDelta;
  }

  const before = validState.data;
  const requested = validDelta.data;

  if (requested.energy < 0 && before.energy < -requested.energy) {
    return failure('INSUFFICIENT_ENERGY');
  }
  if (requested.coins < 0 && before.coins < -requested.coins) {
    return failure('INSUFFICIENT_COINS');
  }
  if (requested.campusExp < 0 && before.campusExp < -requested.campusExp) {
    return failure('INSUFFICIENT_CAMPUS_EXP');
  }

  const energyDelta =
    requested.energy > 0
      ? Math.min(requested.energy, RESOURCE_LIMITS.energy.max - before.energy)
      : requested.energy;
  const hungerDelta =
    requested.hunger > 0
      ? Math.min(requested.hunger, RESOURCE_LIMITS.hunger.max - before.hunger)
      : requested.hunger < 0
        ? -Math.min(-requested.hunger, before.hunger)
        : 0;
  const actualDelta = Object.freeze({
    energy: energyDelta,
    hunger: hungerDelta,
    coins: requested.coins,
    campusExp: requested.campusExp,
  });

  const afterValues = {
    energy: before.energy + actualDelta.energy,
    hunger: before.hunger + actualDelta.hunger,
    coins: before.coins + actualDelta.coins,
    campusExp: before.campusExp + actualDelta.campusExp,
  };

  if (!Object.values(afterValues).every(Number.isSafeInteger)) {
    return failure('INVALID_RESOURCE_DELTA');
  }

  const after = freezeResourceState(afterValues);
  const clampedResources = RESOURCE_KEYS.filter((key) => actualDelta[key] !== requested[key]);

  return success(
    Object.freeze({
      before,
      after,
      requestedDelta: requested,
      actualDelta,
      clampedResources: Object.freeze(clampedResources),
    }),
  );
}

/**
 * Restores energy to its maximum when the player sleeps.
 * Location, game-day transition and late-return events are checked by other B commands.
 */
export function restoreEnergyForSleep(current: unknown): ResourceResult<ResourceTransaction> {
  const validState = validateResourceState(current);
  if (!validState.ok) {
    return validState;
  }

  const energyGain = RESOURCE_LIMITS.energy.max - validState.data.energy;
  return applyResourceDelta(validState.data, { energy: energyGain });
}

/**
 * Applies a named V1.1 resource action.
 * At zero energy, only sleep is permitted; basic world movement is outside this module.
 */
export function applyResourceAction(
  current: unknown,
  actionId: string,
): ResourceResult<ResourceTransaction> {
  const validState = validateResourceState(current);
  if (!validState.ok) {
    return validState;
  }

  if (actionId === 'sleep') {
    return restoreEnergyForSleep(validState.data);
  }

  if (!Object.hasOwn(RESOURCE_ACTION_DELTAS, actionId)) {
    return failure('UNKNOWN_RESOURCE_ACTION');
  }

  if (validState.data.energy === 0) {
    return failure('INSUFFICIENT_ENERGY');
  }

  const delta = RESOURCE_ACTION_DELTAS[actionId as keyof typeof RESOURCE_ACTION_DELTAS];
  return applyResourceDelta(validState.data, delta);
}
