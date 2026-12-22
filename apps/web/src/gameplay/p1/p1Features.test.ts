import { describe, expect, it } from 'vitest';
import { createGameplay } from '../p0';
import {
  OUTFIT_CATALOG,
  applyP1Command,
  buildAttendanceView,
  buildBoardItems,
  buildOutfitView,
  buildSemesterEvaluation,
  createInitialP1State,
  effectiveCampusExp,
  effectiveCoins,
  findOutfitSpec,
  gradeForKnowledge,
  restoreP1State,
  syncRollCallsForClock,
} from './p1Features';

function makeSnapshot() {
  const created = createGameplay({ rules: { checkInWindowMinutes: 11 } });
  if (!created.ok) throw new Error('failed to create gameplay');
  return created.data.getSnapshot();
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
    expect(effectiveCampusExp(duringClass, atBuildingResult.nextState)).toBe(
      duringClass.resources.campusExp + 10,
    );

    const afterDeadline = {
      ...duringClass,
      clock: { ...duringClass.clock, minuteOfDay: p1.rollCalls[0]!.deadlineMinute + 10 },
    };
    const expired = syncRollCallsForClock(afterDeadline, p1);
    expect(expired.rollCalls[0]!.status).toBe('expired');
  });

  it('handles makeup card exchange, absent correction, and leave slips', () => {
    const snapshot = makeSnapshot();
    const richSnapshot = {
      ...snapshot,
      resources: { ...snapshot.resources, coins: 60 },
      courses: {
        ...snapshot.courses,
        records: snapshot.courses.records.map((r, i) =>
          i === 0 ? { ...r, attendance: 'absent' as const } : r,
        ),
      },
    };
    const p1 = createInitialP1State();

    const exchanged = applyP1Command('exchange:card', richSnapshot, p1, true);
    expect(exchanged.ok).toBe(true);
    expect(exchanged.nextState.makeupCards).toBe(2);
    expect(effectiveCoins(richSnapshot, exchanged.nextState)).toBe(35);

    const view = buildAttendanceView(richSnapshot, exchanged.nextState, true);
    expect(view.corrections.length).toBeGreaterThan(0);
    expect(view.leave.length).toBeGreaterThan(0);

    const corrected = applyP1Command(
      view.corrections[0]!.id,
      richSnapshot,
      exchanged.nextState,
      true,
    );
    expect(corrected.ok).toBe(true);
    expect(corrected.nextState.makeupCards).toBe(1);
    expect(corrected.nextState.correctedSessionIds).toHaveLength(1);

    const excused = applyP1Command(view.leave[0]!.id, richSnapshot, corrected.nextState, true);
    expect(excused.ok).toBe(true);
    expect(excused.nextState.leaveSlips).toBe(1);
    expect(excused.nextState.excusedSessionIds).toHaveLength(1);
  });

  it('lists all 8 campus events and grants rewards once per day', () => {
    const snapshot = makeSnapshot();
    const p1 = createInitialP1State();
    const items = buildBoardItems(snapshot, p1);
    expect(items).toHaveLength(8);
    expect(items.every((item) => item.status === 'available')).toBe(true);

    const first = applyP1Command('event:lost-freshman', snapshot, p1, false);
    expect(first.ok).toBe(true);
    expect(first.nextState.eventsParticipated).toBe(1);
    expect(effectiveCampusExp(snapshot, first.nextState)).toBe(snapshot.resources.campusExp + 10);

    const duplicate = applyP1Command('event:lost-freshman', snapshot, first.nextState, false);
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
});
