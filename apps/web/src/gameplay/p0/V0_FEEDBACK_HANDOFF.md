# V0 试玩反馈 · B 业务复核与接入交付

日期：2026-12-20。基准：用户提供的 main ZIP，归档标识 `def496a5b81abcf85f260192a9f9434e6941ff43`。范围：B-P0-03/04/05/06/07/08/09/10/12 的 V0 回归。未访问远程 Issue/PR，未修改 A/C/D、公共 contracts 或存档格式。以下是已实现业务接口，不是新冻结的共享契约。

## 1. 先交 A：睡觉、休息、日终

已在真实 main 快照中核实 `gameplay.ts`、`clock/clock.ts`、`resources/resourceSystem.ts`；本轮不重复实现，新增独立回归锁定这些行为。

| 操作 | 允许条件及效果 |
| --- | --- |
| 休息 `commands.rest({locationId})` | 雁北园 A 区默认 ID `north-dorm-a`；0 < energy < 100；+30 体力（上限100），-5 饱腹（下限0）；不推进时间，不结束当天；成功计入当日 rests |
| 睡觉 `commands.sleep({locationId}, {day, minuteOfDay})` | 正确宿舍、学期未结束、无待处理挑战、时间版本一致；体力为 0、100 都允许；恢复体力100，不改饱腹、邮币、经验和课程知识 |
| 22:00 | 晚归窗口开始，进入宿舍通过 `enterLocation` 每游戏日最多触发一次 `dorm.lateReturn`；并非日终 |
| 睡觉时为 08:00–23:59（第1–6天） | 日期+1，次日08:00，旧日未签到场次标 absent、预选未签到挑战标记 missed，新日任务计数清零，已签到/已结算奖励保留 |
| 午夜自动跨天 | 日终只产生一次 dayEnded/dayStarted；第1–6天进入下一日00:00。00:00–07:59 再睡只推进至当日08:00，不重复加天 |
| 第7天结束 | 自动或睡觉完成学期时只生成一次 semester.completed 和成就；无第8天；`startNextSemester` 只允许已结算学期，重置课程和日任务，保留历史与长期资源、体力100 |
| 体力0 | 拒绝休息、用餐、课程与活动；允许世界移动、进入宿舍和睡觉；A 须引导回宿舍，D 展示原因 |

基础每日任务：签到、吃饭、休息，各类成功至少一次即完成，不因睡觉自动勾选，不额外发奖；旧日记录保留用于学期统计。睡觉与休息不是同一命令。

### A 实际接入

最新 `apps/web/src/app/PrototypeIntegration.tsx` 的操作区只有用餐/休息等按钮，没有 sleep 调用；`CampusLayout.ts` 中雁北园 A 区 ID 已与 B 默认一致。无需改 B 的地点规则或去掉体力满判断。

- App 从实际世界交互范围获取可信 locationId；D 不能直接指定地点。睡觉按钮不能以 energy === 100 为禁用条件。
- 睡觉确认时暂停校园时间、锁定重复操作并捕捉当前 day/minuteOfDay，确认后复核位置与当前会话，然后调用：

```ts
const { day, minuteOfDay } = gameplay.stateReader.getState().clock;
// 这个时点在打开睡觉确认、冻结时钟之后；确认操作复用同一时点，不每次点击重采。
const result = gameplay.commands.sleep({ locationId }, { day, minuteOfDay });
if (result.ok) {
  // result.data.clock 是新时钟；semesterResult 非 null 时进入学期结算。
  // A 协调世界与模式，为已完成日终串行持久化一致快照。
}
```

- 拒绝 STALE_CLOCK 时保留当前会话，重新发起确认；不能偷偷重试一次 sleep。确认弹窗/存档状态由 A 管理；C 写入失败只重试保存，避免重复跨天。
- 日终后显示新日课表/任务；第7天进入学期结算，不继续探索旧学期。D 只展示 stateReader、实际结果及学期统计。A 确认启动下一学期后调用 `commands.startNextSemester()`，再保存。
- A 实际进入宿舍时上报 `enterLocation`，根据 lateReturn 事件触发电话提示；不要在每帧显示或每次点击休息时重放。

## 2. 交 A/D：失败原因和提示

