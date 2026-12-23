/**
 * Pure clock rules for B-P0-03.
 *
 * Application decides when time is allowed to advance. This module does not
 * inspect browser visibility, online state, pause menus, or GameMode.
 */

export const CLOCK_RULES = Object.freeze({
  daysPerSemester: 7,
  minutesPerDay: 24 * 60,
  wakeMinute: 8 * 60,
  lateStartMinute: 22 * 60,
});

export interface ClockSnapshot {
  readonly day: number;
  readonly minuteOfDay: number;
}

export interface ClockConfig {
  /** Game minutes advanced by one real second. Product value remains configurable. */
  readonly gameMinutesPerRealSecond: number;
}

export interface ClockTransition {
  readonly dayEnded: number;
  readonly dayStarted: number | null;
  readonly reason: 'midnight' | 'sleep';
}

export interface ClockAdvanceValue {
  readonly clock: ClockSnapshot;
  /** Runtime carry in [0, 1); retain between calls to avoid per-frame rounding loss. */
  readonly fractionalMinute: number;
  readonly transitions: readonly ClockTransition[];
  /** True only when this operation reaches the end of day 7. */
  readonly semesterEnded: boolean;
}

export interface SleepValue {
  readonly clock: ClockSnapshot;
  readonly transitions: readonly ClockTransition[];
  readonly semesterEnded: boolean;
}

export type ClockErrorCode =
  'INVALID_CLOCK' | 'INVALID_DELTA' | 'INVALID_CLOCK_CONFIG' | 'INVALID_FRACTIONAL_MINUTE';

export type ClockResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: { readonly code: ClockErrorCode } };

const success = <T>(data: T): ClockResult<T> => ({ ok: true, data });
const failure = (code: ClockErrorCode): ClockResult<never> => ({
  ok: false,
  error: { code },
});

function isValidClock(clock: ClockSnapshot): boolean {
  return (
    clock !== null &&
    typeof clock === 'object' &&
    Number.isInteger(clock.day) &&
    clock.day >= 1 &&
    clock.day <= CLOCK_RULES.daysPerSemester &&
    Number.isInteger(clock.minuteOfDay) &&
    clock.minuteOfDay >= 0 &&
    clock.minuteOfDay < CLOCK_RULES.minutesPerDay
  );
}

function isValidConfig(config: ClockConfig): boolean {
  return (
    config !== null &&
    typeof config === 'object' &&
    Number.isFinite(config.gameMinutesPerRealSecond) &&
    config.gameMinutesPerRealSecond > 0
  );
}

function isValidFraction(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value < 1;
}

function immutableTransitions(transitions: ClockTransition[]): readonly ClockTransition[] {
  return Object.freeze(transitions.map((transition) => Object.freeze({ ...transition })));
}

/** Create the first playable clock state: semester day 1 at 08:00. */
export function createInitialClock(): ClockSnapshot {
  return Object.freeze({ day: 1, minuteOfDay: CLOCK_RULES.wakeMinute });
}

/**
 * Advance virtual time by a real-time delta.
 *
 * `fractionalMinute` is a runtime accumulator owned by the B clock adapter; it
 * is deliberately not part of the v1.0 public GameClock contract. The adapter
 * must retain it between calls. A future shared snapshot contract may persist
 * this sub-minute remainder if exact sub-minute resume is required.
 */
