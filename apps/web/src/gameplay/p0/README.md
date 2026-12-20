# B P0 核心业务交付（V1.1）

该目录实现 B 的独立领域层，不依赖 React、World、IndexedDB、小游戏组件或网络，不是已经冻结的公共 contracts。真实 App/World 接入和共享 TypeBox Schema 尚待联合评审。接口为当前内部分层实现，集成时应以 A 协调出的正式接口为准。

## 功能与任务

| 任务 | 本次交付 |
|---|---|
| B-P0-01 | 初始角色、时钟、资源、课程、学期、日统计和长期档案 |
| B-P0-02 | 唯一写入、深冻结 Reader、只读订阅、提交后事件；可注入 Zustand Vanilla Store |
| B-P0-03/04 | 复用时钟和资源纯函数，联入命令、午夜及耗尽兜底 |
| B-P0-05/06 | 课表校验、低频挑战预选、签到、唯一 ID、接受与放弃 |
| B-P0-07 | 胜负/结束原因校验、原始分数、结算收据、双层幂等 |
| B-P0-08 | 食堂、宿舍、活动、兼职、日统计和基础任务进度 |
| B-P0-09 | 第七天自动结算、单科/综合/留级纪念奖章、新学期 |
| B-P0-10 | JSON 快照、恢复前检查、独占接管后的中断处理 |
| B-P0-11/12 | 复用 PRNG、业务闭环与异常测试 |

B-P0-02 的生产 Zustand 依赖由 A 协调；当前独立实现使用可替换的内存 Store，不能将其称为实际 Zustand 或与真实 App 对接完毕。

## 使用及 App 集成顺序

```ts
import { createGameplay } from './gameplay/p0';
const created = createGameplay({ nickname: '北邮er', seed: 123 });
if (created.ok) {
  const gameplay = created.data;
  // A 仅在 EXPLORING、前台且可推进时调用；B 会拒绝挑战期间推进。
  gameplay.advanceTime(1000);
  console.log(gameplay.stateReader.getState());
}
```

实际 Zustand 接入示例（A 安装/审核依赖后执行）：
```ts
import { createStore } from 'zustand/vanilla';
import { createGameplay, type Snapshot } from './gameplay/p0';
const created = createGameplay({}, {
  storeFactory: (initial) => createStore<Snapshot>(() => initial),
});
```
外部只使用 stateReader、commands、getSnapshot；不保留可写 Store 引用。事件订阅异常不会回滚已提交状态；事件不是持久化指令。A 持有可信当前 locationId 并进行真实场景范围/模式检查，不能直接信任 UI 入参。

### 课堂 / 自动保存

1. App 调用 `checkIn(sessionId, context)`；检查窗口和地点，扣体力15、饱腹5；知识 +30 截断。offer 为 true 时展示选择。普通签到返回后可安全保存。重复签到不改状态。
2. 选择放弃时调用 `skipChallenge`。选择挑战时调用 `acceptChallenge`，得到含四个身份 ID、randomSeed、difficulty、durationSeconds、target2048 的配置，内存中先预留同一个挑战（候选检查点状态为 in-progress）；App 暂停校园并使用 C 仓储持久化该快照。只有 C 确认写入后才消耗已持久化的机会并启动；保存失败时调用 `retryChallengeCheckpoint(challengeId)` 得到原配置，重试同一快照，不更新 ID/随机种子、不扣资源、不发启动事件、不启动 D。
3. C 写入成功且 App 持有存档独占权后，调用 `confirmChallengeCheckpoint(challengeId)` 并且只启动一次 D。它不是磁盘检测器，必须由 App 在 C 确认后调用。
4. 对接当前 D 的候选 Manager：保留 D 的 defaults，options.seed = randomSeed，options.target = target2048，options.duration = durationSeconds ?? defaults.duration。2048 不读取 runner duration；D 接受 challengeId/courseSessionId/courseId/gameId。
5. D 的 ChallengeResult 原样提交 `settleMiniGame`。2048 成功/completed、失败/completed；跑酷 success/timeout 且有效 elapsedMs = durationSeconds * 1000，碰撞 failure/completed（终点碰撞也失败）。score 为非负整数：2048 累计合并分；跑酷越过障碍计数。D Manager 会舍入 elapsedMs。挑战失败/技术异常/退出不撤回签到。成功知识 +20/经验 +8，正常失败经验 +2，其他 0。普通原始分不分档。重复相同结果返回原收据，不触发事件；冲突结果拒绝。
6. App 立即保存奖励和结算记录，C 确认后显示已保存；失败仅重试保存。读档、手动保存、删除/切档期间的互斥与失败反馈由 App/C 负责；不得持久化半局棋盘或跑酷状态。
7. 仅当玩家明确选择主动放弃，且 App/C 已排除未决写入或冲突时，调用 `abandonPendingChallenge(challengeId, 'player-abandoned')` 终止尚未确认检查点的会话，保留签到、消耗挑战机会；App 仍应保存终态。其他原因（包括保存失败、旧的无理由调用）拒绝且不改变状态。D 的“重试保存”不调用放弃命令；保存失败/写入结果未决/CAS 冲突由 App/C 处理，不能盲目重置。已经确认启动的会话由 D abort/error 结算，不可改写为未启动。

