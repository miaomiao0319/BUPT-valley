# 工程基准检查工具

本包的三项检查脚本仅依赖 Node.js（目标24 LTS）和 Git，无需 npm install，无需游戏实现。基准包解压到仓库根目录后先暂存正式文件：

```bash
node tools/scripts/check-shared-docs.mjs
# 任务分支已 commit，先 fetch origin main，再检查 PR 实际提交差异：
node tools/scripts/check-pr-docs.mjs --base origin/main
node tools/scripts/check-contract-changes.mjs --base origin/main
```

`--base` 可传可信基准分支或 SHA（CI 使用 PR base SHA），脚本用 merge-base 与 HEAD 比较，不读取未提交的工作区差异作为 PR 证据。若缺少基准提交应先 fetch，脚本报错而不是跳过。`check-shared-docs` 检查 manifest 必需路径、实际存在、Git 索引跟踪、忽略规则（包括已跟踪路径的 `--no-index`）以及正式目录下未跟踪/被错误忽略的文件；拒绝已跟踪的私有、敏感和运行产物路径。Git 本地全局 ignore 在本机可检测，远端 CI 不知道其他机器的私有设置。路径检查无法证明文件内容无秘密，后续 Gitleaks 及人工检查仍必要。

`check-pr-docs` 对实质性变更要求至少一名实际贡献者的 Handoff 和 AI_DEV_LOG 同时变化；不同成员分别更新自身记录。脚本对所有权与配对角色不一致给出警告（跨模块必须经人工批准），无法可靠从 GitHub 用户名推断成员身份。修改数据库 Schema 时要求同 PR Migration SQL 及 DATABASE_DESIGN；依赖清单变更提示锁文件检查。`check-contract-changes` 对 contracts/src 或共享包代码变更要求对应契约文档变更，缺少测试/Fixture 差异给出警告（评审须检查测试证据或 N/A 原因）；禁止以空改动骗过检查。脚本不判断批准真实性、Markdown 内容正确性或测试是否真运行。仅纯文档文字变更可不写两个日志。

所有失败输出路径/原因并退出非零。CI `.github/workflows/docs-check.yml` 仅运行这些已提供工具；主分支 push 只做跟踪检查，PR 做三项。其他 CI 和 npm 包装命令按 M0/P0/P1/P2 创建。脚本/manifest/ignore 的修改需 A 审批，审查 PR 不得通过修改检查脚本绕过门禁。
