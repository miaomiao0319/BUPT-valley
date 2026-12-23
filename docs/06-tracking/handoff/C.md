# C 模块交接记录

- 负责人：成员 C
- 职责：持久化、后端与部署
- 当前阶段：M3 后端与本地持久化已合入 main；P1/v3 与 A PR #27 角色 ID 兼容复核完成，待正式集成与公网部署
- 当前任务：C 模块维护与发布前自查；C 暂无新增开放 PR
- 最近更新：2026-12-23

## 已验证的原型

| 任务 | 独立验证结果 |
| --- | --- |
| C-INIT-01 | Fastify + TypeBox 健康接口返回 200；合法请求通过，缺字段、类型错误及越界请求返回 400。 |
| C-INIT-02 | Drizzle Kit 生成 SQLite 迁移。迁移在两个独立文件数据库中可应用和重复执行，关闭并重开后读回相同数据。 |
| C-INIT-03 | 真实 Edge 写入 IndexedDB 后刷新页面、关闭标签页再打开，均通过 Dexie 读回同一条记录。 |
| C-INIT-05 | Windows 和 Linux 镜像内均通过类型检查和 4 项后端测试。临时容器的健康接口返回 200，验证后已停止容器。 |

原型代码位于团队仓库外。本分支尚无正式存档仓储、后端服务、部署配置或共享 Schema 实现。上述结果是独立原型证据，团队工程测试待接入后运行。

## 接口与依赖

C-INIT-04 已收到 A、B、D 的反馈。C 已整理存档契约送审稿，并以其为开发基线。A 协调共享 Schema 与 Fixtures 的正式冻结。

A 的前端底座 PR #2 仍开放，主分支尚无根 npm Workspace 和锁文件。Dexie 接入依赖 Web 底座及依赖调整确认；后端接入需与 A 对齐 server Workspace、依赖版本和根锁文件。

## 验证限制与下一步

- 后端原型保持严格源码类型检查，使用 skipLibCheck 跳过第三方声明内部检查。
- npm 官方审计报告包含开发依赖时 4 项中等告警，均来自 Drizzle Kit 到旧版 esbuild 的同一依赖链；仅运行依赖的审计为 0 项。正式接入后用团队锁文件复验。
- 接入 C-wyf 后重跑团队类型检查、测试、构建及浏览器恢复验收，根据评审结论推进共享契约。独立验证的命令和环境见 C 的 AI 开发记录。

## 基于 A-cyc 的接入预演

以下验证基于 A-cyc 的 d0aa06f 快照，代码、依赖和锁文件改动均留在团队仓库外的预演目录。

- Dexie：Web Workspace 接入 Dexie 4.4.7 后，lint、格式、类型检查、Web 单测和 Vite 构建通过。构建产物在 Edge 中通过刷新与关页重开恢复验证。当前 jsdom 在 Node 24 上要求至少 24.15.0，实测前端使用 24.22.3。
- 后端：使用 npm 11.21.3 生成的统一锁文件，在 Linux 完成干净安装、两端类型检查、5 项测试和 Web 构建。根测试需限定 Web Vitest 的收集范围，并单独运行 server 的 node:test。Drizzle 迁移 SQL 与 meta 文件需一起保留。
- 容器：构建阶段跑检查和测试，运行阶段仅安装 server 生产依赖。健康接口返回 200，实际加载并执行 SQLite 查询，确认运行镜像无 Drizzle Kit。运行依赖安装报告 0 项告警。
- Windows 限制：npm 11.6.2 生成的预演锁文件出现 esbuild 复装冲突。改用 npm 11.21.3 后，Windows Node 24.22.3 环境的干净安装仍在 better-sqlite3 构建环节受阻，日志显示缺少 VC++ 工具链。该组合尚未通过，Linux 路径已验证。正式接入前需与 A 确认 Node/npm 版本、Windows 原生依赖安装路径及根测试命令。

## M0 验收证据与正式接入清单

- 独立浏览器原型：运行 npm test，在 Edge 中通过写入、刷新、关闭标签页再打开的 1 项验证。
- 独立后端原型：运行 npm run db:generate、npm run typecheck、npm test，Windows 和 Linux 各通过 4 项测试。Docker 容器的健康接口返回 200。
- 联合 Workspace 预演：基于 A-cyc d0aa06f，使用 npm 11.21.3 和同一份根锁文件。Linux 镜像内 npm ci、前后端类型检查、Web 构建与 5 项测试通过；在预演目录执行 verify-joint.ps1，Edge 恢复、后端健康接口和 SQLite 查询均通过。Windows 原生安装限制见上节。
- 本地仓储独立预演：在原型目录运行 node --test repository.test.mjs，真实 Edge 8 项通过。覆盖 CRUD、两个标签页的版本保护、写入回滚与重试、更新和删除并发、JSON 往返与拒绝非法导入、迁移备份及回滚、设置刷新恢复与坏数据默认值。
- 正式接入顺序：先确认主分支工程底座和 A 同意的 Web/server 依赖、Node/npm 版本、根锁文件及测试入口；再用冻结后的共享 Schema 替换测试数据，确认存档 ID 复用和版本规则；最后重跑两端检查、运行依赖审计、真实浏览器和 App 联调。分开运行 Web Vitest 与 server node:test，纳入统一根测试入口。
- 预演的存档字段、导入上限、版本转换和设置默认值属于测试样例；正式值待契约确认。M0 联合契约及仓库内实现尚未验收。

