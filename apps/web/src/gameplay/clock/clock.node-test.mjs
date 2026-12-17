import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceClock,
  createInitialClock,
  isLateReturnWindow,
  sleepUntilMorning,
} from './clock.ts';

const config = { gameMinutesPerRealSecond: 1 };

function unwrap(result) {
  assert.equal(result.ok, true, result.ok ? '' : result.error.code);
  return result.data;
}

test('initial clock starts on day 1 at 08:00', () => {
  assert.deepEqual(createInitialClock(), { day: 1, minuteOfDay: 480 });
});

test('advances by the configured game-time rate', () => {
  const result = unwrap(advanceClock({ day: 1, minuteOfDay: 480 }, 30_000, config));
  assert.deepEqual(result.clock, { day: 1, minuteOfDay: 510 });
  assert.equal(result.fractionalMinute, 0);
  assert.deepEqual(result.transitions, []);
  assert.equal(result.semesterEnded, false);
});

test('retains fractional game minutes between frame updates', () => {
  const first = unwrap(advanceClock({ day: 1, minuteOfDay: 480 }, 250, config));
  const second = unwrap(advanceClock(first.clock, 250, config, first.fractionalMinute));
  const third = unwrap(advanceClock(second.clock, 500, config, second.fractionalMinute));
  assert.deepEqual(third.clock, { day: 1, minuteOfDay: 481 });
  assert.equal(third.fractionalMinute, 0);
});

test('continues advancing after 22:00 rather than ending the day', () => {
  const result = unwrap(advanceClock({ day: 1, minuteOfDay: 1320 }, 1_000, config));
  assert.deepEqual(result.clock, { day: 1, minuteOfDay: 1321 });
  assert.equal(result.semesterEnded, false);
});

test('midnight immediately starts the next day and emits one transition', () => {
  const result = unwrap(advanceClock({ day: 1, minuteOfDay: 1439 }, 1_000, config));
  assert.deepEqual(result.clock, { day: 2, minuteOfDay: 0 });
  assert.deepEqual(result.transitions, [
    { dayEnded: 1, dayStarted: 2, reason: 'midnight' },
  ]);
});

test('a large time delta processes every midnight in order', () => {
  const result = unwrap(advanceClock({ day: 1, minuteOfDay: 1380 }, 3 * 24 * 60 * 1_000, config));
  assert.deepEqual(result.clock, { day: 4, minuteOfDay: 1380 });
  assert.deepEqual(
    result.transitions.map(({ dayEnded, dayStarted }) => [dayEnded, dayStarted]),
    [[1, 2], [2, 3], [3, 4]],
  );
});

test('midnight after day 7 completes the semester without creating day 8', () => {
  const result = unwrap(advanceClock({ day: 7, minuteOfDay: 1439 }, 1_000, config));
  assert.deepEqual(result.clock, { day: 7, minuteOfDay: 0 });
  assert.deepEqual(result.transitions, [
    { dayEnded: 7, dayStarted: null, reason: 'midnight' },
  ]);
  assert.equal(result.semesterEnded, true);
});

test('does not advance after the semester has completed', () => {
  const result = unwrap(advanceClock({ day: 7, minuteOfDay: 0 }, 60_000, config, 0, true));
  assert.deepEqual(result.clock, { day: 7, minuteOfDay: 0 });
  assert.deepEqual(result.transitions, []);
  assert.equal(result.semesterEnded, false);
});

test('sleep before midnight ends the day and wakes at 08:00 next day', () => {
  const result = unwrap(sleepUntilMorning({ day: 2, minuteOfDay: 21 * 60 }));
  assert.deepEqual(result.clock, { day: 3, minuteOfDay: 480 });
  assert.deepEqual(result.transitions, [
    { dayEnded: 2, dayStarted: 3, reason: 'sleep' },
  ]);
  assert.equal(result.semesterEnded, false);
});

test('sleep after midnight only moves to 08:00 and does not increment twice', () => {
  const result = unwrap(sleepUntilMorning({ day: 3, minuteOfDay: 60 }));
  assert.deepEqual(result.clock, { day: 3, minuteOfDay: 480 });
  assert.deepEqual(result.transitions, []);
  assert.equal(result.semesterEnded, false);
});

test('sleeping before midnight on day 7 completes the semester', () => {
  const result = unwrap(sleepUntilMorning({ day: 7, minuteOfDay: 22 * 60 }));
  assert.deepEqual(result.clock, { day: 7, minuteOfDay: 0 });
  assert.equal(result.semesterEnded, true);
  assert.deepEqual(result.transitions, [
    { dayEnded: 7, dayStarted: null, reason: 'sleep' },
  ]);
});

test('sleeping after midnight on day 7 does not complete the semester early', () => {
  const result = unwrap(sleepUntilMorning({ day: 7, minuteOfDay: 90 }));
  assert.deepEqual(result.clock, { day: 7, minuteOfDay: 480 });
  assert.equal(result.semesterEnded, false);
});

test('late-return window begins at 22:00 and ends at 08:00', () => {
  assert.equal(isLateReturnWindow({ day: 1, minuteOfDay: 1319 }), false);
  assert.equal(isLateReturnWindow({ day: 1, minuteOfDay: 1320 }), true);
  assert.equal(isLateReturnWindow({ day: 2, minuteOfDay: 0 }), true);
  assert.equal(isLateReturnWindow({ day: 2, minuteOfDay: 479 }), true);
  assert.equal(isLateReturnWindow({ day: 2, minuteOfDay: 480 }), false);
});

test('rejects invalid elapsed time, clock state, speed and fractional carry', () => {
  assert.equal(advanceClock({ day: 1, minuteOfDay: 480 }, -1, config).error.code, 'INVALID_DELTA');
  assert.equal(advanceClock({ day: 8, minuteOfDay: 480 }, 1, config).error.code, 'INVALID_CLOCK');
  assert.equal(
    advanceClock({ day: 1, minuteOfDay: 480 }, 1, { gameMinutesPerRealSecond: 0 }).error.code,
    'INVALID_CLOCK_CONFIG',
  );
  assert.equal(
    advanceClock({ day: 1, minuteOfDay: 480 }, 1, config, 1).error.code,
    'INVALID_FRACTIONAL_MINUTE',
  );
});
