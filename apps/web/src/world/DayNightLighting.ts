import * as THREE from 'three';

export type DayPhase = 'night' | 'dawn' | 'day' | 'dusk';

export interface DayNightState {
  minuteOfDay: number;
  phase: DayPhase;
  skyHex: number;
  fogHex: number;
  sunHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  exposure: number;
  /** 0 during bright daylight, smoothly ramping to 1 at dusk/night. */
  lampIntensity: number;
  /** Offset from light anchor for directional sunlight/moonlight in local campus mode. */
  sunOffset: readonly [number, number, number];
}

interface LightingKeyframe {
  minute: number;
  sky: number;
  fog: number;
  sun: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  exposure: number;
  lamp: number;
}

const KEYFRAMES: readonly LightingKeyframe[] = [
  {
    minute: 0,
    sky: 0x131d33,
    fog: 0x18243d,
    sun: 0x8aa8db,
    sunIntensity: 0.55,
    hemiSky: 0x2a3f66,
    hemiGround: 0x1e2536,
    hemiIntensity: 0.64,
    exposure: 0.98,
    lamp: 1,
  },
  {
    minute: 300, // 05:00 pre-dawn
    sky: 0x1e2c48,
    fog: 0x263654,
    sun: 0x9ab2d9,
    sunIntensity: 0.62,
    hemiSky: 0x3b4f75,
    hemiGround: 0x282f40,
    hemiIntensity: 0.72,
    exposure: 1.0,
    lamp: 0.95,
  },
  {
    minute: 390, // 06:30 dawn
    sky: 0xe6bfa8,
    fog: 0xe8cab6,
    sun: 0xffc78e,
    sunIntensity: 1.75,
    hemiSky: 0xf5d6c2,
    hemiGround: 0x9c8678,
    hemiIntensity: 1.28,
    exposure: 1.1,
    lamp: 0.35,
  },
  {
    minute: 510, // 08:30 morning (matches classic Shahe campus palette)
    sky: 0xbdd8e0,
    fog: 0xbdd8e0,
    sun: 0xffecd4,
    sunIntensity: 2.45,
    hemiSky: 0xd8eaff,
    hemiGround: 0xc0ad98,
    hemiIntensity: 1.72,
    exposure: 1.18,
    lamp: 0,
  },
  {
    minute: 750, // 12:30 noon
    sky: 0xaad4ec,
    fog: 0xb7dbe8,
    sun: 0xfff5e4,
    sunIntensity: 2.65,
    hemiSky: 0xe2f1ff,
    hemiGround: 0xc6b49e,
    hemiIntensity: 1.82,
    exposure: 1.2,
    lamp: 0,
  },
  {
    minute: 960, // 16:00 afternoon
    sky: 0xb8d5e2,
    fog: 0xc0d8e2,
    sun: 0xffe6c4,
    sunIntensity: 2.35,
    hemiSky: 0xd9e9f8,
    hemiGround: 0xbfa992,
    hemiIntensity: 1.68,
    exposure: 1.17,
    lamp: 0,
  },
  {
    minute: 1080, // 18:00 golden hour / sunset
    sky: 0xd98d6c,
    fog: 0xd49679,
    sun: 0xff9c59,
    sunIntensity: 1.65,
    hemiSky: 0xe8a47c,
    hemiGround: 0x7b645c,
    hemiIntensity: 1.18,
    exposure: 1.08,
    lamp: 0.55,
  },
  {
    minute: 1170, // 19:30 twilight
    sky: 0x2b3b5c,
    fog: 0x314162,
    sun: 0x7f9bd1,
    sunIntensity: 0.72,
    hemiSky: 0x3f5680,
    hemiGround: 0x2c3547,
    hemiIntensity: 0.74,
    exposure: 1.0,
    lamp: 0.95,
  },
  {
    minute: 1290, // 21:30 night
    sky: 0x152038,
    fog: 0x1a2742,
    sun: 0x8aa8db,
    sunIntensity: 0.55,
    hemiSky: 0x2a3f66,
    hemiGround: 0x1e2536,
    hemiIntensity: 0.64,
    exposure: 0.98,
    lamp: 1,
  },
  {
    minute: 1440, // 24:00 wrap back to 00:00
    sky: 0x131d33,
    fog: 0x18243d,
    sun: 0x8aa8db,
    sunIntensity: 0.55,
    hemiSky: 0x2a3f66,
    hemiGround: 0x1e2536,
    hemiIntensity: 0.64,
    exposure: 0.98,
    lamp: 1,
  },
];

