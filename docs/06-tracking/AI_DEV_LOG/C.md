# C · AI 辅助开发记录

## C-INIT-01～05 · 2026-12-10

- 目标：验证 M0 的浏览器本地持久化、后端 Schema 校验、SQLite 迁移及 Linux 容器运行，并准备本地存档契约评审。
- AI 工具与使用方式：Codex 阅读工程基准，编写团队仓库外的独立原型和测试，运行验证并整理评审材料。
- 指令摘要：独立验证原型，沿用成员 C 的 C-wyf 分支接入团队工程，提交及上传须另行授权。
- AI 生成内容：Dexie 浏览器读写演示及自动化测试；Fastify/TypeBox 应用及测试；Drizzle 临时库迁移及测试；最小 Dockerfile；本地存档契约评审稿与验收用例。
- 人工参与：成员 C 确认独立原型工作并报告已发出存档契约评审稿。人工功能验收未记录。
- C-INIT-03：在原型目录执行 npm test。1 项通过。用真实 Edge 验证刷新及关页重开后记录一致。Dexie 4.4.7。
- C-INIT-01/02/05：在独立后端原型目录执行 npm run db:generate、npm run typecheck 和 npm test。Windows Node 24.11.1 下生成迁移、类型检查通过、4 项测试通过。原型使用 Fastify 5.12.8、TypeBox 1.4.8、Drizzle ORM 0.45.4、Drizzle Kit 0.31.11、better-sqlite3 13.2.0 和 TypeScript 6.0.3。
- 容器验证：Docker Hub 直连超时后，使用 Amazon ECR Public 的 Node 24 Bookworm 镜像副本成功构建。Linux 镜像内类型检查及 4 项测试通过，启动容器后从本机请求 GET /api/v1/health 返回 HTTP 200 和 status: ok。容器 Node 24.24.0，验证后已停止。
- 兼容性和审计：Drizzle 第三方声明报错，独立原型开启 skipLibCheck，保留 strict 源码检查。通过 npm 官方注册表执行 npm audit 得到 4 项中等告警，npm audit --omit=dev 为 0 项。公告涉及 esbuild 开发服务器，原型未启动该服务。未采用会降级 Drizzle Kit 的自动修复建议。
- 仓库变更：本轮更新 C 的 Handoff 和本记录。正式原型代码尚未接入团队工程，未运行团队构建或集成测试，未创建 C 的 PR。
- 待完成：对齐工程底座及锁文件；收敛 C-INIT-04 评审；接入后复跑团队检查与依赖审计。

## C-INIT-01/02/03/05 · Workspace 接入预演 · 2026-12-10

- 目标与范围：按成员 C 授权，在团队仓库外基于 A-cyc d0aa06f 预演接入；团队分支仅同步共享记录。
- Dexie：将独立原型接入 Web Workspace。使用 Node 24.22.3 执行 lint、format:check、typecheck、Vitest 与 Vite build，均通过；真实 Edge 对构建产物的刷新与关页重开测试通过。Node 24.11.1 安装时 jsdom 发出版本警告。
- 后端：在独立快照中新增 @campus-tales/server Workspace，复用根 TypeScript 配置并增加服务端脚本。原根 Vitest 会误收集 node:test 文件；预演用限定 Web 范围的 test:web 与独立 test:server，再由根 test 依次调用两者。
- 实际执行：Linux Docker 使用 npm 11.21.3 完成统一锁文件的 npm ci。执行 server 的 db:generate、两端类型检查、根 test（Web 1 项、server 4 项）、Web build 均通过。迁移生成检查无变更，应用迁移与重开读回由 server 测试验证。
- 运行验证：多阶段镜像的运行阶段用 npm ci --omit=dev --workspace @campus-tales/server，安装报告 0 项告警，完整依赖构建阶段仍报告此前的 4 项中等告警。实际容器健康接口返回 200、SQLite 查询成功，确认 Drizzle Kit 未安装，测试后停止容器。
- Windows 阻塞：npm 11.6.2 生成锁后 npm ci 报 esbuild 版本不一致；用 npm 11.21.3 重生成后，Linux 通过，但 Windows Node 24.22.3 的 npm ci 在 better-sqlite3 的 node-gyp 阶段因缺少 VC++ toolset 失败。没有调整系统工具链。
- 边界：此预演的 Web、server 接入在各自独立快照中验证。锁文件、根脚本、Dockerfile 和原型代码尚未进入 C-wyf；正式接入待底座就绪，并与 A 对齐 Node/npm 和测试配置。没有创建 PR 或部署。

