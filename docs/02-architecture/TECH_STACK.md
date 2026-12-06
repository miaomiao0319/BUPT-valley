# 已确认的技术栈

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

## 核心技术（12项）
| 序号 | 领域 | 确认选型 |
| --- | --- | --- |
| 01 | 整体 | Three.js + Web 客户机—服务器；模块化单体；轻量 Monorepo npm Workspaces |
| 02 | 语言 | TypeScript Strict Mode；共享类型 |
| 03 | 3D | 原生 Three.js（不用 React Three Fiber），固定斜视角/正交原型，WebGL2 |
| 04 | UI | React + TypeScript + CSS Modules + CSS Variables；无大型 UI 库 |
| 05 | 工程化 | Node.js 24 LTS + npm + Vite；根 lockfile；独立 tsc 检查 |
| 06 | 状态 | Zustand Vanilla Store + React useStore；WorldState / GameState / SaveData / UI 分层 |
| 07 | 资源 | 照片驱动 AI 混合建模，Codex + Blender Python bpy 参数化，校园俯瞰/多视角照片；Three.js+TS+JSON 基础环境；Blockbench/Blender 角色猫咪；Meshy/Tripo 可选；GLB/glTF、PNG、Low Poly 像素风、人工精修 |
| 08 | 物理 | @dimforge/rapier3d-compat；运动学控制器、胶囊、静态简化碰撞、Sensor、JSON、固定步长；渲染碰撞分离，不做复杂寻路/多余动态刚体 |
| 09 | 小游戏 | React+Canvas 2D+TS；2048 CSS Grid、跑酷/贪吃蛇 Canvas、打地鼠 CSS Animations；MiniGameManager 及统一生命周期，逻辑渲染分离，B结算；不用 Phaser/PixiJS |
| 10 | 后端 | Node.js 24 LTS + TS strict + Fastify + TypeBox + OpenAPI + npm Workspaces + Vitest |
| 11 | 持久化 | SQLite + better-sqlite3 + Drizzle ORM/Kit；关系+JSON；IndexedDB+Dexie；LocalStorage 仅设置；JSON导入导出；Repository、共享Schema、schemaVersion迁移、revision冲突；Session/HttpOnly Cookie/SQLite Store/Argon2id、CSRF、HTTPS、限流 |
| 12 | 联机部署 | 浏览器原生 WebSocket + @fastify/websocket + JSON/TypeBox，自定义 RoomManager 四人内存房间，低频同步插值、重连快照、五子棋服务端权威；Linux + Docker Compose v2 + Nginx + HTTPS/WSS + Docker Volume，同域、模块化单体，P2可选 |

## 工程辅助（已确认）
| 分类 | 工具 |
|---|---|
| 测试 | Vitest + @vitest/coverage-v8 + Mock；React Testing Library + jsdom；Fastify inject + 临时 SQLite；Playwright；人工试玩 |
| 质量 | ESLint + typescript-eslint、React Hooks 规则；Prettier + EditorConfig；Conventional Commits + commitlint |
| 协作 | GitHub Flow、短功能分支、PR、Issues、CODEOWNERS、PR 模板、GitHub Actions CI，人工部署 |
| 资源 | Git LFS 按需、glTF Transform + Khronos glTF Validator、Stats.js + renderer.info、Rapier debug |
| 接口日志安全 | TypeBox/Fastify Type Provider、OpenAPI/Swagger UI、Fetch/ApiClient、Pino/pino-pretty、Helmet/Rate Limit/CSRF、npm audit/Dependabot/Gitleaks |
| AI | 全局及局部 AGENTS.md、Markdown/Mermaid、ADR/Handoff/AI_DEV_LOG、自动契约检查；预留服务端 LLMProvider、Prompt 版本/结构化输出；供应商 TBD |

## 补充机制（随阶段引入）
P0: 自制 FSM/InputManager/EventBus、可复现 PRNG、crypto.randomUUID（安全上下文）、fake-indexeddb、jest-dom、LoadingManager/cache、React Error Boundary、全局错误处理、.gitattributes、资源授权清单。HTMLAudioElement/Web Audio 按 P0/P1 需要。P1: tsx、concurrently、环境变量校验、SQLite Backup、healthcheck；Ruff 按需用于 Blender Python。P2: ws 测试客户端；AI 直接 API，不引入 Agent 框架/向量库/本地大模型。Husky、lint-staged、Drizzle Studio、Meshopt/Draco/KTX2 等按需，不是硬依赖。

## 兼容性验证（M0，未实测）
- 单一根 package-lock.json，npm ci；npm Workspaces 使用标准包名/兼容版本，不使用 pnpm 的 workspace:*。不提交 node_modules 或跨 Windows/WSL/Linux 复用原生二进制。
- ESM：根 tsconfig.base，web moduleResolution Bundler，server NodeNext，contracts 编译 ESM JS + .d.ts（Node ESM 相对导入遵循实际配置），全 strict。Vite 构建不替代 typecheck。contracts 先构建；开发 watch 顺序测试。
- 统一 Fastify、TypeBox provider 及 TypeBox 包名（typebox 或 @sinclair/typebox 取决于实际兼容版本，不混装）、Swagger/Session/WebSocket 等插件主版本；Argon2id 实现库待选。better-sqlite3/Argon2id 原生依赖需 Windows/Linux 容器验证。
- React Strict Mode 生命周期：只挂载一套 Three.js Canvas/RAF/输入监听，dispose 幂等；Rapier WASM 初始化完成才运行。WebGL2 检测及真实浏览器测试，jsdom 不模拟真实 GPU。
- SQLite Store 需实现插件真实接口，验证 session regenerate/destroy/expiry。Nginx 信任代理与 secure Cookie、CSRF、WSS Upgrade 一起实测。
- Dexie DB 版本与 save schemaVersion 独立；GLB 资源检查，压缩解码器只有使用时才部署。精确依赖版本、运行环境与性能均待原型锁定。

## 不引入
无微服务、Redis、Kafka/RabbitMQ、Kubernetes、Nx/Turborepo、ELK、Prometheus/Grafana、Sentry、Storybook、强制 Git Hooks、大型 UI 框架、R3F、Phaser/PixiJS、XState/RxJS、LangChain（本项目）。
