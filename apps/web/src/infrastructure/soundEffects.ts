import { createSettingsRepository } from './settingsRepository';

export type SoundCue =
  'click' | 'reward' | 'checkin' | 'sleep' | 'pet' | 'start' | 'success' | 'fail';

export interface AudioSettings {
  soundEnabled: boolean;
  volume: number;
}

function defaultAudioSettings(): AudioSettings {
  return { soundEnabled: true, volume: 0.45 };
}

function isAudioSettings(value: unknown): value is AudioSettings {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.soundEnabled === 'boolean' &&
    typeof record.volume === 'number' &&
    Number.isFinite(record.volume) &&
    record.volume >= 0 &&
    record.volume <= 1
  );
}

const audioSettingsRepo = createSettingsRepository(defaultAudioSettings, isAudioSettings);

interface ToneStep {
  freq: number;
  duration: number;
  type?: OscillatorType;
  delay?: number;
}

const CUE_PATTERNS: Record<SoundCue, readonly ToneStep[]> = {
  click: [{ freq: 620, duration: 0.045, type: 'triangle' }],
  checkin: [
    { freq: 523.25, duration: 0.08, type: 'triangle', delay: 0 },
    { freq: 659.25, duration: 0.11, type: 'triangle', delay: 0.07 },
  ],
  reward: [
    { freq: 523.25, duration: 0.08, type: 'triangle', delay: 0 },
    { freq: 659.25, duration: 0.08, type: 'triangle', delay: 0.07 },
    { freq: 783.99, duration: 0.14, type: 'triangle', delay: 0.14 },
  ],
  sleep: [
    { freq: 440, duration: 0.14, type: 'sine', delay: 0 },
    { freq: 349.23, duration: 0.18, type: 'sine', delay: 0.14 },
    { freq: 293.66, duration: 0.24, type: 'sine', delay: 0.3 },
  ],
  pet: [
    { freq: 587.33, duration: 0.07, type: 'sine', delay: 0 },
    { freq: 783.99, duration: 0.1, type: 'sine', delay: 0.06 },
  ],
  start: [
    { freq: 440, duration: 0.07, type: 'square', delay: 0 },
    { freq: 587.33, duration: 0.1, type: 'square', delay: 0.07 },
  ],
  success: [
    { freq: 523.25, duration: 0.09, type: 'triangle', delay: 0 },
    { freq: 659.25, duration: 0.09, type: 'triangle', delay: 0.08 },
    { freq: 783.99, duration: 0.09, type: 'triangle', delay: 0.16 },
    { freq: 1046.5, duration: 0.18, type: 'triangle', delay: 0.24 },
  ],
  fail: [
    { freq: 330, duration: 0.11, type: 'sawtooth', delay: 0 },
    { freq: 246.94, duration: 0.18, type: 'sawtooth', delay: 0.11 },
  ],
};

export interface SoundEffects {
  getSettings(): AudioSettings;
  setEnabled(enabled: boolean): AudioSettings;
  setVolume(volume: number): AudioSettings;
  play(cue: SoundCue): void;
}

export function createSoundEffects(): SoundEffects {
  let settings = audioSettingsRepo.load();
  let ctx: AudioContext | null = null;

  function ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtor();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  return {
    getSettings() {
      return { ...settings };
    },
    setEnabled(enabled: boolean) {
      settings = { ...settings, soundEnabled: enabled };
      audioSettingsRepo.save(settings);
      return { ...settings };
    },
    setVolume(volume: number) {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.45));
      settings = { ...settings, volume: clamped };
      audioSettingsRepo.save(settings);
      return { ...settings };
    },
    play(cue: SoundCue) {
      if (!settings.soundEnabled || settings.volume <= 0) return;
      const audio = ensureContext();
      if (!audio) return;
      const now = audio.currentTime;
      const gainLevel = Math.min(0.22, settings.volume * 0.22);
      for (const step of CUE_PATTERNS[cue]) {
        try {
          const osc = audio.createOscillator();
          const gain = audio.createGain();
          osc.type = step.type ?? 'triangle';
          osc.frequency.setValueAtTime(step.freq, now + (step.delay ?? 0));
          gain.gain.setValueAtTime(0.0001, now + (step.delay ?? 0));
          gain.gain.linearRampToValueAtTime(gainLevel, now + (step.delay ?? 0) + 0.01);
          gain.gain.exponentialRampToValueAtTime(
            0.0001,
            now + (step.delay ?? 0) + Math.max(0.03, step.duration),
          );
          osc.connect(gain);
          gain.connect(audio.destination);
          osc.start(now + (step.delay ?? 0));
          osc.stop(now + (step.delay ?? 0) + step.duration + 0.02);
        } catch {
          // Ignore Web Audio errors in restricted browser autoplay contexts.
        }
      }
    },
  };
}
