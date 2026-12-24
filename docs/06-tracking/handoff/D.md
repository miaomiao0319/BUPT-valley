# D 模块交接记录

## V1 最终收尾 · D-FIX-01 至 D-FIX-06

- 开发基线为原 D-llf 的 `68c1b74`，已包含 origin/main `dbee3a5` 的 A 侧试玩修复。以 `createV1Gameplay()` 及 B 的正式结果为准。以下接入状态更新覆盖后文历史记录中的旧 App 版本描述。
- D-FIX-01：30、60、120 分钟休息由 App 切换至菜单模式，确认后调用正式业务命令并展示 `actualDelta.energy`。A 的选项仍展示名义恢复量（例如体力 95 时选择 120 分钟显示 +60，实际最多 +5），建议 A 使用 B 的预览或注明恢复上限。
- D-FIX-02、05：V1 非旧版学期先签到后选择课堂行为，只有认真听课且 B 返回挑战才显示邀请。离开不触发挑战。正式小游戏从已提交的检查点启动，结果通过正式身份字段交给 B；继续沿用 Host 的单次通知、会话隔离及暂停协调。旧档学期仍走现有兼容分支。
- D-FIX-03、06：课表、知识进度与学期结果均按外部数组渲染。CampusData 的课表行可选 `category: 'regular' | 'featured'`，A 可通过 `isFeatured(session.courseId)` 映射，现有 App 尚未传入。HUD 导航、课程选项卡可换行，长课程行可折行，新增八门课、十六场课与全部学习进度的回归测试。
- D-FIX-04：有效地点事件由正式业务提供地图标记，完成或到期后移除，关闭提示后可从对应地点重开。全局事件不显示地点标记，当前 App 暂未提供明确的稍后重开入口，建议 A 补接活动入口并保持 App 模式与业务有效期校验。
- 自动化测试已覆盖业务规则及组件行为。八门课在窄窗口的实际布局、地图标记与建筑对位、连续挑战与读档恢复由人工在正式 App 验收。

## PR #26 · 英语出词公平性复审修复

- 每局在开场使用原有种子随机数生成器洗牌，固定 45 个位置中 23 个是目标词、22 个是干扰词。开场选定完整类别序列，词和位置仍按种子生成。命中、漏点及暂停均不参与随机抽取。
- B 报告的种子 14089 和 2196376249 各有 23 个目标词，只点目标词时均以 23 分在第 45 秒结束。种子 0 到 9999 每局均验证 45 个词位及 23 个目标词。
- 沿用 B 的 45 秒、10 分门槛、原始计分与结果接口。旧版和本版的同一随机种子会有不同的出词序列，本版内部可确定复现。

## D-FINAL-01 至 D-FINAL-06 · V1 最终联调

- App 正式业务使用 `createP1Gameplay`，从 B 拿到 `P1ChallengeConfig`。邀请使用 `invitationForChallenge(courseName, config)`。接受后取得存档独占权并保存检查点，确认提交后才调用 B 的 `confirmChallengeCheckpoint`、管理器 `initializeFormal(config)`、注册 `onFinished` 和 `start()`。用 MiniGameHost 展示，P1 玩家再点击开始挑战。结果保留四个身份字段、整数有效毫秒、原始分数、outcome 和 status。
- 贪吃蛇第十个病毒立即 completed/success，提前撞击 completed/failure。英语每秒一个单词，45 秒以 timeout 结束，达到十分成功。D 按时序保留去重的 `wordHits` 供 B 的 `wordScore` 校验。该字段是 D 诊断数据，B 的 MiniGameResult 只持久化正式结果字段。练习订阅展示结果时不调用 settleMiniGame。
- 外部暂停用 manager 的 pause/resume；它阻断计时和输入。玩家主动暂停独立存在，外部恢复后仍需要玩家继续。离开正式挑战调用 abort；管理器负责结果只发送一次。普通存档失败重试保存，情况不明用原 requestId 核实，版本冲突先安全恢复，结算保存失败时复用原奖励结果。
- 目前 `app/PrototypeIntegration.tsx` 仍用 createGameplay 和旧 p1Features，只按高数/体育构造正式邀请。A 需改用 createP1Gameplay、B 的配置及 D 的邀请适配，保持正式和练习订阅分离。现有课表行可展示四门课，通知及可签到来自 attendanceInfo，App 将 leave/made-up、有效窗口及可信地点映射至 AttendancePanel，兑换、补签、请假使用 B 命令。
- 随机事件从 eventBoard 取实际实例 ID、地点及收益，App 用 join/ignore 调 B，D 独立模板继续作为 Mock。资源错误用真实 Result 渲染，校园集合的宠物数据来自 petInfo/真实照片和奖励，服装拥有及装备来自 growth.wardrobe，奖章和学期数据来自 SemesterResult/growth。A 负责将这些读模型及指令注入组件并协调 3D 外观、输入及暂停。
- AccountCloud 保持现有注入端口，账号生命周期、同步待核实与作用域由 A 的 AccountCloudCoordinator/C 服务持有。C 需用真实 v3 快照复验旧档备份、同账号恢复和跨端冲突，正式联调及浏览器验收待完成。
- 四游戏独立练习入口 `/src/minigames/p1-preview.html`，提供外部暂停、恢复、终止及原始结果。预览不接课程奖励。

