import { describe, expect, it } from 'vitest';
import {
  attendanceInfo,
  createGameplay,
  createP1Gameplay,
  eventBoard,
  P1_RULES,
  validateSnapshot,
} from '../p0';
import {
  badgeLabel,
  buildAttendanceView,
  buildBoardItems,
  buildOutfitView,
  buildSemesterSummary,
  findOutfitStyle,
} from './p1Features';

function createFreshP1(seed = 42) {
  const created = createP1Gameplay({ seed });
  if (!created.ok) throw new Error(created.error.code);
  return created.data;
}

describe('p1Features view-adapter over B formal createP1Gameplay', () => {
  it('exposes four-course random roll call notices strictly from attendanceInfo', () => {
    const gameplay = createFreshP1(42);
    const initial = gameplay.stateReader.getState();
    expect(initial.modelVersion).toBe(3);
    expect(initial.courses.timetable.names.map((n) => n.courseId)).toEqual([
      'math',
      'pe',
      'computer',
      'english',
    ]);

    const first = initial.courses.timetable.sessions[0]!;
    const info = attendanceInfo(initial, first.sessionId)!;
    // Advance clock to notice window (before open if notice < start)
    if (info.notice > initial.clock.minuteOfDay) {
      gameplay.advanceTime((info.notice - initial.clock.minuteOfDay) * 1000);
    }
    const atNotice = gameplay.stateReader.getState();
    const viewAtNotice = buildAttendanceView(atNotice, null);
    expect(viewAtNotice.notices.some((n) => n.id === `checkin:${first.sessionId}`)).toBe(true);

    // Advance into open window and move to teaching building
    const openStateBefore = gameplay.stateReader.getState();
    if (info.start > openStateBefore.clock.minuteOfDay) {
      gameplay.advanceTime((info.start - openStateBefore.clock.minuteOfDay) * 1000);
    }
    const atOpen = gameplay.stateReader.getState();
    const viewAtLocation = buildAttendanceView(atOpen, first.locationId);
    const notice = viewAtLocation.notices.find((n) => n.id === `checkin:${first.sessionId}`);
    expect(notice).toBeTruthy();
    expect(notice?.unavailableReason).toBeUndefined();

    const checkInRes = gameplay.commands.checkIn(first.sessionId, { locationId: first.locationId });
    expect(checkInRes.ok).toBe(true);
    expect(validateSnapshot(gameplay.getSnapshot()).ok).toBe(true);
  });

  it('supports leave request and makeup card redemption/usage through B formal commands', () => {
    const gameplay = createFreshP1(7);
    const initial = gameplay.stateReader.getState();
    const day2Session = initial.courses.timetable.sessions.find((s) => s.day === 2)!;

    // Request leave before roll call via B's requestLeave
    const leaveViewBefore = buildAttendanceView(initial, null);
    expect(leaveViewBefore.leave.some((a) => a.id === `leave:${day2Session.sessionId}`)).toBe(true);

    const leaveRes = gameplay.commands.requestLeave(day2Session.sessionId);
    expect(leaveRes.ok).toBe(true);
    expect(attendanceInfo(gameplay.getSnapshot(), day2Session.sessionId)?.status).toBe('leave');

    // Second leave in same semester is rejected by B
    const otherSession = initial.courses.timetable.sessions.find((s) => s.day === 3)!;
    const secondLeave = gameplay.commands.requestLeave(otherSession.sessionId);
    expect(secondLeave.ok).toBe(false);
    if (!secondLeave.ok) expect(secondLeave.error.code).toBe('LEAVE_USED');

    // Earn >= 60 campusExp via daily events & activities across days to redeem makeup card
    for (let d = 0; d < 6; d++) {
      const s = gameplay.getSnapshot();
      const events = eventBoard(s);
      for (const ev of events) {
        const joinRes = gameplay.commands.resolveEvent(ev.id, 'join', {
          locationId: ev.locationId,
        });
        expect(joinRes.ok).toBe(true);
      }
      const afterEvents = gameplay.getSnapshot();
      if (afterEvents.clock.day < 7) {
        gameplay.commands.sleep(
          { locationId: afterEvents.rules.dormLocationId },
          afterEvents.clock,
        );
      }
    }

    const readySnap = gameplay.getSnapshot();
    expect(readySnap.resources.campusExp).toBeGreaterThanOrEqual(P1_RULES.makeupCost);
    const viewWithExp = buildAttendanceView(readySnap, null);
    expect(viewWithExp.exchange.reason).toBeUndefined();

    const redeemRes = gameplay.commands.redeemMakeupCard();
    expect(redeemRes.ok).toBe(true);

    const absentSession = readySnap.courses.timetable.sessions.find(
      (s) => attendanceInfo(gameplay.getSnapshot(), s.sessionId)?.status === 'absent',
    )!;
    const useRes = gameplay.commands.useMakeupCard(absentSession.sessionId);
    expect(useRes.ok).toBe(true);
    expect(attendanceInfo(gameplay.getSnapshot(), absentSession.sessionId)?.status).toBe('made-up');
    expect(validateSnapshot(gameplay.getSnapshot()).ok).toBe(true);
  });

  it('builds campus board events and wardrobe items directly from eventBoard and growth', () => {
    const gameplay = createFreshP1(99);
    const snap = gameplay.getSnapshot();
    const events = eventBoard(snap);
    expect(events.length).toBe(2);

    const firstEvent = events[0]!;
    const boardElsewhere = buildBoardItems(snap, null);
    const blockedItem = boardElsewhere.find((item) => item.id === firstEvent.id);
    expect(blockedItem?.status).toBe('blocked');

    const boardAtPlace = buildBoardItems(snap, firstEvent.locationId);
    const availableItem = boardAtPlace.find((item) => item.id === firstEvent.id);
    expect(availableItem?.status).toBe('available');
    expect(availableItem?.action?.id).toBe(`event:join:${firstEvent.id}`);

    const outfitsAtActivity = buildOutfitView(snap, snap.rules.activityLocationId);
    expect(outfitsAtActivity.map((o) => o.id)).toEqual([
      'default',
      'hoodie',
      'scholar',
      'friend',
      'volunteer',
    ]);
    expect(outfitsAtActivity.find((o) => o.id === 'default')?.equipped).toBe(true);
    expect(findOutfitStyle('hoodie').color).toBe('#4f78a8');

    const buyHoodie = gameplay.commands.buyOutfit('hoodie', {
      locationId: snap.rules.activityLocationId,
    });
    expect(buyHoodie.ok).toBe(true);
    const equipHoodie = gameplay.commands.equipOutfit('hoodie');
    expect(equipHoodie.ok).toBe(true);
    expect(gameplay.getSnapshot().profile.equippedOutfitId).toBe('hoodie');
    expect(validateSnapshot(gameplay.getSnapshot()).ok).toBe(true);
  });

  it('summarizes semester results from growth(snapshot) and migrates legacy v2 saves cleanly', () => {
    const legacy = createGameplay({ seed: 11 });
    if (!legacy.ok) throw new Error(legacy.error.code);
    const legacySnap = legacy.data.getSnapshot();
    expect(legacySnap.modelVersion).toBe(2);

    const p1 = createFreshP1(22);
    const restored = p1.restoreSnapshot(legacySnap, true);
    expect(restored.ok).toBe(true);
    expect(p1.getSnapshot().modelVersion).toBe(3);
    expect(p1.getSnapshot().campus?.randomCalls).toBe(false);

    // Finish the 7-day semester to verify buildSemesterSummary
    for (let i = 0; i < 7; i++) {
      const s = p1.getSnapshot();
      p1.commands.sleep({ locationId: s.rules.dormLocationId }, s.clock);
    }
    const summary = buildSemesterSummary(p1.getSnapshot());
    expect(summary.currentTerm).not.toBeNull();
    expect(summary.currentTerm?.evaluation).toBe('继续修读');
    expect(badgeLabel('semester:repeat')).toBe('留级纪念徽章');
    expect(validateSnapshot(p1.getSnapshot()).ok).toBe(true);
  });
});
