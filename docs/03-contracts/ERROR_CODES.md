# 统一 Result 与错误码

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

```ts
type Result<T> = { ok: true; data: T } |
  { ok: false; error: { code: ErrorCode; message: string } };
```
内部 Result 与 HTTP envelope 同一业务语义；HTTP 失败附 requestId，按错误类型扩展受校验 details。预期业务失败不 throw；未知异常统一捕获记录，UI 按 code 而不是中文 message。以下为设计枚举，M0/P1/P2按阶段冻结；具体业务额外错误通过契约 PR。

| Code | HTTP | 含义 |
| --- | --- | --- |
| INSUFFICIENT_COINS | — | 邮币不足 |
| INSUFFICIENT_ENERGY | — | 体力不足 |
| INVALID_GAME_MODE | — | 模式不允许 |
| INVALID_LOCATION | — | 地点不符 |
| COURSE_NOT_AVAILABLE | — | 课程不可参加 |
| ALREADY_SETTLED | — | 已结算，不重复奖励 |
| ITEM_NOT_OWNED | — | 未拥有物品 |
| NETWORK_ERROR | — | 网络失败 |
| REQUEST_TIMEOUT | — | 请求超时 |
| VALIDATION_ERROR | 400 | 格式错误 |
| INVALID_CREDENTIALS | 401 | 账号或密码错误 |
| UNAUTHORIZED | 401 | 未登录 |
| SESSION_EXPIRED | 401 | 会话过期 |
| CSRF_INVALID | 403 | CSRF失败 |
| FORBIDDEN | 403 | 无权限 |
| SAVE_NOT_FOUND | 404 | 不存在或无归属 |
| ROOM_NOT_FOUND | 404 | 房间无效 |
| USERNAME_TAKEN | 409 | 用户名重复 |
| SAVE_CONFLICT | 409 | 版本冲突 |
| SAVE_ID_CONFLICT | 409 | ID重复 |
| SAVE_LIMIT_REACHED | 409 | 超存档数量 |
| ROOM_FULL | 409 | 房间已满 |
| PAYLOAD_TOO_LARGE | 413 | 请求体过大 |
| INVALID_SAVE_DATA | 422 | 存档语义非法 |
| UNSUPPORTED_SAVE_VERSION | 422 | 版本不支持 |
| RATE_LIMITED | 429 | 限流 |
| INTERNAL_ERROR | 500 | 非预期异常 |
| DATABASE_BUSY | 503 | 数据库暂忙 |

WS system.error 复用适用 code，P2 扩展协议版本、未 attach、棋局回合/位置/版本错误码（TBD）；requestId 用于操作关联，不用于身份认证。错误消息不得返回堆栈、SQL、Token 或其他用户信息。