export function advanceClock(
  clock: ClockSnapshot,
  realDeltaMs: number,
  config: ClockConfig,
  fractionalMinute = 0,
  semesterCompleted = false,
): ClockResult<ClockAdvanceValue> {
  if (!isValidClock(clock)) return failure('INVALID_CLOCK');
  if (!Number.isFinite(realDeltaMs) || realDeltaMs < 0) return failure('INVALID_DELTA');
  if (!isValidConfig(config)) return failure('INVALID_CLOCK_CONFIG');
  if (!isValidFraction(fractionalMinute)) return failure('INVALID_FRACTIONAL_MINUTE');

  if (semesterCompleted || realDeltaMs === 0) {
    return success({
      clock: Object.freeze({ ...clock }),
      fractionalMinute: semesterCompleted ? 0 : fractionalMinute,
      transitions: Object.freeze([]),
      semesterEnded: false,
    });
  }

  const accumulatedMinutes =
    (realDeltaMs / 1000) * config.gameMinutesPerRealSecond + fractionalMinute;
  if (!Number.isFinite(accumulatedMinutes)) return failure('INVALID_DELTA');

  // Repeated fractional ticks (e.g. ten 0.1-minute frames) can miss a
  // minute boundary by a few floating point units.
  const nearest = Math.round(accumulatedMinutes);
  const minutes =
    nearest > 0 && Math.abs(nearest - accumulatedMinutes) < 1e-12 ? nearest : accumulatedMinutes;
  let wholeMinutes = Math.floor(minutes);
  let remainder = minutes - wholeMinutes;
  let day = clock.day;
  let minuteOfDay = clock.minuteOfDay;
  let semesterEnded = false;
  const transitions: ClockTransition[] = [];

  while (wholeMinutes > 0 && !semesterEnded) {
    const minutesUntilMidnight = CLOCK_RULES.minutesPerDay - minuteOfDay;
    if (wholeMinutes < minutesUntilMidnight) {
      minuteOfDay += wholeMinutes;

      break;
    }

    wholeMinutes -= minutesUntilMidnight;
    transitions.push({
      dayEnded: day,
      dayStarted: day < CLOCK_RULES.daysPerSemester ? day + 1 : null,
      reason: 'midnight',
    });

    if (day === CLOCK_RULES.daysPerSemester) {
      // The seventh day's midnight ends the semester; there is no day 8.
      minuteOfDay = 0;
      remainder = 0;
      semesterEnded = true;
      break;
    }

    day += 1;
    minuteOfDay = 0;
  }

  return success({
    clock: Object.freeze({ day, minuteOfDay }),
    fractionalMinute: remainder,
    transitions: immutableTransitions(transitions),
    semesterEnded,
  });
}

/**
 * End the current day by sleeping and wake at 08:00.
 *
 * Before midnight, sleep advances to the next day. After midnight, the day has
 * already advanced, so sleep only moves the clock forward to 08:00.
 * Sleeping on day 7 before midnight completes the semester without creating
 * an eighth day.
 */
export function sleepUntilMorning(
  clock: ClockSnapshot,
  semesterCompleted = false,
): ClockResult<SleepValue> {
  if (!isValidClock(clock)) return failure('INVALID_CLOCK');

  if (semesterCompleted) {
    return success({
      clock: Object.freeze({ ...clock }),
      transitions: Object.freeze([]),
      semesterEnded: false,
    });
  }

  if (clock.minuteOfDay < CLOCK_RULES.wakeMinute) {
    return success({
      clock: Object.freeze({ day: clock.day, minuteOfDay: CLOCK_RULES.wakeMinute }),
      transitions: Object.freeze([]),
      semesterEnded: false,
    });
  }

  if (clock.day === CLOCK_RULES.daysPerSemester) {
    const transition = {
      dayEnded: clock.day,
      dayStarted: null,
      reason: 'sleep' as const,
    };
    return success({
      clock: Object.freeze({ day: clock.day, minuteOfDay: 0 }),
      transitions: immutableTransitions([transition]),
      semesterEnded: true,
    });
  }

  const transition = {
    dayEnded: clock.day,
    dayStarted: clock.day + 1,
    reason: 'sleep' as const,
  };
  return success({
    clock: Object.freeze({ day: clock.day + 1, minuteOfDay: CLOCK_RULES.wakeMinute }),
    transitions: immutableTransitions([transition]),
    semesterEnded: false,
  });
}

/** Late return is eligible from 22:00 through 07:59; entering the dorm triggers the event. */
export function isLateReturnWindow(clock: ClockSnapshot): boolean {
  if (!isValidClock(clock)) return false;
  return (
    clock.minuteOfDay >= CLOCK_RULES.lateStartMinute || clock.minuteOfDay < CLOCK_RULES.wakeMinute
  );
}
