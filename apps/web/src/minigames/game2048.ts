// Internal prototype; this is not the team's shared minigame contract.
export type Board = number[][];
export type Position = { row: number; col: number };
export type Random = () => number;
export type PositionStrategy = (
  board: readonly (readonly number[])[],
  empty: readonly Readonly<Position>[],
  value: number,
  random: Random,
) => Position;
export interface Game2048Config {
  targetTile: number;
  initialTileCount: number;
  spawnCountPerMove: number;
  spawnValues: readonly { value: number; weight: number }[];
  spawnPositionStrategy: PositionStrategy;
}
export const randomPosition: PositionStrategy = (_board, empty, _value, random) =>
  empty[Math.floor(sample(random) * empty.length)];
export const classic2048: Game2048Config = {
  targetTile: 2048,
  initialTileCount: 2,
  spawnCountPerMove: 1,
  spawnValues: [
    { value: 2, weight: 90 },
    { value: 4, weight: 10 },
  ],
  spawnPositionStrategy: randomPosition,
};
function sample(random: Random): number {
  const n = random();
  if (!Number.isFinite(n) || n < 0 || n >= 1) throw new Error('Random value must be in [0, 1)');
  return n;
}
const MAX_TILE = 2 ** 40;
function powerOfTwo(n: number): boolean {
  if (!Number.isSafeInteger(n) || n < 2 || n > MAX_TILE) return false;
  while (n % 2 === 0) n /= 2;
  return n === 1;
}
export function seededRandom(seed: number): Random {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new Error('Invalid random seed');
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function validateConfig(config: Game2048Config): void {
  if (!powerOfTwo(config.targetTile)) throw new Error('Invalid targetTile');
  if (
    !Number.isInteger(config.initialTileCount) ||
    config.initialTileCount < 1 ||
    config.initialTileCount > 16
  )
    throw new Error('Invalid initialTileCount');
  if (!Number.isSafeInteger(config.spawnCountPerMove) || config.spawnCountPerMove < 1)
    throw new Error('Invalid spawnCountPerMove');
  if (
    !Array.isArray(config.spawnValues) ||
    !config.spawnValues.length ||
    config.spawnValues.some(
      (x) =>
        !powerOfTwo(x.value) ||
        !Number.isSafeInteger(x.weight) ||
        x.weight < 0 ||
        (x.weight > 0 && x.value >= config.targetTile),
    ) ||
    !Number.isSafeInteger(config.spawnValues.reduce((sum, x) => sum + x.weight, 0)) ||
    config.spawnValues.every((x) => x.weight === 0)
  )
    throw new Error('Invalid spawnValues');
  if (typeof config.spawnPositionStrategy !== 'function')
    throw new Error('Invalid spawnPositionStrategy');
}
export function spawn(
  board: Board,
  count: number,
  config: Game2048Config,
  random: Random = Math.random,
): Board {
  validateConfig(config);
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid spawn count');
  const next = board.map((row) => row.slice());
  const empty: Position[] = [];
  next.forEach((row, r) =>
    row.forEach((value, c) => {
      if (value === 0) empty.push({ row: r, col: c });
    }),
  );
  for (let i = 0, limit = Math.min(count, empty.length); i < limit; i++) {
    let weight = sample(random) * config.spawnValues.reduce((sum, item) => sum + item.weight, 0);
    const value = config.spawnValues.find((item) => {
      weight -= item.weight;
      return weight < 0;
    });
    if (!value) throw new Error('Unable to select spawn value');
    const snapshot = Object.freeze(next.map((row) => Object.freeze(row.slice())));
    const positions = Object.freeze(empty.map((p) => Object.freeze({ ...p })));
    const chosen = config.spawnPositionStrategy(snapshot, positions, value.value, () =>
      sample(random),
    );
    const index = empty.findIndex((p) => p.row === chosen?.row && p.col === chosen?.col);
    if (index < 0) throw new Error('Position strategy must select an empty cell');
    const [position] = empty.splice(index, 1);
    next[position.row][position.col] = value.value;
  }
  return next;
}
export function initialize(
  config: Game2048Config = classic2048,
  random: Random = Math.random,
): Board {
  return spawn(
    Array.from({ length: 4 }, () => Array(4).fill(0)),
    config.initialTileCount,
    config,
    random,
  );
}
export type Direction = 'left' | 'right' | 'up' | 'down';
export function move(
  board: Board,
  direction: Direction,
): { board: Board; score: number; changed: boolean } {
  if (!['left', 'right', 'up', 'down'].includes(direction)) throw new Error('Invalid direction');
  const next = board.map((row) => row.slice());
  let score = 0;
  for (let line = 0; line < 4; line++) {
    const coords = Array.from({ length: 4 }, (_, i) =>
      direction === 'left'
        ? [line, i]
        : direction === 'right'
          ? [line, 3 - i]
          : direction === 'up'
            ? [i, line]
            : [3 - i, line],
    );
    const values = coords.map(([r, c]) => board[r][c]).filter(Boolean);
    const merged: number[] = [];
    for (let i = 0; i < values.length; i++) {
      if (values[i] === values[i + 1]) {
        const value = values[i] * 2;
        if (!Number.isSafeInteger(value) || !Number.isSafeInteger(score + value))
          throw new Error('Merge exceeds safe integer range');
        merged.push(value);
        score += value;
        i++;
      } else merged.push(values[i]);
    }
    coords.forEach(([r, c], i) => {
      next[r][c] = merged[i] ?? 0;
    });
  }
  return {
    board: next,
    score,
    changed: next.some((row, r) => row.some((value, c) => value !== board[r][c])),
  };
}
export function won(board: Board, config: Game2048Config): boolean {
  validateConfig(config);
  return board.some((row) => row.some((value) => value >= config.targetTile));
}
export function lost(board: Board): boolean {
  return !(['left', 'right', 'up', 'down'] as Direction[]).some(
    (direction) => move(board, direction).changed,
  );
}
export function playMove(
  board: Board,
  direction: Direction,
  config: Game2048Config,
  random: Random = Math.random,
) {
  validateConfig(config);
  if (won(board, config) || lost(board))
    return { board: board.map((row) => row.slice()), score: 0, changed: false };
  const result = move(board, direction);
  if (!result.changed || won(result.board, config)) return result;
  return { ...result, board: spawn(result.board, config.spawnCountPerMove, config, random) };
}
export type SessionStatus = 'running' | 'won' | 'lost' | 'aborted';
export function createSession(config: Game2048Config = classic2048, random: Random = Math.random) {
  validateConfig(config);
  config = { ...config, spawnValues: config.spawnValues.map((item) => ({ ...item })) };
  let current = initialize(config, random);
  let score = 0;
  let status: SessionStatus = won(current, config) ? 'won' : lost(current) ? 'lost' : 'running';
  const snapshot = () => ({ board: current.map((row) => row.slice()), score, status });
  return {
    snapshot,
    move(direction: Direction) {
      if (status === 'running') {
        const result = playMove(current, direction, config, random);
        current = result.board;
        score += result.score;
        status = won(current, config) ? 'won' : lost(current) ? 'lost' : 'running';
      }
      return snapshot();
    },
    abort() {
      if (status === 'running') status = 'aborted';
      return snapshot();
    },
  };
}
