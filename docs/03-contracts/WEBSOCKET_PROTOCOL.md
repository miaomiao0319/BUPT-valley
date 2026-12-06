# WebSocket 协议（P2）

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

P2 可选；HTTP `/api/v1/rooms`、`/rooms/join`、`/rooms/:roomId/leave` 建立/删除成员关系；WS `/ws/v1` attach 已加入房间，不另设 room.join/leave。生产同域 WSS，开发 Vite proxy。C 单进程内存 Map<RoomId,RoomRuntime>，最多4人/房间、单账号1房间；邀请码随机6字符、有效房间内唯一，加入限流。账号身份取 Session，公开 playerId 与内部 userId 映射，禁止伪造身份/泄露账号ID。加入前校验成员、角色展示字段，重复加入按同一关系处理，不重复占位。

```ts
interface RoomSnapshot {
  roomId: string; hostPlayerId: string; sceneId: string; revision: number;
  members: RoomMemberSnapshot[]; gomoku: GomokuState | null;
}
interface RoomMemberSnapshot {
  playerId: string; nickname: string; position: Vec3; rotationY: number;
  animation: 'idle' | 'walk'; outfitId: string;
  connectionStatus: 'online' | 'reconnecting';
}
interface MessageEnvelope<T> {
  protocolVersion: number; type: string; sequence: number;
  requestId?: string; payload: T;
}
```
RoomRuntime 私有 hostUserId、inviteCode、sceneId、members Map（含 socket/定时器/身份）、revision、createdAt、gomoku。未 attach 的预留成员状态不必公开为 online；状态映射细节 P2 冻结。RoomSnapshot 为纯 JSON，不含凭据/Map/socket。每方向 sequence 独立、每连接重置；roomRevision 与 match revision 分开。消息为按 type 区分的 TypeBox 联合；下列 payload 为协议设计，P2 原型联合冻结（包括确认与错误码）。

| 类型 | 方向 | payload 最低要求 |
|---|---|---|
| session.authenticate | C→S | csrfToken |
| session.ready | S→C | 已验证状态/协议版本 |
| room.attach | C→S | roomId，requestId |
| room.snapshot | S→C | RoomSnapshot |
| room.memberJoined | S→C | member, roomRevision |
| room.memberLeft | S→C | playerId, roomRevision |
| room.memberStatus | S→C | playerId, connectionStatus, roomRevision |
| room.hostChanged | S→C | hostPlayerId, roomRevision |
| player.move | C→S | position, rotationY, animation |
| player.snapshot | S→C | roomRevision, serverTimeMs, players（playerId/position/rotationY/animation） |
| player.emote | C→S | emoteId（允许集合待定） |
| player.emotePlayed | S→C | playerId, emoteId |
| gomoku.start | C→S | 对手 playerId，requestId（对手确认规则 TBD） |
| gomoku.move | C→S | matchId,row,col,expectedRevision，requestId |
| gomoku.state | S→C | 完整 GomokuState |
| gomoku.result | S→C | matchId, winnerPlayerId 或 null, reason, revision |
| system.ack | S→C | 对应 requestId 与操作结果 |
| system.error | S→C | code,message, 对应 requestId（若有） |
| system.ping/pong | S→C / C→S | 按需时间/nonce，用于延迟检测 |

C/S 在本表指 Client/Server。重要请求 requestId 用于去重与确认；不用于认证。重连使用快照而非补发历史移动；发现状态版本缺口重新 attach 获取快照（attach 幂等）；过期帧丢弃。房间版本对成员/状态变化统一递增，位置批量快照允许跳过历史版本；确切增量/快照策略 P2 联合确认。

```json
{"protocolVersion":1,"type":"player.move","sequence":1024,"payload":{"position":[10,0,20],"rotationY":1.57,"animation":"walk"}}
```
```json
{"protocolVersion":1,"type":"player.snapshot","sequence":2048,"payload":{"roomRevision":36,"serverTimeMs":1796466600000,"players":[{"playerId":"player-a","position":[10,0,20],"rotationY":1.57,"animation":"walk"}]}}
```
服务器验证 finite 坐标、地图范围/合理速度、消息频率、归属；不接受客户端自称 playerId/userId，不运行完整 Rapier 服务端世界，不能承诺防移动作弊。A 负责远端插值；渲染约60FPS示意，物理1/60初值、网络15Hz独立；插值缓冲100–150ms建议。位置积压可合并丢弃，重要请求用 ack/快照恢复。

## 连接与生命周期
```mermaid
stateDiagram-v2
  [*] --> DISCONNECTED
  DISCONNECTED --> CONNECTING
  CONNECTING --> AUTHENTICATING
  AUTHENTICATING --> ATTACHING
  ATTACHING --> CONNECTED
  CONNECTED --> RECONNECTING: 异常断线
  RECONNECTING --> CONNECTING: 退避重试
  RECONNECTING --> DISCONNECTED: 超时/房间失效
  AUTHENTICATING --> DISCONNECTED: 失败
  ATTACHING --> DISCONNECTED: 失败
  CONNECTED --> DISCONNECTED: 主动退出
```
握手校验 Origin + Session，连接后5s内 session.authenticate 验证会话绑定 CSRF；认证前不处理房间操作。HTTP 加入后15s内连接，未连释放预留；attach 成功返回快照，服务器维护身份到连接映射，重复连接处理策略（建议替换旧连接并防旧 close 清理新连接）P2 冻结。协议 Ping/Pong 每15s，45s无心跳判失联；成员保留60s，指数退避加随机扰动；成功恢复完整 room/棋局。主动退出立即移除；房主退出/超时转最早加入在线成员，暂时断线保留身份；无人在线但有重连成员保留至期限；空房销毁；服务重启房间失效。会话过期/退出关闭该会话连接并清理成员；复核 Session 与权限。App 进入房间前保存个人世界、暂停个人时间，退出恢复个人快照，禁止覆盖个人存档。

## 五子棋
```ts
type ChessCell = 0 | 1 | 2;
interface GomokuState {
  matchId: string; board: ChessCell[][]; blackPlayerId: string; whitePlayerId: string;
  currentTurn: 1 | 2; revision: number;
  status: 'waiting' | 'playing' | 'finished'; winnerPlayerId: string | null;
}
```
15×15，0空、1黑、2白，自由规则连续>=5胜（无禁手），满盘未胜平局。行列0..14；黑先。客户端只请求落子：
```json
{"protocolVersion":1,"type":"gomoku.move","sequence":32,"requestId":"示例UUID","payload":{"matchId":"match-id","row":7,"col":8,"expectedRevision":10}}
```
服务端校验参与者、对局状态、版本、回合、坐标和空格；原子更新、检查四个方向/平局、切换回合、广播完整棋盘，requestId 去重。旁观者无落子权；断线超保留期弃权，双退取消；结束原因与对局发起同意规则 P2 冻结。不能客户端自报胜负；个人奖励不默认发放，若需联动由 B 确认。

## 安全与初始参数
WSS，Origin 白名单，Session 握手与消息级权限，CSRF 首条认证，不把 Token 放 URL；maxPayload 16KiB，位置限流30/s（上报15Hz），其他消息/连接/邀请码限流配置，捕获非法 JSON/Schema/异常；慢客户端队列限制、清理 timer/listener/房间。所有参数待实际测试。网络断线不破坏 P0/P1。
