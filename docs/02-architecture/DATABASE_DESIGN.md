# 数据库详细设计（C）

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

P0 IndexedDB/Dexie；P1 SQLite/better-sqlite3/Drizzle；P2 进行中房间与棋局仅内存。数据库不是每帧状态仓库。课程/宠物/背包/任务以 JSON 快照保存，不拆业务表。

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : authenticates
  USERS ||--o{ GAME_SAVES : owns
  USERS { 
    text id PK
    text username
    text username_normalized UK
    text password_hash
    integer created_at
    integer updated_at
  }
  SESSIONS {
    text session_id_hash PK
    text user_id FK
    text session_data_json
    integer expires_at
    integer created_at
    integer updated_at
  }
  GAME_SAVES {
    text id PK
    text user_id FK
    text name
    integer schema_version
    text content_version
    integer revision
    text state_json
    integer created_at
    integer updated_at
  }
```

| 表 | 字段与约束 |
|---|---|
| users | id TEXT UUID PK NOT NULL；username TEXT NOT NULL；username_normalized TEXT NOT NULL UNIQUE（ASCII 小写）；password_hash TEXT NOT NULL（Argon2id编码）；created_at、updated_at INTEGER NOT NULL UTC Unix ms |
| sessions | session_id_hash TEXT PK NOT NULL（原始随机会话ID哈希）；user_id TEXT nullable FK users.id（匿名 CSRF 会话允许空）；session_data_json TEXT NOT NULL JSON；expires_at/created_at/updated_at INTEGER NOT NULL；Store 按插件契约实现，记录绝对期限/空闲期限，不能把原始 sessionId 重复写入 JSON |
| game_saves | id TEXT UUID PK NOT NULL；user_id TEXT NOT NULL FK users.id；name TEXT NOT NULL；schema_version INTEGER >=1；content_version TEXT NOT NULL；revision INTEGER >=1；state_json TEXT NOT NULL（仅 game/world）；created_at/updated_at INTEGER NOT NULL |

建议全部必要字段非空，JSON 有效性 CHECK（结合 SQLite 原型），外键清理策略由 C 确认（无账号删除接口；若启用删除需明确级联及备份）。sessions 索引(user_id)、(expires_at)，game_saves 联合(user_id,updated_at)，用户名唯一索引，主键自带索引。P2 match_records 可选，具体表待 P2 决策；不预建。

## 事务与查询
用户身份只取 Session，所有读/改/删带 user_id。原子更新示例（参数绑定）：
```sql
UPDATE game_saves
SET name=?, state_json=?, schema_version=?, content_version=?,
    revision=revision+1, updated_at=?
WHERE id=? AND user_id=? AND revision=?;
```
影响1行成功，0行按同一用户查询分辨 404/409；不泄露其他账号存在性。创建时 UUID 冲突/账号容量限制事务内校验，重复创建不产生副本。删除同样检查版本。state_json 仅 game/world，读取时从独立列重组 SaveData；摘要由有效快照提取。禁止动态拼 SQL、跨网络 await 持有事务。数据库异常映射统一错误，不输出 SQL、堆栈或凭据。

## 初始化参数（初值待验证）
```sql
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = FULL;
PRAGMA busy_timeout = 3000;
```
每连接启用必要设置，WAL 单写入者，better-sqlite3 同步调用；短事务、评估 busy_timeout 对事件循环影响，SQLITE_BUSY→503 DATABASE_BUSY，安全重试。避免网络文件系统。连接关闭与备份有序。

## Migration 与测试
Drizzle Kit 生成并应用 SQL 迁移，根 npm run db:generate/db:migrate/db:studio 为 M0/P1 计划命令。`apps/server/drizzle/` SQL 及 meta、Schema、迁移脚本全部 Git 跟踪；真实数据库及备份忽略。迁移前一致性备份，应用并验证恢复；不在生产直接 push Schema 或修改已应用迁移。每个测试用独立临时 SQLite，测试结束清理；内存数据库无法代替文件 WAL/恢复测试。

## IndexedDB
数据库 campus-tales-local，saves（含 ownerScope,localRevision,baseRevision,syncStatus）、save_backups（覆盖/迁移/导入前）、sync_state（P1，同步游标/待传状态）；具体索引/复合主键随 M0 验证，按账号 scope 隔离与查询。同步元数据只设一个权威位置（避免 saves 与 sync_state 重复写不同值），事务更新。LocalStorage 仅简单设置。详见 [SAVE_SCHEMA](../03-contracts/SAVE_SCHEMA.md)。
