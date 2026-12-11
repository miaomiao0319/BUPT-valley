# 邮苑物语 · BUPT-Campus-Tales

以北京邮电大学为原型的 Web 3D 像素风校园生活模拟游戏。四人团队，智能软件工程课程大实践。轻松探索、课堂小游戏、生活养成、随机事件、猫咪互动、角色成长。

**当前工作树包含工程基准及 Web 启动底座，不是游戏代码 v1.0。** 尚无已验证的游戏实现或部署服务。请勿将设计示例当作实现或测试证据。

## 开始使用（A 先操作）

1. 将 ZIP 解压到已有仓库根目录；先检查已有 README、忽略规则和工作区，按需合并，不覆盖其他成员未提交工作。保留隐藏目录 `.github` 等；不要将 ZIP 本身或外层目录提交。
2. 阅读 [AGENTS](AGENTS.md)、[贡献指南](CONTRIBUTING.md)、[文件跟踪策略](docs/04-standards/FILE_TRACKING_POLICY.md)。填入真实 GitHub 用户名，将 `.github/CODEOWNERS.example` 复制为 `.github/CODEOWNERS`；检查账号具有对应权限。截止日期、部署配置等见 [待确认清单](docs/01-project/OPEN_DECISIONS.md)。
3. 精确暂存本包文件（含隐藏文件），运行 `node tools/scripts/check-shared-docs.mjs`。需要 Git 与 Node.js；目标运行环境 Node.js 24 LTS。脚本检查跟踪状态，必须在 `git add` 后执行。检查 `git diff --cached --name-only` 与 `git diff --cached`，人工提交、推送 main（首次基准由 A 授权；此后走 PR）。
4. 邀请 B/C/D 克隆仓库，发放 [四人 Prompt](docs/05-collaboration/CODEX_PROMPTS.md)。每人建立独立功能分支、读取最新基准，按任务开发。未连接仓库的 GPT 可手动上传相关 Markdown（不要上传密钥）。
5. 按 [开发计划](docs/05-collaboration/DEVELOPMENT_PLAN.md) 做 M0 原型与公共契约，再做 M1 首个真实纵向闭环。根 npm 工程和 Web 启动底座已建立，server、共享契约及完整 M0 验证仍待完成。

## Web 工程启动（A-INIT-01 子任务）

使用 Node.js 24 和 npm，在仓库根目录执行 `npm ci`，然后运行 `npm run dev:web`，打开终端显示的本地地址。当前页面为开发占位入口，尚无游戏功能。

检查命令：`npm run lint`、`npm run format:check`、`npm run typecheck`、`npm test`、`npm run build`。单元测试使用 Vitest/jsdom，不能替代真实浏览器或 WebGL 验证。Server 和 contracts 工作区、CI 代码检查及共享契约尚待后续任务。

## 文档导航

| 领域 | 入口 |
|---|---|
| 需求与玩法 | [项目规格](docs/01-project/PROJECT_SPEC.md) · [游戏设计](docs/01-project/GAME_DESIGN.md) · [范围](docs/01-project/SCOPE.md) · [术语](docs/01-project/GLOSSARY.md) |
| 架构 | [技术栈](docs/02-architecture/TECH_STACK.md) · [架构](docs/02-architecture/ARCHITECTURE.md) · [目录](docs/02-architecture/DIRECTORY_STRUCTURE.md) · [模块](docs/02-architecture/MODULE_DESIGN.md) · [数据](docs/02-architecture/DATA_MODEL.md) · [流程](docs/02-architecture/CORE_WORKFLOWS.md) · [数据库](docs/02-architecture/DATABASE_DESIGN.md) · [部署](docs/02-architecture/DEPLOYMENT.md) |
| 接口 | [契约索引](docs/03-contracts/README.md) |
| 工程规范 | [代码](docs/04-standards/CODING_STANDARDS.md) · [资源](docs/04-standards/ASSET_GUIDELINES.md) · [UI](docs/04-standards/UI_GUIDELINES.md) · [测试](docs/04-standards/TESTING_STANDARDS.md) · [安全](docs/04-standards/SECURITY_STANDARDS.md) · [Git](docs/04-standards/GIT_WORKFLOW.md) · [跟踪](docs/04-standards/FILE_TRACKING_POLICY.md) |
| 协作 | [分工](docs/05-collaboration/TEAM_ROLES.md) · [任务](docs/05-collaboration/TASK_BREAKDOWN.md) · [AI 工作流](docs/05-collaboration/AI_WORKFLOW.md) · [集成](docs/05-collaboration/INTEGRATION_PLAN.md) · [DoD](docs/05-collaboration/DEFINITION_OF_DONE.md) |
| 当前状态 | [进度](docs/06-tracking/PROGRESS.md) · [已知问题](docs/06-tracking/KNOWN_ISSUES.md) · [决策](docs/06-tracking/decisions/README.md) |
| 来源 | [原始方案（历史）](docs/07-references/PROJECT_BASELINE.md) · [参考项目](docs/07-references/HIBUAA_RESEARCH.md) · [技术参考](docs/07-references/TECHNICAL_REFERENCES.md) |
| 检查工具 | [脚本说明](tools/README.md) · [包验证记录](docs/07-references/BASELINE_QA.md) |

P0 最低交付，P1 正式目标，P2 可选。项目为全栈 TypeScript + 原生 Three.js，原始方案的 Python FastAPI 推荐已被 Fastify 取代。
