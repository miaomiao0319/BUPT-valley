# 总体架构与依赖方向

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

采用 Client–Server + Modular Monolith + Layered Architecture + Feature Modules；Monorepo 是仓库组织方式，数据驱动与事件通信是实现方式。单人规则主要运行于浏览器；C 单进程 Fastify 模块化后端，P0 不依赖服务。

```mermaid
flowchart TB
  subgraph WEB[Browser apps/web]
    UI[D UI + MiniGames] --> APP[A Application / Composition Root]
    APP --> WORLD[A World Three.js Rapier]
    APP --> RULE[B Gameplay Zustand]
    APP --> INF[C Infrastructure]
    INF --> IDB[(IndexedDB)]
    WORLD --> ASSET[GLB PNG JSON]
  end
  INF -->|HTTPS / WSS| SERVER[C Fastify auth saves rooms AI]
  SERVER --> DB[(SQLite)]
  SERVER --> ROOM[RoomManager 内存]
  APP -. import .-> CT[packages/contracts]
  WORLD -. import .-> CT
  RULE -. import .-> CT
  UI -. import .-> CT
  INF -. import .-> CT
  SERVER -. import .-> CT
  TOOLS[离线 Blender bpy / Blockbench] --> ASSET
```

图中 UI→APP 表示通过注入的 Application port 调用，不是 import 具体 app 实现。Composition Root 是唯一组合具体实现的入口。模块 A/B/C/D 通过公开 index.ts、契约类型及注入依赖通信；禁止深层跨模块 import、循环依赖、反向依赖 Application 实现、前端 import server、contracts import 任一应用。D 可通过注入 B 的只读 Store reader 订阅；禁止 raw setState。ESLint 边界规则与测试验证。

## 分层
客户端：表现 D；应用协调 A（GameApplication/GameSession/GameModeManager/InputManager/EventBus/SaveCoordinator/Interaction/CourseCoordinator）；世界 A；领域规则 B；基础设施 C。协调层只做流程、依赖注入和模式，不重新实现数值或 SQL。B 不依赖 Three.js/React/网络。
后端：route/handler→service→repository→Drizzle+SQLite；内存 RoomManager 独立；插件初始化与 env 集中；业务错误映射 Result。AI P2 经 LLMProvider，结构化输出校验并交 B 业务规则判断，不得直接改状态。

## 通信
Command 修改业务并返回 Result；Query 读快照/状态；EventBus 广播提交后事实；Zustand selector 订阅。禁止事件触发多次扣款、按帧广播坐标、依赖事件订阅顺序。所有权见 [DATA_MODEL](DATA_MODEL.md)，接口见 [契约索引](../03-contracts/README.md)。

## 运行与集成
M0 最小原型→共享契约→M1 真实纵向闭环→完整 P0/P1→选择 P2。正式资源可后替换占位资源。开发 npm，部署 Docker/Nginx 同域。未验证依赖版本、性能和运行参数不得宣称已确定或通过。
