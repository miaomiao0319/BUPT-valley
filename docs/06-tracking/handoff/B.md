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

## B P0 全量交付候选（2026-12-17 · 最新补充）

- 当前交付：B-P0-01/02/03/04/05/06/07/08/09/10/11/12 独立领域实现、测试与接入指南；PR 待实际创建和非作者评审。B-P0-11 的已有代码复用，不重复修改。
- 入口：`apps/web/src/gameplay/p0/index.ts`（createGameplay、Snapshot、Reader、Commands、validateSnapshot）。`p0/README.md` 提供 App/C/D 全流程与首版配置。
- 关键产品规则：V1.1 七天、签到 +30、默认14节/3次预选挑战、成功 +20知识/+8经验、正常失败 +2经验、退出/异常/中断0；无期末考试。22点晚归不结束，午夜滚日，能量耗尽须返宿舍睡觉，学期奖章只结算一次。
- B 的候选快照含完整 PRNG、fractionalMinute、预选签到/挑战及结算收据、学期/奖章和日统计。读取前先校验；App 取得存档独占权后才中断遗留挑战，不重放奖赏；结算保存失败仅重试保存。
- A：接入真实 GameApplication、地点/模式、Zustand Factory、统一契约、挑战启动前持久化和跨标签独占。C：负责 CAS 和真实 SaveData 外层 Schema/迁移，配合保存/恢复验收。D：已有 score/outcome/status 字段可适配；只显示 B 结算收据。
- 已实际执行：Node 24.24.0 独立随机数、时钟、资源和业务测试共 73 项通过（11+14+19+29），覆盖七天全勤/全部挑战、重复或冲突结果、跨日睡眠、保存恢复、数据损坏拒绝等。独立快照不是远端真实 main。
- 真实共享 TypeBox Schema、实际 Zustand 依赖、真实 App/C/D 联调未完成；此目录只交付候选接口，内存 Store 为独立运行，不声称生产 Zustand 已实现。全仓 lint/typecheck/Vitest/build 尚待在安装依赖后实际复验，不能视为 M1/M2 验收通过。
- 候选首版决策（B 授权自行确定）：60 游戏分钟签到窗口/默认倍速1；数学09:00、体育15:00；配置地点映射；日活动和兼职各一次；饱腹0无额外惩罚；新学期恢复体力、保留其他资源；精确持久化小数时间。接口由 A/B/C/D 联合评审，不擅改公共目录。


### Final verification (2026-12-17)

- Base: 649a7b5.
- Independent tests: 73/73 PASS.
- Web tests: 81/81 PASS; server tests: 4/4 PASS.
- Prettier, ESLint, web typecheck and production build: PASS.
- Removed an unused isInt import; no business logic changes.
- Cross-module integration remains pending.


### PR #12 review fix (2026-12-17)

- Fix strict semester status validation; reject malformed input atomically.
- Separate retryable checkpoint save failure from explicit player abandonment; preserve ID, seed, state and reward invariants.
- Reviewer reproduction and requirements from C; ChatGPT generated minimal B-only changes and five independent regression tests.
- Base PR commit: 16eeb7e63f2d56842713a6f7be022e131d58e6e6
- Actual local checks: 78/78 B independent tests, format:check, lint, web typecheck, npm test, build passed.
- This does not claim actual App/C/D checkpoint integration or browser acceptance; no shared contracts changed.

## V0 集成试玩反馈复核（2026-12-20 · 当前状态）