## M1 本地存档闭环预演

在仓库外使用真实 Edge 和 IndexedDB，模拟课程结算，保存并恢复业务与世界快照。node --test m1.test.mjs 通过 4 项：刷新恢复奖励及位置；事务失败后保留旧档并只重试写入；坏档读取失败时保留原档及当前会话；场景准备失败时同样保留原档与会话。App 协调、B 结算和 A 场景均使用预演 Mock，未验证真实课堂联调。正式 M1 仍需接入共享 Schema、A 的 SaveCoordinator、B 的业务快照和 D 的小游戏。

补充浏览器边界验证：M1 预演的 node --test m1.test.mjs 现为 7 项通过。关闭标签页时，未提交的事务保留旧检查点，已提交的事务恢复完整新检查点。测试给同名新档分配新 UUID，旧标签页对已删除旧 ID 的写入和删除均返回 SAVE_NOT_FOUND，新档未受影响。正式 ID 分配与导入冲突规则仍需随共享契约确认。

## C-INIT-03 团队底座复验

本地 C-wyf 已快进至 main 的 bdd8cd7，保留原有 C 工程记录。Dexie 4.4.7 接入候选在团队仓库外基于该提交验证，原型页面独立位于 infrastructure，未改 App 入口或共享契约。统一锁文件的 npm ci、lint、format:check、typecheck、Vitest 29 项与 Web build 通过。真实 Edge 在 Vite 开发服务器的原型页面验证写入、刷新与关页重开读回。根构建验证团队应用，原型页面仅供开发验证。正式接入仍待 A 确认 Web Workspace 依赖及根锁文件修改。

## C-INIT-03 本地分支接入

Dexie 4.4.7 与开发专用原型页面已接入本地 C-wyf。在 npm run dev 后，访问 /src/infrastructure/dexie-probe.html 可手动验证测试记录保存与刷新恢复。团队入口和共享契约保持原状。锁文件只新增 Dexie 条目，拟在 PR 中由 A 审阅。尚未提交或上传。

## M0 接入与送审状态

C-INIT-01/02/03/05 的最小实现已接入 C-wyf 本地工作区。服务端入口在 apps/server，容器使用 deploy/Dockerfile.server，生产依赖安装与验证阶段分离。Root npm test 依次执行 Web Vitest 和 server 的 node:test。服务端使用 .node-test.ts 命名，避免被 Vitest 收集。server 校验路由和 SQLite 表均为 M0 原型，Web 的 Dexie 页面为独立开发验证入口。

复现方式：在仓库根目录执行 docker build -f deploy/Dockerfile.server -t campus-tales-c-m0:local .。用 docker run --rm -p 127.0.0.1:3000:3000 campus-tales-c-m0:local 启动本地验证实例，再访问 http://127.0.0.1:3000/api/v1/health。Web 原型在 npm run dev:web 后访问 /src/infrastructure/dexie-probe.html。

## C-INIT-04 存档契约送审稿

下列规则作为 C 模块开发基线。既有共享文档继续生效，新增的 App 签名和业务决策随 PR 审查。D 可用对应的 App Mock 开发 UI。

| 边界 | 开发规则 |
| --- | --- |
| 快照 | 沿用 SAVE_SCHEMA 的 `{ schemaVersion, contentVersion, world, game }` 外层。A 提供 WORLD_INTERFACE 中的 `{ sceneId, position, rotationY }`；B 提供纯数据业务快照，覆盖时钟、资源、课表与进度、签到、预选挑战、挑战记录、结算幂等记录、学期与奖章、任务、事件、宠物、成长及 PRNG 内部状态。App 在业务操作结束后，同步取得两份独立快照，中途不等待异步操作。A/B 分别提供内部字段和实际样例，C 不替两方固化业务字段。 |
| 校验和恢复 | C 校验结构和版本，必要时迁移且保留原档备份；A 准备场景及落点，B 校验业务字段并处理遗留挑战。App 在两方准备成功且读取请求仍有效时切换会话，失败时保留现有会话。 |
| 版本 | 本地记录内部用 `localRevision`，App 收到的摘要和写入结果只暴露 `revision`。新建使用 `expectedRevision: null`，更新和删除传正整数版本，在同一 Dexie 事务内完成检查和变更。游戏快照一致性由 App 保证，仓储版本用于防止跨标签覆盖。 |
| 首次建档 | App 在新游戏状态已就绪时创建 UUID。名称省略或去除首尾空格后为空时，使用「新存档」。仓储提交成功后才设为活动档。后续保存更新该档，P0 无另存。 |
| 界面 | D 只调用 App 端口。普通失败可重试保存。冲突时可取消并保留本地未保存进度，也可经玩家确认后读取最新存档。删除前由 UI 确认，删除使用摘要版本。 |

