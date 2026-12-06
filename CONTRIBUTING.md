# 贡献规范

按 [团队分工](docs/05-collaboration/TEAM_ROLES.md) 及 [任务清单](docs/05-collaboration/TASK_BREAKDOWN.md) 工作。GitHub Issue 为任务入口；短生命周期功能分支；Conventional Commits；普通 PR 至少一名其他成员评审，公共契约/架构由 A 与所有受影响成员确认；Squash Merge。首次基准提交例外仅由 A 授权，后续禁止直接向 main 推送。

实质性任务同一 PR 必须包含代码、相关测试、本人 Handoff 与 AI_DEV_LOG，涉及公共接口/规则/数据库/资源时同步相应文档和数据。详见 [Git 工作流](docs/04-standards/GIT_WORKFLOW.md)、[文件跟踪策略](docs/04-standards/FILE_TRACKING_POLICY.md)、[AI 工作流](docs/05-collaboration/AI_WORKFLOW.md)、[DoD](docs/05-collaboration/DEFINITION_OF_DONE.md)。个人 AI 草稿只放忽略目录；共享工程记忆不能忽略。

提交前执行 `node tools/scripts/check-shared-docs.mjs`（暂存后）；提交到任务分支后运行 `node tools/scripts/check-pr-docs.mjs --base origin/main` 与 `node tools/scripts/check-contract-changes.mjs --base origin/main`。脚本不代替人工确认，详见 [工具说明](tools/README.md)。工程初始化后还应执行实际 lint/typecheck/test/build 等命令。PR 模板逐项确认，N/A 须说明；不得伪造验证或批准。
