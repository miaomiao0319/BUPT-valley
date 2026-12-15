import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from './App';
vi.mock('../world/WorldRuntime', () => ({
  createWorld: vi.fn(async () => ({
    setEnabled: vi.fn(),
    dispose: vi.fn(),
    visit: vi.fn(),
    showOverview: vi.fn(),
  })),
}));
afterEach(cleanup);
test('mounts and unmounts the prototype', () => {
  const { unmount } = render(<App />);
  expect(screen.getByRole('heading', { name: '邮苑物语 · 场景原型' })).toBeTruthy();
  unmount();
});
