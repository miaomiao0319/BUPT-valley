# B-P0-03 Clock Rules

This module contains pure clock transitions. It does not read browser time, inspect online/paused state, or decide whether a GameMode permits time to advance. Application owns that decision and calls the B clock command only while the game is active.

## Confirmed behavior

- New game starts on semester day 1 at 08:00.
- Game time continues after 22:00; 22:00 is the late-return threshold, not an automatic day end.
- Midnight immediately advances the game day and returns a transition for daily reset.
- Midnight after day 7 completes the semester; no day 8 is created.
- Sleeping before midnight ends the current day and wakes at 08:00 on the next day.
- Sleeping after midnight but before 08:00 only moves the clock to 08:00; it does not increment the day twice.
- The late-return window is 22:00 through 07:59. B can use this predicate when A reports entry into the dorm; event-on-entry and once-per-day bookkeeping remain in the event/course command layer.

## Configuration and integration notes

`gameMinutesPerRealSecond` is required and deliberately has no production default. The product timing multiplier remains TBD in `docs/01-project/OPEN_DECISIONS.md`; callers must supply the approved value. Unit tests use `1` only as a deterministic test parameter.

The returned `fractionalMinute` is a runtime carry used to avoid frame-by-frame rounding drift. The current v1.0 public `GameClock` contract only declares integer `day` and `minuteOfDay`, so the carry is not serialized by this isolated task. Also, the v1.0 document constrains `minuteOfDay` to 08:00–22:00, which conflicts with the confirmed midnight rollover and post-22:00 play; the shared contract must be updated to allow 0–1439 before integration. A/B must decide whether to add the fractional carry to the shared snapshot contract before exact sub-minute continuity across save/restore is required. On restore, the adapter may initialize the carry to zero.

The functions return day transitions instead of publishing events or mutating GameState. B's future command/store adapter must atomically apply clock and daily-state changes, then publish `game.dayEnded`, `game.dayStarted`, or `semester.completed` only after the state commit succeeds.

Sleep location validation, energy restoration, dorm-entry late event, daily counters and semester rewards are outside this pure clock module and remain B command responsibilities.
