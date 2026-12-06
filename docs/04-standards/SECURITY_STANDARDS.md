# 安全与隐私规范

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

- Session + HttpOnly Secure SameSite=Lax Cookie（生产 HTTPS）；登录重新生成标识及 CSRF，旧会话失效，空闲/绝对期限，退出撤销，SQLite Session Store，不用默认生产内存存储；匿名会话仅必要 CSRF。Argon2id，参数见 API_CONTRACT，原型压测，密码哈希不记录。限制注册/登录频率，错误凭据统一提示。
- 所有修改 HTTP 校验 Origin 与 Session 绑定 X-CSRF-Token；同域部署，禁止宽松 CORS + credentials。所有 SQL 参数绑定，资源按 Session.userId 查询，存档不存在/无归属同404；Schema 校验长度、范围、未知属性、请求体，业务语义校验。云存档不是单人作弊证明。
- WS 握手 Origin/Session、首消息 CSRF、消息级权限与限流、maxPayload、心跳及撤销连接、缓冲上限，不能由 URL 传秘密；五子棋服务端权威。P2 房间与个人进度隔离。
- Helmet 安全头需兼容 WASM/资源；Nginx TLS/代理信任范围明确，Fastify 内网；Swagger 不曝敏感信息。Pino redact 密码、Cookie、Authorization、Token、存档敏感字段及堆栈；客户端不显示内部错误；AI 请求不发送私人信息或任意状态修改权限。
- `.env.example` 只占位，真实 .env、API Key、Token、SSH 私钥、数据库/WAL/SHM/备份、真实用户存档和原始 AI 私人对话禁止提交。Gitleaks、npm audit、Dependabot，人工评估升级影响，不盲目 npm audit fix --force。泄露需撤销/轮换密钥、报告并按授权处理 Git 历史，忽略规则不能删除已提交秘密。
- 只用脱敏 Fixtures，备份权限与恢复实测。禁止无授权生产部署、删除数据/卷、强推。P0 本地数据不等于加密隔离，向用户说明清浏览器数据风险。