### 存档恢复

- `getSnapshot` 返回独立纯数据；状态包括 modelVersion 2（读取 v1 后在副本上升级）、实际课表、预选记录、PRNG seed/state、fractionalMinute、奖励记录、档案。
- `validateSnapshot(input)` 无副作用；检查数据类型、课表顺序、引用、资源、时间、挑战状态、知识重算、奖励收据、PRNG 轨迹、学期结果及奖章。不是防用户篡改的安全认证。
- A/C 先读取、校验、准备世界场景和落点、取得独占权，确定没有另一标签页正在挑战，再调用 `restoreSnapshot(snapshot, true)`。其中 true 是 App 已取得权限的声明，不是 B 自己完成了标签锁；中途失败不得替换原会话。
- `in-progress` -> `interrupted`，已签到知识/资源保留，旧结果拒绝。未启动 offer -> skipped。恢复过程不重放 reward/事件。App 对上述中断转换发起安全自动保存。
- C 仍负责 SaveData 外层 schemaVersion/contentVersion/localRevision、CAS 和迁移；B 的 modelVersion 是业务内部版本，不替代外层版本。A/C 必须联合验证真实仓储。

### 生活 / 学期

- `enterLocation` 统计探索、在 22:00–07:59 进入宿舍每游戏日提示一次晚归（A/D 实际呈现给宿管阿姨打电话的事件）。体力为零仅允许世界移动及宿舍睡眠，其他资源活动拒绝。
- `rest`、`buyFood('meal', context)`、`campusActivity`、`campusPartTime` 先查位置与余额；兼职/活动各每游戏日一次。基础任务统计前三类：签到、吃饭、休息，按日每类计一次，无额外奖励或强制任务。
- 睡觉时 App 传入确认操作时观察到的 day/minuteOfDay，重复旧时点命令拒绝。22 点不结束；0 点滚日；0–07:59 入睡跳到当日08点，其他情况次日08点。体力恢复100。第七天结束后自动生成一次奖章，未学满不阻碍下一学期。无考试。
- `startNextSemester` 保留个人档案、服装、宠物占位、历史奖章、经验、邮币、饱腹，恢复体力100；课程、签到、挑战、每日统计重置。只能在结算完成后调用。

## B 本次自行确定的首版参数（供 A/C/D 通知及试玩）

- 1 虚拟分钟/现实秒；签到从课前 10 分钟开放，结束时间按配置截断至课程结束。领域默认开课后 60 分钟关闭；当前集成试玩的新游戏配置为开课后 11 分钟关闭，即 09:00 的课程在 08:50 至 09:10（含）可签到。已有存档保留其保存的窗口配置。P0 每天 09:00 数学、15:00 体育，各 60 分钟，位置 teaching/activity。默认地点 dorm=north-dorm-a、cafeteria=flavor、activity=activity。配置可覆盖，正式地图 ID 由 A 映射。
- 首次开局或新学期开始、尚未行动时可编辑课表；进入游戏进度后锁定，避免刷新/编辑刷挑战。1～2 节/日，仅 P0 开放科目，默认14节/3次，缺少挑战则优先补足，不可达给警告。
- 2048 目标2048，无时限；跑酷45秒；固定难度1，scoreRulesVersion=1；先不增加难度档和 P1 随机签到。
- 饱腹0不额外增加未定惩罚；兼职、活动每日各一次；新学期恢复体力、其他个人资源继承。精确保存 fractionalMinute。未实现 P1/P2。
- 最终共享字段、事件 payload、真实/Zustand Store 接入以及 C 的独占锁由成员联合评审，不能以本文件证明 A/C/D 已批准。

## 独立测试

Node 24：在仓库根目录执行：
```powershell
node --test apps/web/src/gameplay/random/RandomGenerator.node-test.mjs apps/web/src/gameplay/clock/clock.node-test.mjs apps/web/src/gameplay/resources/resourceSystem.node-test.mjs apps/web/src/gameplay/p0/gameplay.node-test.mjs
```

## PR #12 评审修复

- 学期状态使用严格字符串字面量比较，仅接受 active / completed。非法数组、对象、数字、布尔值、null、未知字符串在 validateSnapshot / restoreSnapshot 阶段拒绝；失败保留原会话。
- 挑战接受后只是同一 ID/种子的待保存预留；快照的 in-progress 表示若该快照实际写入成功，恢复时必须中断旧挑战。C 保存失败时 App 使用 retryChallengeCheckpoint(challengeId) 取得同一配置并重试保存，不修改资源、PRNG、记录，不发启动事件，不启动 D。
- C 确认成功后才调用 confirmChallengeCheckpoint；重复确认不重复发启动事件。明确玩家主动放弃才允许 abandonPendingChallenge(id, 'player-abandoned')，保留签到、不发奖励；已确认启动后仍走 D 的 aborted/error 正常结算。
- App/C 负责区分技术失败、明确放弃、写入未决及 CAS 冲突；写入未决或冲突时不能盲目放弃或重置，应先核实最新持久化状态。D 的“重试保存”按钮只能使用重试路径。未修改共享契约或其他成员代码。