## C-INIT-01/02/03/05、C-P0-03～08 · 联合预演与本地数据保护 · 2026-12-10

- 目标与范围：基于 A 的快照验证前后端共享锁文件，并在仓库外验证本地存档事务、导入导出、迁移与设置。成员 C 授权执行五项验证和工程记录整理。
- 联合验证：Linux Docker 的 npm ci、db:generate、两端类型检查、根 npm test（Web 1 项、server 4 项）和 Web build 均通过。verify-joint.ps1 验证真实 Edge 的刷新与关页重开、HTTP 200 和 SQLite。运行镜像只装 server 运行依赖，安装报告 0 项告警，完整开发依赖仍有 4 项中等告警。
- 数据保护验证：执行 node --test repository.test.mjs，真实 Microsoft Edge 8 项通过、0 项失败。测试主动中止 IndexedDB 事务，验证原档及版本保留、重试成功。并发更新与删除只有一个成功。JSON 测试覆盖往返、语法错误、字段缺失、非法数值、未来版本、大小超限和同 ID 冲突。迁移失败后原档仍可读，成功时保留旧档备份，迁移后刷新可读。设置可跨刷新恢复，损坏时回退默认值。
- 产出与限制：原型代码和测试留在团队仓库外；只更新了 C 的 Handoff 与本记录。测试格式、导入上限和默认设置仅用于验证。共享接口、App 接入、正式配置及 Windows 原生复验仍待完成。

## C-P0-01～03 · M1 存档闭环预演 · 2026-12-10

- 目标：复用 Dexie 仓储验证完整测试快照与保存失败处理。成员 C 授权独立预演。
- 实现：在仓库外添加测试快照、模拟 App 协调、课程结算与场景准备。Dexie 与 IndexedDB 为真实实现；快照校验仅覆盖预演结构。
- 验证：真实 Edge 执行 node --test m1.test.mjs，4 项通过、0 项失败。模拟事务中止后确认旧档仍可读取，重试仅写入，共 1 次结算和 2 次保存尝试；刷新恢复时不重新结算。另验证坏档及场景准备失败保留当前会话和原记录。
- 仓库范围：只更新 C 的 Handoff 与本记录。未接入正式 App、共享 Schema、真实课程结算或小游戏，未运行 M1 正式验收。

## C-P0-06/08 · 关页边界与存档 ID 预演 · 2026-12-10

- 原型与验证：扩展仓库外的 M1 Edge 测试。使用 Dexie 测试钩子让事务在写入后、提交前保持打开，并关闭标签页。重开后读回旧档；在提交成功后关页的对照用例读回完整新档。
- 同名存档用例：删除旧档，再用新 UUID 创建同名档。旧标签页使用原 ID 和版本更新或删除均收到 SAVE_NOT_FOUND，新档和列表保持正确。
- 实际结果：node --test m1.test.mjs 共 7 项通过、0 项失败。仓库内只同步 C 的工程记录。测试覆盖关标签页的受控提交边界；正式存档 ID 策略和 M1 联调仍待确认。

## C-INIT-03 · 最新团队底座接入复验 · 2026-12-11

