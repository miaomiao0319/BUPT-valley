# B 模块交接记录

- 负责人：B（GitHub 账号 Jane-ra；PR 链接见 PR #6）
- 职责：游戏核心规则
- 当前阶段：B-P0-03 虚拟时钟已实现并通过 14 项独立测试，PR #6 待评审合并；B-P0-11 可复现随机数已在 main。不代表 M0/P0 完成。
- 当前任务/PR：B-P0-03；分支 `feat/B-P0-03-clock`；PR #6。
- 最近更新：2026-12-13

## 当前可用功能

- `apps/web/src/gameplay/clock/clock.ts`：纯虚拟时钟，无副作用，不读取浏览器时间，不判断在线/暂停/GameMode。
- 已确认规则：新游戏第 1 天 08:00 开始；22:00 只是晚归阈值，不结束当天；午夜立即滚日并返回一次 `dayEnded`/`dayStarted` 迁移；第 7 天午夜学期结束、不创建第 8 天；睡前入睡结束当天并在次日 08:00 醒来；午夜后入睡只推进到 08:00，不重复加天。
- `isLateReturnWindow` 提供 22:00–07:59 判定，供 A 在上报进入宿舍时使用；事件触发与每日一次记账保留在 B 的 event/command 层。
- `apps/web/src/gameplay/random/RandomGenerator.ts`：可复现 PRNG（`mulberry32-v1`），支持 uint32、浮点、整数区间、子种子、洗牌与 JSON 状态恢复；已在 main，本 PR 未改动。

## 公开接口

- 本次未修改共享 contracts、`GameClock`、`GAME_STATE.md`、`GameStateReader`、App、存档接口或小游戏类型。
- 已知冲突：v1.0 `GameClock.minuteOfDay` 只允许 08:00–22:00，与本模块的午夜滚日和 22:00 后继续推进不一致。接入前需 A/B 共同确认契约变更，把范围改为 0–1439；本 PR 不擅自修改契约。
- `fractionalMinute` 是运行时进位（[0, 1)），不在公共快照中；是否持久化待 A/B 决定，恢复时适配层可置 0。

## 对其他成员的影响

- A：Application 层决定何时推进时钟（可见性、暂停、GameMode），只在游戏活跃时调用 `advanceClock`；`game.dayEnded`、`game.dayStarted`、`semester.completed` 需在状态提交成功后再发布。
- C：存档暂只需 `day` 与 `minuteOfDay`；若要求亚分钟精度恢复，需扩展快照字段。
- D：无运行时依赖，小游戏继续使用自身计时。

## 当前依赖

- `gameMinutesPerRealSecond` 必填且无生产默认值；产品倍率仍待 `docs/01-project/OPEN_DECISIONS.md` 确认，调用方必须显式传入，测试中的 `1` 仅为确定性参数。
- 睡眠地点校验、体力恢复、宿舍晚归事件、每日计数与学期奖励不在本模块，属 B 的 command 层。

## 验证

实际环境：Node.js v22.23.2（本机）；目标 Node.js 24 LTS 未验证。

- `node --experimental-strip-types --test apps/web/src/gameplay/clock/clock.node-test.mjs`：14 项通过、0 失败、0 跳过。
- 覆盖范围：初始状态、按配置速率推进、跨帧小数进位、22:00 后继续推进、午夜滚日与跨多日大 delta、第 7 天学期结束、学期结束后不再推进、睡前/睡后两种入睡、晚归窗口边界（1319/1320/479/480）、四类非法输入。
- 未执行：`tsc --noEmit`、全仓 lint、Vitest、build、GitHub CI（快照无 `node_modules` 与 Git 元数据）。
- 未验证：真实 GameState/存档集成、浏览器与真机时间推进。

## 未完成及下一步

- 契约范围修正（08:00–22:00 → 0–1439）需 A/B 确认后单独提契约 PR；在此之前 B-P0-03 不接入 Application。
- `fractionalMinute` 是否进入快照待定；存档恢复目前按 0 处理。
- 事件发布与状态提交的原子性在 B 的 command 层实现，本 PR 不含。
- PR #6 走非作者评审后合并才标 Done。
- B-P0-01/02、04/05/06/07、08/09/10/12 尚未实现；按 V1.1 与已确认的时间/课程/存档规则推进。
## B-P0-03 PR #6 复核记录（2026-12-16）

- 根据 C 的复核意见，完成最新 main 同步及工程记录路径核对。
- AI Development Log 使用仓库规定路径 docs/06-tracking/AI_DEV_LOG/B.md。
- 时钟代码经 C 复核，暂未发现阻塞性问题。
- Clock 独立测试：14/14 PASS。
- Prettier：PASS。
- ESLint：PASS。
- TypeScript typecheck：PASS。
- Web Vitest：38 项通过。
- Server Tests：4 项通过。
- Production Build：PASS。
- Shared Docs：PASS，0 errors，0 warnings。
- GameClock 公共契约范围和 fractionalMinute 快照持久化留待正式联调。
- 当前状态：等待 C 最终复验及 PR #6 合并。
