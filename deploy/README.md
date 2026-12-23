# 本地部署与数据库运维（C）

适用范围为当前 M3 V0 候选后端及试玩前端。正式账号界面、自动同步、最终共享 Schema 和公网域名尚待接入。测试环境不会占用正式服务器。

## 本机启动

在仓库根目录执行，Docker Desktop 需要使用 Linux 容器。

```powershell
docker compose -p campus-m3-local -f deploy/compose.local.yaml config --quiet
docker compose -p campus-m3-local -f deploy/compose.local.yaml up -d --build
docker compose -p campus-m3-local -f deploy/compose.local.yaml ps
```

校园前端为 http://127.0.0.1:18080/，Swagger 为 http://127.0.0.1:18080/api/v1/docs，健康检查为 /api/v1/health。LOCAL_PORT 环境变量可更改本机端口。后端端口不发布，SQLite 使用项目专属命名数据卷。测试完可用相同项目参数执行 stop，保留卷和数据。不要执行 down -v。默认使用候选 V0 快照校验，App 尚未调用正式云同步。

## HTTPS 演练

准备仅用于本机的证书和私钥，分别命名 tls.pem、tls.key，测试证书应包含 127.0.0.1 的 IP SAN。证书目录属于私有数据，不要提交 Git。以下假定已在当前私有目录生成证书。

```powershell
$env:TLS_DIR = (Resolve-Path .local-ai/m3-tls-test).Path
docker compose -p campus-m3-https -f deploy/compose.local.yaml -f deploy/compose.https.yaml config --quiet
docker compose -p campus-m3-https -f deploy/compose.local.yaml -f deploy/compose.https.yaml up -d --build
$env:NODE_EXTRA_CA_CERTS = Join-Path $env:TLS_DIR tls.pem
node -e "fetch('https://127.0.0.1:18443/api/v1/health').then(async r=>console.log(r.status,await r.text()))"
```

独立项目使用独立数据卷。TLS_PORT 可调整端口；该覆盖层启用 Secure Cookie、同源 Origin 检查，关闭 Swagger UI，并附加 HSTS、X-Frame-Options、Permissions-Policy、Referrer-Policy 和 X-Content-Type-Options。NODE_EXTRA_CA_CERTS 只对当次终端启动的 Node 进程生效，浏览器访问自签名证书可能提示证书不受信。不要关闭 TLS 验证。公网部署需要把域名、证书、端口绑定和 AUTH_ORIGIN 按实际环境配置，保证后端只经可信 Nginx 单跳访问；正式服务器的证书续期、日志、安全头及监控仍需验收。

## 正式上线检查清单

- 域名与 TLS：配置正式域名和可信证书，启用自动续期与到期告警；AUTH_ORIGIN 必须与浏览器访问源完全一致，后端端口只绑定内部网络。
- 日志与监控：收集 Nginx/后端 stdout/stderr，保留访问与错误日志；监控 /api/v1/health、磁盘与 SQLite 文件增长、备份任务失败、5xx/429/413 比例并配置告警。
- 备份与恢复：按固定计划执行在线备份，复制到独立且受保护的存储，设置保留周期和访问控制，并定期执行恢复演练。
- 运行边界：当前 SQLite 与进程内限流仅适用于单实例；不要让多个后端进程共享同一数据库文件或直接置于多副本负载均衡后。
- 发布复验：重新执行自动化测试、TypeScript、构建、Docker 配置检查、HTTPS 健康检查和浏览器端到端验收；确认运行依赖审计结果并记录开发依赖风险。

## 数据库在线备份

CLI 使用 SQLite 在线备份 API，验证完整性和外键约束，要求源文件已存在且目标文件不存在。只读打开源库，不触发迁移。备份文件含账号密码哈希和私人存档，必须限制文件及目录访问权限。

```powershell
$stamp = Get-Date -Format yyyyMMdd-HHmmss
$backupName = "backup-$stamp.sqlite"
docker compose -p campus-m3-local -f deploy/compose.local.yaml exec -T backend node apps/server/db-maintenance.ts backup /app/apps/server/data/campus.sqlite "/app/apps/server/data/$backupName"
New-Item -ItemType Directory -Force .local-ai/db-backups | Out-Null
docker compose -p campus-m3-local -f deploy/compose.local.yaml cp "backend:/app/apps/server/data/$backupName" ".local-ai/db-backups/$backupName"
```

使用 HTTPS 项目时需使用其项目名称、两个 Compose 文件及 TLS_DIR。若 AUTH_DATABASE_PATH 已切换，备份时用实际数据库路径。定期将备份复制到独立受保护存储，并设置保留周期。不能以复制正在写入的 SQLite 主文件替代在线备份。

## 恢复演练及切换

先使用已验证备份恢复到全新文件，原活动数据库保持原位。恢复副本清空 Session，防止历史登录复活。

```powershell
$restoredName = "restored-$stamp.sqlite"
docker compose -p campus-m3-local -f deploy/compose.local.yaml exec -T backend node apps/server/db-maintenance.ts restore-copy "/app/apps/server/data/$backupName" "/app/apps/server/data/$restoredName"
```

验收副本中的账号、存档、版本和迁移历史，确认旧 Session 已撤销。只有人工批准实际切换后，才停止写入、保留原库及最新备份，将 AUTH_DATABASE_PATH 设置为恢复文件的完整容器路径，再启动后端并复验。保持该环境变量在后续启动时一致，或写入仅本机的私有环境文件。禁止在线覆盖活动库、直接删库或删卷。

## 接口交付

- 登录流程：GET /auth/csrf 获取匿名会话与 CSRF；POST /auth/register，POST /auth/login 后使用新 Cookie 和新 CSRF；GET /auth/me；POST /auth/logout。请求路径统一加 /api/v1。
- 云存档：GET /saves、POST /saves、GET/PUT/DELETE /saves/{saveId}。更新提交 expectedRevision，删除传 If-Match，冲突保护原记录。
- 前端使用 createAuthClient、createCloudSaveRepository、createScopedLocalSaveRepository、createSaveSyncService；A 从登录状态选择作用域并控制写入和恢复，D 使用注入接口展示状态。详见 C Handoff。
- 正式接入前需完成共享契约及 A 的场景碰撞校验，候选 V0 校验只覆盖当前业务快照及世界基本范围。HTTP 成功只确认该事务和版本，不代表所有更新都已提交。

## 验收与已知限制

后端和 Web 自动化测试、TypeScript、Docker 构建、受控并发、在线备份及恢复、HTTPS 均需复验。当前单进程 SQLite 和进程内限流适用于课程本地原型，多进程/公网生产容量尚未压测。开发依赖链有已记录的 esbuild 中等告警，运行依赖审计为零告警；避免启动易受影响的 esbuild 开发服务器，不自动强制降级依赖。

## 受控并发验证

运行 `node apps/server/load-check.ts`，该脚本使用临时 SQLite 文件、随机本机端口和生成的测试账号，结束后清理测试数据库。一次本机实测如下。

| 场景 | 请求数 | 结果 | P95 |
| --- | --- | --- | --- |
| 同版本写入 | 32 | 1 成功、31 冲突 | 51 ms |
| 存档读取 | 20 | 全部成功 | 27 ms |
| 存档容量 | 8 | 4 成功、4 超限 | 14 ms |
| 错误登录 | 20 | 5 认证失败、15 限流 | 27 ms |

该测试用于验证并发条件下的数据正确性和限流行为；真实服务器的长期负载及吞吐能力需要另行测试。