已定位试玩误导：`PrototypeIntegration.tsx` 的 `lifeAction` 无论 B 返回何种失败，都追加“请前往风味餐厅/雁北园 A 区”。正确宿舍且体力100的实际 B 错误是 ALREADY_FULL，并非 WRONG_LOCATION。A 的 `checkIn` 同时筛地点、时间及 pending，筛不到便给同一提示，可能在调用 B 前丢失真实原因；建议传入玩家所选/明确目标的 sessionId，按 B code 展示，不自行重写规则。没有 sessionId/没有可靠位置时可使用 App 的导航提示，不能伪称 B 返回错误。D 依据 action + code 显示，不解析 message。

### 玩家可见业务错误

| error.code | 含义 / D 建议提示 |
| --- | --- |
| WRONG_LOCATION | 与课程或生活目标的可信地点不符；前往实际对应地点 |
| INVALID_LOCATION | enterLocation 上报的地点 ID 无效；场景尚未就绪，重新定位 |
| ALREADY_FULL | rest：体力已满，可直接睡觉；buyFood：饱腹已满 |
| INSUFFICIENT_ENERGY | 体力不足；若为0引导回宿舍睡觉 |
| INSUFFICIENT_COINS | 邮币不足 |
| INSUFFICIENT_CAMPUS_EXP | 校园经验不足 |
| UNKNOWN_FOOD | 对应食物不存在 |
| DAILY_LIMIT | 当日该行为次数达到上限 |
| UNKNOWN_SESSION | 课程场次不存在，请刷新课表 |
| ATTENDANCE_CLOSED | 尚未到签到时间、超过窗口或场次已缺勤；不等于地点错误 |
| CHALLENGE_BUSY | 先完成/拒绝待处理挑战 |
| CHALLENGE_NOT_OFFERED | 当前场次没有可接受的挑战机会 |
| CHECKPOINT_REQUIRED | 尚未持久化启动检查点；不得启动/结算 |
| CHALLENGE_NOT_PENDING | 没有匹配的未确认检查点 |
| UNKNOWN_ACTIVE_CHALLENGE | challengeId 无匹配进行中记录 |
| CHALLENGE_NOT_ACTIVE | 挑战已中断/未处于可结算状态 |
| EXPLICIT_ABANDON_REQUIRED | 放弃必须明确确认，保存失败不应走此命令 |
| INVALID_RESULT | 四个 ID、结果、耗时或原始分校验不通过 |
| RESULT_CONFLICT | 同一挑战已结算但重复结果不同，保留原奖励 |
| SAVE_OWNERSHIP_REQUIRED | 未取得活动存档独占权，不能恢复 |
| STALE_CLOCK | 日/时间已变化，请重新确认睡觉 |
| SEMESTER_COMPLETED | 学期已结束，请查看结算 |
| SEMESTER_NOT_COMPLETED | 学期尚未结束 |
| SEMESTER_LIMIT | 已达支持的学期记录上限 |
| TIMETABLE_LOCKED | 游戏进度开始后不可编辑本学期课表 |

注意：重复签到、重复相同挑战结果 **不是失败**，返回原收据/知识并不重复提交。签到 `duplicate:true` 时显示“已签到”，不要重复播放奖励或弹挑战。课堂失败 outcome 是合法游戏结果，而不是命令失败。位置校验优先于满体力校验；正确宿舍才会得到 ALREADY_FULL。暂停/隐藏、存取档等模式级拒绝由 A 处理，不冒充 B 错误。

### 参数、内部和恢复类其余错误（给 A/C/D 调试或安全回退）

| code | 含义 |
| --- | --- |
| INVALID_ACTION / UNKNOWN_RESOURCE_ACTION | 不支持的资源或业务行为 |
| INVALID_RESOURCE_STATE / INVALID_RESOURCE_DELTA | 资源状态或变更量非法 |
| INVALID_CLOCK / INVALID_CLOCK_CONFIG / INVALID_DELTA / INVALID_FRACTIONAL_MINUTE | 时钟、倍率、现实增量、小数累积非法 |
| INVALID_INITIALIZATION / INVALID_PROFILE / INVALID_RULES / INVALID_ID | 初始化异常、角色档案、配置、生成身份 ID 非法 |
| REENTRANT_COMMAND | 提交/通知期间发生重入写命令 |
| INVALID_TIMETABLE / INVALID_COURSE / EMPTY_COURSE / INVALID_SESSION / INVALID_DAILY_SESSION_COUNT / TIMETABLE_OVERLAP | 课表、课程、空课程、场次、每日节数或重叠时间无效 |
| INVALID_SNAPSHOT / INVALID_SEMESTER_CLOCK / INVALID_SEMESTER_HISTORY / INVALID_SEMESTER_RESULT | 快照结构、学期时钟、学期历史或结算无效 |
| INVALID_COURSE_STATE / INVALID_SESSION_RECORD / INVALID_ATTENDANCE / INVALID_KNOWLEDGE | 课程状态、场次记录、签到或知识重算不一致 |
| INVALID_CHALLENGE / INVALID_CHALLENGE_PLAN / INVALID_RANDOM_SEQUENCE / INVALID_REWARD | 挑战配置、预选、随机状态轨迹或奖励数据无效 |
| INVALID_DAY_RECORD / INVALID_BADGES | 日记录或成就数据无效 |

