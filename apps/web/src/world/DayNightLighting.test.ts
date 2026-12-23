import { describe, expect, it } from 'vitest';
import { computeDayNightState } from './DayNightLighting';

describe('DayNightLighting', () => {
  it('computes distinct dawn, day, dusk, and night phases with expected streetlamp intensity', () => {
    const dawn = computeDayNightState(390); // 06:30
    expect(dawn.phase).toBe('dawn');
    expect(dawn.lampIntensity).toBeGreaterThan(0);
    expect(dawn.lampIntensity).toBeLessThan(0.8);

    const noon = computeDayNightState(750); // 12:30
    expect(noon.phase).toBe('day');
    expect(noon.lampIntensity).toBe(0);
    expect(noon.sunIntensity).toBeGreaterThan(2.4);

    const dusk = computeDayNightState(1080); // 18:00
    expect(dusk.phase).toBe('dusk');
    expect(dusk.lampIntensity).toBeGreaterThan(0.4);
    expect(dusk.sunIntensity).toBeLessThan(noon.sunIntensity);

    const night = computeDayNightState(1320); // 22:00
    expect(night.phase).toBe('night');
    expect(night.lampIntensity).toBe(1);
    expect(night.sunIntensity).toBeLessThan(1);
  });

  it('wraps out-of-range and negative minutes safely and keeps sun arc positive in height', () => {
    const midnight = computeDayNightState(0);
    const wrapped = computeDayNightState(1440);
    expect(wrapped.skyHex).toBe(midnight.skyHex);
    expect(wrapped.lampIntensity).toBe(midnight.lampIntensity);

    const negative = computeDayNightState(-60); // 23:00
    expect(negative.minuteOfDay).toBe(1380);
    expect(negative.phase).toBe('night');
    expect(negative.lampIntensity).toBe(1);

    for (let m = 0; m < 1440; m += 30) {
      const state = computeDayNightState(m);
      expect(Number.isFinite(state.sunIntensity)).toBe(true);
      expect(state.sunOffset[1]).toBeGreaterThan(20);
      expect(state.lampIntensity).toBeGreaterThanOrEqual(0);
      expect(state.lampIntensity).toBeLessThanOrEqual(1);
    }
  });
});
