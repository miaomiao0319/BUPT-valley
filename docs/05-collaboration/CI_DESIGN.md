# 持续集成与发布门禁

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

本包实际提供 `docs-check.yml` 及纯 Node/Git 文档检查脚本，不依赖未创建的 package.json。其余工作流待 M0 和对应阶段实现并实测，不用空壳绿灯伪装完成。GitHub Actions 使用最小只读权限；PR 代码运行不使用生产密钥，不用 pull_request_target 执行不可信代码。

| 工作流目标 | 时机 | 内容 |
|---|---|---|
| docs-check.yml（已提供） | PR、main push | 必要文件跟踪/忽略、PR日志与契约差异检查 |
| ci.yml（待实现） | PR、main | npm ci、lint、format:check、typecheck、Vitest、build |
| e2e.yml（待实现） | PR/手动 | Playwright 核心流程，报告artifact |
| asset-check.yml（待实现） | 资源变更 | glTF Validator、地图引用检查、LFS拉取 |
| security.yml（待实现） | PR/定期 | Gitleaks、npm audit（人工评估）、Dependabot |
| release.yml（待实现） | 手动/Tag | 构建发布/Docker镜像，不自动部署生产 |

M0 文档/基础类型/契约/原型，P0 加单机 E2E、本地存档，P1 加 auth/云存档/部署，P2 选中功能再加 WS/对局。已经启用的功能测试不得因失败永久关闭。npm 命令计划见 CODING_STANDARDS。verify 聚合文档、契约、代码质量、类型、单元测试、构建；较慢 E2E/全量资产/Docker 分开。必须实际执行并记录结果；分支保护能否强制门禁取决于真实 GitHub 权限，不能保证已配置。
