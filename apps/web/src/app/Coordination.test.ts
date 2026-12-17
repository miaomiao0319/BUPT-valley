import { expect, test, vi } from 'vitest';
import { EventBus } from './EventBus';
import { GameModeManager } from './GameModeManager';

test('rejects invalid transitions and resumes the mode that was paused', () => {
  const manager = new GameModeManager();
  const listener = vi.fn();
  const unsubscribe = manager.subscribe(listener);
  expect(manager.transition('EXPLORING')).toBe(false);
  expect(manager.transition('MAIN_MENU')).toBe(true);
  expect(manager.transition('LOADING')).toBe(true);
  expect(manager.transition('EXPLORING')).toBe(true);
  expect(manager.transition('MINIGAME')).toBe(true);
  expect(manager.transition('PAUSED')).toBe(true);
  expect(manager.transition('EXPLORING')).toBe(false);
  expect(manager.transition('MINIGAME')).toBe(true);
  expect(listener).toHaveBeenCalledTimes(6);
  unsubscribe();
  manager.dispose();
  expect(manager.transition('EXPLORING')).toBe(false);
});

test('isolates subscriber failures and releases subscriptions', () => {
  const report = vi.fn();
  const bus = new EventBus<{ changed: number }>(report);
  const receiver = vi.fn();
  bus.on('changed', () => {
    throw new Error('subscriber');
  });
  const unsubscribe = bus.on('changed', receiver);
  bus.emit('changed', 42);
  expect(report).toHaveBeenCalledOnce();
  expect(receiver).toHaveBeenCalledExactlyOnceWith(42);
  unsubscribe();
  bus.emit('changed', 7);
  expect(receiver).toHaveBeenCalledTimes(1);
  bus.dispose();
  bus.emit('changed', 8);
  expect(report).toHaveBeenCalledTimes(2);
});
