# REST API 详细契约（P1/P2）

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

同域 `/api/v1`，UTF-8 JSON，TypeBox 请求/响应 Schema，OpenAPI + Swagger UI。Session Cookie，修改状态的接口（含注册/登录）要求 Session 绑定 `X-CSRF-Token` + Origin 校验；服务端认证身份不取客户端 userId。204 无 body；UTC ISO 时间字符串。健康接口不泄露内部信息。

```ts
type ApiSuccess<T> = { ok: true; data: T };
type ApiFailure = { ok: false; error: { code: ErrorCode; message: string;
  details?: unknown }; requestId: string };
```
`details` 必须为对应错误的显式 Schema，禁止任意堆栈。内部 Result 可不含 requestId，HTTP 转换层添加；204 客户端映射成功 void。

| Method / Path (前缀省略) | 认证 | 请求 | 成功 |
|---|---|---|---|
| GET /health | 否 | 无 | 200 最小健康状态 |
| GET /auth/csrf | 否 | 无 | 200 `{csrfToken}`，建立/读取匿名会话 |
| POST /auth/register | 否 | `{username,password}` | 201 `{userId,username}`；不隐式登录 |
| POST /auth/login | 否 | `{username,password}` | 200 `{user:{userId,username},csrfToken}`，新 Cookie |
| POST /auth/logout | 是 | CSRF | 204，销毁会话、清 Cookie、关闭该会话 WS |
| GET /auth/me | 是 | 无 | 200 `{userId,username}` |
| GET /saves | 是 | 无 | 200 `SaveSummary[]` |
| POST /saves | 是 | `{saveId,name,data:SaveData}` | 201 SaveRecord，revision=1 |
| GET /saves/:saveId | 是 | UUID路径 | 200 SaveRecord |
| PUT /saves/:saveId | 是 | `{name,expectedRevision,data:SaveData}` | 200 更新后 SaveRecord |
| DELETE /saves/:saveId | 是 | `If-Match: "5"`（版本示例） | 204 |
| POST /rooms | 是，P2 | `{playerId,nickname,outfitId}` | 201 `{roomId,inviteCode,maxPlayers}` |
| POST /rooms/join | 是，P2 | `{inviteCode,playerId,nickname,outfitId}` | 200 `{roomId}`，预留成员 |
| POST /rooms/:roomId/leave | 是，P2 | roomId路径 | 204，移除成员 |

表中成功 data 的内部字段是设计契约；所有成功响应套 ok/data（204除外）。`If-Match` 版本校验冲突沿用本项目 409 SAVE_CONFLICT；GET/创建/更新可返回匹配 revision 的强 ETag（正式实现须验证 HTTP 条件请求语义，若严格采用 If-Match 的 412 标准，先共同更新契约与错误映射，不让客户端猜测）。缺失/非法版本 400。房间详情见 WEBSOCKET_PROTOCOL；HTTP 建立成员关系，WS 只 attach，不能再创建第二套 join/leave 业务。

## 账号参数（初始配置）
用户名 ASCII 字母/数字/下划线 3–24，大小写不敏感；昵称与账号分离。密码 15–128 字符，允许中文/特殊字符，不强制组合；Argon2id（初始19MiB、迭代2、并行1），无明文密码，不要求学号/邮件/手机。登录失败统一 INVALID_CREDENTIALS；登录再生 sessionId 与 csrfToken，旧会话无效。Cookie `campus.sid; HttpOnly; Secure; SameSite=Lax; Path=/`（真实环境启用 HTTPS，开发配置单独验证）。空闲24h、绝对7天、登录失败5/min（IP/账号）、注册3/10min/IP、普通 API 120/min/user 均待测；CSRF 绑定匿名或认证会话。响应与日志不含密码/Session ID，认证接口 no-store。

## 存档参数（初始）
每账号5份、名称1–32字符、请求体1 MiB、ID UUID（客户端可生成）、版本正整数；服务端按账号隔离，其他账号记录视为404；创建容量原子校验，重复 ID 返回 SAVE_ID_CONFLICT；摘要由有效快照提取。不承诺防单机作弊。

```json
{"ok":false,"error":{"code":"SAVE_CONFLICT","message":"云端存档已发生变化","details":{"expectedRevision":5,"currentRevision":6}},"requestId":"示例请求ID"}
```
失败状态码及错误映射见 ERROR_CODES。ApiClient 处理非 JSON、204、401、超时、网络失败；401 恢复登录，CSRF 失效重新获取后由用户/安全重试策略决定。只从合法 Session 读取 userId。P0 不需要 API，P1 不要求房间服务。