App 端口候选签名如下。业务失败统一返回项目 `Result`，状态为只读投影。此处是送审签名，目前无 App 实现。

```ts
interface AppSavePort {
  getSaveState(): Readonly<AppSaveState>;
  subscribeSaveState(listener: (state: Readonly<AppSaveState>) => void): () => void;
  listSaves(): Promise<Result<readonly SaveSummary[]>>;
  createSave(name?: string): Promise<Result<SaveSummary>>;
  saveCurrent(): Promise<Result<SaveSummary>>;
  retrySave(): Promise<Result<SaveSummary>>;
  loadSave(saveId: string): Promise<Result<void>>;
  deleteSave(saveId: string, expectedRevision: number): Promise<Result<void>>;
}
```

`AppSaveState` 包含 `activeSaveId: string | null`、`dirty: boolean`，以及操作状态 `idle | saving | saved | save-failed | loading | load-failed | conflict`。失败或冲突状态携带共享错误码。只有写入已提交且采集后没有进一步修改，UI 才提示「已保存」。挑战运行及结算期间由 App 拒绝外部保存、读档和删除，UI 同步禁用入口。App 内部检查点保存走独立协调路径。

检查点与重试规则

1. 签到结算后保存。接受挑战时，B 准备 `in-progress` 快照，App 写入检查点，确认提交后才启动小游戏。
2. 检查点明确未提交时，允许重试同一次写入。玩家取消时，由 B 撤回这次临时挑战启动记录，恢复挑战机会，保留签到奖励和已扣的上课资源。提交结果不确定时，先读回目标档并核对预期版本及同一次写入的持久化凭据，不能仅凭版本增加判断。凭据和核对协议留给 App/C 联调。无法证明时保持启动受阻，也不撤回临时启动状态。
3. 已持久化的 `in-progress` 在恢复时由 B 标记 `interrupted`，作废旧 ID，保留签到知识与资源扣除，消耗挑战机会且不发小游戏奖励。已提交检查点但小游戏技术启动失败，暂按同一中断规则设计。是否返还资源或开放例外重试，由 B 在审查时确认，C 仓储不依赖这项选择。
4. 同 ID 同结果返回原结算，同 ID 不同结果拒绝。结算完成后 App 采集并保存，失败只重试持久化，不重放结算。若结算快照未提交且页面关闭，下次只能恢复已提交的启动检查点，按中断规则处理，本次小游戏奖励无法保留。

送审验收重点包括首次建档事务失败、签到后取消未提交的挑战、已提交后启动失败、提交结果不明、复合快照中途修改、结算保存失败后重试、关页后拒绝迟到结果，以及冲突后保留原存档与当前会话。C 仓储可基于上述外层和仓储规则继续开发。正式机器 Schema 仍需用 A/B 的快照类型与样例补全，App 接入和共同测试随相应模块交付。

## C-P0-01～03 本地仓储候选

infrastructure/localSaveRepository.ts 提供 Dexie 初始化、创建、列表摘要、读取及带版本的更新和删除。内部只存 localRevision，返回时投影为 revision。删除与保留已用 ID 在同一事务完成，旧标签页无法命中复用 ID 的新档。当前启用内部候选 v1 校验，覆盖世界坐标、时间与学期摘要、有限数值及纯数据结构；B 的领域校验、正式共享 Schema、迁移、用户作用域和 App 接入待后续实现。列表仅返回可读取的存档摘要；单个失败不会影响正常档。不可读取的记录保留原样，按 ID 读取时仍返回明确错误。

## C-P0-04 本地 JSON 备份候选

C 的 `infrastructure/localSaveImportExport.ts` 可导出存档名和数据快照，导入经 UTF-8 大小、JSON、候选版本和结构检查，再调用注入的世界与业务校验器。导入统一生成新 ID，通过现有仓储以新档创建，避免覆盖；文件不带 ID、持久化版本或同步元数据。候选备份上限为 1 MiB。正式 App/UI 接入时需注入真实世界与业务校验器；旧版本迁移属于 C-P0-05。

## C-P0-05～08 本地仓储收尾与验证

- C-P0-05：Dexie 存储结构升级到 v2，新增 `saveBackups`。列表只检查转换结果；读取配置了转换器的旧档时，在同一事务内保存原记录、替换快照并递增本地版本。失败回滚。当前没有正式历史快照转换器；版本 0 仅作测试输入，默认配置拒绝不支持的版本。JSON 导入仍只接受候选现行版本。
- C-P0-06/08：仓库内 Vitest 覆盖独立连接竞争写入、过期删除、旧表升级和迁移失败回滚、坏档和未来版本保护、JSON 备份往返与重复 ID。使用测试依赖 fake-indexeddb，另在真实 Edge 与 IndexedDB 通过备份往返及仓储 CRUD/CAS 两个用例。
- C-P0-07：新增 LocalStorage 设置仓储。调用方注入结构校验和默认值；缺失、损坏或读失败时回退到默认值，写失败显式返回 false。项目设置字段、默认值及 UI 绑定仍由调用方接入。
- 当前缓存的主分支和 A/B/D 分支未发现可接入的完整真实快照与 App 端口；共享 Schema、正式领域校验与 M1 真实闭环仍未验收。

