# B 模块交接记录

- 负责人：B（GitHub 账号及 Issue/PR 链接待实际提交时填写）
- 职责：游戏核心规则
- 当前阶段：B-P0-11 独立实现与测试完成，待在真实仓库复核、评审及合并；不代表 M0/P0 完成。
- 当前任务/PR：B-P0-11；建议分支 `feat/B-P0-11-prng`；真实 PR 尚未创建。
- 最近更新：2026-12-11

## 当前可用功能

- `apps/web/src/gameplay/random/RandomGenerator.ts`：纯 TypeScript、无新增依赖的可复现 PRNG；支持 uint32、浮点数、安全整数区间、确定性子种子、Fisher–Yates 洗牌、JSON 状态恢复。
- 返回值与下一状态分离；输入状态不变，允许业务命令失败时丢弃未提交的随机状态。
- 算法固定为 `mulberry32-v1`；相同种子/状态和操作序列得到相同结果。不是安全随机数，不用来生成唯一 ID。

## 公开接口

本次仅新增 Gameplay 内部算法模块。没有修改共享 contracts、GAME_STATE.md、GameStateReader、App、存档接口或小游戏类型；未创建私有公共 GameState Schema。

内部算法状态含 algorithm、seed、state。A/B/C 需要在 M0 冻结 RandomState/GameStateSnapshot 的实际 Schema，并保留已推进的随机状态而非仅保存初始种子。D 仍按公共配置使用其自身小游戏 PRNG。

## 对其他成员的影响

无运行时跨模块调用、无新增依赖或公共契约变化。后续 B-P0-05 可使用本模块确定课程挑战计划；C 存档需保存已确认的 PRNG 状态。B 不直接访问 C 的仓储。

## 当前依赖

上传的工程基准 ZIP 中尚无 package.json、实际共享 Schema 或 Git 元数据；GitHub 最新 main/Issue/D 分支无法从本环境读取。当前实现不依赖这些尚未获取的文件。独立测试没有使用 Mock。正式工程、共享 Schema 及现有分支状态须在提交前重新核对。

## 验证

实际环境：Node.js v22.16.0、TypeScript 5.8.3（全局编译器）；目标 Node.js 24 LTS 尚未验证。

- `node --experimental-strip-types --test apps/web/src/gameplay/random/RandomGenerator.node-test.mjs`：11 个测试通过，0 失败、0 跳过。Node 22 提示类型剥离仍为实验功能。
- `tsc --noEmit --strict --noUncheckedIndexedAccess --exactOptionalPropertyTypes --target ES2022 --module ESNext --moduleResolution Bundler apps/web/src/gameplay/random/RandomGenerator.ts`：退出码 0。
- 固定向量、边界、拒绝采样、不可变性、子流及 JSON 恢复已验证；未验证真实 GameState、Dexie 或浏览器集成。
- 在上传基准的隔离 Git 验证副本中，`git diff --cached --check` 及 `check-shared-docs.mjs`、`check-pr-docs.mjs`、`check-contract-changes.mjs` 三个仓库脚本均通过（各 0 错误、0 警告）；使用本地合成提交进行差异验证，不是实际 GitHub PR/CI。
- 全仓 lint、Vitest、构建、目标 Node 24 和真实 GitHub Actions 未执行（当前环境无正式工程配置/依赖及远端访问）。

## 未完成及下一步

- B-P0-11 在真实最新 main 复核后走 C 的非作者评审，合并才标 Done。
- B-P0-01/02、03/04、05/06/07、08/09/10/12 尚未实现；等待 A 提供工程底座与共享类型，按 V1.1 和已确认的时间/课程/存档规则推进。
- 当前 Node 独立测试为无依赖验证方式，待正式 Vitest 工程可用后协调测试接入；不替代全仓门禁。
