import { expect, test } from 'vitest';
import { createSnake } from './snake';
import { createWordWhack, roundMs } from './wordWhack';

test('snake rejects reverse turns and ends at the boundary once', () => {
  const game = createSnake(1);
  game.steer('left');
  game.advance(150);
  expect(game.snapshot().body[0]).toBe(78);
  game.advance(3000);
  const end = game.snapshot();
  expect(end.reason).toBe('completed');
  game.finish('error');
  game.resume();
  game.advance(3000);
  expect(game.snapshot()).toEqual(end);
});

test('snake grows when eating, with deterministic placement and pause timing', () => {
  const seed = Array.from({ length: 1500 }, (_, i) => i).find(
    (i) => createSnake(i).snapshot().virus === 78,
  )!;
  expect(seed).toBeDefined();
  const game = createSnake(seed);
  const replay = createSnake(seed);
  game.advance(75);
  game.pause();
  game.advance(4000);
  expect(game.snapshot().elapsedMs).toBe(75);
  game.resume();
  game.advance(75);
  replay.advance(150);
  expect(game.snapshot()).toEqual(replay.snapshot());
  expect(game.snapshot()).toMatchObject({ score: 1, body: [78, 77, 76, 75] });
});

test('snake ends on an obstacle and on its own body', () => {
  const obstacle = createSnake(1);
  obstacle.steer('up');
  obstacle.advance(600);
  expect(obstacle.snapshot()).toMatchObject({ reason: 'completed', elapsedMs: 600 });

  const seed = Array.from({ length: 100000 }, (_, i) => i).find((i) => {
    const game = createSnake(i);
    game.advance(150);
    game.steer('down');
    game.advance(150);
    return game.snapshot().score === 2;
  })!;
  expect(seed).toBeDefined();
  const self = createSnake(seed);
  self.advance(150);
  self.steer('down');
  self.advance(150);
  self.steer('left');
  self.advance(150);
  self.steer('up');
  self.advance(150);
  expect(self.snapshot()).toMatchObject({ reason: 'completed', elapsedMs: 600 });
});

test('words are reproducible across tick sizes and old hits cannot score twice', () => {
  const game = createWordWhack(12, 'animal');
  const replay = createWordWhack(12, 'animal');
  game.advance(3000);
  for (let i = 0; i < 3; i++) replay.advance(1000);
  expect(game.snapshot()).toEqual(replay.snapshot());
  const word = game.snapshot().word!;
  const points = word.category === 'animal' ? 1 : 0;
  game.hit(word.id);
  game.hit(word.id);
  expect(game.snapshot().score).toBe(points);
  game.advance(1000);
  game.hit(word.id);
  expect(game.snapshot().score).toBe(points);
});

test('correct and wrong words score independently, and timeout excludes pause time', () => {
  const game = createWordWhack(12, 'fruit');
  const categories = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const before = game.snapshot();
    const word = before.word!;
    categories.add(word.category);
    game.hit(word.id);
    expect(game.snapshot().score).toBe(
      Math.max(0, before.score + (word.category === 'fruit' ? 1 : -1)),
    );
    game.advance(1000);
  }
  expect(categories.has('fruit')).toBe(true);
  expect(categories.size).toBeGreaterThan(1);
  game.pause();
  game.advance(roundMs);
  game.hit(game.snapshot().word!.id);
  expect(game.snapshot().elapsedMs).toBe(12000);
  game.resume();
  game.advance(roundMs);
  expect(game.snapshot()).toMatchObject({ elapsedMs: roundMs, reason: 'timeout', word: null });
});
