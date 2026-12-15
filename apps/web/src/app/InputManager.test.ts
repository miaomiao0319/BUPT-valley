import { expect, test } from 'vitest';
import { InputManager } from './InputManager';
test('pause and blur clear movement and disposal removes listeners', () => {
  const input = new InputManager();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
  expect(input.direction().z).toBe(-1);
  input.setEnabled(false);
  expect(input.direction().z).toBe(0);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
  expect(input.direction().z).toBe(0);
  input.setEnabled(true);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
  window.dispatchEvent(new Event('blur'));
  expect(input.direction().x).toBe(0);
  input.dispose();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }));
  expect(input.direction().x).toBe(0);
});
