# GameState 与业务数据契约

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

B 权威写入，其他模块只读。以下代码为设计签名，不是已编译文件；所有外部 JSON 类型由 Schema 推导。P1 未启用字段统一空集合/默认值而非任意缺失。

```ts
interface GameState {
  profile: PlayerProfile;
  clock: GameClock;
  resources: PlayerResources;
  semester: SemesterState;
  courses: CourseState;
  events: EventState;
  inventory: InventoryState;
  pets: PetState;
  achievements: AchievementState;
  random: RandomState;
}
interface PlayerProfile {
  playerId: string;
  nickname: string;
  baseModelId: string;
  equippedOutfitId: string;
}
interface PlayerResources {
  energy: number; // 0..100
  hunger: number; // 0..100, higher = fuller
  coins: number; // integer >= 0
  campusExp: number; // integer >= 0
}
interface GameClock { day: number; minuteOfDay: number }
interface CourseSession {
  sessionId: string;
  courseId: string;
  day: number;
  startMinute: number;
  endMinute: number;
  locationId: string;
  kind: 'regular' | 'final';
}
interface CourseProgress {
  courseId: string;
  knowledge: number;
  finalExamScore: number | null;
}
interface SessionRecord {
  sessionId: string;
  attendance: 'pending' | 'attended' | 'absent' | 'makeup';
  challengeStatus: 'not-started' | 'in-progress' | 'completed' | 'aborted';
  bestScore: number | null;
  rewardGranted: boolean;
}
```

## 子结构字段（设计要求，具体集合形态 M0 联合冻结）
| 类型 | 字段/语义 |
|---|---|
| CourseDefinition | courseId、名称、gameId、课程规则配置引用；静态模板 |
| CourseState | 玩家实际课表（含自定义名称和时间）、CourseProgress、SessionRecord、挑战/结算记录、补签记录 |
| SemesterState | semesterId、semesterNumber、进行/完成状态、SemesterResult 或 null、已结算标志；日终幂等标识 |
| SemesterResult | 学期ID、各科出勤/平时/期末/总成绩、综合评价、任务/探索/活动统计、奖章纪念品 |
| EventState | 实例ID、模板ID、状态、选项、触发/冷却时间、奖励标记、基础任务记录 |
| InventoryState | itemId/数量、已解锁 outfitId 集合、补签卡兑换与使用标记（归属只选一处，不重复维护） |
| PetState | catId、affinity 0..100、每日投喂计数、当日跟随状态 |
| AchievementState | 成就、奖章、纪念品、领取记录 |
| RandomState | seed 及实际 PRNG 内部状态（只存 seed 不足以恢复） |
| GameStateSnapshot | GameState 持久化纯数据投影，不包含 Store 方法、临时挑战运行对象；未结算挑战恢复策略明确 |

## 约束
UUID 用于运行生成的玩家/存档等实体；配置 ID 为稳定字符串（不强制 UUID）；courseSessionId 指向 CourseSession.sessionId，不是独立 ID。实际课表进入存档；时间整数游戏分钟、day 1..7，480..1320；累积小数时间避免逐帧取整。资源/知识/好感范围校验，有限数值，邮币经验非负整数，课程引用存在、时间无重叠，奖励不重复。初值及公式见 [GAME_DESIGN](../01-project/GAME_DESIGN.md)。学期结束保留已生成结果，恢复时不重新发奖励。

TypeBox 例（包名由原型确定）：
```ts
const PlayerResourcesSchema = Type.Object({
  energy: Type.Number({ minimum: 0, maximum: 100 }),
  hunger: Type.Number({ minimum: 0, maximum: 100 }),
  coins: Type.Integer({ minimum: 0 }),
  campusExp: Type.Integer({ minimum: 0 })
}, { additionalProperties: false });
type PlayerResources = Static<typeof PlayerResourcesSchema>;
```
Schema 约束与业务交叉引用验证分别测试。所有嵌套只读订阅，不暴露 setState；不得通过返回对象修改原状态。
