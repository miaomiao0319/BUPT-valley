# GPT/Codex 协作工作流

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

GPT 适合需求/学习/方案比较；Codex 读取实际仓库、实现、测试、准备 Git 变更；人工决定需求、批准变更、验收和部署。独立 GPT/Codex 对话不会自动共享上下文；main 的正式文档、共享代码、Issue/PR、ADR、Handoff 才是共享工程记忆。

## 每次任务流程
1. 确认成员/Issue/任务范围，检查 Git 当前分支、工作区与最新基准，不覆盖他人改动。
2. 分层读取：README/AGENTS/CONTRIBUTING→TEAM_ROLES/SCOPE/Issue→PROGRESS/KNOWN_ISSUES/本人及依赖 Handoff→相关契约/Accepted ADR→模块 AGENTS、实际代码/测试/Fixtures。初次加入读完整基准，日常按任务加载；无连接 GPT 手动提供相应文件，不能假称访问仓库。
3. 给最小实现计划，确认所有权/依赖；跨模块、公共 Schema、配置、技术栈变更先申请。可以在测试替身下独立开发，标明真实依赖/Mock。
4. 实现与测试，执行真实命令，失败分析；未验证明确写明，不虚构测试、性能、人工修改或完成状态。
5. 更新本人 Handoff（覆盖为当前快照）和 AI_DEV_LOG（追加任务过程），必要契约/ADR/Issue/KNOWN_ISSUES 同步。个人临时记录只 .local-ai/ 或 .codex-local/；共享记录禁止忽略。不要上传完整私人聊天或凭据。
6. 检查 Git ignore/跟踪/差异，执行实际脚本及阶段CI，生成任务交付摘要、待评审事项。Commit/Push/合并/部署需授权，禁止强推、擅自删除已有功能或生产数据。

## 事实来源与冲突
需求已确认 PROJECT_SPEC/GAME_DESIGN/SCOPE；架构已接受 ADR/ARCHITECTURE；运行时结构为已合并 TypeBox Schema/公开 TS 接口；尚未有代码时以本包契约设计为基准。实际进度靠源代码/测试/PR/Handoff；文档不意味着已实现，代码也不一定符合需求。发现不一致记录影响、提出变更，不自行覆盖。原始项目基准是历史资料。私人想法不具有团队约束力。

## 变更申请
Issue `contract-change`：现状、原因、目标 Schema/接口、兼容性、受影响成员、迁移及测试；A+受影响负责人先确认，再同步代码/契约文档/测试/调用方/Handoff。重要架构另建 ADR（Proposed→Accepted/Rejected；后续 Superseded，保留历史）；破坏性变更同一 PR 或协调合并，不让 main 持续坏。公共配置/ignore/依赖变更 A 协调；普通模块内部变更自主。查看 [文件跟踪](../04-standards/FILE_TRACKING_POLICY.md)、[Prompt索引](CODEX_PROMPTS.md)。
