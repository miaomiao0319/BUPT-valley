# 共享数据及所有权

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

| 类型 | 权威写入 | 读取/保存 |
|---|---|---|
| WorldState | A | 高频私有；对外 WorldSnapshot/InteractionContext |
| GameState | B | A/C/D 通过只读接口；GameStateSnapshot 持久化 |
| AppState | A Application | A/B/C/D 读模式、会话、加载及交互状态 |
| UIState | D | 局部 React 状态，不持久化临时面板 |
| SaveData | App 组合 A/B，C 持久化 | 纯 JSON，版本/迁移 |
| SaveRecord | C | 本地/云各自 revision、元数据 |
| GameConfig | 对应负责人 | 静态、数据驱动，配置 ID 引用 |
| RoomState | C server | A/D 只读 RoomSnapshot，个人状态隔离 |

真实场景 ID 只由 A 管理，B 通过可信 InteractionContext 获取地点，不保存第二份可独立修改的 sceneId。服装装备/猫咪是否跟随由 B 决定，A 实现视觉表现。游戏状态 ID 区分账号、角色、存档；课程 ID、场次 ID、挑战 ID、小游戏 ID 分离。

## 静态配置
| 文件 | 负责人 | 关键内容 |
|---|---|---|
| maps/colliders/interactions JSON | A（交互与B确认） | 场景 ID、出生点、模型、静态碰撞、交互目标 |
| courses/schedules/food/events/rewards JSON | B | 课程定义与实际课表区分、价格、规则、触发/奖励 |
| pets/outfits JSON | B/A | 业务 ID 与模型资源映射 |
| minigame-config JSON | D/B | 游戏难度、时间、计分阈值 |
| CSS tokens | D | 界面视觉规范 |

运行时数据和序列化数据分离，公共 Schema 不能依赖平台类。GameState 字段见 [GAME_STATE](../03-contracts/GAME_STATE.md)，存档见 [SAVE_SCHEMA](../03-contracts/SAVE_SCHEMA.md)，房间见 [WEBSOCKET_PROTOCOL](../03-contracts/WEBSOCKET_PROTOCOL.md)。
