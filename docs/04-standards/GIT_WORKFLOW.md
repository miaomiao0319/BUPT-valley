# GitHub Flow 与 PR

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

Issue 为任务入口，任务编号见 TASK_BREAKDOWN。状态 Backlog→Ready→In Progress→In Review→Done，Blocked 可随时标明。GitHub Projects 可选。标签 owner:A/B/C/D、phase:INIT/P0/P1/P2、feature/bug/refactor/docs/test、blocked、breaking-change、security、contract-change、priority:critical/normal。

```bash
# 在干净工作区，已授权后
 git switch main
 git pull --ff-only origin main
 git switch -c feat/B-P0-07-course-settlement
 # 修改、测试、更新共享记录；精确暂存文件
 git status --short
 git diff
 git add docs/06-tracking/handoff/B.md docs/06-tracking/AI_DEV_LOG/B.md
 # 另逐一暂存本次代码、测试与契约文档
 git diff --cached --name-only
 git diff --cached
 node tools/scripts/check-shared-docs.mjs
 git commit -m "feat(gameplay): implement course settlement"
 git push -u origin feat/B-P0-07-course-settlement
```
不可在脏工作区盲目切分支、reset、stash 或 git add .；不覆盖他人改动。短功能分支不长期 A/B/C/D 分支；fix/A-P0-05-wall-collision、docs/...。提交格式 type(scope): description，feat/fix/docs/test/refactor/style/perf/build/ci/chore。关联 Issue，PR 描述任务、文件、测试、风险、批准及 N/A。普通 PR 至少一名非作者评审；公共契约/架构 A+所有受影响成员；安全 C+另一成员；CI/ignore A+相关成员。Squash Merge，禁止未经授权直接 main 或 force push；首次上传基准例外由 A 授权。CODEOWNERS 评审非写权限；分支保护按实际仓库套餐/权限设置，若无法强制须人工执行门禁。

实质性 PR 同步本人 Handoff + AI_DEV_LOG 及对应测试；公共接口更新 Schema/契约文档/回归测试，破坏变更经共同确认且主分支不长期坏；Migration 及 meta 必须跟踪；资源和授权记录、依赖 lockfile 同步。纯文字修复可不更新开发日志。详细规则见 FILE_TRACKING_POLICY。