## 第三、四批复审收尾

- App 回传同一会话、同一请求的明确核实成功后，CampusFeatures 将一次性操作写入当前会话的完成历史，后续其他操作失败仍保持完成。可重复操作在确认后恢复可用。跨挂载仍由 App 和 B 持有真实业务结果和幂等记录。
- 集中 Mock 可以分别确认原请求已提交或未提交。已提交分支仅应用一次原操作。八种事件参与分支使用示例参数更新模拟时间、资源或课程知识，忽略只记录事件已处理。真实时间、奖励及触发规则仍由 B 确认。

## 第三批复审及第四批校园特色

- CampusFeatures 的 `Action.repeatable` 区分重复购买、休息和一次性签到、兑换、奖章、事件选项。App 提供地点和当前有效状态，例如点名 `unavailableReason`，界面显示截止时间，时间裁决由 B 提供。补签仅支持普通签到，60 校园经验，每学期各兑换及使用一次，不增知识。请假的可用动作保留接口，规则待 B。
- App 按当前会话持有 `CommandContext`。命令带 `sessionId/requestId`，App 应在发起前占锁，发布 pending，回执不明发布 unknown，核实后只为原请求发布 resolved 及真实结果。关闭界面仍保留未决请求，旧会话及不匹配的结果应在 App 层拦截。B 的重复扣费、奖章和业务幂等校验仍是最终依据。
- `campusEvents` 定义八个模板和建议效果。模板 ID 用于学期去重，实例 ID 由 B 创建，选项 ID 选择参加或忽略，请求 ID 单独用于命令核实。建议每天最多两次、间隔至少 120 游戏分钟、每模板每学期一次。B 确认后负责触发、前置条件、时间和资源变更。A 决定展示时点和暂停恢复。
- CatPanel 需要外部猫咪名称、外观、好感、猫粮、投喂余额、跟随与合照，以及命令不可用原因。可映射 B 主线的 `petInfo` 和 `petAction`，观察可只读，抚摸映射 stroke，取消跟随映射 dismiss。A 提供可信位置、附近宠物和 3D 表现。合照卡和徽章由返回结果驱动。
- OutfitPanel 需要外部货币余额、服装价格、解锁条件、拥有及装备状态。B 提供购买与装备结果，A 应用模型外观。SemesterPanel 继续消费真实 `SemesterResult`，可另传课程等级、综合评价、成就收藏和下一学期可用状态。等级和评价由 B 提供。
- C 只持久化已确认快照及业务幂等记录。D 独立 Mock 验证命令交互、跨弹窗核实、食宿资源展示和服装换装。正式随机事件、服装、成就数据及 App/B/C 联调待接入。

## P1 第三批 · D-P1-03 / D-P1-04