- 按成员 C 授权快进本地 C-wyf 到 bdd8cd7，保留既有未提交记录。另在仓库外的快照添加独立 Dexie 原型页面及 Dexie 4.4.7。
- 实际执行 npm ci、lint、format:check、typecheck、test、build，均通过，Vitest 29 项。浏览器测试 node --test browser-check.mjs 通过 1 项，覆盖真实 Edge 在 Vite 开发服务器中的保存、刷新与关页重开。首轮检查发现独立测试脚本的 URL 全局变量触发 lint，显式导入后复验通过。
- 待 A 确认 Web Workspace 和根锁文件变更。原型与依赖修改保留于独立副本；团队仓库本轮只更新 C 工程记录，无提交、上传或 PR。

## C-INIT-03 · 本地接入 · 2026-12-11

- 成员 C 确认先在本地接入，Web 依赖与根锁文件随 PR 交给 A 审查。
- 实际执行 npm ci、lint、format:check、typecheck、test、build 均通过，Vitest 29 项。以仓库外的浏览器测试驱动本地 C-wyf 的开发原型页面，真实 Edge 1 项通过，覆盖写入、刷新和关闭标签页再打开。
- 新增 infrastructure 原型静态页面与读写模块，修改 Web Workspace 依赖及对应根锁文件。原型使用测试记录，正式本地存档仓储及契约另行实现。

- 共享记录检查当前报告 3 个新增原型文件未跟踪。尚未暂存，提交前需按仓库流程复查。

## C-INIT-01/02/04/05 · 合并送审准备 · 2026-12-11

- 接入 apps/server Workspace、TypeBox 请求校验、Drizzle 迁移及多阶段 Dockerfile；原型代码与测试使用独立 SQLite 临时库。根 scripts 调用 Web Vitest 和 server node:test，未改其他成员源代码。
- Linux Docker 使用根锁文件 npm ci，Web/server 类型检查、迁移生成检查、Web build、根 npm test 均通过（Web 29、server 4）。临时容器 HTTP 200，运行阶段 SQLite 查询成功后已停止。构建阶段仍报告 4 项开发依赖中等告警，服务端运行依赖 0 项告警。工作区 ESLint 与前后端源码格式检查通过。真实 Edge 复验开发原型刷新与重开 1 项通过。
- 依据 A/B/D 反馈，在 C Handoff 汇总 C-INIT-04 契约候选及待决项；未修改正式共享签名或 Schema。待 A 审查根脚本、依赖与锁文件。Windows 原生干净安装限制仍按此前记录，联合复验采用 Linux Docker。

## C-P0-01～03 · 本地仓储候选 · 2026-12-11

- 成员 C 确认可先按 A/B/D 已反馈的边界开发。新增本地仓储和候选结构校验，使用测试快照，未修改公共 contracts 或其他成员模块。
- 执行 lint、format:check、typecheck、test:web 和 build，均通过，Web 29 项。仓库外的 local-repository-check.mjs 使用真实 Edge 和 IndexedDB 验证 CRUD、两标签并发、旧版本更新及删除保护、刷新恢复、非法数据、未知版本、坏档读取和已删除 ID 不可复用，1 项集成场景通过。浏览器测试未纳入根测试入口。
- 生命周期边界：候选库保留删除 ID 防止复用；无自动迁移或修复坏档。仍需冻结正式 Schema，并由 App 接入和联调真实快照。未暂存、提交或上传。


## C-INIT-04 · 存档契约送审稿 · 2026-12-11

- 依据 A/B/D 反馈和模块所有权，在 C Handoff 收敛 SaveData 外层、App 候选签名、界面状态、首次建档默认值及本地 CAS 边界。补齐挑战检查点未提交、提交结果不明、技术启动失败及结算后关页的处理方案。
- 本轮仅调整 C 的设计记录。技术启动失败暂按中断处理，持久化凭据待 App/C 定义。实际快照字段、正式 Schema 和真实联调仍由对应模块交付。运行 `git diff --check` 作文档差异检查。

## C-P0-04 · 本地 JSON 备份候选 · 2026-12-11

