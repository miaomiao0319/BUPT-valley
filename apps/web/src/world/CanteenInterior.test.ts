import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createCanteenInteriorScene } from './CanteenInterior';

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: 'center',
        textBaseline: 'middle',
        fillRect: () => {},
        strokeRect: () => {},
        fillText: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        stroke: () => {},
      }) as unknown as CanvasRenderingContext2D,
  );
});

afterAll(() => {
  vi.restoreAllMocks();
});

test('canteen interior supports free roaming, perspective toggle, and exit door trigger', () => {
  const canteen = createCanteenInteriorScene();
  const [startX, startZ] = canteen.getPlayerPosition();

  // Walk deeper into the dining hall (-Z)
  for (let i = 0; i < 20; i++) {
    expect(canteen.update(0.05, { x: 0, z: -1 })).toBeNull();
  }
  const [, deeperZ] = canteen.getPlayerPosition();
  expect(deeperZ).toBeLessThan(startZ - 1);

  // Switch to first-person view and walk back toward the south double glass door
  canteen.setFirstPerson(true);
  expect(canteen.update(0.05, { x: 0, z: 0 })).toBeNull();

  // Switch back to third-person and walk south to trigger exit-door
  canteen.setFirstPerson(false);
  let exitEvent: 'exit-door' | null = null;
  for (let i = 0; i < 60 && !exitEvent; i++) {
    exitEvent = canteen.update(0.05, { x: 0, z: 1 });
  }
  expect(exitEvent).toBe('exit-door');
  expect(Math.abs(canteen.getPlayerPosition()[0] - startX)).toBeLessThan(1.2);
  canteen.dispose();
});