恢复错误应提示存档无效并保留原会话，由 A/C 记录具体 code；不要输出内部堆栈。上述为实际 B 源码错误码，公共 ERROR_CODES 尚未同步。C 的 SAVE_CONFLICT 等仍属于仓储，不混成业务拒绝。

## 3. 交 A/D：正式课堂流程

默认课表 7 天、每日09:00数学（teaching）/15:00体育（activity），每节60游戏分钟。签到窗口为 `[startMinute, min(endMinute,startMinute+checkInWindowMinutes))`（默认倍率1游戏分钟/现实秒、窗口60游戏分钟即约60现实秒；实际使用配置）。只预选3/14场次有挑战，课表自定义时按既有算法选择且不随刷新重抽。练习游戏不调用 B settleMiniGame。

| 业务 | 资源/知识奖励 |
| --- | --- |
| 首次有效签到 | -15体力、-5饱腹、+30该科知识（实际增量截断）；不发校园经验 |
| 普通未预选课程 | 签到后结束，无挑战 |
| 预选课程且有效签到 | 返回 offer:true，玩家选择接受或放弃 |
| 正式挑战成功 | +20该科知识（截断）、+8校园经验 |
| 正式挑战正常失败 | +0知识、+2校园经验 |
| 主动退出/技术异常/中断 | +0知识、+0校园经验，不撤销签到及其已扣资源 |
| 重复签到/重复相同结算 | 不再扣资源、不再增加知识/经验、不重复事件；冲突结果拒绝 |

D结果：2048 默认目标2048、无时限；score=累计合并分；达到目标 success/completed、无法移动 failure/completed。跑酷45秒，score=越过障碍数；无碰撞到规定时长 success/timeout（elapsedMs 精确45000，配置可变），碰撞 failure/completed（含终点碰撞）。退出 failure/aborted，异常 failure/error。四个ID全匹配、score/elapsedMs 非负安全整数；B 校验必要边界，不等价于逐帧反作弊。

A 当前原型已按 checkIn → accept → writeCheckpoint → confirm → manager.start → settle → 保存串起主要路径，需正式校正：
1. 签到后安全点及时保存（包括普通课及拒绝挑战）；选择接受时 `acceptChallenge(sessionId)` 预留 ID/随机种子/快照，保存成功前不得运行 D。
2. 已知检查点写入失败保留原预留，使用 `retryChallengeCheckpoint(challengeId)` 原配置，重试同一份业务快照；原型已重试保存同一状态，正式接口可显式核验 retry 命令。成功后由 A 调用 `confirmChallengeCheckpoint`，只启动一次 D。该命令并非存储确认器，C 才是持久化成功事实来源。
3. 只有玩家明确主动放弃，且已排除未决写入/冲突，使用 `abandonPendingChallenge(id,'player-abandoned')`；不能拿技术失败当主动退出。冲突先走 C 的重读/取消与独占处理。
4. D 原始结果由 App 提交一次 `settleMiniGame`；展示 B RewardResult 的 knowledgeGained/campusExpGained；仅重试保存，不重放结算。A 实际启动失败/异常须走明确清理或错误结算，并释放/恢复锁和模式。
5. 已写入检查点重载后独占恢复，中断旧挑战、不续半局、迟到旧结果不可再发奖；C 写入中断状态。完整真实 A/C/D 浏览器联调仍待验收。

## 4. 暂停等待 A，不另建第二套状态

A 的现有 `GameApplication.ts` 已注入 GameplayClockPort：仅 EXPLORING + visible 时传入 active delta，模式及 visibilitychange 重置 previousTime。B advanceTime 接收现实活跃增量，不读取系统时钟、不会自动离线推进；offered/in-progress 时 B 自身拒绝时间推进。独立测试锁定 0 delta、挑战冻结、恢复仅消费新活跃时间。**未验证统一暂停的实际浏览器行为，也未改 A 的接口。**