- CampusUI 可接收外部点名通知，在 HUD 和课表显示课程、状态及截止时间。AttendancePanel 显示补签卡、条件、兑换和使用确认；请假入口由应用传入可用动作。主线未找到随机签到、补签、请假及随机事件的可调用命令，相关预览为 Mock。
- CampusBoard 展示活动、兼职、任务和可用状态。CampusEvent 展示事件选项及应用返回的结果。正式接入由 App 提供时钟、会话和业务读模型，调用 B 的活动与兼职命令，并协调弹窗模式与输入。
- 操作明确失败可重试，结果待核实期间保持锁。App 应在界面之外持有会话、待核实请求和权威结果；核实后用新快照和挂载 key 恢复界面。App/B 负责跨挂载幂等。
- D-P0-11 和 D-P0-13 提供独立食宿及学期结算界面。后者消费已存在的 SemesterResult，食宿由 App 传可信地点和命令结果，睡觉由 App 捕获并校验 day/minuteOfDay，下一学期由 App 调用 B。真实主界面接线与浏览器验收待完成。
- 独立预览入口为 `/src/ui/campus-features-preview.html`。预览 HTML、入口和组件返回 HTTP 200。

## D-P1-01 / D-P1-02 独立试玩

- 贪吃蛇使用固定步进、种子病毒生成和网格碰撞，拾取病毒增长并加一分。单词打地鼠使用分类词库、种子生成及 30 秒活动时间，正确加两分，错误扣一分。
- 独立入口为 `/src/minigames/p1-preview.html`。组件管理计时、失焦暂停和资源回收，规则模块可单独测试。以新组件实例和相同种子重开可复现开局。
- 试玩分数和时限是本地默认参数。正式接入需 A/B 确认 manager 注册、挑战配置、正常到时与碰撞的结果语义，以及英语负分是否可传入结算校验。课堂奖励由 B 负责。
- 只读检查 V0 主线已有用餐和休息业务入口，以及学期模式和业务事件。专用食堂宿舍面板、学期结算展示和真实浏览器 E2E 验收仍待核实。

- 负责人：D（真实 GitHub 账号 TBD）
- 职责：UI与小游戏
- 当前阶段：D 模块 V0 集成修复阶段一。启动、存档和课堂交互组件完成本地实现与自动化验证。阶段一正式 App 接入及浏览器人工验收待完成。
- 当前任务：D-FIX-01 至 D-FIX-04，原项目 BUPT-valley-clone，分支 D-llf。
- 最近更新：2026-12-19

## 当前可用功能
2048 和跑酷具备纯规则、独立 UI、暂停及退出处理。用户此前报告两款游戏的九项浏览器人工验收通过。PR #5 指针焦点修复已由成员 D 完成浏览器人工验收，四项全部通过。正式公共契约与完整 P0 集成验收待完成。

Manager 初始化后等待 start。Host 以 challengeId 挂载真实 Game。App 暂停与玩家、失焦或退出确认造成的暂停分别生效。2048 回传累计合并分和活动毫秒，跑酷回传通过的障碍数和模拟毫秒。

App 可在 start 后立即 abort。挂载前中止同步回传 failure/aborted、0 分、0 毫秒。已挂载时从当前运行实例读取进度。外层应先 abort 再卸载需要结算的挑战；单纯释放时调用 dispose。意外卸载保存进度，同一微任务检查点前仅允许原实例重新注册（React Strict Mode）。真实卸载和非法结果按 failure/error 结束一次，下一局使用新的 challengeId。

## 校园 UI 本轮进展

恢复校园 UI 草稿，提供外部 props 驱动的日期、资源、当前位置、课程及学习进度显示。课程面板状态经回调通知上层，任务和菜单发出操作回调；开发预览使用独立 Mock。HUD 的按钮与课程面板阻断自身键盘事件冒泡，透明区域可穿透鼠标，App 仍负责校园输入与模式协调。

本机 npm test 前端 78 项和服务端 4 项通过；typecheck、lint、format:check、build 通过。独立预览待浏览器人工验收。共享契约中的 UI 端口、B 的完整 GameState 与 A 的真实 App 组合尚未完成，UI 内部数据类型仅供适配。