## M0 送审自查

送审范围为 C-INIT-01～05，附本地仓储、JSON 备份、迁移机制和设置仓储候选。候选 P0 内容用于复用和验证，不作为 M0 正式接口已冻结的依据。请 A 重点审阅根 Workspace、锁文件和测试命令，以及 App 端口签名、SaveData 外层、世界与业务快照样例的衔接。最小镜像仅供验证，仍包含原型请求校验路由。

## M1 真实模块联调预演（db05fef）

在独立快照使用 Edge、IndexedDB 和真实 GameApplication、MiniGameManager、clock、RandomGenerator、localSaveRepository。教学楼区域移动后保存，重载进入 LOADING 恢复位置与朝向，拒绝越界位置并保留现有世界。时钟跨日、睡眠和学期结束分别读回，PRNG 下一值相同。2048 使用目标 8，跑酷验证中止。双页 CAS、事务回滚和坏档拒读通过。

预演脚本代替 App 存档编排，奖励去重为 Mock。fractionalMinute、semesterEnded 和结果列表仅为测试字段。正式验收仍需真实课堂、奖励结算、统一快照及 App 会话接管，不能用 CAS 替代独占会话。

## 2026-12-17 M2 存档保护（C-P0-03/04/05/08）

普通更新在 CAS 后校验旧内容，拒绝损坏和未来版本。可迁移旧档返回 SAVE_CONFLICT，先 load 事务备份并升级，再基于最新快照操作。JSON 导入复用仓储内部 prepareImport，校验后另建新档。业务校验异常返回 INVALID_SAVE_DATA，ID 生成异常返回 INTERNAL_ERROR。
尚无正式旧版样本，0→1 为测试注入。未开放内部迁移备份的玩家恢复入口，坏档保留，外部 JSON 可导入新档。

## 2026-12-17 C-P0-05/08 迁移备份恢复

仓储内部 listMigrationBackups() 列出未删除来源的存档 ID 和备份版本。restoreMigrationBackup(sourceId, revision, targetId, validateSnapshot) 需要调用方传入新 ID 和同步纯校验函数。事务内重新检查删除标记、迁移与校验后只创建新档。原档损坏仍可恢复，已删除来源不可恢复，保留底层备份。仅有迁移时生成的备份可选，不覆盖每次自动保存。尚未接入 App、UI 和正式业务校验。

## 2026-12-18 C-P0-03/04/08 真实业务存档验证

af88531 独立副本叠加 C 的导入修复。JSON 导入要求同步校验明确返回 true。业务校验适配示例为 (data) => validateSnapshot(data.game).ok，世界合法性仍须单独检查。拒绝直接传入 Result 对象。真实业务快照、检查点重试、奖励持久化、跨学期恢复、关页中断验证通过。正式独占权由 App 确认，本次未接管应用层，未验证完整玩家操作流程。

## 2026-12-18 C-P0-03/06/08 V0 冲突排查

86c61e8 浏览器复现：首次保存、读取正常；刷新后固定 ID 且 expectedRevision=null 导致 SAVE_ID_CONFLICT，读取后正常保存。模拟另页更新后接受挑战触发 SAVE_CONFLICT，重试不改变版本，原档保留。App 需要识别已有档并在冲突弹窗释放锁、提供安全取消/读档路径，不能自动提高 expectedRevision。另发现损坏 revision 可经 load/list 返回，现拒绝非法版本号并保留损坏记录。

### V0 存档冲突恢复调用建议

- 首次进入时先 list/load 判断已有档，明确新建或继续。新档使用新 ID 和 expectedRevision=null。继续时必须恢复读取的世界与业务状态，成功后才能采用该 revision。
- 自动保存由 App 在业务安全点串行采集并提交。前次成功后更新活动 revision，再为下一次保存采集一致快照。失败保留 dirty 和待保存数据，重试同一快照，不重放业务命令。
- INTERNAL_ERROR 先核实最近记录和版本，确认原写入未提交后重试。SAVE_CONFLICT/SAVE_ID_CONFLICT 停止自动写，禁止仅刷新 revision 后覆盖旧数据。
- 课堂启动前明确写入失败可使用原 challengeId 重试。冲突则暂停并提示玩家选择取消或确认重新读取；取得独占权后重新读取、校验、准备并恢复对应快照，丢弃旧会话回调，按 B 规则处理遗留挑战，再提交中断状态。玩家主动放弃与技术故障须区分。
- App 负责释放或重新取得会话锁及取消异步操作，UI 负责确认和反馈；C 仓储保持 CAS、拒绝损坏记录与事务原子性。未验证正式 UI 冲突恢复路径，不能将本建议视为已完成实现。

