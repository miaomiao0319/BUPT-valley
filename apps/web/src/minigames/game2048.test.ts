import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { classic2048, initialize, move, playMove, spawn, validateConfig, won, lost, seededRandom, createSession } from './game2048.ts';

const board = (row: number[]) => [row, [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
test('classic merges each tile only once and scores', () => {
  const result = move(board([2, 2, 2, 2]), 'left');
  assert.deepEqual(result.board[0], [4, 4, 0, 0]); assert.equal(result.score, 8);
});
test('four directions, spaces, scoring and immutability', () => {
  const original = board([4, 0, 4, 4]); const before = structuredClone(original);
  assert.deepEqual(move(original, 'left').board[0], [8, 4, 0, 0]);
  assert.deepEqual(move(original, 'right').board[0], [0, 0, 4, 8]);
  const vertical = [[2,0,0,0],[0,0,0,0],[2,0,0,0],[2,0,0,0]];
  assert.deepEqual(move(vertical, 'up').board.map(r => r[0]), [4,2,0,0]);
  assert.deepEqual(move(vertical, 'down').board.map(r => r[0]), [0,0,2,4]);
  assert.equal(move(vertical, 'up').score, 4); assert.deepEqual(original, before);
});
test('configuration and random boundary rejection', () => {
  for (const config of [ { ...classic2048, initialTileCount: 0 }, { ...classic2048, targetTile: 3 }, { ...classic2048, spawnCountPerMove: 0 }, { ...classic2048, spawnValues: [{value: 2048, weight: 1}] }, ...[-1, NaN, Infinity, 0].map(weight => ({ ...classic2048, spawnValues: [{value: 2, weight}] })) ]) assert.throws(() => validateConfig(config));
  for (const n of [-1, 1, NaN, Infinity]) assert.throws(() => initialize(classic2048, () => n));
  assert.throws(() => playMove(board([2,0,0,0]), 'left', { ...classic2048, targetTile: 3 }));
  assert.throws(() => move(board([2,0,0,0]), 'invalid' as never));
  assert.throws(() => move(board([2 ** 52, 2 ** 52, 0, 0]), 'left'));
});
test('weighted selection boundaries and strategy observes updated snapshots', () => {
  const original = board([2,0,0,0]); const seen: number[] = [];
  const config = { ...classic2048, spawnPositionStrategy: (b: readonly (readonly number[])[], empty: readonly {row:number; col:number}[], value: number) => { seen.push(b.flat().filter(Boolean).length, value); return empty[0]; } };
  const values = [0.899, 0.9]; let i = 0;
  const result = spawn(original, 2, config, () => values[i++]);
  assert.deepEqual(seen, [1,2,2,4]); assert.deepEqual(result[0], [2,2,4,0]); assert.deepEqual(original, board([2,0,0,0]));
});
test('seeded sessions replay and terminal session cannot move', () => {
  const a = createSession(classic2048, seededRandom(123)); const b = createSession(classic2048, seededRandom(123));
  for (const d of ['left','up','right','down'] as const) assert.deepEqual(a.move(d), b.move(d));
  const ended = a.abort(); assert.deepEqual(a.move('left'), ended); assert.deepEqual(a.abort(), ended);
});
test('session copies configuration and spawn weights at creation', () => {
  const values = [{ value: 2, weight: 1 }];
  const config = { ...classic2048, initialTileCount: 1, spawnValues: values };
  const a = createSession(config, seededRandom(9));
  const b = createSession({ ...config, spawnValues: [{ value: 2, weight: 1 }] }, seededRandom(9));
  config.targetTile = 3; config.spawnCountPerMove = 0; values[0].value = 2048; values[0].weight = 0;
  for (const d of ['left', 'up', 'right', 'down'] as const) assert.deepEqual(a.move(d), b.move(d));
});
test('goals, full boards, and winning move does not draw randomness', () => {
  for (const target of [512,1024,2048]) assert.equal(won(board([target,0,0,0]), { ...classic2048, targetTile: target }), true);
  assert.equal(lost([[2,2,4,8],[4,8,16,32],[8,16,32,64],[16,32,64,128]]), false);
  let calls = 0; const rng = () => { calls++; return 0; };
  playMove(board([2,0,0,0]), 'left', classic2048, rng); assert.equal(calls, 0);
  const result = playMove(board([1024,1024,0,0]), 'left', classic2048, rng); assert.equal(result.board[0][0], 2048); assert.equal(calls, 0);
  assert.equal(playMove(result.board, 'right', classic2048, rng).changed, false);
});
test('configured initialization, target and invalid configuration', () => {
  assert.equal(initialize({ ...classic2048, initialTileCount: 4 }, () => 0).flat().filter(Boolean).length, 4);
  assert.equal(won(board([512, 0, 0, 0]), { ...classic2048, targetTile: 512 }), true);
  assert.equal(won(board([512, 0, 0, 0]), classic2048), false);
  assert.throws(() => validateConfig({ ...classic2048, targetTile: 3 }));
});
test('spawn respects capacity, weights and strategy', () => {
  const full = Array.from({ length: 4 }, () => [2, 2, 2, 2]); full[3][3] = 0;
  const config = { ...classic2048, spawnValues: [{ value: 4, weight: 1 }], spawnPositionStrategy: () => ({ row: 3, col: 3 }) };
  assert.equal(spawn(full, 5, config, () => 0)[3][3], 4);
  assert.throws(() => spawn(board([2, 0, 0, 0]), 1, { ...config, spawnPositionStrategy: () => ({ row: 0, col: 0 }) }, () => 0));
});
test('invalid moves do not spawn; configured valid moves do', () => {
  assert.deepEqual(playMove(board([2, 0, 0, 0]), 'left', classic2048, () => 0).board, board([2, 0, 0, 0]));
  const result = playMove(board([0, 2, 0, 0]), 'left', { ...classic2048, spawnCountPerMove: 3 }, () => 0);
  assert.equal(result.board.flat().filter(Boolean).length, 4);
  assert.equal(lost([[2,4,2,4],[4,2,4,2],[2,4,2,4],[4,2,4,2]]), true);
});