## 校园 V0 本轮进展（2026-12-17）

新增菜单、存档管理、课堂挑战邀请、成绩奖励及地点交互提示。UI 消费外部数据和回调，不直接调用仓储或计算奖励。挑战期间禁用存档操作，版本冲突提供重新读取与取消；保存失败可重试保存。正式 App、B 结算、C 存档及共享 Schema 仍待接入。

本机 npm test Web 89 项、server 4 项通过；typecheck、lint、format:check、主入口 build 通过。开发预览地址 http://127.0.0.1:5192/src/ui/preview.html 已返回 HTTP 200，真实浏览器验收待成员 D。shared-docs 因新增 CampusOverlays.tsx 和 CampusOverlays.test.tsx 尚未跟踪失败；暂存后须复查。PR 文档与契约脚本只检查已提交 HEAD。

## PR #11 审核修复（2026-12-17）

存档冲突重新读取在存在未保存进度时要求确认。课堂挑战接受由 App 返回 started 或 checkpoint-failed，明确失败时同一弹窗允许重试或关闭；未知启动状态保持锁定，等待 App 处理。App 必须区分检查点明确失败与提交结果不确定，正式流程尚待联调。

本机 npm test Web 101 项、server 4 项通过；typecheck、lint、format:check、build 和共享文档检查通过。独立预览的浏览器人工验收待成员 D 完成。

## 公开接口
设计基准见 UI_GUIDELINES、UI_INTERFACE、MINIGAME_INTERFACE、APPLICATION_INTERFACE、GAMEPLAY_INTERFACE、INTEGRATION_PLAN。D 的阶段一组件接入见本文末尾；业务状态仍由 App 协调。

## 对其他成员的影响
按 TEAM_ROLES 及公共契约；实际变更待任务发生。

## 当前依赖
A 的 App 原型已挂载 CampusUI 和 MiniGameHost。阶段一经同步基于 main `86c61e8` 开发。C PR #15 的 Handoff 用于设计接入，当前分支未合入该 PR。

## 本次 PR #5 复审修复（2026-12-15）

用户转述 B 发现点击 2048 棋盘或跑酷 Canvas 后键盘焦点丢失。现对游戏区域指针按下阻止默认失焦，使用 preventScroll 恢复 section 焦点；按钮与确认框沿用原处理。

本机 Node v24.24.0、npm 11.21.3。npm test 40 项通过，typecheck、lint、format:check、build、shared-docs、pr-docs、contract-changes 与 git diff --check 通过。PR Docs 和 Contract Changes 脚本基于已提交 HEAD，未覆盖本轮未提交修复；实际代码与文档差异另已核对。浏览器对指针默认焦点的复验由用户进行。

跟进事项包括跑酷渲染节流、确认框可访问性、CSS 与 CI；2048 RAF 及挑战独立挂载已在本地 MiniGameManager 批次处理。该批次仍待正式接口及系统联调，PR #5 焦点修复已在本轮同步。

## PR #5 二次复审修复（2026-12-15）

基于远程 D-llf 的 a0d0f14，将指针焦点处理扩展到游戏 section。按钮等交互控件及退出确认保留焦点处理。新增标题、积分、操作提示、容器和按钮子元素测试。本机 npm test 共 45 项通过。成员 D 本人报告最新版 PR #5 的四项浏览器人工验收全部通过，未提供各项独立描述。

跑酷渲染节流、确认框可访问性、CSS 和 CI 留作后续；2048 空转 RAF 已在本地 MiniGameManager 批次处理。PR #5 焦点修复已在本轮同步。

A 的 React/Vite 底座和 Vitest 可用。当前联调工具模拟 App 命令。正式共享 Schema、A 的模式与输入接入、B 的奖励结算和 C 的存档联调待协调。