- 实现导出与新档导入，复用本地仓储结构校验和创建事务。备份文件暂限 1 MiB，测试覆盖超限、坏 JSON、未来版本、领域拒绝及 ID 冲突。
- Web TypeScript、Prettier、infrastructure ESLint 和 Vite 构建通过；Web Vitest 共 32 项通过，新增备份测试 3 项使用仓储及领域校验替身。仓库外真实 IndexedDB 往返测试尝试运行，Edge 未能启动，未执行用例断言。App/UI 接入与真实领域校验待联调。

## C-P0-05～08 · 本地仓储收尾 · 2026-12-11

- 增加事务化迁移备份与设置仓储。新增 fake-indexeddb 测试依赖及仓储、设置回归用例，未修改共享契约和其他模块。旧版转换器和设置默认值由调用方注入。
- 根 npm test 通过（Web 38、server 4）；Web/server TypeScript、Web 格式检查、ESLint 与 Web build 通过。仓库外 Edge 实跑当前源码的本地仓储和备份往返用例，共 2 项通过。真实 Edge 场景使用测试快照，未覆盖 App/课堂正式联调。

## C-INIT-01～05 · M0 送审自查 · 2026-12-11

- 整理 M0 原型与 P0 仓储候选的审查范围。核对共享工程记录已受 Git 跟踪且未被忽略，并准备使用临时索引模拟提交文件清单。
- 临时索引范围共 27 个文件，`check-shared-docs.mjs` 与暂存差异检查通过，实际索引未变。已只读核对远程 main 与 C-wyf。
- Linux Docker 使用现有锁文件重新干净安装并构建通过，Drizzle 无额外迁移，Web 38 项、server 4 项通过。临时运行容器通过 HTTP 200 和 SQLite 查询，容器已退出并自动移除。构建依赖仍报 4 项中等告警，运行依赖审计为 0。

## M1 存档跨模块验证（db05fef）

- 独立导出同一提交，npm ci --ignore-scripts。apps/web 下 tsc --noEmit、vitest run（13 文件 73 项）、vite build 通过，主 JS 约 5.15 MB，有分块警告。clock 和 random 的 node --test 共 25 项通过。
- 仓库外 Edge 脚本通过 Vite 加载真实模块。从教学楼区域按 D 移动，重载后位置各轴误差不超过 0.02，朝向一致，越界恢复被拒。种子 42 推进一步，重载后下一值 1925393290。分别读回第 2 天 00:00（余量 0.25）、睡眠后第 3 天 08:00、第 7 天结束标记。
- 2048 种子 1、目标 8，左上右下左上得 16 分。切换跑酷后旧回调无效，中止仅返回一次。双页持有 revision 1，一次成功一次 SAVE_CONFLICT。对写入注入事务 abort，确认版本 2 原记录不变，仅重写同一快照后读回版本 3，Mock 知识为 20；另一个损坏记录被拒读。
- AI 执行预演和核对，未修改业务代码。真实奖励幂等、完整课堂操作、活动会话接管和共享字段仍待正式联调。

## 2026-12-17 M2 C-P0-03/04/05/08

AI 检查发现同 revision 普通更新能绕过迁移保护，导入校验抛错会中断调用。修复前 4 项回归测试失败，修复后新增共 6 项，覆盖旧版并发读取只备份一次、坏档和未来版本保护、旧 JSON 迁移与失败、校验异常及 ID 异常。使用 fake-indexeddb 和测试迁移函数。未改变共享契约。
在 db05fef 独立副本覆盖本次四个 TS 文件，Web vitest run 79/79、tsc --noEmit、vite build 通过（大包警告）。Edge live.mjs 复验真实 IndexedDB 冲突、回滚、重载和世界恢复通过，结算仍为 Mock。

## 2026-12-17 C-P0-05/08 备份恢复复验

AI 在现有 Dexie 事务和创建路径上实现只恢复到新档，避免回滚覆盖较新进度。新增两个 fake-indexeddb 用例。独立副本中运行 vitest run（81/81，其中基础设施 17 项）、tsc --noEmit 和 vite build 通过，主包体积警告仍在。四个 TS 文件 ESLint、Prettier 通过。
仓库外 Edge 脚本 backup-check.mjs 注入版本 0 测试样本和迁移函数，读取生成备份后损坏原档。两页向同一新 ID 恢复，一次成功、一次 SAVE_ID_CONFLICT。重载后新档时间为 480，原档仍报 INVALID_SAVE_DATA，备份键仍在。正式历史数据和业务验证待联调。

