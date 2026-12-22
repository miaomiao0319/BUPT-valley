import { describe, expect, it } from 'vitest';
import { checkInEnd, createGameplay, validateSnapshot } from '../p0';
import {
  OUTFIT_CATALOG,
  applyP1Command,
  buildAttendanceView,
  buildBoardItems,
  buildOutfitView,
  buildSemesterEvaluation,
  createInitialP1State,
  findOutfitSpec,
  gradeForKnowledge,
  restoreP1State,
  syncRollCallsForClock,
  type P1State,
} from './p1Features';

function makeGameplay() {
  const created = createGameplay({ rules: { checkInWindowMinutes: 11 } });
  if (!created.ok) throw new Error('failed to create gameplay');
  return created.data;
}

function makeSnapshot() {
  return makeGameplay().getSnapshot();
}

function advanceGameMinutes(gameplay: ReturnType<typeof makeGameplay>, minutes: number) {
  const rate = gameplay.getSnapshot().rules.gameMinutesPerRealSecond;
  gameplay.advanceTime((minutes / rate) * 1000);
}

/**
 * Helper mimicking PrototypeIntegration.runP1Command:
 * executes P1 command and applies any authoritative B mutations atomically.
 */
function executeUnifiedP1Command(
  gameplay: ReturnType<typeof makeGameplay>,
  p1: P1State,
  commandId: string,
  atTeachingBuilding = false,
): { ok: boolean; p1: P1State; message: string } {
  const outcome = applyP1Command(commandId, gameplay.getSnapshot(), p1, atTeachingBuilding);
  if (!outcome.ok) return { ok: false, p1, message: outcome.message };
  if (outcome.attendanceMutation) {
    const mut = outcome.attendanceMutation;
    const res =
      mut.kind === 'correct'
        ? gameplay.commands.correctAbsence(mut.sessionId, mut.expBonus)
        : gameplay.commands.excuseAbsence(mut.sessionId);
    if (!res.ok) return { ok: false, p1, message: res.error.code };
  }
  if (outcome.resourceDelta) {
    const res = gameplay.commands.adjustResources(outcome.resourceDelta);
    if (!res.ok) return { ok: false, p1, message: res.error.code };
  }
  return { ok: true, p1: outcome.nextState, message: outcome.message };
}