- 基准：用户上传 main 归档 def496a5b81abcf85f260192a9f9434e6941ff43；B-P0-03/04/05/06/07/08/09/10/12 回归。正式远端 Issue/PR 编号未核实。
- 新增 B 模块 [V0 业务复核及 A/C/D 接入说明](../../../apps/web/src/gameplay/p0/V0_FEEDBACK_HANDOFF.md)，含睡觉、日终、错误码、课堂流程、暂停边界及共享文档差异；新增 v0-feedback.node-test.mjs。
- 已核实休息与睡觉为独立命令，满体力可睡，0体力仅允许回宿舍睡觉；午夜滚日、课程缺勤、日任务重置及七天学期结算符合既有规则，不重复改写业务源代码。
- A：当前原型尚无 sleep 操作入口；lifeAction 对所有失败附加地点提示（实际满体力是 ALREADY_FULL）。A 接入可信地点、时间确认、日终保存和课程挑战；D 按 action/code 展示原因及独立睡觉入口。C 配合检查点与日终写入。
- B：普通签到、挑战成功/失败奖励独立，回归验证四项游戏结果、检查点重试、幂等与无额外资源扣除。现有公开候选签名可复用，未改公共 contracts。
- 实测：Node 24.24.0 独立 B 测试 91/91（原78+新13）；未宣称真实浏览器验收。统一暂停正式接口等待 A，B 不另设暂停状态；旧设计文档差异已整理待共同更新。前三项边界可直接交接。

### Local submission checks (2026-12-20)

- Actual base: def496a5b81abcf85f260192a9f9434e6941ff43.
- Executed: B independent tests, npm ci, format:check, lint, typecheck, test, build and shared-docs: all exited 0.
- No browser acceptance or review/merge is claimed.

## B-P1-06 · 零好感双宠与最佳伙伴（2026-12-20）

B 内部入口 gameplay/p0 的 petInfo 和 commands.petAction。30 好感解锁抚摸，每只每日首次 +5；60 当日跟随，80 合照徽章，100 自动解锁猫咪挚友/汪星挚友及专属动作。跨日清次数与跟随，好感跨学期保留。PETS.md 详述规则、状态、旧档和错误码。A 负责可信距离及 3D 表现，D 负责操作与称号展示，C 配合旧档联调。内部 petId 与公共 catId、旧客户端回写策略仍待评审。B 独立 97/97，另加 V0 回归 110/110。

### Local submission checks (2026-12-20)

- Actual base: 95a8cd15ad548e9512b7981dc142b27f84021df9.
- Executed: B independent tests, npm ci, format:check, lint, typecheck, test, build and shared-docs: all exited 0.
- No browser acceptance or review/merge is claimed.

## B-P1-06 · PR #20 存档兼容复核

业务快照升级为 v2，兼容读取 v1。请 A/C 验证本地和云端写回 v2、旧端拒读与旧版本并发写入冲突。未改外层存档版本。旧档缺少互动日期，保留完整宠物记录，下一次日终正常清理。

## 2026-12-22 · B-P1-01 至 10 业务层

基于 28ab3d3，新增四课入口 createP1Gameplay、点名/请假/补签、事件、衣橱和成长查询，复用活动、兼职与双宠。见 apps/web/src/gameplay/p0/P1.md。独立业务测试和自动平衡模拟已执行。A 仍须接入新入口及存档协调，D 对齐正式挑战，C 复验真实本地及云端恢复，B-P1-10 待集成试玩。原 P0 入口保留。未标记合并。

## 2026-12-23 · V1 试玩修复（B）

基于 7ff6ca6 的本地快照。V1-01/02/03/04/06/09/13 业务实现和测试已完成，待评审与 A/C/D 联调。详见 apps/web/src/gameplay/p0/PLAYTEST.md。A 切换 createV1Gameplay 与 termTimetable，检查 pendingLesson 并处理 chooseLesson 的 offer，按 actionStamp 确认休息和用餐。D 根据 eventMarkers 和 eventBoard 处理地图及弹窗。C 复验 v4 跨端迁移、旧档备份和冲突。原四课入口保留，旧档当学期沿用原规则。真实七天试玩未执行。
补充角色切换。A/D 使用 commands.setBaseModel(id)，按 data.changed 调度保存，既有 profile.baseModelId 订阅同步渲染。四课及八课均支持，无额外存档字段。