## 2026-12-18 C-P0-03/04/08

回归测试复现误传失败 Result 对象能绕过导入判断，改为严格布尔校验。af88531 独立副本覆盖本次两个 TS 文件，Web vitest run 110/110、业务 node --test 78/78、tsc --noEmit、vite build 通过，仍有大包告警。
仓库外 bc.mjs 使用 Edge、Dexie、真实 createGameplay，种子 123。以固定世界数据、构造的跑酷成功结果和显式所有权参数测试。签到后和奖励结算后各中止一次写事务，重试保留挑战配置，原档回滚，读回后重复提交未重复发放知识 20 和经验 8。逐日睡眠并存取七次，新学期刷新读回。关闭检查点所在页再开新页恢复，旧结果返回 CHALLENGE_NOT_ACTIVE。异常业务状态导入及无权恢复均被拒绝。未模拟进程崩溃或实现 App 锁。

## 2026-12-18 V0 存档异常排查

仓库外 conflict-check.mjs 在真实 Edge 验证首次保存、读取、刷新后冲突及读档后重写，另用真实业务快照构造另一写入者更新版本，检查点重试仍拒绝覆盖。首次场景初始化出现 Rapier recursive use 异常，等待后复验成功，未修改世界或 App。C 新增非法 revision（0、-1、1.5、字符串、null）回归测试，修复前 5 项失败，修复后完整 Web 116/116 通过。冲突恢复仍需 App 调用现有接口并校验所有权。

## 2026-12-18 连续存档回归及恢复方案

新增两项 fake-indexeddb 测试：建档→签到→检查点→结算保存，注入 QuotaExceededError，验证旧版本保留、同快照重试递增一次、迟到写入冲突；刷新后重复创建拒绝，读取最新快照后更新成功，旧写入仍拒绝。使用结构测试数据，不模拟业务结算。累计本轮新增 7 项，86c61e8 独立副本 Web 118/118、tsc --noEmit、vite build 通过，原有大包告警。恢复调用建议记录于 C Handoff，未修改公共契约或 App。

## V0 启动与恢复支持收尾

在 86c61e8 独立副本叠加 PR #15 的仓储修改，用 Edge + IndexedDB 执行 startup-check.mjs；真实 B 业务模块按签到、挑战检查点、结算、日终顺序保存，revision 1→5，关闭页面后继续至 6，列表、重复建档、过期删除和 tombstone 检查通过。固定世界及构造结果，所有权为测试参数。集中记录当前仓储接口、错误码、启动与自动保存调用规则。正式 App 集成仍由 A/D 完成，本次仅工程记录更新。

## M3 C-P1-01～05 第一批开发

新增 0001 migration、database.ts、password.ts、sessionStore.ts、accountService.ts、authRoutes.ts，server.ts 通过显式本地环境参数启用候选认证接口。无新增依赖。Node 24.24.0 原生 better-sqlite3 可直接运行。node --test app.node-test.ts database.node-test.ts 共 7/7；服务端 tsc --noEmit、ESLint、Prettier 变更文件检查通过；Drizzle 再生成无变化。真实本机随机端口 HTTP 注册/登录/me 通过，测试使用临时文件数据库并关闭清理。Docker daemon 当前不可用，未进行容器测试。HTTP 响应 Schema、Swagger、后台清理、失败专用限流及部署安全仍待完善。PR #15 已提交的 P0 内容保持原远程版本，M3 修改暂存于本地工作区，未提交。

## M3 第二批开发验证

