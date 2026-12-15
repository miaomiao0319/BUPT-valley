import { beforeEach, expect, it } from 'vitest';
import { createSettingsRepository } from './settingsRepository';

const defaults = () => ({ volume: 1 });
function validate(value: unknown): value is ReturnType<typeof defaults> {
  return (
    !!value &&
    typeof value === 'object' &&
    'volume' in value &&
    typeof value.volume === 'number' &&
    value.volume >= 0 &&
    value.volume <= 1
  );
}

beforeEach(() => localStorage.clear());

it('loads defaults and persists valid settings across repository instances', () => {
  const repository = createSettingsRepository(defaults, validate);
  expect(repository.load()).toEqual(defaults());
  expect(repository.save({ volume: 0.4 })).toBe(true);
  expect(createSettingsRepository(defaults, validate).load()).toEqual({ volume: 0.4 });
  expect(repository.save({ volume: 2 })).toBe(false);
  expect(repository.load()).toEqual({ volume: 0.4 });
});

it('falls back on corrupt settings and reports unavailable storage', () => {
  localStorage.setItem('campus-tales:settings', '{');
  expect(createSettingsRepository(defaults, validate).load()).toEqual(defaults());

  const unavailable = createSettingsRepository(defaults, validate, () => {
    throw new DOMException('Storage unavailable', 'SecurityError');
  });
  expect(unavailable.load()).toEqual(defaults());
  expect(unavailable.save({ volume: 0.2 })).toBe(false);
});