## 验证
2026-12-14，D-P0-07 本机 51 项 Vitest 全过。真实组件测试验证 2048 单步合并 32 分和跑酷越过 1 个障碍，包含暂停中止、意外卸载、Strict Mode、快速换局、非法结果与资源释放。类型、Lint、格式、主入口构建和 Git 空白检查通过。独立预览及四个模块在本机 Vite 返回 HTTP 200，地址为 `http://localhost:5173/src/minigames/manager-preview.html`。

同日，成员 D 在浏览器亲自验证了 7 项交互。2048 初始化后等待正式启动，启动后可操作，中止结果保留实际非零积分与正确的会话编号。跑酷组合暂停符合预期，恢复后倒计时正常接续。释放会话后游戏界面消失且无新增结算，重新初始化会获得新编号并重置游戏状态。逐项结果见 [D 的 AI Development Log](../AI_DEV_LOG/D.md)。

### 前期验证记录
`node --test apps/web/src/minigames/game2048.test.ts`：10 项通过（Node v24.14.1）；本机未进行 TypeScript 类型检查、UI 或集成测试。用户报告独立环境中上一版本 9 项测试和严格类型检查通过。

本机 Node v24.14.1 联合运行 `node --test apps/web/src/minigames/game2048.test.ts apps/web/src/minigames/runner.test.ts`：28 项通过。用户报告 GPT 独立环境 Linux x86_64、Node v22.16.0、TypeScript 5.8.3、@types/node 25.1.0：2048 10 项通过及核心严格类型检查通过；跑酷 18 项及代码和测试联合严格类型检查通过，另有 225 组终点和六组顶部接触测试通过。上述独立结果并非本机执行。

2026-12-11 正式工作树（Node v24.24.0、npm 11.21.3）：`npm ci` 通过，`npm test` 29 项通过；typecheck、lint、format:check、build、shared-docs、pr-docs 与 contract-changes 检查均通过。用户报告 GPT 独立静态复核保留原 28 项测试和 80 条断言；该复核并非本机执行。

## 待协调
2048 无时限与公共 durationSeconds 表达、结果中明确胜负、跑酷正常到时成功语义及成功/失败奖励映射，待 A/B/D 联合确认；未修改公共契约。

## 未完成及下一步
核对正式身份字段、难度映射与中止和异常表现的契约语义，再接入 App、奖励与存档。跑酷随机异常后终止当前挑战。Issue 状态未核实。

## 历史阶段记录


2026-12-12：新增 D 内部试玩页面和两款游戏界面原型，尚未进行浏览器人工验收或组件生命周期自动化测试；试玩结果为内部类型，未接入正式业务契约。

用户报告已在浏览器试玩两款游戏，基础玩法与视觉符合预期，要求缩小 2048 棋盘并分离开发者配置。已拆分 Game 与试玩入口、调整棋盘和跑酷提示；本机 31 项测试通过。组件生命周期测试仍不完整，布局调整尚待人工复核；主入口构建不等同试玩页生产构建验证。

后续审查修复：小游戏组件样式限定在 `.minigame`，固定会话配置并处理初始化错误、暂停确认和失焦；本机 34 项测试通过。跑酷 UI 输入、RAF 清理及胜负映射仍缺组件级自动化验证，开发试玩页与小屏布局仍需人工复核，不能视为 UI 最终验收。

本轮恢复取消退出后的容器焦点，并在容器焦点转移到外部时暂停；本机 37 项通过，新增可控 RAF 的暂停、胜利、碰撞、卸载和重复挂载验证。浏览器最终人工复核尚未完成。正式 MiniGameManager 每次新挑战必须创建独立 Game 组件实例（重新挂载并使用唯一 key），不得复用旧会话；内部结果类型尚非正式契约。

2026-12-14 PR #5 审核修复：取消退出无论此前是否暂停均恢复容器焦点，暂停语义不变；本机 38 项测试及工程检查通过。浏览器复核等待用户；正式 MiniGameManager 以唯一 challengeId 作为每局组件 key，score 和正式结果适配留待后续。

根据人工试玩反馈，2048 已分别展示积分、最大方块与目标方块，游戏结束采用中文提示；开发者原始 JSON 保留。新文案待用户浏览器复核。

