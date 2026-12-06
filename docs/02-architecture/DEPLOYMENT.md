# 开发、部署及备份

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

## 目标架构
Linux 云服务器，Docker Compose v2；Nginx 提供 Vite dist 与 GLB/PNG/JSON 静态资源，反向代理 /api/v1/* 与 /ws/v1；HTTPS/WSS 同域。Fastify 容器内部端口不直接公开；SQLite `/app/data/campus.db` 及相关文件挂载持久化 Volume（路径建议，实际配置 TBD）。仅一实例运行 RoomManager，重启房间丢失是已知限制。

```mermaid
flowchart LR
  U[浏览器 HTTPS/WSS] --> N[Nginx]
  N -->|静态| WEB[Vite dist/assets]
  N -->|API/WS| S[Fastify]
  S --> V[(Docker Volume SQLite)]
  V --> B[一致性备份，仓库之外]
```

- 开发 Windows/WSL2/Linux 可各自 npm ci；Blender Windows 可用。P0 仅 web 即可运行；Vite dev proxy 走同源 API/WS（P1/P2），开发 Cookie 配置与生产分离，生产必须 Secure。
- Docker 使用 Node 24 LTS 兼容基础镜像（精确镜像 TBD），内部安装对应架构的原生依赖；构建 contracts→web/server。禁止复用宿主 node_modules。Dockerfile.web/server、compose.yaml、Nginx 配置在原型完成后生成。
- Nginx 配置 Upgrade/Connection，读超时长于心跳，限制请求体；TLS 可信证书（供应商/域名 TBD），仅信任已知代理；生产安全头/CSP 需兼容 Three.js WASM、资源及 Swagger，Swagger 不暴露敏感信息。
- 健康检查 GET /api/v1/health（不返回密钥/内部路径），Docker healthcheck；环境变量校验 fail-fast；Pino 脱敏。部署人工授权，发布 CI 只构建产物。根 .env.example 仅占位。

## 备份与恢复
SQLite WAL 运行时使用一致性在线备份 API/经验证的 SQLite Backup，不能直接复制主 db 代替一致快照。初始建议每日一次、保留最近7份，迁移前额外备份；路径、权限、保留周期、恢复目标 TBD。备份不进 Git，访问控制，必要时加密并存独立位置。验证流程：备份→临时 DB 恢复→检查账号/存档和 schema→记录实际结果→经人工授权生产恢复。不要 `docker compose down -v` 删除正式数据卷。

## 发布
P0 可选静态站展示，P1 正式同域。部署前验证备份、迁移、环境变量、构建、健康、登录/存档/E2E 与回滚；P2 再验证 WSS。服务器规格、TLS、域名及真实部署未确定。`docker compose -f deploy/compose.yaml up -d --build` 为目标命令，文件未实现前不执行。
