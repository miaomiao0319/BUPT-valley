# 统一术语

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

| 名词 | 含义 |
|---|---|
| WorldState / WorldSnapshot | A 私有高频世界状态 / 可序列化场景位置朝向 |
| GameState / GameStateSnapshot | B 权威游戏业务状态 / 持久化纯数据快照 |
| AppState / UIState | 应用模式和会话 / D 界面局部状态 |
| SaveData / SaveRecord / SaveSummary | 快照 / 含记录元数据的存档 / 列表摘要 |
| GameConfig / RoomState | 静态配置 / C 房间权威状态 |
| userId / playerId / saveId | 账号 / 个人角色 / 存档标识，互不代替 |
| courseId / courseSessionId / challengeId / gameId | 课程 / 某次上课（CourseSession.sessionId）/ 单次挑战 / 游戏种类 |
| minuteOfDay | 从当天零点开始的游戏分钟数 |
| hunger | 饱腹值，越高越饱，不是饥饿程度 |
| campusExp | 校园经验 |
| schemaVersion / contentVersion | 存档结构版本 / 内容兼容版本 |
| localRevision / revision / baseRevision | 本地修改版本 / 云端版本 / 基于的云端版本 |
| Command / Query / Event | 请求操作 / 只读查询 / 已发生事实 |
| FSM / InputManager | 应用运行模式状态机 / 唯一输入分发 |
| Repository | 封装数据存储操作的接口 |
| ADR / Handoff / AI_DEV_LOG | 架构决策 / 当前交接快照 / 追加式 AI 开发过程记录 |
| Fixture / Mock | 标准测试数据 / 测试替身 |
| INIT / P0 / P1 / P2 | 工程初始化 / 最低交付 / 正式目标 / 可选扩展 |
| M0–M4 | 工程基准、纵向闭环、P0、P1、最终候选 |
| DoD | Definition of Done，任务完成标准 |
| WSS | TLS 加密 WebSocket |
| Room revision / sequence / match revision | 房间状态版本 / 单连接发送序号 / 棋局版本，互不混用 |
