# 应用协调与运行模式

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

A 负责 Composition Root、GameApplication、GameSession、GameModeManager、InputManager、EventBus、SaveCoordinator、Interaction/CourseCoordinator（可先为函数）。通过构造或工厂注入 WorldInterface、GameplayInterface、SaveRepository、MiniGameManager 等公开端口。D 只接收注入的 query/command/subscribe，不 import 具体应用实现。

```ts
// 设计示意：M0 冻结实际签名
const application = createGameApplication({world, gameplay, saves, miniGames});
type GameMode = 'BOOTING' | 'MAIN_MENU' | 'LOADING' | 'EXPLORING' |
  'PAUSED' | 'DIALOGUE' | 'MINIGAME' | 'MENU' | 'SEMESTER_RESULT';
```
P2 房间状态通过单独联机会话管理，具体模式扩展经确认，不复用个人存档。统一模式切换，不能 A/B/D 各自维护独立 isPaused。BOOTING→MAIN_MENU→LOADING→EXPLORING；探索可进入暂停/对话/菜单/小游戏/加载；退出恢复合法前态；第7天结束进入 SEMESTER_RESULT。错误与退出走明确恢复路径。

| 能力 | EXPLORING | MINIGAME | MENU/PAUSED/DIALOGUE/LOADING |
|---|---|---|---|
| 3D模拟/移动输入 | 开启 | 关闭 | 关闭 |
| 游戏时钟 | 推进 | 停止 | 停止 |
| 小游戏输入 | 关闭 | 开启 | 关闭或按子状态暂停 |
| 渲染/UI | 渲染运行/UI可用 | UI启用、3D按需静态 | UI启用、3D按需暂停 |
| 网络心跳 | 联机时运行 | 联机时运行 | 联机时运行 |

InputManager 管理 WASD/方向键、E、空格、菜单键；模式变化清理按键状态，避免文本输入/游戏键冲突；失焦处理。协调层负责启动新游戏、读档、查询交互、课程调用、保存请求及退出，不重复实现业务规则。跨异步流程防重复点击和过期响应；save 串行，load 准备与提交分离，失败回滚；调用外部异步时锁定相关模式。D UI 端口具体签名、事件 payload、world 挂载方式 M0 联合冻结。
