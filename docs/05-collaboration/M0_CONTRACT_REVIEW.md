# M0 首批公共契约评审草案（A-INIT-04）

状态：待 A/B/C/D 相关负责人确认；不是已冻结契约，也不是可运行实现。范围聚焦课堂纵向闭环；既有设计以 docs/03-contracts 为准。任何签名调整和实现须经受影响成员确认。本文件不代替 Issue/评审记录。

## 评审范围和责任

| 项目 | 建议 | 参与确认 |
| --- | --- | --- |
| GameStateReader | B 提供只读 getState/subscribe；React useStore 所需 getInitialState、只读 selector 和快照引用稳定性需实测 | A/B/D |
| 交互上下文和地点 | A World 从场景/地图/Sensor 产生可信 InteractionContext；locationId 与 B 的课程地点配置统一；UI 不生成真实地点 | A/B/D |
| 模式/输入/时钟 | A 是模式与输入协调者，仅允许模式推进 B 的 advanceTime；小游戏中停止世界模拟、普通输入和个人游戏时间 | A/B/D |
| 小游戏 | B 提供挑战 ID 和配置；A 协调；D 返回一次原始结果；B 校验并幂等结算 | A/B/D |
| 存档与中断 | App 在一致边界协调 C 存储；中断、未结算挑战恢复和保存失败策略需确认 | A/B/C/D |
| GameState/CourseState/SemesterResult | 纳入 A-INIT-04 的联合 Schema、Fixtures 和测试；V1.1 原文与差异尚未在仓库发现，不能假定字段 | A/B/C/D |

## 既有设计与待决事项

- 签名基准参见 ../03-contracts/GAMEPLAY_INTERFACE.md、WORLD_INTERFACE.md、APPLICATION_INTERFACE.md、UI_INTERFACE.md、MINIGAME_INTERFACE.md 和 EVENT_CONTRACT.md。它们是设计示例，不是已实现代码。
- 确认 reader 是否含 getInitialState、订阅调用时序、服务端渲染需求和 React selector 兼容性；不得泄露 setState 或可写嵌套对象。
- 确认 InteractionContext 字段、locationId 的稳定 ID 清单、地图/课表引用校验、多个 Sensor 重叠选择与失效时机。
- 现行 GAME_DESIGN 为 08:00–22:00、睡觉或 22:00 日终，不假设午夜跨日。确认 V1.1 是否变更，以及日终与学期结算的幂等、事件 payload 和保存时机。
- 确认 MiniGameConfig/Result 字段、分数范围、正常倒计时结束的 completed/timeout 语义、中止/异常/启动失败的处理，以及回调至多一次和 dispose 幂等。
- 确认 A 提供给 D 的模式订阅、用户操作请求及 UI/World 容器挂载；Web DOM/React 类型留在浏览器层，公共契约保持跨平台。
- 确认未结算挑战恢复、安全快照和保存失败时可继续性；明确 B 业务结果与 C 存档版本的兼容和迁移。

## 冻结及验收建议

1. 收集 V1.1 确认版、受影响方反馈和明确的字段差异；记录确认人、结论、未决项及证据链接。
2. 小批次先定 World/交互、只读状态和应用/小游戏端口；再定 GameState、课程与存档 Schema；数据类型从 TypeBox Schema 推导，行为端口使用 TypeScript interface。
3. A 协调相关负责人确认后，同一变更提交 contracts 源码、关联契约文档、合法/非法 Fixtures 与测试；验证 ESM 构建及 Web/Node 导入、只读订阅、跨日幂等、非法数据和生命周期清理。
4. M1 用 A/B/C/D 真实实现验证交互→课堂→结算→存档→刷新恢复；Mock 明确标记，不能充当 M1 通过证据。

当前确认记录：尚未取得本草案相关成员共同确认；TypeBox 包名与版本、V1.1 具体变更均待确认。

## B 时间系统对接候选（待 B/C/D 联合确认）

B 提出允许午夜跨日及 22:00 后活动，与当前 GAME_DESIGN 的 08:00–22:00 日终规则冲突；本段是待确认的修订提案，不把 B 转述视为全员确认。建议 GameClock 持久化 `day`（整数）、`minuteOfDay`（0..1439 的整数）和 `fractionalMinute`（有限数值，0 <= 值 < 1）。保存精度应与 B 内部累计算法一致；旧存档没有该字段时如何迁移、舍入误差、跨第 7 天结算、睡眠与日终事件仍需 B/C 确认。更改游戏设计、跨日规则与可用活动窗口应一起确认，不只修改范围。

A 的本地 GameApplication 现提供 `setGameplayClock({ advanceTime(realDeltaMs) })` 注入入口，仅探索且页面可见时传入实际帧间毫秒；模式切换、页面可见性变化和重新注入会重置基准，避免把暂停/后台时间累计。此端口是本地集成入口，尚未替代联合冻结的 GameplayInterface，当前页面没有连接 B 的实现。初始化完成后才启动时钟循环，销毁后停止。小游戏、对话、暂停、菜单和加载状态不会推进。

B 请据此确认精确时间单位、时钟快照字段和旧挑战恢复策略；C 请确认小数字段对应的校验和迁移方式；D 请确认 mode 订阅读取需求。CourseState 的集合形态、奖励幂等记录和存档版本仍须联合确认，不能由 A 单独声称冻结。