MiniGameManager 原型进行中：D 内部控制器和 React Host 已连接，支持外部启动、暂停、恢复、中止和卸载，结果从纯逻辑快照读取 score。尚未进行浏览器验收，非零 score 及全部生命周期组合仍需补充测试；共享 Schema 尚未实现，需 A/B/C 确认正式字段、异常/中止 score 和难度映射。

后续修复增加结果组合校验、状态版本通知、监听器异常隔离及外部暂停保护；本机 41 项测试通过。管理器在未挂载 Host 时 abort 仍可能停留 aborting，真实非零 score、快速会话切换、完整暂停组合和资源清理仍未充分验证，当前不应作为完成的联调接口。

用户报告最新版浏览器人工验收九项全部通过：三项指标及动态目标、2048 胜负、暂停退出取消、跑酷胜负、两游戏失焦暂停恢复退出及 100% 缩放下画面完整性。GPT 独立静态复核认可最新版 Game.tsx 和 Game.test.tsx，以上均为用户转述。本机此前自动测试 38 项通过及工程检查通过；非阻塞的长按重复事件独立断言、监听器数量与完整 Strict Mode 覆盖仍待联调补充。MiniGameManager 每次挑战须以唯一 challengeId 重新挂载，score、正式结果、奖励和存档适配尚未完成。

## 2026-12-15 · D-P0-07 最终交付更新

### 当前状态

- PR #5 已正式合并至 main。
- MiniGameManager 已同步 main（31ae7f2），完成冲突处理及最新焦点修复适配。
- 全项目自动化测试、类型检查、Lint、格式检查、Build 和工程文档检查均通过。
- 成员 D 本人完成同步后的7项浏览器回归验收，全部通过。
- 本轮9个开发文件已准备提交独立 PR。
- MiniGameManager 备份与校园 UI 草稿继续保留。

### 已交付能力

- 2048和跑酷的统一初始化、启动、暂停、恢复、中止与释放。
- 基于唯一 challengeId 的独立游戏会话。
- App 外部暂停与游戏内部暂停协调。
- 真实 score、elapsedMs、胜负结果及挑战身份回传。
- 同步中止、技术异常、意外卸载及重复回调保护。
- React Strict Mode、连续挑战与资源清理。
- 完整保留 PR #5 的容器焦点恢复及输入隔离能力。

### 联调预览

http://localhost:5173/src/minigames/manager-preview.html

### 后续任务

D-P0-07 独立实现及验收完成，等待 PR 审核。正式共享契约适配、A 的 App 接入、B 的奖励结算和 C 的存档联调仍待开展。

下一阶段恢复校园 UI 草稿，优先完成校园 HUD、课程表与学习进度界面。

校园 UI 第一批：新增 D 内部 CampusUI、HUD、课程面板与独立 Mock 预览；不写业务状态。Node 本机全项目 39 项测试、typecheck、lint、format:check、主入口 build 通过；预览页面和主系统叠加尚未人工验收，正式 App/B/C 接口尚未接入。

## 2026-12-17 · 校园 V0 UI 最终交付

- 正式开发环境为原项目目录及 D-llf 分支。
- 完成校园 HUD、课程面板、游戏菜单、存档管理、课堂挑战邀请、奖励展示和校园交互提示。
- 完成存档确认失效保护、重复操作防护、保存状态反馈及奖励保留与重试保存机制。
- 全项目 Web 97 项、服务端 4 项测试通过；typecheck、lint、format:check、build 全部通过。
- 集中预览入口：/src/ui/preview.html。
- 当前采用 Mock 数据进行独立交互验证，正式 App、B 的课程结算、C 的存档及小游戏启动流程仍待联合接入。
- D 的主要 V0 独立界面开发完成，下一阶段进入正式系统联调。

## 2026-12-19 · D-FIX-01 至 D-FIX-04

