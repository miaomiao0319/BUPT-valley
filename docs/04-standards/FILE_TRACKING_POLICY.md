# 强制文件跟踪与忽略策略

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

**GitHub 是共享工程记忆库。不得把重要进度文件当作 AI 临时文件忽略。** 所有 AGENTS、正式 docs、Handoff、AI_DEV_LOG、ADR、契约及迁移必须跟踪；即使由大模型自动生成也一样。

| 分类 | 策略 | 内容 |
|---|---|---|
| T1 共享工程记忆 | 必须跟踪 | README、CONTRIBUTING、全部 AGENTS、docs/01–07 与 templates；尤其 PROGRESS、CHANGELOG、KNOWN_ISSUES、handoff/A–D、AI_DEV_LOG/A–D、decisions/ADR |
| T2 正式工程资产 | 必须跟踪 | apps 源码、contracts 源码/配置、tests/脱敏 Fixtures、tools、deploy非敏感配置、.github、package.json/lock、tsconfig、.gitignore/.gitattributes/.env.example、Migration及meta、必要脚本 |
| T3 资源 | 必要资源必须同步 | 运行 GLB/PNG/JSON/音效/字体；人工精修 Blender/Blockbench 源；按需 LFS，精选脱敏且许可明确照片；中间可重建资产可忽略但脚本/参数必须跟踪 |
| T4 个人 AI 临时 | 统一忽略 | .local-ai/、.codex-local/；私人对话、草稿、思考、实验缓存；工程结论脱敏整理到T1 |
| T5 运行/敏感 | 忽略且禁止提交 | node_modules/dist/coverage/playwright-report/test-results/.vite/.cache/.venv/__pycache__、*.pyc、*.tsbuildinfo、*.log、*.tmp、*.blend1/2；真实 .env/DB/WAL/SHM/备份/用户存档/密钥/私人对话 |

禁止 `*.md`、`docs/`、`AGENTS.md`、`*progress*`、`*handoff*`、`*memory*`、`*log*`、`packages/contracts/` 等宽泛 ignore；不得使用 `.git/info/exclude`、全局 ignore、嵌套 .gitignore 绕开。允许 *.log 只匹配原始日志。不要把 `.codex/` 一概加入忽略，若团队正式配置明确采用则共享；个人文件放专用目录。A 审批 ignore/attributes/manifest 修改。不得用 git add -f 长期绕过错误规则；已跟踪敏感文件需撤销密钥并按授权清理，单靠 ignore 无效。

## 同一 PR 同步要求
| 变更 | 必须更新 |
|---|---|
| 实质性功能/修复 | 代码+相关测试+本人 handoff/<成员>.md + AI_DEV_LOG/<成员>.md |
| 共享接口 | contracts、相应 docs/03-contracts、测试或经批准的不需变更理由、相关成员交接 |
| 架构 | ADR、架构文档、交接、代码测试 |
| 业务规则 | 配置、GAME_DESIGN或相关说明、测试 |
| 数据库 | Schema、Migration和meta、数据库文档、测试 |
| 资源 | 运行资源/必要源文件、引用配置、许可记录 |
| 依赖 | package.json、package-lock、兼容性说明 |
| 未解决问题 | Issue或KNOWN_ISSUES |
| 纯错字/格式 | 对应文档，可不写开发日志 |

每成员维护本人记录；A 汇总 PROGRESS、发布负责人更新 CHANGELOG，不要求每PR多人改同一文件。Handoff 当前状态快照；AI log 追加式真实过程。不上传原始私人聊天。不要凭文件名忽略 memory/progress/log，按实际用途分类。

## 本地与 CI
暂存后 `node tools/scripts/check-shared-docs.mjs`；脚本检查清单存在、跟踪、忽略规则，并检查共享目录未跟踪正式文件及禁止跟踪的运行/私有路径。`git check-ignore -v --no-index docs/06-tracking/handoff/A.md` 检查已跟踪文件是否仍匹配规则；`git ls-files docs/`、`git status --short --ignored`、`git diff --cached` 检查提交。PR 检查比较 merge-base..HEAD，要求实质性变更有 Handoff+AI log 同一成员配对；跨所有权需人工评审批准。公共契约变更要求相关契约文档，测试变更或人工说明。详见 tools/README。自动化无法看到其他成员机器的全局 ignore 或缺失未知文件，也无法判断记录真实性；每个成员本地执行并人工评审。
