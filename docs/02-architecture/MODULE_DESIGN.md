# 模块内部设计

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

| 模块 | 主要组件 | 职责与独立验收 |
|---|---|---|
| A Application | bootstrap, GameApplication, GameSession, GameModeManager, InputManager, EventBus, SaveCoordinator, Interaction/CourseCoordinator（可为函数） | 组合、生命周期、场景/课堂/存档流程；Mock 注入；模式唯一权威 |
| A World | WorldRuntime/GameLoop、Renderer/Scene/Camera、PlayerController、PhysicsWorld、Sensor、MapLoader、AssetCache、Cat/RemotePlayer、debug | 固定步长物理与渲染解耦，合法位置快照；真实浏览器可移动碰撞切换 |
| B Gameplay | GameStore、commands、time/resources/courses/semester/events/pets/inventory/achievements、PRNG | 纯领域规则、状态原子更新、幂等，独立 Node 模拟完整7天 |
| C Client | LocalSaveRepository、CloudSaveRepository、SaveMigration、SaveSyncService、ApiClient、AuthClient、RoomClient | 本地/云数据隔离、校验、事务及版本、错误转换，不改业务规则 |
| C Server | Fastify plugins、auth/saves/rooms/gomoku/ai，service/repository、Drizzle | 认证及权限、快照 CRUD、权威房间与对局；inject 测试 |
| D | React App/HUD/screens/panels、MiniGameManager/Registry、各游戏纯逻辑与渲染、styles | 只读订阅，命令经 Application，原始结果，生命周期清理；组件及 E2E |

## 模块设计细则
- 初始化与 dispose 幂等，注册监听后可解绑；异步加载使用 generation/取消信号以忽略过期结果；失败回退。
- A 的游戏循环：Input→期望位移→固定步长 Rapier→更新 Mesh/动画→Sensor→camera→render；不把每帧 transform 放 Zustand。调试面板只开发模式（FPS、帧耗时、Draw Calls、Triangles、碰撞体、Sensor、场景）。
- B 命令先校验所有前置条件，成功一次不可变提交，结果和事件对应已提交状态；拒绝无部分修改。日终、学期结算、奖励幂等。随机状态可恢复。
- C 只处理必要持久化与身份，不重新算课程奖励；云端校验不能证明单机行为真实。房间内存状态不存入个人快照。
- D 分离小游戏规则与渲染，使用真实输入所有权、计时与终止状态；React 不创建多个 world 实例。小游戏结算结果由 B 生成，UI 不私自扣款。

接口及数据定义见 [契约索引](../03-contracts/README.md)，任务见 [TASK_BREAKDOWN](../05-collaboration/TASK_BREAKDOWN.md)。