| 任务 | 阶段一交付 | A 接入点 |
| --- | --- | --- |
| D-FIX-01 | 复用 CampusUI、GameMenu、SavePanel、ChallengeInvite 和 ChallengeResultView。启动、存档和挑战使用同一套面板。 | 在 `app/PrototypeIntegration.tsx` 逐步替换内嵌控制和反馈。练习入口保留在开发或调试模式。模式切换、输入和计时由 App 协调。 |
| D-FIX-02 | GameStartScreen 展示查询、最近有效档、空列表和错误。创建与读取期间防止重复提交。 | 传入 StartupView，实现查询、创建、继续、管理回调。App 生成唯一 ID 建档，读取校验并完整恢复成功后才采用返回的版本。C 的列表仅返回有效档，空列表只能表述为没有可继续的存档。 |
| D-FIX-03 | CampusUI 接受 `saveFeedback`，同时展示外部保存状态和 dirty。SavePanel 支持菜单内管理及启动时只读档或删除、新旧版本确认失效、损坏和不兼容错误、冲突重读与取消。 | 从实际存储结果更新 `status`、`dirty` 和 `errorCode`，串行处理自动与手动保存。冲突时停写，取消时保留未保存进度。确认重读后先处理旧会话及锁，再恢复最新存档。 |
| D-FIX-04 | 挑战邀请展示检查点保存中、明确失败、冲突、待核实和已启动。结果组件保留外部奖励，重试仅调用保存回调。 | App 仲裁检查点与挑战生命周期，成功保存后才启动真实小游戏。明确未提交才可使用原 challengeId 重试。冲突恢复先协调旧挑战和独占权，放弃与技术中断分别交由 B 处理。 |

- `GameStartScreen.onNewGame(requestId)` 和 `onContinue(saveId, requestId)` 返回 `completed` 或 `failed`。异常导致结果不明时界面锁定。App 核实后按原请求回传 `resolution={{ requestId, outcome: 'failed' | 'completed' }}`，明确失败可重试，成功保持锁定并由 App 进入游戏。普通查询状态更新不会解锁。
- `ChallengeInvite.onAccept(requestId)` 返回 `started`、`checkpoint-failed`、`checkpoint-conflict` 或 `checkpoint-unconfirmed`。结果不明或冲突处理后，App 使用同一请求 ID 明确回传 `resolution`，确认未提交时返回 failed 授权原 challengeId 重试，确认已启动时返回 completed 并保持锁定。冲突可提供 `recovery` 的 `dirty`、`onReload`、`onCancel`，回调完成本身不会解除锁。取消重读、挑战机会及恢复成功后的挑战处理由 App/B 决定。
- App 对每个新挑战以 challengeId 作为 ChallengeInvite 的 React key，启动界面每次独立挂载。请求 ID 由组件按实例生成，App 必须同时关联并验证当前会话、challengeId 和 requestId，再执行任何异步持久化、启动或状态更新。旧会话结果及旧请求回传必须丢弃。
- `SavePanel` 和 `ChallengeResultView` 正常操作由 App 提供最终状态。PR #18 复审后可直接回传按请求核实的结论，接入方式见下文。奖励成功与保存成功分别显示，重试保存使用已结算快照。D 不访问仓储、不写业务状态，也不生成存档或挑战 ID。
- C Handoff 参考 `origin/C-wyf` 的 `206740e`。错误显示匹配 C 的内部结果代码。正式启动、检查点及恢复继续用主线实际接口，由 A 接入；C PR #15 合入后再按其实现复核异常保护，未引用其未合入代码。
- Windows、Node v24.24.0、npm 11.21.3。全项目测试 Web 119 项、Server 4 项全部通过。前后端类型检查、Lint、Prettier、Web build 和三项文档检查通过。Web build 保留已有的大分块警告。PR Docs 和 Contract Changes 以已提交基线为范围，阶段一未提交差异另核对。
- 独立开发预览可通过 Vite `/src/ui/preview.html` 访问。HTTP 已验证，预览为 Mock。当前尚缺浏览器人工交互复验及正式 App 的启动、恢复和课堂冲突验收。

## 2026-12-19 · 阶段一复审修复

