export type EndReason = 'completed' | 'timeout' | 'aborted' | 'error';

export function createP1Lifecycle() {
  let phase: 'running' | 'paused' | 'finished' = 'running';
  let elapsedMs = 0;
  let reason: EndReason | null = null;
  return {
    snapshot: () => ({ phase, elapsedMs, reason }),
    pause() {
      if (phase === 'running') phase = 'paused';
    },
    resume() {
      if (phase === 'paused') phase = 'running';
    },
    finish(value: EndReason) {
      if (phase === 'finished') return;
      phase = 'finished';
      reason = value;
    },
    advance(delta: number) {
      if (phase !== 'running') return false;
      if (!Number.isFinite(delta) || delta < 0) throw new RangeError('Invalid elapsed time');
      elapsedMs += delta;
      return true;
    },
  };
}
