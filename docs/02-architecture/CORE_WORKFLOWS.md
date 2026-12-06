# 核心流程与异常处理

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

```mermaid
flowchart TD
  BOOT[初始化/主菜单] --> CHOICE{新游戏或读档}
  CHOICE -->|新游戏| NEW[B 创建初始状态]
  CHOICE -->|读档| LOAD[C 校验/迁移]
  NEW --> WORLD[A 加载场景]
  LOAD --> WORLD
  WORLD --> PLAY[EXPLORING]
  PLAY --> ACT[上课/吃饭/休息/事件]
  ACT --> SET[B 结算并更新]
  SET --> PLAY
  PLAY --> END{睡觉或22点}
  END -->|否| PLAY
  END -->|是| DAY[B 日终结算]
  DAY --> SEM{第7天}
  SEM -->|否| NEXT[次日8点/存档]
  NEXT --> PLAY
  SEM -->|是| RESULT[学期结果/奖励/存档]
  RESULT --> MENU[成绩单/新学期/主菜单]
```

## 启动/读档
App 创建模块；C 读取设置和列表；D 主菜单/新游戏配置；B 校验角色课表；A 延迟加载出生场景；成功后 App 启用输入/时钟，D 展示 HUD，C 保存初始快照。恢复时先暂停，C 校验/迁移，B 校验业务数据，A 准备场景安全位置，全部通过再提交。失败保留当前会话或回主菜单；历史奖励不得重放。

## 场景与交互
WASD→InputManager→A 物理步长→Mesh/相机/Sensor；E 触发当前有效 InteractionContext。App 暂停输入和时钟、进入 LOADING，A 加载目标及碰撞、验证出生点、切换、恢复探索。失败回原场景。Shop/Rest/Sleep/Course 由 App 转发命令，B 判断资源/地点/时间，D 展示 Result。不能信任 UI 自称地点。

## 课堂纵向闭环
```mermaid
sequenceDiagram
  participant A as World
  participant App as Application
  participant B as Gameplay
  participant D as MiniGame/UI
  participant C as Persistence
  A->>App: E / InteractionContext
  App->>B: startCourse(sessionId, context)
  B-->>App: Result<MiniGameConfig>
  App->>A: pause input & simulation
  App->>D: run challenge
  D-->>App: MiniGameResult
  App->>B: settleMiniGame(result)
  B-->>App: Result<RewardResult>
  App->>D: show reward
  App->>C: safe snapshot save
  App->>A: resume exploration
```
App 同时禁止 B 时钟；D 清理游戏计时/输入。B 检查 challengeId 与场次、分数和状态，原子更新知识、经验、记录、奖励标记。重复提交返回原结果或 ALREADY_SETTLED。异常/中止不发完成奖励；P0 不保存内部每步，恢复安全探索，未结算挑战处理策略见待确认清单。启动失败不能让模式锁死。

## 日终与学期
B 检查 day/semester ID 防重复；22点与睡觉同时发生只结算一次。处理未完成场次、事件、每日宠物计数；第1–6天进次日8点，按已确认恢复规则；第7天结算成绩与奖励，进入 SEMESTER_RESULT。App 在安全时点保存，D 展示；新学期与清档分离。成绩/资源参考值见 [GAME_DESIGN](../01-project/GAME_DESIGN.md)。

## 保存与房间
App 在一致业务边界采样 A/B，C 串行本地写入及云同步；失败保留本地并明确提示。读档两阶段准备+提交，失败回滚。P2 进入房间前保存个人快照，个人时钟暂停；退出/房间失效恢复个人世界，不能用房间坐标覆盖个人存档。详见 [SAVE_SCHEMA](../03-contracts/SAVE_SCHEMA.md)、[WEBSOCKET_PROTOCOL](../03-contracts/WEBSOCKET_PROTOCOL.md)。
