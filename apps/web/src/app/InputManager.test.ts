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

test('captures WASD after pause/resume even when focus remains on a HUD button stopping propagation', () => {
  const input = new InputManager();
  const hud = document.createElement('header');
  const button = document.createElement('button');
  hud.appendChild(button);
  document.body.appendChild(hud);
  hud.addEventListener('keydown', (event) => event.stopPropagation());
  hud.addEventListener('keyup', (event) => event.stopPropagation());

  input.setEnabled(false);
  button.focus();
  input.setEnabled(true);

  button.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', bubbles: true }));
  expect(input.direction().z).toBe(-1);
  button.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', code: 'KeyW', bubbles: true }));
  expect(input.direction().z).toBe(0);

  // Also handles IME active state where event.key is 'Process' while event.code is 'KeyD'.
  button.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Process', code: 'KeyD', bubbles: true }),
  );
  expect(input.direction().x).toBe(1);
  button.dispatchEvent(new KeyboardEvent('keyup', { key: 'Process', code: 'KeyD', bubbles: true }));
  expect(input.direction().x).toBe(0);

  input.dispose();
  hud.remove();
});
