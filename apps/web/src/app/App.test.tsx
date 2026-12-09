import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { App } from './App';

afterEach(cleanup);
test('mounts and unmounts the application', () => {
  const { unmount } = render(<App />);
  expect(screen.getByRole('heading', { name: '邮苑物语' })).toBeTruthy();
  unmount();
  expect(screen.queryByRole('heading')).toBeNull();
});