## V0 启动、继续与管理接口交付（C）

适用实现：apps/web/src/infrastructure/localSaveRepository.ts、localSaveImportExport.ts；以下为当前内部接口调用约定，公共契约由 A 统一组织。
- list() -> Result<SaveSummary[]>：查询有效档，摘要含 saveId/name/revision/schemaVersion/contentVersion/updatedAt/summary（学期、天、分钟）。按 updatedAt 排序可推荐最近档；空列表仅表示没有可列出的有效档，损坏档可能仍存在。失败时显示读取失败，不能当作空列表。
- 新游戏：App 生成唯一 ID，并采集 A 世界与 B 初始化后的完整快照，调用 save({saveId,name,data,expectedRevision:null})。成功才采用返回 revision；失败保留当前会话。重复 ID 返回 SAVE_ID_CONFLICT，不能自动覆盖。
- 继续游戏：取得该档独占权后 load(saveId)，校验内容版本、B validateSnapshot(data.game).ok 与 A 世界合法性。prepareRecovery 并共同恢复，成功后才采用返回 revision。读失败保留原会话；迁移可能递增 revision，应使用 load 返回的值。
- 自动/手动保存：同一活动会话单一串行队列，采集一致快照；在首次建档、签到、用餐、休息、挑战前、结算、日终/学期结束调用 save。成功更新 revision，只确认所提交的状态已持久化；期间新变化仍为 dirty。明确失败仅重试持久化；未知结果先查询记录，核实版本和内容，再决定是否重试。
- 删除：用户确认后 delete(saveId,expectedRevision)，版本变化要求重新确认。已删除 ID 不复用。导入 createLocalSaveImportExport(repo,validate,newId).importSave(json) 另建新档，导出 exportSave(id)，内部迁移备份查询 listMigrationBackups 与 restoreMigrationBackup 另建新档。调用者负责完整业务及世界校验。
- Result 错误反馈：SAVE_NOT_FOUND=未找到；SAVE_ID_CONFLICT=ID 已使用；SAVE_CONFLICT=已有更新；INVALID_SAVE_DATA=存档异常；UNSUPPORTED_SAVE_VERSION=版本不兼容；VALIDATION_ERROR=参数错误；INTERNAL_ERROR=存储操作失败/需核查。冲突暂停写入，取消保持未保存状态，确认重读则先安全解除旧操作并取得独占权，再恢复最新版本；禁止仅替换版本号重试。
- UI 展示 saving/saved/loading/failed/conflict/dirty，由 App 根据结果驱动。C 保存成功表示事务提交成功；不意味着所有后续变化已经写入。UI 不直接访问仓储。正式启动、锁与自动保存编排由 A 接入，D 提供界面。

真实 Edge 启动支持验证：以当前 PR #15 仓储建立两个新档，查询列表，真实 B 签到、检查点、奖励结算和睡眠日终逐次保存至 revision 5；关闭页面重新打开，载入完整业务状态后保存至 revision 6；重复建档、旧版本写入及旧版本删除拒绝，按正确版本删除并禁止复用 ID。固定世界快照、构造小游戏结果、显式所有权参数，未执行正式 App 启动或 UI 操作。

## M3 提前准备：SQLite 与账号认证（C-P1-01～05）

在 C-wyf 完成后端基础候选实现。保留 0000 原型迁移，新增 0001 的 users/sessions/game_saves 表、索引、外键及 JSON/正版本约束。openDatabase 启用 foreign_keys、WAL、FULL、busy_timeout 并应用迁移。
账号服务大小写不敏感、参数校验、Argon2id 使用 Node 24 内置异步 crypto，19 MiB/2/1，随机盐与恒时校验。SQLite Session 保存 ID 哈希，匿名 CSRF、登录轮换、撤销、24 小时空闲/7 天绝对期限。接口 GET /api/v1/auth/csrf、POST register/login/logout、GET me；Origin、CSRF、HttpOnly/SameSite/Secure、no-store、单进程固定窗口限流初步实现。登录限流当前计所有尝试，待确认失败专用策略；普通 IP 限流尚未扩展至云存档的 user 级限制。
本机启动：在仓库根目录设 AUTH_ORIGIN=http://127.0.0.1:5173、AUTH_DATABASE 指向已存在目录下测试 SQLite 路径，然后 node apps/server/server.ts。未设置 AUTH_ORIGIN 时仍运行原健康/原型接口。正式 HTTPS 需配置外部同源地址。Docker 登录部署、定期过期清理、备份恢复、Swagger/响应 Schema、综合安全压测、云存档及前端接入尚待完成。迁移前生产备份由后续部署流程落实。当前 M2 联调仍优先。

## M3 后端第二批（C-P1-05/06/07/10/11/13）

