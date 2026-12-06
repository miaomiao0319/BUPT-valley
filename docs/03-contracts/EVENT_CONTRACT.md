# 类型安全 EventBus

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

```ts
interface GameEventMap {
  'world.sceneChanged': SceneChangedEvent;
  'world.interactionChanged': InteractionChangedEvent;
  'game.modeChanged': ModeChangedEvent;
  'game.dayEnded': DayEndedEvent;
  'game.dayStarted': DayStartedEvent;
  'course.started': CourseStartedEvent;
  'course.completed': CourseCompletedEvent;
  'player.outfitChanged': OutfitChangedEvent;
  'pet.followChanged': PetFollowChangedEvent;
  'semester.completed': SemesterCompletedEvent;
  'save.completed': SaveCompletedEvent;
  'save.failed': SaveFailedEvent;
}
interface EventBus {
  emit<K extends keyof GameEventMap>(type: K, payload: GameEventMap[K]): void;
  on<K extends keyof GameEventMap>(type: K,
    listener: (payload: GameEventMap[K]) => void): () => void;
}
```

| 事件 | 发布者 | payload 最低信息（具体签名 M0 冻结） | 消费者 |
|---|---|---|---|
| world.sceneChanged | A | previousSceneId, sceneId | App/D |
| world.interactionChanged | A | InteractionContext 或 null | App/D |
| game.modeChanged | App | previousMode, mode | A/B/D |
| game.dayEnded / dayStarted | B | semesterId, day | App/D |
| course.started | B | challengeId, courseSessionId | App/D |
| course.completed | B | challengeId, courseSessionId, RewardResult | App/D |
| player.outfitChanged | B | playerId, outfitId | App/A/D |
| pet.followChanged | B | catId, following | App/A/D |
| semester.completed | B | SemesterResult | App/D |
| save.completed / failed | App/C（明确唯一发布者） | saveId、仓储/版本或 error | D |

发布者只在提交成功后发布事实。Command 请求操作，Query 读取，Event 通知，Zustand 订阅常规状态。禁止 EventBus 传递扣钱命令、每帧坐标、依赖订阅顺序或重放历史奖励；取消订阅、异常隔离、清理生命周期必须实现。消费者失败不能回滚已提交业务；关键业务由命令同步结果而非事件驱动。