真实 SQLite/Fastify inject 云保存两账号隔离、未认证/CSRF 拒绝、同 revision 并发仅一成功、容量5、过期删除、OpenAPI 路径和请求 Schema 通过。真实文件数据库在线备份和另存恢复，拒绝覆盖现有目标，旧 Session 不复活。云快照验证为显式测试 fixture，生产入口尚未接入该 validator。
server node --test app.node-test.ts database.node-test.ts 9/9；服务端 tsc、ESLint 通过。Web 新增 APIClient/AuthClient 2 项 fetch Mock 测试，86c61e8 独立副本叠加本地仓储及客户端修改，17 文件 120/120、tsc、vite build 通过，原有大包警告。本地仓库 Web 缺 Three/Rapier 依赖，因此使用已安装完整依赖的独立副本验证。Docker、Swagger UI、正式共享校验和同步暂未验收。没有提交或推送。

## M3 第三批测试记录

Web 云端仓储、同步与 authClient 测试；独立副本 18 文件 123/123、tsc、vite build 通过。修正同步测试未使用参数后 ESLint 通过并重跑两项。后端 node --test app.node-test.ts database.node-test.ts 10/10、tsc 通过，Swagger 本地静态资源测试通过。
真实 Edge m3-edge-check.mjs（仓库外）使用实际 Fastify HTTP、SQLite、IndexedDB、Web Locks；测试注入云快照校验器，模拟 POST 已提交但响应丢失，关页重开后确认 revision 1，较新本地版本仍 pending；另一页持锁阻止上传，释放后上传成功；额外云更新引发冲突，确认云 revision 后覆盖成功。Swagger UI 实际渲染。
Docker Desktop 恢复，首次 Docker Hub 443 超时，ECR Nginx 镜像下载成功，固定摘要。Compose 构建通过，8080 已被其他服务占用，改用默认本机 18080。真实 HTTP 站点、Swagger、注册/登录、重启 backend 后会话持久化及退出均通过，命名卷留存。npm ci 报原有 4 项中等依赖告警，Web 大包警告仍在。尚未启用正式云校验器与 App 账号/同步接入，不视为完整 M3 验收。未提交或推送。

## M3 第四批验收

独立 Web 副本 vitest 124/124、tsc、vite build 通过。后端 node --test app.node-test.ts database.node-test.ts 12/12、tsc、ESLint 通过；追加真实 B 校验的坏档、非法 revision、成功登录不耗失败次数等场景。Edge m3-scope-check.mjs 用真实 HTTP 注册登录和真实 IndexedDB 验证游客/两个账号同 ID 隔离、显式复制和旧句柄拒绝。
Compose TLS 测试启动独立 campus-m3-https，使用临时自签名证书作为额外 CA，真实 HTTPS 认证、Secure Cookie、跨 Origin 拒绝、真实 B V0 快照创建、语义错误拒绝及 413 通过。运行中 SQLite WAL 在线备份并恢复独立副本，账号和云记录一致、恢复副本无 Session；后端容器重启账号/存档仍可读取。没有部署公网或安装根证书。原 npm 镜像审计端点 404，使用 registry.npmjs.org 复验得到开发依赖4中等、运行依赖0。未修改 Drizzle 版本。仍需 A/D 接入正式登录、作用域仓储、自动同步，A 执行精确碰撞恢复，公共契约最终冻结，公网证书和部署验收。未执行 Commit 或 Push。

## M3 最终独立收尾

修正明确业务拒绝导致旧 pending 无法更新、云端删除后保持冲突以及账号切换后的迟到结果反馈。新增4项同步边界测试，覆盖未提交超时重试、确定失败后更新、迟到成功只记原账号、采用云端后本地内容校验与删除保护。Web 19 文件128/128、B 独立78/78、后端15/15（新增并发失败登录、维护 CLI、旧 Schema 恢复），tsc/ESLint/Prettier、vite build 通过；大包告警仍在。单独的 apps/server/load-check.ts 在真实本地 HTTP/SQLite 上复验32竞争写、20读、8创建和20登录，P95分别51/27/14/27ms，单次小规模测试，无生产容量结论。
两套本机 Compose 构建与重启成功。HTTPS 容器实际运行 db-maintenance.ts backup/restore-copy，原库 users/game_saves 与恢复副本一致、旧会话清空、重复目标拒绝。补齐 deploy/README.md，使用独立恢复副本，未切换活动库。未进行公网部署。C 当前提交仍为206740e，PR #15 未合并，M3 修改未提交/推送；正式 A/D 接入、共享契约、精确世界恢复与公网安全验收仍待完成。