- authRoutes 增加到期 Session 定时清理、云保存用户级限流和 413/415 错误映射。固定窗口限流目前仍统计所有登录尝试。
- cloudSaveRepository：按 Session.userId 查询，UUID、名称/容量限制、注入快照语义校验、版本条件更新及删除，读取非归属记录返回 SAVE_NOT_FOUND。冲突返回 expectedRevision/currentRevision。只有显式传入 validateCloudSnapshot 才注册 /saves CRUD；正常 server.ts 未注入正式校验器前保持关闭，测试用自定义 fixture 校验。待共享契约冻结及真实服务端业务/世界验证接入。
- databaseBackup：SQLite Online Backup API，目标文件必须不存在，执行完整性与外键校验，恢复到新副本并撤销历史 Session；正式部署下文件权限、备份周期及恢复切换待验收。
- apiDocumentation：实际注册路由生成 /api/v1/openapi.json，响应 Schema 同步使用于 Fastify，未引入 Swagger UI 插件。需团队确认依赖锁文件变更后接入交互式 UI。
- Web apiClient/authClient：同源请求、超时、JSON/204、结构化错误、CSRF 轮换与退出清理，认证变更串行，不自动重放写入。未接 UI；API 路径与字段沿现有文档。

## M3 第三批：云存档客户端、同步与本机部署（C-P1-08/09/10/12/13）

- cloudSaveRepository.ts：云列表/读取/创建/更新/删除，HTTP 版本参数与响应结构校验。authClient.refreshCsrf() 支持重新打开页面时获取当前 Session 的 Token。
- saveSyncService.ts：独立 campus-tales-sync Dexie 库，按 [ownerId+saveId] 存 baseRevision、syncedLocalRevision、pending 快照与 conflict；App 必须显式选定已归属当前账户的本地快照，游客档上传需同意。同步服务不改写本地存档，不直接访问用户界面。每个账号/存档使用 Web Locks；上传前持久化 pending，丢失响应时先查云端并比较版本与快照；仅确认对应 localRevision。新变化仍 pending。退出后旧账号状态不对当前账号返回。
- resolveConflict 需要玩家明确选择与观察到的云 revision。use-cloud 由 App 先备份并安全恢复本地后调用，校验本地内容等于云端；overwrite-cloud 仅更新确认的基准，再走 CAS 写入；若云版本再次变化拒绝。取消保持冲突/未保存状态；另存由 App 创建新本地 ID 后明确上传。云端已删除时不能自动重新创建同 ID。正式账号隔离本地存档库、启动和同步触发仍待 App 接入；可按已确认 ownerId 选择独立数据库名，不自动迁移游客数据。
- Swagger UI：后端 workspace 新增精确 swagger-ui-dist 5.32.6，依赖锁仅新增该包与传递依赖。提供 /api/v1/docs 本地资源页面，AUTH_DOCS=1 时启用；禁用远端 validator 和持久化认证配置。OpenAPI 从已注册接口生成。
- deploy/compose.local.yaml：本机默认 127.0.0.1:18080（LOCAL_PORT 可配置），Nginx 代理 /api/v1，后端仅容器网络访问，健康检查、命名 SQLite 数据卷、非 root 后端。镜像固定 ECR 摘要，Dockerfile 复制后端模块与迁移，免部署凭据。仅用于本地 HTTP 测试；生产 HTTPS、可信代理、备份策略及云端正式校验器仍待部署决策。云存档 REST 在测试校验器显式注入时可用，默认 server.ts 不启用。
- 本机启动命令（仓库根目录）docker compose -p campus-m3-local -f deploy/compose.local.yaml up -d --build。浏览器打开 http://127.0.0.1:18080/ 与 /api/v1/docs。没有正式注册登录 UI、没有启用正式云存档，使用测试账号与数据。停止测试环境可用相同项目参数执行 stop；保留数据卷。

## M3 第四批：账号缓存隔离、真实 V0 校验与 HTTPS（C-P1-05/06/08/11/12/13）

