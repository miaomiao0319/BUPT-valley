# B 业务接口与命令

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

```ts
interface GameplayInterface {
  initializeNewGame(config: NewGameConfig): Result<void>;
  getSnapshot(): GameStateSnapshot;
  restoreSnapshot(snapshot: GameStateSnapshot): Result<void>;
  advanceTime(realDeltaMs: number): void;
  readonly stateReader: GameStateReader;
  readonly commands: GameCommands;
}
interface GameStateReader {
  getState(): DeepReadonly<GameState>;
  subscribe(listener: (state: DeepReadonly<GameState>,
    previousState: DeepReadonly<GameState>) => void): () => void;
  // React useStore 所需只读 API（含 getInitialState）在 M0 验证。
}
interface GameCommands {
  buyFood(foodId: string, context: InteractionContext): Result<PurchaseResult>;
  startCourse(sessionId: string, context: InteractionContext): Result<MiniGameConfig>;
  settleMiniGame(result: MiniGameResult): Result<RewardResult>;
  sleep(): Result<DayEndResult>;
}
```
DeepReadonly、NewGameConfig（昵称/角色/预设或编辑课表）、PurchaseResult（实际资源变化）、DayEndResult（次日/学期结算）完整定义 M0 联合冻结。同步命令默认原子业务提交，正常拒绝 Result。App 只在允许模式推进时间，睡觉地点由 App/B 联合验证，不能信任 UI。Zustand 只读订阅、禁止 setState 外泄；快照是纯数据。

| 命令 | 阶段 | 前置条件和成功行为 |
|---|---|---|
| buyFood | P0 | shop/foodId合法、邮币足够；扣费恢复饱腹，实际变化受上限 |
| rest | P0 | 宿舍、资源/规则合法；恢复体力 |
| sleep | P0 | 宿舍及当前日可结束；幂等进入次日或结算 |
| startCourse | P0 | 场次、时间、地点、资源、挑战状态合法；普通签到、唯一 challengeId |
| settleMiniGame | P0 | 验证挑战/场次/游戏类型、原始分数、终止状态；一次性结算，实际奖励 |
| finishSemester / startNextSemester | P0/P1 | 第7天/合法结束状态；成绩、奖章、保留规则；幂等 |
| checkIn | P1 | 点名窗口、教学楼、未签到 |
| redeemMakeupCard / useMakeupCard | P1 | 60经验初始、每学期一次兑换/使用，仅普通缺席 |
| resolveEvent | P1 | 实例/选项/触发条件、未领奖；结算一次 |
| feedCat / requestCatFollow | P1 | 猫粮、每日上限、好感阈值；B 发跟随事件 |
| buyOutfit / equipOutfit | P1 | 合法物品及价格/解锁；更新 B 状态，A 表现 |

补充命令签名、基础任务接口及规则细节在 M0/P1 对应阶段冻结。所有失败不产生部分变更；事件只在成功提交后发；历史存档恢复不重放奖励。分数映射、资源、时间见 GAME_DESIGN；重试及取消策略 TBD。测试包括边界、重复调用、日终并发、完整七天、无真实 World 依赖。
