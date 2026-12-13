# B-P0-11 · 可复现随机数（内部模块）

实现无依赖、纯 TypeScript 的 Mulberry32 伪随机生成器。算法版本固定为 `mulberry32-v1`。它用于未来 B 的挑战预选、事件抽取等业务，不生成 UUID、认证凭据或其他安全随机数据。

- `createRandomState(seed)` 初始化，`restoreRandomState(snapshot)` 验证并恢复已经推进的内部状态。
- `nextUint32`、`nextFloat`、`nextInt`、`shuffle` 返回 `{ value, next }`，原状态不变。只有业务命令成功提交时才把 `next` 写入 B 的状态。
- `nextInt` 是左闭右开安全整数区间，宽度至多 2^32，使用拒绝采样；`shuffle` 使用 Fisher–Yates，不修改输入集合。
- `deriveRandomSeed(rootSeed, streamId)` 为不同业务派生可复现种子。建议稳定名称 `course-challenges`、`campus-events`；每条流分别保存推进后的状态。命名/哈希不保证无碰撞，且不可用作唯一 ID。

## 使用示意（尚未接入业务 Store）

```ts
const seed = deriveRandomSeed(42, 'course-challenges');
const state = createRandomState(seed);
const planned = shuffle(state, ['session-a', 'session-b', 'session-c']);
// 业务校验成功后，原子提交 planned.value 和 planned.next。
// 失败时丢弃 planned，不消费随机状态。
```

恢复必须使用 `restoreRandomState(JSON.parse(...))`，不能只用初始种子重建。内部算法状态为 `algorithm`、`seed` 和当前 `state` 三个 JSON 字段，均为纯数据；整数范围 0..4294967295（含端点）。未知算法版本、非法状态拒绝恢复。异常由未来的业务/恢复边界转换为项目共享 Result；本模块不定义新的公共错误码。

本文件中的内部类型不是共享 `RandomState` 或 `GameStateSnapshot` Schema。待 A/B/C 联合冻结公共结构后，B 负责接入和验证适配；不要求 D 的游戏随机算法与 B 完全相同，D 只消费最终约定的随机种子。现阶段不生成课表、不启动小游戏、不进行存档、不修改共享 contracts 或工程依赖。

## 运行验证

在仓库根目录执行（Node 24 目标环境；本次可用 Node 22 需要类型剥离标志）：

```sh
node --experimental-strip-types --test apps/web/src/gameplay/random/RandomGenerator.node-test.mjs
tsc --noEmit --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --target ES2022 --module ESNext --moduleResolution Bundler apps/web/src/gameplay/random/RandomGenerator.ts
```

这是独立测试，不替代团队最终 Vitest、全工程类型检查、构建和 CI。当前使用显式 `.node-test.mjs` 文件名，避免在未来 Vitest 默认扫描中混用不同测试运行器；M0 工程可用后由 B 适配测试运行方式。