- scopedLocalSaveRepository.ts：当前游客仍使用 campus-tales-local；已登录账号按 UUID 使用独立 campus-tales-local:account:<uuid>，所有查询/写入/删除/导入导出/备份恢复检查调用时及返回时的作用域。账号切换时 App 应关闭旧句柄并重新创建。copyGuestSave(sourceId,newId) 仅供玩家明确选择后复制到新账号存档，验证数据并保留游客档。真实 Edge + 登录/退出验证两账号同 ID 数据不串档，旧句柄拒绝，游客档仍在。设备浏览器开发工具仍可查看本机 IndexedDB；正式 UI 必须接入作用域服务。
- cloudValidation.ts：受限 Node TS 解析钩子加载 B 真实 validateSnapshot，无需改 B 源代码；支持当前 integration-playtest-1、schemaVersion 1、shahe-campus 平地快照、有限坐标/范围/朝向，严格根与世界字段。B 验证真实课程、奖励、时间、随机数等业务语义。A 的精确建筑碰撞合法性仍由 App 恢复前验证。正式共享 Schema 或内容版本变化后需适配。CLOUD_SAVES=1 显式启用，当前本机 Compose 已启用候选 V0 校验器。
- 登录限流改为预占失败预算，验证成功释放 IP/账号计数，失败保留；云存档非法 revision 拒绝且列表跳过，原记录保留。Nginx 仅向内网后端转发真实源地址，TRUST_PROXY=1 信任单跳代理（后端不发布宿主端口），请求超限统一 413 JSON。
- HTTPS 本机覆盖层 deploy/compose.https.yaml + nginx.https.conf：TLS 1.2/1.3、Secure Cookie、同源、只绑定 127.0.0.1:18443。TLS_DIR 指向私有证书目录，TLS_PORT 可配置；部署前由运维提供域名正式证书与配置。测试证书自签名、两天有效，未安装全局信任。AUTH_DOCS=0，Swagger UI 在 HTTP 本地调试环境仍可用。实际 TLS 校验使用 NODE_EXTRA_CA_CERTS 指定测试证书，没有关闭证书验证。
- Compose 项目 campus-m3-https 与 campus-m3-local 数据卷独立；HTTPS 真注册、登录、Secure Cookie、错误 Origin 拒绝、真实 B 快照云写入、坏档拒绝、413、在线备份到新文件、另存恢复、恢复副本旧 Session 清空及容器重启后账号和云存档持久化均验证通过。备份和测试数据留于各自测试卷，不纳入 Git。
- npm 官方 audit：全部依赖 4 moderate，生产依赖（--omit=dev）0 项；均由 drizzle-kit 的开发工具传递依赖 esbuild <=0.24.2（GHSA-67mh-4wv8-2f99）引起，涉及 esbuild 自带开发服务的 CORS，建议不启用该服务。npm 提议的强制修复为降级 drizzle-kit 到 0.18.1，未自动执行。后续有兼容版本时再验证升级并复审；不等于生产系统已无安全风险。

## M3 收尾验收与运维交付

- CLI apps/server/db-maintenance.ts 提供 backup、restore-copy，源库只读打开，不运行迁移；目标必须不存在，SQLite 完整性/外键校验，恢复有 sessions 表的数据库时清空会话、旧版无 Session 表则保留既有 Schema。拒绝不存在源文件和已有目标。真实 HTTPS Compose 容器中执行 CLI，活动库和恢复副本的 users/game_saves 内容一致，副本 Session 数量为零，重复恢复到相同目标拒绝。
- saveSyncService 对明确未提交的错误释放 pending 快照，下一次可以上传修正后的最新 localRevision；超时等结果不明确保留原 pending，并查询和核对云版本后再试；云端删除进入冲突，不自动复建。账号切换后旧请求的结果不会交给新会话，已提交的原账号版本确认仍记录在原账号作用域。使用云端时必须先完成 App 的本地备份/恢复，校验精确内容；确认版本变更后再次提示。
- apps/server/load-check.ts 为可重复的本机受控并发脚本，使用临时 SQLite 文件与真实 HTTP/真实 B 快照，随机端口，不访问任何正式用户或服务器。执行 node apps/server/load-check.ts。32 并发同 revision 更新 1 成功/31 冲突，20 并发读取全部成功，8 并发创建4成功/4容量拒绝，20 并发错误登录5返回401/15限流429。一次实际运行的 p95 分别为51/27/14/27ms，仅为该机器该批次测量，不能推断生产吞吐能力。
- deploy/README.md 提供本地 HTTP/HTTPS 启动、账号及云存档接口、备份/恢复命令及切换边界。AUTH_DATABASE_PATH 可在人工批准恢复后指向独立副本；本轮没有修改活动数据文件。依赖审计依然是开发依赖4项中等、生产依赖0项（依赖锁无本轮新增变更）。
- P0 PR #15 仍 open（206740e），最新 main 为 86c61e8。M3 工作区尚未提交；应在 P0 审查合并后以独立 PR 交付，避免扩大已有 PR 的评审范围。

## PR #16 评审修复：V0 存档兼容（95a8cd1）

- appWriteId 为当前 App 生成的可选 UUID 写入标识。云请求/响应 Schema、OpenAPI、V0 校验器、LocalSaveData 校验均接受并校验该字段；SQLite state_json 保留原值，读取重组完整数据。无字段的历史存档仍兼容；未知根字段仍拒绝。不使用 appWriteId 作为认证、版本替换或跳过 CAS 的条件。同步未知响应仍校验整个快照与预期云 revision；App 重试沿用其原标识。
- 客户端云 ID 保持 UUID。A 在玩家登录且明确同意导入旧试玩档时调用 createScopedLocalSaveRepository(owner,currentOwner,validate).importLegacyPlaytest()。从游客库固定 integration-playtest 读取，业务/世界校验后在账号独立数据库内原子创建新 UUID 档及映射，返回 {saveId,created}；多页/重试返回同一 UUID，不重复创建或覆盖。Dexie v3 添加 legacyMappings 表，原 saves/deletedIds/backups 保留。created=false 表示已有导入，请提示继续此档或通过已有显式另存入口创建新档；旧游客进度更新不自动覆盖账号档。映射目标已删除则拒绝自动复建。跨设备的独立游客档需分别显式导入。
- 下载时保留 appWriteId 原值，A 按已有读档规则共同恢复 B 与 A，后续真实写入生成新标识。正式共享字段及 App 启动调用仍由 A 确认；不更改原固定 ID 或其他成员的源码。