## PR #16 复验修复

基于最新 main 95a8cd1 合并到 C-wyf。修复 appWriteId 在云请求 Schema、V0 校验、state_json 持久化和响应投影的兼容；新增可选 UUID 校验，旧无标识档通过。Dexie v3 账号内 legacyMappings 与新档事务创建，测试两页竞争仅创建一份、重试不覆盖、删除后拒绝复建。新增服务器标识往返/非法值/CAS 测试及客户端映射测试。独立副本 Web 152/152、B 独立92/92、Server16/16，tsc/build、变更文件 ESLint/Prettier 通过；Web 大包警告仍在。
真实 Edge legacy-cloud-check.mjs 从最新 main 实际试玩页面点击保存，获得固定 integration-playtest 和 App 生成的 appWriteId。真实 HTTP 注册登录、显式导入账号 UUID 档、二次导入返回同 ID、云同步上传、下载、更新标识、旧版本409、下载另存、B 恢复及真实 GameApplication 世界恢复均通过；游客源记录完整不变。测试比较 JSON 不依赖属性顺序。App 的正式导入入口仍由 A 接入，未改 A/B/D 源码；公共契约待确认。

## 2026-12-22 P1/v3 持久化与云同步兼容复核

- 新增 `apps/web/src/infrastructure/saveV3Compatibility.test.ts`（4 项）：使用 B 的真实 `createGameplay`（v2）、构造 v1 历史形态与 `createP1Gameplay`（v3）验证本地保存/读取/恢复迁移回写，JSON 导出导入与非法 v3 拒绝，游客/账号作用域隔离与显式复制，以及 v3 云端上传、冲突和 `use-cloud` 校对。
- `apps/server/app.node-test.ts` 新增 V1 HTTP/validator 用例：确认服务端接受 v1/v2/v3 并在非法 `campus`、`modelVersion`、`contentVersion` 时拒绝；创建、更新、非法 v3 返回 422、旧 revision 返回 409，读取保持 v3 原样。
- 兼容结论：现有 C 生产代码无需修改即可处理 P1 v3 快照（外层仍为 `schemaVersion: 1`、`contentVersion: integration-playtest-1`、`shahe-campus`）。仅新增测试与记录，未改 A/B/D 源码或共享契约。
- 验证结果：Web 6 个相关文件 38/38，另 `V1Integration` + `PrototypeIntegration` 9/9，合计 47/47；server `app.node-test.ts` + `database.node-test.ts` 17/17；Web/server `tsc --noEmit` 均通过。未 commit 或 push。
- 待确认：若 P1 正式启用新的外层 `contentVersion`，需 A/B 确认后同步调整服务端 `cloudValidation.ts` 的白名单。

## 2026-12-23 A PR #27 六角色 ID 兼容复核

