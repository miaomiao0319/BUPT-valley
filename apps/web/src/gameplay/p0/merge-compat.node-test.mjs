import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && specifier.endsWith('.js') && context.parentURL?.includes('/gameplay/')) {
      return nextResolve(specifier.replace(/\.js$/, '.ts'), context);
    }
    return nextResolve(specifier, context);
  },
});
const { createGameplay, createP1Gameplay, validateSnapshot, attendanceInfo } = await import('./index.ts');
const take = (r) => {
  assert.equal(r.ok, true, JSON.stringify(r.error));
  return r.data;
};

test('A legacy excused record survives B v3 migration, settlement and next semester', () => {
  const old = take(createGameplay({ seed: 1 }));
  const session = old.getSnapshot().courses.timetable.sessions[0];
  take(old.commands.excuseAbsence(session.sessionId));
  assert.equal(old.getSnapshot().courses.records[0].attendance, 'excused');
  take(validateSnapshot(old.getSnapshot()));
  const p1 = take(createP1Gameplay({ seed: 2 }));
  take(p1.restoreSnapshot(old.getSnapshot(), true));
  assert.equal(p1.getSnapshot().modelVersion, 3);
  assert.equal(p1.getSnapshot().campus.randomCalls, false);
  take(validateSnapshot(p1.getSnapshot()));
  for (let i = 0; i < 7; i++) {
    const s = p1.getSnapshot();
    take(p1.commands.sleep({ locationId: s.rules.dormLocationId }, s.clock));
  }
  const finished = p1.getSnapshot();
  take(validateSnapshot(finished));
  assert.equal(finished.semester.result.courses.find(c => c.courseId === session.courseId).attended, 1);
  take(p1.commands.startNextSemester());
  assert.equal(p1.getSnapshot().courses.timetable.names.length, 4);
  assert.equal(p1.getSnapshot().campus.randomCalls, true);
  take(validateSnapshot(p1.getSnapshot()));
});

test('formal P1 engine rejects legacy resource and attendance adapters without mutation', () => {
  const p1 = take(createP1Gameplay({ seed: 1 }));
  const before = p1.stateReader.getState();
  const session = before.courses.timetable.sessions[0];
  for (const action of [
    () => p1.commands.adjustResources({ coins: 100 }),
    () => p1.commands.correctAbsence(session.sessionId, 5),
    () => p1.commands.excuseAbsence(session.sessionId),
  ]) {
    const result = action();
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'LEGACY_COMMAND_DISABLED');
    assert.equal(p1.stateReader.getState(), before);
  }
  take(p1.commands.requestLeave(session.sessionId));
  assert.equal(attendanceInfo(p1.getSnapshot(), session.sessionId).status, 'leave');
  take(validateSnapshot(p1.getSnapshot()));
});
