# D 小游戏输入、输出、生命周期

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

```ts
interface MiniGameConfig {
  challengeId: string;
  courseSessionId: string;
  courseId: string;
  gameId: '2048' | 'runner' | 'snake' | 'word-whack';
  durationSeconds: number;
  difficulty: number;
  randomSeed: number;
  kind: 'regular' | 'final';
}
interface MiniGameResult {
  challengeId: string;
  courseSessionId: string;
  gameId: MiniGameConfig['gameId'];
  score: number;
  elapsedMs: number;
  status: 'completed' | 'aborted' | 'timeout' | 'error';
}
interface RewardResult {
  challengeId: string;
  level: 'participated' | 'standard' | 'excellent' | 'none';
  knowledgeDelta: number;
  campusExpDelta: number;
}
interface MiniGameInterface {
  initialize(config: MiniGameConfig): Promise<void>;
  start(): void;
  pause(): void;
  resume(): void;
  abort(): void;
  onFinished(listener: (result: MiniGameResult) => void): () => void;
  dispose(): void;
}
```

CREATED→READY→RUNNING↔PAUSED→COMPLETED/TIMEOUT/ABORTED/ERROR→DISPOSED。订阅在 start 前注册，最多一次终止回调；dispose 幂等，清理 RAF、timer、监听和 canvas；暂停不计入活动耗时。App 独占模式与输入；D 不推进个人游戏时间，不修改资源。B 生成 challengeId，保存关联场次；校验分数（各游戏范围 TBD，英语错点可能为负）、计时、状态，完成奖励幂等。正常限时到达是否标 timeout 或 completed 的统一语义须 B/D 原型确认（不要将正常结束误判无奖励）；中止/异常不发完成奖励，重试及成本返还 TBD。

| 游戏 | 阶段 | 技术 / 测试 |
|---|---|---|
| 2048 | P0 | React CSS Grid；合并一次、移动、随机生成、计分、结束 |
| runner | P0 | Canvas 2D；单跳、障碍、碰撞、计分、暂停 |
| snake | P1 | Canvas 2D；网格、增长、碰撞、种子、计分 |
| word-whack | P1 | React CSS Animations；词库分类、错点、计时、随机生成 |
| gomoku | P2 | 独立联机 UI，不复用个人课程奖励接口；服务器权威 |

D 提供 MiniGameManager/Registry 统一生命周期，规则与渲染分离，可用种子重现测试。正式结果 UI 显示 B 的 RewardResult，不自行计算等级。原始奖励档见 GAME_DESIGN。