- 奖励弹窗可以关闭。App 必须在弹窗之外持有已结算结果、保存状态和异步保存任务，通过 CampusUI 的 saveFeedback 与 SavePanel 持续反馈，重新打开时传入同一已结算结果。只允许重试保存，不得再次结算。
- GameMenu 的 onSave、onLoad 语义由 App 定义。预览中均仅打开 SavePanel；若 App 的 onSave 直接写入，必须传入实时 saveStatus，saving、loading、verifying、conflict 及挑战中禁用。读取入口用于打开安全管理面板，实际读取仍受 SavePanel 与 App 校验约束。
- 预览可选择核实为未提交或已完成，启动和课堂检查点异常后会模拟 App 回传对应请求的核实结果。该演示不代表 App、B 或 C 的正式联调已完成。

## 2026-12-21 · PR #18 复审修复

- D-REV-01。接入请求核实时，`SavePanel` 和 `ChallengeResultView` 从挂载起传入 `resolution={null}`。保存、重读和奖励保存重试回调接收 `requestId`，读取和删除在原存档摘要后附加该 ID。结果不明时让回调拒绝，App 按会话和请求核实后回传 `{ requestId, outcome: 'failed' | 'completed' }`，并同步更新正式保存状态。可直接回传最终结果，旧 ID 和普通状态更新不能解除该请求的锁。已经读取的核实结果在当前组件内保留。
- 现有忽略附加参数且省略 `resolution` 的调用仍按原有 `verifying` 交接工作。正式接入采用按请求核实；关闭或重新挂载后，App 继续持有未完成任务和真实状态。以挑战身份关联奖励结果，确认提交后不重试保存或重新结算。
- D-REV-02。Mock 读档恢复确认挑战已经启动时，把挑战设为激活并关闭邀请。确认未提交时保留邀请，允许在原挑战上重试。预览由 Mock 提供核实结果，正式 App、业务结算和仓储联调待验证。
## 2026-12-21 · P1 第一、二批开发交付

- D-P1-01、D-P1-02：病毒清除贪吃蛇及英语单词打地鼠独立版本完成，支持开局准备、暂停恢复、失焦暂停及种子复现。
- D-P1-07：账号注册登录、游客入口、退出确认及会话异常反馈组件完成。
- D-P1-08：本地与云端存档展示、同步、冲突确认及结果核实组件完成。
- 已解决同步结果不明时重复操作、旧会话异步响应影响新会话的问题。
- App 正式接入时应传入会话标识 sessionKey，并持有真实同步待核实任务、账号作用域及持久化请求状态。
- 两个预览入口分别为 /src/minigames/p1-preview.html 和 /src/ui/account-cloud-preview.html。
- 账号与云存档暂采用独立 Mock。正式认证、账号隔离、同步及四门课小游戏接入仍待 A/B/C/D 联调。

## 2026-12-22 · PR #23 A/B 合并兼容复核（D 协助）

- 固定输入：A PR head a0bdb26b2c340277a78df49a38432cfd14148abe，main 827ceb40c180c739154bbec89ded5ef687890427；共同基线 28ab3d3。独立快照三方合并，未向远程提交。
- 保留 B modelVersion 3 的正式四课、随机签到、补签/请假及事件衣橱规则；原 A App 仍走 createGameplay（v2），保留其旧补签/请假结算。迁移旧学期保留原 excused 记录及出勤统计，新 P1 学期使用 campus.leave / campus.makeup。正式 P1 禁用旧 App 资源/出勤适配命令，避免绕开正式规则。四课知识索引兼容编译；旧请假窗口改走 attendanceInfo。
- 验证：Web 229/229，B 原业务 127/127，新增迁移与正式规则隔离 2/2；前后端 typecheck、lint、format、build 通过。Server 15/16，Swagger 静态资源测试因复用依赖缺 swagger-ui-dist 暂未通过（需完整安装后复验）。未做真实浏览器验收。
- 尚待 A/B/D 正式四课 App 集成：当前不能切换 createP1Gameplay 而不替换旧 UI 命令、签到窗口及小游戏规则；旧 P1 UI 扩展存档字段也需设计迁移。C 复验 v3 云存档。这里仅解决合并兼容，不声称 V1 整体验收完成。
