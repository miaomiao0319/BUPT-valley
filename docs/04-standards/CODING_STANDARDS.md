# 代码规范与依赖边界

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

UTF-8、LF、2空格、单引号、分号；PascalCase 类/接口，camelCase 函数变量，UPPER_SNAKE_CASE 常量；英文标识符，中文文档及必要注释。严格 TypeScript，unknown + narrowing 代替滥用 any。ESLint flat config + typescript-eslint + React Hooks、Prettier + eslint-config-prettier/EditorConfig；独立 typecheck。Conventional Commits + commitlint。统一 ESM（web Bundler/server NodeNext/contracts ESM .d.ts），根锁文件；依赖新增说明，公共版本经 A 协调。

模块只经 index.ts/注入端口/共享契约；禁止循环和跨模块深层 import。ESLint 边界用 no-restricted-imports 或经验证的等价规则，检查相对路径和别名；B 不能导入 A/C/D 实现，前端不能导入 server，contracts 不依赖平台。按功能就近测试；不新增无意义抽象、巨型 Application 类。失败使用 Result、异常统一记录；异步清理、幂等、不泄露秘密。变更需更新 Handoff/AI log 与相关文档，参见 FILE_TRACKING_POLICY。

目标命令待 M0 建立：npm ci, npm run dev/dev:web/dev:server, lint, format:check, typecheck, test, test:coverage, test:e2e, check:docs, check:contracts, check:assets, build, verify。初始化前仅执行实际存在的脚本；不得声称未配置命令通过。
