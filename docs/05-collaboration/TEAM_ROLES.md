# 四人角色、代码所有权与评审

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

| 成员 | 主要职责 | 主要所有权 |
|---|---|---|
| A（项目负责人） | 架构、工程初始化、公共契约协调、应用层、3D校园/角色/碰撞/资源 | apps/web/src/app/、world/、public/assets/（与D协调UI资产）、assets-source/、tools/asset-generation/、asset-validation/、根配置 |
| B | 游戏时间、课程/签到、资源、学期、任务/事件、宠物/服装、奖励及测试 | apps/web/src/gameplay/ |
| C | 本地存档、账号、数据库/云存档、网络房间、后端/部署 | apps/web/src/infrastructure/、apps/server/、deploy/ |
| D | UI/HUD、小游戏、视觉/音效、E2E协调 | apps/web/src/ui/、minigames/、styles/ |

各自维护本人 Handoff 与 AI_DEV_LOG；共享 contracts 由 A 协调，B/C/D 参与自己领域；根工程配置 A 主导，.github A/C，tests/integration 涉及成员共同维护，tests/e2e D 协调、全员参与。PROGRESS A 汇总，CHANGELOG 发布负责人，KNOWN_ISSUES 问题负责人。真实 GitHub 用户名 TBD；CODEOWNERS.example 替换后启用。

## 接口交付
| 提供者 | 接收者 | 交付 |
|---|---|---|
| A | B/C/D | InteractionContext、locationId、WorldSnapshot、挂载接口与场景状态 |
| B | A/C/D | GameStateSnapshot、GameCommands/Reader、RewardResult、服装/宠物业务状态 |
| C | A/B/D | SaveRepository、AuthClient、SaveSyncService、RoomClient、ApiClient |
| D | A/B/C | UI 挂载、MiniGameConfig消费/MiniGameResult、登录/存档交互需求 |

模块负责人自治，普通 PR 至少一名非作者评审，不全部集中 A；公共契约/架构需 A+所有受影响成员，安全 C+其他成员，公共配置 A+相关成员。所有权不是写权限；跨目录变更先确认，必要时联合 PR。A/D 工作量大，优先占位/模板；B 完成规则后协助内容测试和平衡，C 完成基础后端后协助集成/部署；全员联调试玩。详见 TASK_BREAKDOWN。
