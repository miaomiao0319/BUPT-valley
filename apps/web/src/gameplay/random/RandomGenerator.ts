/** Gameplay 内部的可复现 PRNG；不用于安全随机数或实体 ID。 */
export const RANDOM_ALGORITHM = 'mulberry32-v1' as const;
const UINT32_RANGE = 0x100000000;

/** 仅为模块内部算法状态，并非已冻结的公共 RandomState Schema。 */
export interface RandomGeneratorState {
  readonly algorithm: typeof RANDOM_ALGORITHM;
  readonly seed: number;
  readonly state: number;
}

export interface RandomDraw<T> {
  readonly value: T;
  readonly next: RandomGeneratorState;
}

function isUint32(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < UINT32_RANGE;
}

function assertUint32(value: unknown, name: string): asserts value is number {
  if (!isUint32(value)) {
    throw new RangeError(`${name} must be an unsigned 32-bit integer`);
  }
}

function makeState(seed: number, state: number): RandomGeneratorState {
  return Object.freeze({ algorithm: RANDOM_ALGORITHM, seed, state });
}

/** 初始化后第一次取值与相同 seed 的其他实例完全一致；0 是合法种子。 */
export function createRandomState(seed: number): RandomGeneratorState {
  assertUint32(seed, 'seed');
  return makeState(seed >>> 0, seed >>> 0);
}

/** 从已解析的纯 JSON 恢复算法状态，不重置到初始 seed。 */
export function restoreRandomState(snapshot: unknown): RandomGeneratorState {
  if (snapshot === null || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw new TypeError('Invalid random generator snapshot');
  }
  if (
    !('algorithm' in snapshot) ||
    !('seed' in snapshot) ||
    !('state' in snapshot) ||
    snapshot.algorithm !== RANDOM_ALGORITHM
  ) {
    throw new TypeError('Unsupported or incomplete random generator snapshot');
  }
  assertUint32(snapshot.seed, 'seed');
  assertUint32(snapshot.state, 'state');
  return makeState(snapshot.seed >>> 0, snapshot.state >>> 0);
}

/**
 * Mulberry32，使用显式 32 位整数运算。每次取值返回新状态；
 * 不会改变旧状态，失败的业务命令可直接丢弃未提交的 next。
 */
export function nextUint32(current: RandomGeneratorState): RandomDraw<number> {
  const previous = restoreRandomState(current);
  const state = (previous.state + 0x6d2b79f5) >>> 0;
  let mixed = state;
  mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  const value = (mixed ^ (mixed >>> 14)) >>> 0;
  return { value, next: makeState(previous.seed, state) };
}

/** [0, 1) 均匀网格上的伪随机数。 */
export function nextFloat(current: RandomGeneratorState): RandomDraw<number> {
  const draw = nextUint32(current);
  return { value: draw.value / UINT32_RANGE, next: draw.next };
}

/** 生成 [minInclusive, maxExclusive) 内的整数，拒绝采样避免直接取模偏差。 */
export function nextInt(
  current: RandomGeneratorState,
  minInclusive: number,
  maxExclusive: number,
): RandomDraw<number> {
  const span = maxExclusive - minInclusive;
  if (
    !Number.isSafeInteger(minInclusive) ||
    !Number.isSafeInteger(maxExclusive) ||
    span <= 0 ||
    span > UINT32_RANGE
  ) {
    throw new RangeError('Expected a non-empty safe integer interval of width at most 2^32');
  }
  const limit = UINT32_RANGE - (UINT32_RANGE % span);
  let draw = nextUint32(current);
  while (draw.value >= limit) {
    draw = nextUint32(draw.next);
  }
  return { value: minInclusive + (draw.value % span), next: draw.next };
}

/**
 * 由主种子和稳定的非空字符串派生子种子，不消耗主随机序列。
 * FNV-1a 的初始状态混入主种子；字符按 UTF-16 code unit 处理。
 * 不承诺不同名字永不发生哈希碰撞。
 */
export function deriveRandomSeed(rootSeed: number, streamId: string): number {
  assertUint32(rootSeed, 'rootSeed');
  if (typeof streamId !== 'string' || streamId.length === 0) {
    throw new TypeError('streamId must be a non-empty string');
  }
  let hash = (0x811c9dc5 ^ rootSeed) >>> 0;
  for (let index = 0; index < streamId.length; index += 1) {
    hash = Math.imul(hash ^ streamId.charCodeAt(index), 0x01000193) >>> 0;
  }
  return hash;
}

/** Fisher–Yates 洗牌；不改变输入集合，也不产生额外的随机抽取。 */
export function shuffle<T>(
  current: RandomGeneratorState,
  items: readonly T[],
): RandomDraw<T[]> {
  const value = [...items];
  let next = restoreRandomState(current);
  for (let index = value.length - 1; index > 0; index -= 1) {
    const draw = nextInt(next, 0, index + 1);
    // 两个索引均在已复制的数组范围内。
    const item = value[index] as T;
    value[index] = value[draw.value] as T;
    value[draw.value] = item;
    next = draw.next;
  }
  return { value, next };
}