- 复核对象：A 的 PR #27（head `837a5a0`，基于 `4d5db1d`，新增 `girl-linxi`、`girl-suwan`、`girl-xiaotao`、`boy-chenyu`、`boy-linmo`、`boy-luoyang` 六角色及 `avatar-preview`）。
- 外层协议未变：PR 仍输出 `schemaVersion: 1`、`contentVersion: 'integration-playtest-1'` 与 `shahe-campus` 世界，C 的 `cloudValidation.ts` 白名单无需调整。`validateSnapshot` 对 `profile.baseModelId` 仅要求非空文本，六个新 ID 全部通过，且服务端云校验器因动态加载同一 `validateSnapshot` 自动接受。
- 旧档迁移：v1/v2 的 `profile.baseModelId: 'default'` 经 `prepareRecovery` + `restoreSnapshot` 升为 v3 后仍保留 `default`，快照校验与云校验均通过；前端 `resolvePlayerAvatar` 将 `default`/未知 ID 回退到 `girl-linxi`。新角色 ID 经本地仓储保存/读取保持原值，v3 `modelVersion` 为 3。
- 实测：PR worktree 上临时 Web 用例（六 ID 的创建/校验/迁移/本地往返/回退）与临时 server `node:test` 云校验用例均通过；现有 `PlayerAvatarCatalog.test.ts`、`p1Features.test.ts`、`V1Integration.test.tsx` 共 10 项通过。复核后已删除临时测试与 worktree，未修改 C 生产代码，未提交或推送。

## 2026-12-23 v3 六角色正式回归与发布前自查

- 在基于 main `4d5db1d` 的本地 `C-wyf` 分支开展发布前收尾；未修改 A/B/D 源码或共享契约，未 commit/push。
- 正式回归：`saveV3Compatibility.test.ts` 新增第 5 项，覆盖六个新 `profile.baseModelId` 的 v3 校验、本地保存/读取，以及旧 v2 `default` 保存与迁移后保留；`app.node-test.ts` 新增真实监听 `127.0.0.1` 随机端口的 HTTP 用例，经 `/api/v1/auth` 注册登录后，对六个新 ID 和 `default` 逐个执行 `/api/v1/saves` 创建、读取、删除往返。
- 发布前清理：移除未使用的 `/prototype/validate` 原型路由及 2 项旧测试；更新 `localSaveRepository.ts` 候选注释；`deploy/nginx.https.conf` 增加 HSTS、X-Frame-Options 和 Permissions-Policy；`deploy/README.md` 增加正式上线检查清单（TLS/域名、日志监控、备份恢复、单实例边界、发布复验）。
- 验证：根 `npm test` Web 34 文件 234/234、Server 16/16；Web/server `tsc --noEmit` 均通过；Web `vite build` 通过（既有约 5.5 MB 分块告警）；全仓 `eslint .` 通过；变更文件 Prettier 通过。未进行公网部署、真实域名证书、浏览器 E2E 或 Docker 重建。

## 2026-12-23 B v4 复核与 C 侧兼容回归

- 在 `main`（`d76e310`，B PR #30 已合并）复核 v4：业务 `modelVersion=4`、`legacyTerm` 必填布尔、八课与旧入口 `V4_REQUIRED` 行为符合 `PLAYTEST.md`。外层 `schemaVersion: 1`、`contentVersion: integration-playtest-1`、`shahe-campus` 未改，`cloudValidation.ts` 动态调用真实 `validateSnapshot`，C 生产代码无需改动。
- 补入 `apps/web/src/infrastructure/saveV4Compatibility.test.ts`（3 项）：真实 v1/v2/v3/v4 本地往返，旧档经 `createV1Gameplay().restoreSnapshot` 迁移为 `modelVersion: 4, legacyTerm: true` 并写回，旧 P0/P1 入口以 `V4_REQUIRED` 拒绝 v4；v4 课堂 `lesson`/`studyKnowledge` 经本地保存与 JSON 导入导出保留，畸形 `legacyTerm` 导入拒绝；v4 云端上传、冲突和 `use-cloud` 解决。
- 更新 `apps/server/app.node-test.ts` 云校验用例：接受 v1/v2/v3/v4，拒绝缺失/非布尔 `legacyTerm` 与损坏 `campus`，真实 HTTP 先存 v3 再写回 v4 并验证冲突及最新数据。
- 验证结果：根 `npm test` Web 40 文件 260/260、Server 16/16；Web/server `tsc --noEmit`、全仓 `eslint .`、`format:check`、变更文件 Prettier、`npm run build` 与 `npm run check:docs` 均通过（构建仍有既有大包告警）。A 仍需把 App 入口切到 `createV1Gameplay` 并完成真实浏览器七天试玩。