## 2026-12-22 P1/v3 兼容性复核

- 新增 Web `saveV3Compatibility.test.ts` 4 项与 server V1 用例 1 项，使用真实 v1/v2/v3 快照覆盖本地往返、迁移回写、JSON 备份、作用域隔离、云上传冲突和 HTTP 存取。
- 现有 C 生产代码无需改动即可兼容 P1 v3，外层仍沿用 `schemaVersion: 1`、`contentVersion: integration-playtest-1`、`shahe-campus`。
- 验证：相关 Web 47 项、server 17 项全部通过，Web/server TypeScript 通过。未提交或推送。
- 待 A/B 确认：如 P1 修改外层 `contentVersion`，需同步扩展 `cloudValidation.ts` 白名单。

## 2026-12-23 A PR #27 六角色 ID 兼容复核

- PR #27（head `837a5a0`）新增六个 `profile.baseModelId`：`girl-linxi`、`girl-suwan`、`girl-xiaotao`、`boy-chenyu`、`boy-linmo`、`boy-luoyang`；外层仍为 `schemaVersion: 1`、`contentVersion: integration-playtest-1`、`shahe-campus`。
- C 侧无需改动：`validateSnapshot` 只要求 `baseModelId` 为非空文本，六 ID 及历史 `default` 均可通过；`cloudValidation.ts` 动态调用同一校验器，服务端自动接受。v1/v2 旧档迁移后保留 `default`，前端 `resolvePlayerAvatar` 已回退到 `girl-linxi`；新 ID 经本地保存/读取保持不变。
- 已在 PR worktree 上用临时 Web/server 用例验证六 ID 的 v3 校验、旧档迁移、本地往返和云校验，并另跑现有角色/集成测试通过；临时文件和 worktree 已清理，未修改 C 生产代码，未提交或推送。

## 2026-12-23 v3 六角色正式回归与发布前自查

- 正式测试：Web `saveV3Compatibility.test.ts` 新增第 5 项，覆盖六个新角色 ID 的本地 v3 校验、保存/读取，以及旧 v2 `default` 保存与迁移保留；Server `app.node-test.ts` 新增真实 HTTP listener 用例，对六个新 ID 和 `default` 验证 `/api/v1/saves` 创建、读取、删除往返。
- 发布前清理：移除未使用的 `/prototype/validate` 原型路由及对应测试；更新 `localSaveRepository.ts` 候选注释；HTTPS Nginx 配置增加 HSTS、X-Frame-Options、Permissions-Policy；`deploy/README.md` 增加正式上线检查清单。
- 验证结果：根 `npm test` Web 234/234、Server 16/16；Web/server TypeScript、全仓 ESLint、变更文件 Prettier 和 Web build 均通过（构建仍有既有大包告警）。
- 维护边界：未 commit/push；公网域名/TLS、日志监控、备份自动化和浏览器 E2E 仍待实际部署环境验收。P2 仍为 Backlog，未批准开工。

## 2026-12-23 B v4 PR 复核与 C 侧兼容验证

- 复核 `origin/feat/B-v1-playtest`（`d76e310`）：位于 `main` 之上单提交，`main..B` 仅该提交，`B..main` 为空，与 `main` 无冲突；业务 `modelVersion=4`、`legacyTerm` 必填布尔、八课与旧入口 `V4_REQUIRED` 行为符合 `PLAYTEST.md`。外层 `schemaVersion: 1`、`contentVersion: integration-playtest-1`、`shahe-campus` 未改，`cloudValidation.ts` 通过真实 `validateSnapshot` 自动接受 v4。
- C 侧新增 `apps/web/src/infrastructure/saveV4Compatibility.test.ts`：真实 v1/v2/v3/v4 本地往返、旧档经 `createV1Gameplay().restoreSnapshot` 迁移为 `modelVersion: 4, legacyTerm: true` 并写回、旧 P0/P1 入口以 `V4_REQUIRED` 拒绝 v4；v4 课堂 `lesson`/`studyKnowledge` 经本地保存与 JSON 导入导出保留，畸形 `legacyTerm` 导入拒绝；v4 云端上传、冲突与 `use-cloud` 解决。
- 更新 `apps/server/app.node-test.ts` 云校验用例：接受 v1/v2/v3/v4，拒绝缺失/非布尔 `legacyTerm` 与损坏 `campus`，真实 HTTP 先存 v3 再写回 v4 并验证冲突及最新数据。
- 仅在 `C-wyf` 本地合并 B 分支验证：B 独立 `term.node-test.mjs` 24/24；合并后 Web 263/263、Server 16/16；Web/server TypeScript、全仓 ESLint、全量 Prettier、Web build 通过（构建仍有既有大包告警）。B PR 可合并；A 仍需把 App 入口切到 `createV1Gameplay` 并完成真实浏览器七天试玩。

