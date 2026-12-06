# C 持久化与客户端接口

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

```ts
interface SaveWriteRequest {
  saveId: string;
  name: string;
  data: SaveData;
  expectedRevision: number | null;
}
interface SaveRepository {
  save(request: SaveWriteRequest): Promise<Result<SaveRecord>>;
  load(saveId: string): Promise<Result<SaveRecord>>;
  list(): Promise<Result<SaveSummary[]>>;
  delete(saveId: string, expectedRevision: number): Promise<Result<void>>;
}
```
delete 的版本参数为后续数据库设计细化：本地用 localRevision，云端用 revision；正式签名 M0 确认，不允许省略冲突保护。save 的 null 表示创建，否则 CAS 更新。接口返回记录中的仓储版本语义需明确，不能把 localRevision 当云 revision。LocalSaveRepository 用 Dexie，CloudSaveRepository 用 ApiClient，App 注入；按账号 scope 隔离。SaveCoordinator 属 A，不让 C 控制 B 的业务状态。

| 服务 | 责任 |
|---|---|
| SaveMigration | 按 schemaVersion 逐步迁移，保留原始备份，未知未来版本拒绝 |
| SaveImportExport | JSON 导入校验/大小/版本、冲突备份；不带账号凭据 |
| SettingsRepository | LocalStorage 音量/画质/按键简单设置 |
| AuthClient | csrf/register/login/logout/me；会话过期通知 |
| SaveSyncService | 串行同步、baseRevision/dirty、网络恢复、冲突、上传中再次修改 |
| ApiClient | 同域 /api/v1、Fetch、AbortController、CSRF、响应 Schema、204处理、错误映射 |
| RoomClient/WebSocketClient | P2 HTTP成员关系、认证连接、快照、断线恢复 |

ApiClient 泛型不能替代响应校验；每条请求绑定实际 Schema。正常业务失败返回 Result，异常转换明确错误码。重试仅在语义安全时（超时可能已写入）。具体存档和 API 见 [SAVE_SCHEMA](SAVE_SCHEMA.md)、[API_CONTRACT](API_CONTRACT.md)。
