import { expect, test } from 'vitest';
import {
  classic2048,
  initialize,
  move,
  playMove,
  spawn,
  validateConfig,
  won,
  lost,
  seededRandom,
  createSession,
} from './game2048';

const board = (row: number[]) => [row, [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
test('classic merges each tile only once and scores', () => {
  const result = move(board([2, 2, 2, 2]), 'left');
  expect(result.board[0]).toStrictEqual([4, 4, 0, 0]);
  expect(result.score).toBe(8);
});
test('four directions, spaces, scoring and immutability', () => {
  const original = board([4, 0, 4, 4]);
  const before = structuredClone(original);
  expect(move(original, 'left').board[0]).toStrictEqual([8, 4, 0, 0]);
  expect(move(original, 'right').board[0]).toStrictEqual([0, 0, 4, 8]);
  const vertical = [
    [2, 0, 0, 0],
    [0, 0, 0, 0],
    [2, 0, 0, 0],
    [2, 0, 0, 0],
  ];
  expect(move(vertical, 'up').board.map((r) => r[0])).toStrictEqual([4, 2, 0, 0]);
  expect(move(vertical, 'down').board.map((r) => r[0])).toStrictEqual([0, 0, 2, 4]);
  expect(move(vertical, 'up').score).toBe(4);
  expect(original).toStrictEqual(before);
});
test('configuration and random boundary rejection', () => {
  for (const config of [
    { ...classic2048, initialTileCount: 0 },
    { ...classic2048, targetTile: 3 },
    { ...classic2048, spawnCountPerMove: 0 },
    { ...classic2048, spawnValues: [{ value: 2048, weight: 1 }] },
    ...[-1, NaN, Infinity, 0].map((weight) => ({
      ...classic2048,
      spawnValues: [{ value: 2, weight }],
    })),
  ])
    expect(() => validateConfig(config)).toThrow();
  for (const n of [-1, 1, NaN, Infinity]) expect(() => initialize(classic2048, () => n)).toThrow();
  expect(() => playMove(board([2, 0, 0, 0]), 'left', { ...classic2048, targetTile: 3 })).toThrow();
  expect(() => move(board([2, 0, 0, 0]), 'invalid' as never)).toThrow();
  expect(() => move(board([2 ** 52, 2 ** 52, 0, 0]), 'left')).toThrow();
});
test('weighted selection boundaries and strategy observes updated snapshots', () => {
  const original = board([2, 0, 0, 0]);
  const seen: number[] = [];
  const config = {
    ...classic2048,
    spawnPositionStrategy: (
      b: readonly (readonly number[])[],
      empty: readonly { row: number; col: number }[],
      value: number,
    ) => {
      seen.push(b.flat().filter(Boolean).length, value);
      return empty[0];
    },
  };
  const values = [0.899, 0.9];
  let i = 0;
  const result = spawn(original, 2, config, () => values[i++]);
  expect(seen).toStrictEqual([1, 2, 2, 4]);
  expect(result[0]).toStrictEqual([2, 2, 4, 0]);
  expect(original).toStrictEqual(board([2, 0, 0, 0]));
});
test('seeded sessions replay and terminal session cannot move', () => {
  const a = createSession(classic2048, seededRandom(123));
  const b = createSession(classic2048, seededRandom(123));
  for (const d of ['left', 'up', 'right', 'down'] as const)
    expect(a.move(d)).toStrictEqual(b.move(d));
  const ended = a.abort();
  expect(a.move('left')).toStrictEqual(ended);
  expect(a.abort()).toStrictEqual(ended);
});
test('session copies configuration and spawn weights at creation', () => {
  const values = [{ value: 2, weight: 1 }];
  const config = { ...classic2048, initialTileCount: 1, spawnValues: values };
  const a = createSession(config, seededRandom(9));
  const b = createSession({ ...config, spawnValues: [{ value: 2, weight: 1 }] }, seededRandom(9));
  config.targetTile = 3;
  config.spawnCountPerMove = 0;
  values[0].value = 2048;
  values[0].weight = 0;
  for (const d of ['left', 'up', 'right', 'down'] as const)
    expect(a.move(d)).toStrictEqual(b.move(d));
});
test('goals, full boards, and winning move does not draw randomness', () => {
  for (const target of [512, 1024, 2048])
    expect(won(board([target, 0, 0, 0]), { ...classic2048, targetTile: target })).toBe(true);
  expect(
    lost([
      [2, 2, 4, 8],
      [4, 8, 16, 32],
      [8, 16, 32, 64],
      [16, 32, 64, 128],
    ]),
  ).toBe(false);
  let calls = 0;
  const rng = () => {
    calls++;
    return 0;
  };
  playMove(board([2, 0, 0, 0]), 'left', classic2048, rng);
  expect(calls).toBe(0);
  const result = playMove(board([1024, 1024, 0, 0]), 'left', classic2048, rng);
  expect(result.board[0][0]).toBe(2048);
  expect(calls).toBe(0);
  expect(playMove(result.board, 'right', classic2048, rng).changed).toBe(false);
});
test('configured initialization, target and invalid configuration', () => {
  expect(
    initialize({ ...classic2048, initialTileCount: 4 }, () => 0)
      .flat()
      .filter(Boolean).length,
  ).toBe(4);
  expect(won(board([512, 0, 0, 0]), { ...classic2048, targetTile: 512 })).toBe(true);
  expect(won(board([512, 0, 0, 0]), classic2048)).toBe(false);
  expect(() => validateConfig({ ...classic2048, targetTile: 3 })).toThrow();
});
test('spawn respects capacity, weights and strategy', () => {
  const full = Array.from({ length: 4 }, () => [2, 2, 2, 2]);
  full[3][3] = 0;
  const config = {
    ...classic2048,
    spawnValues: [{ value: 4, weight: 1 }],
    spawnPositionStrategy: () => ({ row: 3, col: 3 }),
  };
  expect(spawn(full, 5, config, () => 0)[3][3]).toBe(4);
  expect(() =>
    spawn(
      board([2, 0, 0, 0]),
      1,
      { ...config, spawnPositionStrategy: () => ({ row: 0, col: 0 }) },
      () => 0,
    ),
  ).toThrow();
});
test('invalid moves do not spawn; configured valid moves do', () => {
  expect(playMove(board([2, 0, 0, 0]), 'left', classic2048, () => 0).board).toStrictEqual(
    board([2, 0, 0, 0]),
  );
  const result = playMove(
    board([0, 2, 0, 0]),
    'left',
    { ...classic2048, spawnCountPerMove: 3 },
    () => 0,
  );
  expect(result.board.flat().filter(Boolean).length).toBe(4);
  expect(
    lost([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [4, 2, 4, 2],
    ]),
  ).toBe(true);
});