describe('p1Features', () => {
  it('initializes and safely restores P1 state with fallback for invalid inputs', () => {
    const initial = createInitialP1State('bupt-hoodie');
    expect(initial.equippedOutfitId).toBe('bupt-hoodie');
    expect(initial.ownedOutfits).toContain('uniform');
    expect(initial.ownedOutfits).toContain('bupt-hoodie');
    expect(initial.makeupCards).toBe(1);
    expect(initial.leaveSlips).toBe(2);

    const restored = restoreP1State({
      makeupCards: -5,
      leaveSlips: 1,
      ownedOutfits: ['unknown-outfit', 'ginkgo-coat'],
      equippedOutfitId: 'missing',
      eventsParticipated: 3,
    });
    expect(restored.makeupCards).toBe(1);
    expect(restored.leaveSlips).toBe(1);
    expect(restored.ownedOutfits).toEqual(['uniform', 'ginkgo-coat']);
    expect(restored.equippedOutfitId).toBe('uniform');
    expect(restored.eventsParticipated).toBe(3);
    expect(findOutfitSpec('nonexistent').id).toBe(OUTFIT_CATALOG[0]!.id);
  });

  it('triggers, checks in, and expires random roll calls based on clock', () => {
    const snapshot = makeSnapshot();
    const firstSession = snapshot.courses.timetable.sessions[0]!;
    const duringClass = {
      ...snapshot,
      clock: {
        ...snapshot.clock,
        day: firstSession.day,
        minuteOfDay: firstSession.startMinute + 5,
      },
    };

    const p1 = syncRollCallsForClock(duringClass, createInitialP1State());
    expect(p1.rollCalls).toHaveLength(1);
    expect(p1.rollCalls[0]!.status).toBe('pending');

    const awayResult = applyP1Command(`rollcall:${p1.rollCalls[0]!.id}`, duringClass, p1, false);
    expect(awayResult.ok).toBe(false);

    const atBuildingResult = applyP1Command(
      `rollcall:${p1.rollCalls[0]!.id}`,
      duringClass,
      p1,
      true,
    );
    expect(atBuildingResult.ok).toBe(true);
    expect(atBuildingResult.nextState.rollCalls[0]!.status).toBe('attended');
    expect(atBuildingResult.resourceDelta).toEqual({ campusExp: 10 });

    const afterDeadline = {
      ...duringClass,
      clock: { ...duringClass.clock, minuteOfDay: p1.rollCalls[0]!.deadlineMinute + 10 },
    };
    const expired = syncRollCallsForClock(afterDeadline, p1);
    expect(expired.rollCalls[0]!.status).toBe('expired');
  });

  it('handles makeup card exchange, absent correction, and leave slips through authoritative B state', () => {
    const gameplay = makeGameplay();
    let p1 = createInitialP1State();

    // Give coins via authoritative B state and expire the first session so it becomes absent
    const grant = gameplay.commands.adjustResources({ coins: 10 });
    expect(grant.ok).toBe(true);
    expect(gameplay.getSnapshot().resources.coins).toBe(60);

    const firstSession = gameplay.getSnapshot().courses.timetable.sessions[0]!;
    const deadline = checkInEnd(firstSession, gameplay.getSnapshot().rules);
    const minutesToExpire = deadline - gameplay.getSnapshot().clock.minuteOfDay + 5;
    advanceGameMinutes(gameplay, minutesToExpire);

    expect(
      gameplay.getSnapshot().courses.records.find((r) => r.sessionId === firstSession.sessionId)
        ?.attendance,
    ).toBe('absent');

    // Exchange 1 makeup card (60 -> 35 coins in B authoritative ledger)
    const exchanged = executeUnifiedP1Command(gameplay, p1, 'exchange:card', true);
    expect(exchanged.ok).toBe(true);
    p1 = exchanged.p1;
    expect(p1.makeupCards).toBe(2);
    expect(gameplay.getSnapshot().resources.coins).toBe(35);

    const view = buildAttendanceView(gameplay.getSnapshot(), p1, true);
    expect(view.corrections.length).toBeGreaterThan(0);
    expect(view.leave.length).toBeGreaterThan(0);

    // Correct the absent session -> mutates real B courses.records
    const corrected = executeUnifiedP1Command(gameplay, p1, view.corrections[0]!.id, true);
    expect(corrected.ok).toBe(true);
    p1 = corrected.p1;
    expect(p1.makeupCards).toBe(1);
    expect(
      gameplay.getSnapshot().courses.records.find((r) => r.sessionId === firstSession.sessionId)
        ?.attendance,
    ).toBe('attended');

    // Excuse a future pending session -> mutates real B courses.records
    const leaveSessionId = view.leave[0]!.id.slice('leave:'.length);
    const excused = executeUnifiedP1Command(gameplay, p1, view.leave[0]!.id, true);
    expect(excused.ok).toBe(true);
    p1 = excused.p1;
    expect(p1.leaveSlips).toBe(1);
    expect(
      gameplay.getSnapshot().courses.records.find((r) => r.sessionId === leaveSessionId)
        ?.attendance,
    ).toBe('excused');
    expect(validateSnapshot(gameplay.getSnapshot()).ok).toBe(true);
  });

  it('lists all 8 campus events and grants rewards once per day via authoritative B resources', () => {
    const gameplay = makeGameplay();
    const initialExp = gameplay.getSnapshot().resources.campusExp;
    const p1 = createInitialP1State();
    const items = buildBoardItems(gameplay.getSnapshot(), p1);
    expect(items).toHaveLength(8);
    expect(items.every((item) => item.status === 'available')).toBe(true);

    const first = executeUnifiedP1Command(gameplay, p1, 'event:lost-freshman', false);
    expect(first.ok).toBe(true);
    expect(first.p1.eventsParticipated).toBe(1);
    expect(gameplay.getSnapshot().resources.campusExp).toBe(initialExp + 10);

    const duplicate = executeUnifiedP1Command(gameplay, first.p1, 'event:lost-freshman', false);
    expect(duplicate.ok).toBe(false);
  });

  it('supports outfit unlocking, purchasing, equipping, and semester evaluation grades', () => {
    const snapshot = makeSnapshot();
    const eligibleSnapshot = {
      ...snapshot,
      resources: { ...snapshot.resources, coins: 100, campusExp: 60 },
      semester: {
        ...snapshot.semester,
        result: {
          semesterId: 'sem-1',
          semesterNumber: 1,
          courses: [
            { courseId: 'math' as const, name: '高等数学', attended: 4, total: 4, knowledge: 96 },
            { courseId: 'pe' as const, name: '大学体育', attended: 3, total: 3, knowledge: 82 },
          ],
          tasksCompleted: 7,
          visitedLocations: 5,
          activities: 2,
          jobs: 1,
          badges: ['全勤之星'],
        },
      },
    };
    const p1 = createInitialP1State();
    const outfits = buildOutfitView(eligibleSnapshot, p1);
    expect(outfits.find((o) => o.id === 'bupt-hoodie')?.unlocked).toBe(true);

    const bought = applyP1Command('buy:bupt-hoodie', eligibleSnapshot, p1, false);
    expect(bought.ok).toBe(true);
    expect(bought.resourceDelta).toEqual({ coins: -35 });
    expect(bought.equippedSpec?.id).toBe('bupt-hoodie');
    expect(bought.nextState.equippedOutfitId).toBe('bupt-hoodie');

    const switched = applyP1Command('equip:uniform', eligibleSnapshot, bought.nextState, false);
    expect(switched.ok).toBe(true);
    expect(switched.equippedSpec?.id).toBe('uniform');

    expect(gradeForKnowledge(96)).toBe('A+');
    expect(gradeForKnowledge(82)).toBe('B');
    const evaluation = buildSemesterEvaluation(eligibleSnapshot, switched.nextState);
    expect(evaluation.courseGrades.math).toBe('A+');
    expect(evaluation.courseGrades.pe).toBe('B');
    expect(evaluation.achievements.find((a) => a.id === 'ach-fashion')?.unlocked).toBe(true);
  });

  it('PR #23 regression: unifies resource ledger so spending 50 coins on 2 makeup cards blocks cafeteria buyFood', () => {
    const gameplay = makeGameplay();
    let p1 = createInitialP1State();
    expect(gameplay.getSnapshot().resources.coins).toBe(50);

    // Exchange two makeup cards (25 coins each -> 0 coins left in authoritative B ledger)
    const first = executeUnifiedP1Command(gameplay, p1, 'exchange:card', false);
    expect(first.ok).toBe(true);
    p1 = first.p1;
    expect(gameplay.getSnapshot().resources.coins).toBe(25);

    const second = executeUnifiedP1Command(gameplay, p1, 'exchange:card', false);
    expect(second.ok).toBe(true);
    p1 = second.p1;
    expect(gameplay.getSnapshot().resources.coins).toBe(0);
    expect(p1.makeupCards).toBe(3);

    // A third exchange must fail
    const third = executeUnifiedP1Command(gameplay, p1, 'exchange:card', false);
    expect(third.ok).toBe(false);
    expect(p1.makeupCards).toBe(3);

    // Core B gameplay buyFood must also fail with INSUFFICIENT_COINS (no split ledger!)
    const hungerBefore = gameplay.getSnapshot().resources.hunger;
    const meal = gameplay.commands.buyFood('meal', {
      locationId: gameplay.getSnapshot().rules.cafeteriaLocationId,
    });
    expect(meal.ok).toBe(false);
    if (!meal.ok) {
      expect(meal.error.code).toBe('INSUFFICIENT_COINS');
    }
    expect(gameplay.getSnapshot().resources.coins).toBe(0);
    expect(gameplay.getSnapshot().resources.hunger).toBe(hungerBefore);
    expect(validateSnapshot(gameplay.getSnapshot()).ok).toBe(true);
  });

  it('PR #23 regression: rejects non-existent session IDs and invalid attendance states for makeup and leave', () => {
    const gameplay = makeGameplay();
    const p1 = createInitialP1State();
    const firstSession = gameplay.getSnapshot().courses.timetable.sessions[0]!;

    // 1. Non-existent session ID must be rejected by both P1 and B
    const fakeCorrectP1 = applyP1Command(
      'correct:nonexistent-session',
      gameplay.getSnapshot(),
      p1,
      true,
    );
    expect(fakeCorrectP1.ok).toBe(false);
    expect(fakeCorrectP1.nextState.makeupCards).toBe(p1.makeupCards);

    const fakeCorrectB = gameplay.commands.correctAbsence('nonexistent-session', 5);
    expect(fakeCorrectB.ok).toBe(false);
    if (!fakeCorrectB.ok) expect(fakeCorrectB.error.code).toBe('SESSION_NOT_FOUND');

    const fakeLeaveP1 = applyP1Command(
      'leave:nonexistent-session',
      gameplay.getSnapshot(),
      p1,
      true,
    );
    expect(fakeLeaveP1.ok).toBe(false);
    expect(fakeLeaveP1.nextState.leaveSlips).toBe(p1.leaveSlips);

    const fakeLeaveB = gameplay.commands.excuseAbsence('nonexistent-session');
    expect(fakeLeaveB.ok).toBe(false);
    if (!fakeLeaveB.ok) expect(fakeLeaveB.error.code).toBe('SESSION_NOT_FOUND');

    // 2. Pending session cannot be makeup-corrected
    const pendingCorrectP1 = applyP1Command(
      `correct:${firstSession.sessionId}`,
      gameplay.getSnapshot(),
      p1,
      true,
    );
    expect(pendingCorrectP1.ok).toBe(false);
    const pendingCorrectB = gameplay.commands.correctAbsence(firstSession.sessionId, 5);
    expect(pendingCorrectB.ok).toBe(false);
    if (!pendingCorrectB.ok) expect(pendingCorrectB.error.code).toBe('NOT_ABSENT');

    // 3. Expire first session -> absent session cannot be excused with leave slip
    const deadline = checkInEnd(firstSession, gameplay.getSnapshot().rules);
    const minutesToExpire = deadline - gameplay.getSnapshot().clock.minuteOfDay + 5;
    advanceGameMinutes(gameplay, minutesToExpire);

    const absentLeaveP1 = applyP1Command(
      `leave:${firstSession.sessionId}`,
      gameplay.getSnapshot(),
      p1,
      true,
    );
    expect(absentLeaveP1.ok).toBe(false);
    const absentLeaveB = gameplay.commands.excuseAbsence(firstSession.sessionId);
    expect(absentLeaveB.ok).toBe(false);
    if (!absentLeaveB.ok) expect(absentLeaveB.error.code).toBe('NOT_PENDING');

    // 4. Exhausted cards / slips rejected by P1
    const zeroCardsP1: P1State = { ...p1, makeupCards: 0, leaveSlips: 0 };
    expect(
      applyP1Command(`correct:${firstSession.sessionId}`, gameplay.getSnapshot(), zeroCardsP1, true)
        .ok,
    ).toBe(false);
    const day2Session = gameplay.getSnapshot().courses.timetable.sessions.find((s) => s.day === 2)!;
    expect(
      applyP1Command(`leave:${day2Session.sessionId}`, gameplay.getSnapshot(), zeroCardsP1, true)
        .ok,
    ).toBe(false);
  });

  it('PR #23 regression: syncs makeup correction and leave slip with real attendance and semester settlement', () => {
    const gameplay = makeGameplay();
    let p1 = createInitialP1State();

    // Expire Day 1 first session so it becomes absent
    const day1Session = gameplay.getSnapshot().courses.timetable.sessions[0]!;
    const deadline = checkInEnd(day1Session, gameplay.getSnapshot().rules);
    const minutesToExpire = deadline - gameplay.getSnapshot().clock.minuteOfDay + 5;
    advanceGameMinutes(gameplay, minutesToExpire);
    expect(
      gameplay.getSnapshot().courses.records.find((r) => r.sessionId === day1Session.sessionId)
        ?.attendance,
    ).toBe('absent');

    // Correct Day 1 absent session
    const corrected = executeUnifiedP1Command(
      gameplay,
      p1,
      `correct:${day1Session.sessionId}`,
      true,
    );
    expect(corrected.ok).toBe(true);
    p1 = corrected.p1;
    expect(
      gameplay.getSnapshot().courses.records.find((r) => r.sessionId === day1Session.sessionId)
        ?.attendance,
    ).toBe('attended');
    expect(gameplay.getSnapshot().days[day1Session.day - 1]!.attended).toBe(1);

    // Excuse a Day 2 session before its window
    const day2Session = gameplay.getSnapshot().courses.timetable.sessions.find((s) => s.day === 2)!;
    const excused = executeUnifiedP1Command(gameplay, p1, `leave:${day2Session.sessionId}`, true);
    expect(excused.ok).toBe(true);
    expect(excused.p1.leaveSlips).toBe(1);
    expect(
      gameplay.getSnapshot().courses.records.find((r) => r.sessionId === day2Session.sessionId)
        ?.attendance,
    ).toBe('excused');

    // Sleep through Days 1..7 to trigger real semester settlement
    for (let i = 0; i < 7; i++) {
      const snap = gameplay.getSnapshot();
      const sleepRes = gameplay.commands.sleep(
        { locationId: snap.rules.dormLocationId },
        { day: snap.clock.day, minuteOfDay: snap.clock.minuteOfDay },
      );
      expect(sleepRes.ok).toBe(true);
    }

    const finalSnap = gameplay.getSnapshot();
    expect(finalSnap.semester.result).not.toBeNull();
    // Excused session must stay 'excused' and never degrade to 'absent'
    expect(
      finalSnap.courses.records.find((r) => r.sessionId === day2Session.sessionId)?.attendance,
    ).toBe('excused');
    // Snapshot validator (shared with C server) must pass
    expect(validateSnapshot(finalSnap).ok).toBe(true);

    // Semester result course attendance counts must match real courses.records
    const result = finalSnap.semester.result!;
    const sessionCourseById = new Map(
      finalSnap.courses.timetable.sessions.map((s) => [s.sessionId, s.courseId]),
    );
    for (const courseSummary of result.courses) {
      const expectedAttended = finalSnap.courses.records.filter(
        (r) =>
          sessionCourseById.get(r.sessionId) === courseSummary.courseId &&
          (r.attendance === 'attended' || r.attendance === 'excused'),
      ).length;
      expect(courseSummary.attended).toBe(expectedAttended);
    }
    const day1CourseSummary = result.courses.find((c) => c.courseId === day1Session.courseId)!;
    const day2CourseSummary = result.courses.find((c) => c.courseId === day2Session.courseId)!;
    expect(day1CourseSummary.attended).toBeGreaterThanOrEqual(1);
    expect(day2CourseSummary.attended).toBeGreaterThanOrEqual(1);
  });
});