A 确认正式统一暂停端口后：App 必须统一控制时钟、世界输入、D 暂停/恢复及普通业务命令，隐藏/暂停期间不调用 advanceTime 或资源活动，回前台丢弃隐藏 delta；不新增 B 私有 pause boolean。明确睡觉确认和挑战结算等受控事务例外（允许由 App 执行，但不恢复自由探索计时）。用跨签到截止窗口的隐藏/恢复测试确认没有缺勤、扣资源或任务更新；菜单关闭、小游戏恢复、日终/读取/异常恢复均要验证。A 通知正式签名后 B 补接口适配与集成测试。

## 5. 设计文档差异清单（待联合更新，不改共享文档）

| 当前文件（旧 v1.0 口径） | 需要对齐的现行实现/团队决策 |
| --- | --- |
| docs/01-project/GAME_DESIGN.md：核心循环、时间、课程/奖励表 | 22:00 仅晚归；午夜/睡觉日终；休息与睡觉不同；3/14预选；签到独立+30；挑战成功+20/+8、正常失败0/+2；2048无时限目标2048，跑酷45秒无碰撞；不设P0额外期末考试；当前规则无退还 |
| 同文件：资源、活动、基础任务 | 资源初始/费用沿原表；睡觉恢复100，零体力回宿舍睡觉；饱腹0暂无额外惩罚；活动/兼职每天各一次，基础任务签到/用餐/休息三类；首版参数来自既有 B P0 候选，平衡仍可试玩校准 |
| docs/01-project/OPEN_DECISIONS.md | 标注本轮可复用的已实现参数，与尚需正式冻结的参数/暂停接口分开；P1补签/室友代签等不冒充已实现 |
| docs/03-contracts/GAME_STATE.md、SAVE_SCHEMA.md | minuteOfDay 0..1439（完成学期停在最后合法分钟），fractionalMinute 精确持久化；实际预选/签到/挑战/收据/日记录/奖章；C 外层版本、B modelVersion 独立；兼容迁移 A/C 确认 |
| docs/03-contracts/GAMEPLAY_INTERFACE.md | P0 checkIn、accept/confirm/retry/abandon、settle、sleep(location,expected)、startNextSemester；按实际 Result 签名共同冻结 |
| docs/03-contracts/MINIGAME_INTERFACE.md | durationSeconds nullable；result 四ID + outcome/status/score/elapsedMs；RewardResult 实际增量非三档；检查点/退出/中断策略 |
| docs/03-contracts/ERROR_CODES.md | 区分 WRONG_LOCATION、INVALID_LOCATION、ALREADY_FULL 等本文件代码；统一 Result 由 A/B/C/D 评审，不以文档旧枚举吞掉业务原因 |
| docs/02-architecture/CORE_WORKFLOWS.md | 日终阈值从22改午夜/睡觉；签到/检查点/结算分别安全保存；重复相同结果回原收据；学期奖章一次 |
| docs/03-contracts/APPLICATION_INTERFACE.md | 统一模式/暂停端口待 A 明确；活跃时间注入、隐藏重置、受控事务保持暂停 |

其他 P1/P2 特性（室友代签、更多课程、账号、联机）不在本轮已实现范围。旧期末分数、三档奖励等不会在未确认契约前被悄悄恢复。

## 6. 本次验证与接收顺序

在上述 main ZIP 解压的隔离目录用 Node 24.24.0 运行：

```powershell
node --test apps/web/src/gameplay/random/RandomGenerator.node-test.mjs apps/web/src/gameplay/clock/clock.node-test.mjs apps/web/src/gameplay/resources/resourceSystem.node-test.mjs apps/web/src/gameplay/p0/gameplay.node-test.mjs apps/web/src/gameplay/p0/v0-feedback.node-test.mjs
```

91/91 通过（原78 + 本轮13），新增涵盖满体力睡觉、跨日缺勤和计数、晚归及午夜后睡眠、学期一次结算、精确业务错误、普通签到、两游戏胜负和奖励独立、检查点重试与重复结算、挑战期间时间冻结。无新增依赖。本轮未执行真实浏览器/真实远端 PR 复验；本地尝试 npm ci --offline --ignore-scripts，因缓存缺少 zod-validation-error 安装失败（ENOTCACHED）；因此未执行全仓 lint、typecheck、Vitest、build，以用户实际提交脚本运行结果为准。

A 先接收第1/3/4节、D 接收第1/2/3节、C 接收日终和挑战保存边界；前三项业务层已核实，可直接接入，不等待统一暂停接口。第4项正式适配等待 A；第5项待联合更新。
