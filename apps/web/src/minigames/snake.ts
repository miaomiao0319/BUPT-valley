import { P1_RULES } from '../gameplay/p0';
import { seededRandom } from './game2048';
import { createP1Lifecycle } from './p1Lifecycle';

const directions = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;
export type SnakeDirection = keyof typeof directions;
export const gridSize = 12;
const obstacles = [28, 29, 100, 101] as const;
const stepMs = 150;

export function createSnake(seed: number, random = seededRandom(seed)) {
  const life = createP1Lifecycle();
  let body = [77, 76, 75];
  let heading: SnakeDirection = 'right';
  let turn: SnakeDirection | null = null;
  let score = 0;
  let remaining = stepMs;
  function placeVirus(): number | null {
    const free = Array.from({ length: gridSize ** 2 }, (_, i) => i).filter(
      (i) => !body.includes(i) && !obstacles.some((obstacle) => obstacle === i),
    );
    return free.length ? free[Math.floor(random() * free.length)]! : null;
  }
  let virus = placeVirus();

  function move() {
    heading = turn ?? heading;
    turn = null;
    const [dx, dy] = directions[heading];
    const head = body[0]!;
    const x = (head % gridSize) + dx;
    const y = Math.floor(head / gridSize) + dy;
    const next = y * gridSize + x;
    const eating = next === virus;
    if (
      x < 0 ||
      x >= gridSize ||
      y < 0 ||
      y >= gridSize ||
      obstacles.some((obstacle) => obstacle === next) ||
      (eating ? body : body.slice(0, -1)).includes(next)
    ) {
      life.finish('completed');
      return;
    }
    body = [next, ...(eating ? body : body.slice(0, -1))];
    if (eating) {
      score += 1;
      if (score === P1_RULES.snakeTarget) {
        virus = null;
        life.finish('completed');
        return;
      }
      virus = placeVirus();
      if (virus === null) life.finish('completed');
    }
  }
  return {
    ...life,
    snapshot: () => ({ ...life.snapshot(), body: [...body], virus, obstacles, score }),
    steer(next: SnakeDirection) {
      if (turn || life.snapshot().phase !== 'running') return;
      const [x, y] = directions[heading];
      const [nx, ny] = directions[next];
      if (x * nx + y * ny === 0) turn = next;
    },
    advance(delta: number) {
      if (!Number.isFinite(delta) || delta < 0) throw new RangeError('Invalid elapsed time');
      while (delta > 0 && life.snapshot().phase === 'running') {
        const consumed = Math.min(delta, remaining);
        life.advance(consumed);
        remaining -= consumed;
        delta -= consumed;
        if (remaining === 0) {
          remaining = stepMs;
          move();
        }
      }
    },
  };
}
