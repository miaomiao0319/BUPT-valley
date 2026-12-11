// 独立 Node 测试：M0 的 Vitest 工程尚未取得，不增加依赖或替换正式测试框架。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  RANDOM_ALGORITHM,
  createRandomState,
  restoreRandomState,
  nextUint32,
  nextFloat,
  nextInt,
  deriveRandomSeed,
  shuffle,
} from './RandomGenerator.ts';

function sequence(seed, count) {
  let state = createRandomState(seed);
  const values = [];
  for (let index = 0; index < count; index += 1) {
    const draw = nextUint32(state);
    values.push(draw.value);
    state = draw.next;
  }
  return { values, state };
}

test('固定种子对应稳定的 32 位测试向量（含 0 及 uint32 上界）', () => {
  const vectors = [
    [0, [1144304738, 1416247, 958946056, 627933444, 2007157716], 567894473],
    [1, [2693262067, 11749833, 2265367787, 4213581821, 4159151403], 567894474],
    [42, [2581720956, 1925393290, 3661312704, 2876485805, 750819978], 567894515],
    [4294967295, [3850105811, 813802916, 3073704848, 4054706436, 3630262831], 567894472],
  ];
  for (const [seed, values, finalState] of vectors) {
    assert.deepEqual(sequence(seed, 5), {
      values,
      state: { algorithm: RANDOM_ALGORITHM, seed, state: finalState },
    });
  }
});

test('相同种子序列相同，不同测试种子产生不同序列', () => {
  assert.deepEqual(sequence(20261211, 1000), sequence(20261211, 1000));
  assert.notDeepEqual(sequence(20261211, 1000).values, sequence(20261212, 1000).values);
});

test('JSON 保存与恢复后继续同一序列，而非重置至初始种子', () => {
  const { state } = sequence(42, 17);
  let restored = restoreRandomState(JSON.parse(JSON.stringify(state)));
  let expected = state;
  for (let index = 0; index < 100; index += 1) {
    const a = nextUint32(restored);
    const b = nextUint32(expected);
    assert.deepEqual(a, b);
    restored = a.next;
    expected = b.next;
  }
  assert.notEqual(restored.state, 42);
});

test('状态不被调用修改，未提交的抽取可安全丢弃', () => {
  const original = createRandomState(42);
  const first = nextUint32(original);
  assert.deepEqual(original, { algorithm: RANDOM_ALGORITHM, seed: 42, state: 42 });
  assert.notEqual(first.next, original);
  assert.deepEqual(nextUint32(original), first);
  assert.ok(Object.isFrozen(original));
  assert.ok(Object.isFrozen(first.next));
  const snapshot = JSON.parse(JSON.stringify(first.next));
  const restored = restoreRandomState(snapshot);
  snapshot.state = 0;
  assert.deepEqual(restored, first.next);
});

test('拒绝非法种子及损坏或未来版本的状态', () => {
  for (const seed of [-1, 4294967296, NaN, Infinity, 0.25, '42', null, undefined]) {
    assert.throws(() => createRandomState(seed), RangeError);
  }
  for (const snapshot of [null, undefined, 1, [], {}, { seed: 1, state: 1 }]) {
    assert.throws(() => restoreRandomState(snapshot), TypeError);
  }
  assert.throws(() => restoreRandomState({ algorithm: 'future-v2', seed: 1, state: 1 }), TypeError);
  assert.throws(() => restoreRandomState({ algorithm: RANDOM_ALGORITHM, seed: 1, state: -1 }), RangeError);
  assert.throws(() => restoreRandomState({ algorithm: RANDOM_ALGORITHM, seed: 1, state: Infinity }), RangeError);
  assert.throws(() => nextUint32({ algorithm: RANDOM_ALGORITHM, seed: NaN, state: 1 }), RangeError);
});

test('浮点数与整数边界正确，支持负起点及完整 uint32 区间', () => {
  let state = createRandomState(0);
  for (let index = 0; index < 10000; index += 1) {
    const float = nextFloat(state);
    assert.ok(float.value >= 0 && float.value < 1);
    const integer = nextInt(float.next, -3, 7);
    assert.ok(Number.isInteger(integer.value) && integer.value >= -3 && integer.value < 7);
    state = integer.next;
  }
  assert.equal(nextInt(state, 9, 10).value, 9);
  assert.deepEqual(nextInt(state, 0, 4294967296), nextUint32(state));
  assert.equal(nextInt(state, Number.MAX_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER).value, Number.MAX_SAFE_INTEGER - 1);
});

test('整数拒绝采样会消耗被拒绝的抽取，不错误保留旧状态', () => {
  // seed 42 的首次 uint32 为 2581720956；区间宽 2^31+1，首次被拒绝。
  const start = createRandomState(42);
  const first = nextUint32(start);
  const second = nextUint32(first.next);
  assert.ok(first.value >= 2147483649);
  assert.ok(second.value < 2147483649);
  assert.deepEqual(nextInt(start, 0, 2147483649), { value: second.value, next: second.next });
});

test('拒绝非法整数区间，不消耗原状态', () => {
  const start = createRandomState(1);
  for (const [min, max] of [[1, 1], [2, 1], [0, 4294967297], [0.5, 2], [0, Infinity], [NaN, 4], [0, Number.MAX_SAFE_INTEGER + 1]]) {
    assert.throws(() => nextInt(start, min, max), RangeError);
  }
  assert.equal(start.state, 1);
});

test('不同命名子流可独立使用，事件抽取不改变课程挑战序列', () => {
  const root = 42;
  const course = deriveRandomSeed(root, 'course-challenges');
  const events = deriveRandomSeed(root, 'campus-events');
  assert.notEqual(course, events);
  assert.equal(course, deriveRandomSeed(root, 'course-challenges'));
  assert.notEqual(course, deriveRandomSeed(root + 1, 'course-challenges'));
  const planned = sequence(course, 30);
  sequence(events, 1000);
  assert.deepEqual(sequence(course, 30), planned);
  assert.throws(() => deriveRandomSeed(-1, 'events'), RangeError);
  assert.throws(() => deriveRandomSeed(root, ''), TypeError);
});

test('洗牌保留所有元素及重复项，不修改输入，结果可复现', () => {
  const items = Object.freeze(['math', 'pe', 'math', 'english', 'cs']);
  const start = createRandomState(2026);
  const first = shuffle(start, items);
  const second = shuffle(start, items);
  assert.deepEqual(first, second);
  assert.deepEqual([...first.value].sort(), [...items].sort());
  assert.deepEqual(items, ['math', 'pe', 'math', 'english', 'cs']);
  assert.notEqual(first.value, items);
  assert.notEqual(first.next.state, start.state);
});

test('空集合或单元素集合洗牌不消耗随机状态', () => {
  const start = createRandomState(0);
  assert.deepEqual(shuffle(start, []), { value: [], next: start });
  assert.deepEqual(shuffle(start, [7]), { value: [7], next: start });
});
