# 全局 Codex / GPT 工作指令

适用于全部目录；下级 AGENTS.md 补充局部约束，不得削弱本规则。先确认成员身份、任务 ID 和当前分支。只执行用户授权的任务；不要覆盖未提交工作。

## 必读与依据

- 先读 README.md、CONTRIBUTING.md、docs/05-collaboration/TEAM_ROLES.md、AI_WORKFLOW.md、当前 Issue 与 SCOPE.md。
- 再读 PROGRESS.md、KNOWN_ISSUES.md、本人及依赖模块的 Handoff、相关已接受 ADR、契约、目标目录 AGENTS.md、代码与测试。无法访问 Issue 时报告，勿编造。
- 需求以确认版项目文档为准；架构以已接受 ADR 为准；机器可校验接口以合并的 contracts Schema/公开类型为准。尚无代码时采用契约文档设计基准。冲突要报告、申请修正，不擅自覆盖。历史原始方案不优先于后续确认。

## 强制工程边界

- A：app/world/资源与公共工程协调；B：gameplay；C：infrastructure/server/deploy；D：ui/minigames/styles。公共接口变更须 A 与受影响成员共同确认。其他模块只能通过公开接口访问；禁止反向依赖和循环依赖。
- B 唯一修改业务状态；A 唯一写世界运行状态；Application 唯一协调模式、输入、快照；C 负责持久化/认证/房间；D 负责表现和小游戏原始结果。不得直接更改其他模块 Store。
- P0 离线完整可玩，P1 云存档，P2 仅在 P1 稳定后启用。未定参数查看 OPEN_DECISIONS.md，不编造决策、测试、性能或完成状态。

## 强制共享工程记忆（不可忽略）

所有 AGENTS.md、正式 docs/**、handoff、AI_DEV_LOG、ADR、共享契约、测试、Migration、必要运行资源必须 Git 跟踪。实质性任务 PR 同时更新本人 `docs/06-tracking/handoff/<成员>.md` 与 `docs/06-tracking/AI_DEV_LOG/<成员>.md`，并同步相关契约、测试与文档。不要将进度文件、memory、handoff、log 等按名称一概忽略。禁止在 .gitignore、.git/info/exclude 或全局 ignore 中屏蔽共享文件；个人临时记录统一放 `.local-ai/` 或 `.codex-local/`。不得提交私人对话、密钥、运行数据库或真实用户数据。修改 ignore 或跟踪清单需 A 审批。

## 开发与交付

1. 检查 Git 状态、同步基准（不自动覆盖本地改动）、确认任务与边界。
2. 最小实现；先检查 Schema，使用符合契约的 Mock 并标明；需要变更先申请。
3. 编写并实际运行测试；未运行/失败必须如实记录。禁止以 Mock 冒充真实实现。
4. 更新 Handoff 当前状态、追加 AI_DEV_LOG、相关文档/Issue；用 git status、git check-ignore -v --no-index、git ls-files、git diff --cached 检查。
5. 按 CONTRIBUTING 和 DoD 准备 PR。未经授权不得 commit/push/merge/部署；禁止 force push、擅自删数据、擅自更换技术栈。报告修改、命令及真实结果、已知问题和下一步。