const colorA = new THREE.Color();
const colorB = new THREE.Color();

function lerpColorHex(hexA: number, hexB: number, t: number): number {
  colorA.setHex(hexA);
  colorB.setHex(hexB);
  return colorA.lerp(colorB, t).getHex();
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function normalizeMinute(minuteOfDay: number): number {
  if (!Number.isFinite(minuteOfDay)) return 480;
  const wrapped = minuteOfDay % 1440;
  return wrapped < 0 ? wrapped + 1440 : wrapped;
}

function phaseForMinute(minute: number): DayPhase {
  if (minute >= 340 && minute < 480) return 'dawn';
  if (minute >= 480 && minute < 1035) return 'day';
  if (minute >= 1035 && minute < 1170) return 'dusk';
  return 'night';
}

function computeSunOffset(minute: number): readonly [number, number, number] {
  // Daytime sun arc: 06:00 (360) -> 18:30 (1110), East (+x) to West (-x)
  if (minute >= 360 && minute <= 1110) {
    const progress = (minute - 360) / (1110 - 360);
    const elevation = Math.sin(progress * Math.PI);
    const x = 52 * Math.cos(progress * Math.PI);
    const y = 26 + elevation * 44;
    const z = 34 + (1 - elevation) * 10;
    return [x, y, z] as const;
  }
  // Nighttime moon arc: 18:30 -> 06:00, gentle overhead moonlight for readable navigation
  const nightElapsed = minute > 1110 ? minute - 1110 : minute + (1440 - 1110);
  const progress = nightElapsed / (1440 - 1110 + 360);
  const elevation = Math.sin(progress * Math.PI);
  const x = -36 * Math.cos(progress * Math.PI);
  const y = 34 + elevation * 22;
  const z = 32;
  return [x, y, z] as const;
}

export function computeDayNightState(minuteOfDay: number): DayNightState {
  const minute = normalizeMinute(minuteOfDay);
  let prev = KEYFRAMES[0]!;
  let next = KEYFRAMES[KEYFRAMES.length - 1]!;
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    const a = KEYFRAMES[i]!;
    const b = KEYFRAMES[i + 1]!;
    if (minute >= a.minute && minute <= b.minute) {
      prev = a;
      next = b;
      break;
    }
  }
  const span = Math.max(1, next.minute - prev.minute);
  const t = smoothstep((minute - prev.minute) / span);
  const lerp = (a: number, b: number) => a + (b - a) * t;

  return {
    minuteOfDay: minute,
    phase: phaseForMinute(minute),
    skyHex: lerpColorHex(prev.sky, next.sky, t),
    fogHex: lerpColorHex(prev.fog, next.fog, t),
    sunHex: lerpColorHex(prev.sun, next.sun, t),
    sunIntensity: lerp(prev.sunIntensity, next.sunIntensity),
    hemiSkyHex: lerpColorHex(prev.hemiSky, next.hemiSky, t),
    hemiGroundHex: lerpColorHex(prev.hemiGround, next.hemiGround, t),
    hemiIntensity: lerp(prev.hemiIntensity, next.hemiIntensity),
    exposure: lerp(prev.exposure, next.exposure),
    lampIntensity: lerp(prev.lamp, next.lamp),
    sunOffset: computeSunOffset(minute),
  };
}
