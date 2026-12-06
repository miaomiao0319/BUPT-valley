# 四人任务拆分及唯一编号

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

所有任务初始为 Backlog（未开始），Issue 创建后更新；不代表已实现。INIT/P0/P1 编号沿用已确认任务表；P2 原先为功能列表，本包补充编号供启用时使用，不承诺全做。基础任务/普通签到/手动课表编辑在 P0，不能推迟至 P1。每项遵循 DoD，按实际优先级拆 Issue。

## 成员 A

### INIT

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| A-INIT-01 | 初始化 Monorepo 与 npm Workspaces | 统一安装/构建 | Backlog |
| A-INIT-02 | 配置 TypeScript、ESLint、Prettier | strict 与统一规则 | Backlog |
| A-INIT-03 | Three.js + React + Rapier 原型 | 真实渲染/移动/清理 | Backlog |
| A-INIT-04 | 组织共享契约包 | 联合 Schema、Fixtures、测试 | Backlog |
| A-INIT-05 | Application Layer | 注入模块、生命周期 | Backlog |
| A-INIT-06 | FSM/InputManager/EventBus | 模式、输入、事件统一 | Backlog |
| A-INIT-07 | Git/CI 基准 | PR模板、文档检查、自动测试 | Backlog |

### P0

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| A-P0-01 | 校园地图坐标及比例 | 一致尺度 | Backlog |
| A-P0-02 | 校园基础环境 | 道路区域可探索 | Backlog |
| A-P0-03 | 玩家控制器 | WASD/动画 | Backlog |
| A-P0-04 | 摄像机 | 固定斜视跟随 | Backlog |
| A-P0-05 | Rapier 碰撞 | 不穿障碍 | Backlog |
| A-P0-06 | Sensor 交互 | 接近/E触发 | Backlog |
| A-P0-07 | 场景管理 | 室内外切换 | Backlog |
| A-P0-08 | 教学楼、宿舍、食堂 | 基本生活流程 | Backlog |
| A-P0-09 | 资源加载缓存 | 异常回退 | Backlog |
| A-P0-10 | 世界快照 | 场景/位置恢复 | Backlog |
| A-P0-11 | 课堂及存档协调 | M1 真实闭环 | Backlog |
| A-P0-12 | 3D 调试工具 | FPS/碰撞/Sensor | Backlog |

### P1

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| A-P1-01 | 校园建筑精细化/地标 | 真实资源替换 | Backlog |
| A-P1-02 | 环境装饰 | 复用低多边形资源 | Backlog |
| A-P1-03 | 猫咪模型及动画 | 可展示 | Backlog |
| A-P1-04 | 猫咪跟随与跨场景恢复 | 合法位置 | Backlog |
| A-P1-05 | 角色换装与外观同步 | B状态驱动 | Backlog |
| A-P1-06 | 加载/Draw Calls/帧率优化 | 真实测量 | Backlog |
| A-P1-07 | 资源生成验证导出流水线 | 可复现/不覆盖精修 | Backlog |

### P2

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| A-P2-01 | 远端玩家/位置插值 | 远端移动平滑 | Backlog |
| A-P2-02 | 好友房间场景/表情 | 个人状态隔离 | Backlog |
| A-P2-03 | AI NPC 世界交互入口 | 按确认范围 | Backlog |

## 成员 B

### P0

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| B-P0-01 | GameState及初始化 | 初值正确 | Backlog |
| B-P0-02 | Zustand Vanilla Store | 只读订阅/统一写入 | Backlog |
| B-P0-03 | 时间系统 | 推进/暂停/日终 | Backlog |
| B-P0-04 | 资源系统 | 边界和恢复兜底 | Backlog |
| B-P0-05 | 课程课表系统 | 定义/场次/记录/编辑/基础签到 | Backlog |
| B-P0-06 | 课堂挑战 | 唯一challengeId | Backlog |
| B-P0-07 | 小游戏成绩结算 | 奖励映射与幂等 | Backlog |
| B-P0-08 | 食堂宿舍规则 | 购买/休息/睡觉/基础任务 | Backlog |
| B-P0-09 | 学期结束成绩 | 7天成绩/奖励 | Backlog |
| B-P0-10 | 快照恢复 | 纯数据及恢复 | Backlog |
| B-P0-11 | PRNG | 种子与状态 | Backlog |
| B-P0-12 | 核心规则测试 | Node独立模拟 | Backlog |

### P1

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| B-P1-01 | 四门课与小游戏映射 | 规则完整 | Backlog |
| B-P1-02 | 随机签到 | 时间窗口 | Backlog |
| B-P1-03 | 补签卡 | 兑换/使用/请假条 | Backlog |
| B-P1-04 | 随机事件 | 数据驱动/冷却 | Backlog |
| B-P1-05 | 校园活动及兼职 | 收益与限制 | Backlog |
| B-P1-06 | 猫咪好感度/投喂/跟随 | 边界/每日限制 | Backlog |
| B-P1-07 | 服装购买解锁装备 | 权限校验 | Backlog |
| B-P1-08 | 奖章收藏成长记录 | 幂等 | Backlog |
| B-P1-09 | 学期评价长期成长 | 保留规则 | Backlog |
| B-P1-10 | 平衡性测试 | 实际试玩调整 | Backlog |

### P2

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| B-P2-01 | 智能事件/AI NPC校验 | 模型输出不直写状态 | Backlog |
| B-P2-02 | OCR课表转换 | 业务验证 | Backlog |
| B-P2-03 | 联机活动奖励 | 仅明确批准联动 | Backlog |

## 成员 C

### INIT

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| C-INIT-01 | Fastify + TypeBox 原型 | 校验及响应 | Backlog |
| C-INIT-02 | SQLite/better-sqlite3/Drizzle验证 | 原生模块与迁移 | Backlog |
| C-INIT-03 | IndexedDB+Dexie原型 | 浏览器读写 | Backlog |
| C-INIT-04 | 协助 SaveData/API 契约 | 共享类型/Fixtures | Backlog |
| C-INIT-05 | 后端测试及 Docker 最小构建 | 真实验证 | Backlog |

### P0

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| C-P0-01 | Dexie初始化 | 数据库可用 | Backlog |
| C-P0-02 | LocalSaveRepository | CRUD | Backlog |
| C-P0-03 | SaveData校验 | 非法拒绝 | Backlog |
| C-P0-04 | 导入导出 | JSON备份 | Backlog |
| C-P0-05 | 存档迁移 | 旧版恢复 | Backlog |
| C-P0-06 | 本地版本冲突 | 多标签CAS | Backlog |
| C-P0-07 | SettingsRepository | 设置持久化 | Backlog |
| C-P0-08 | 存档异常测试 | 保留原数据 | Backlog |

### P1

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| C-P1-01 | SQLite Schema/Migration | 迁移/索引 | Backlog |
| C-P1-02 | 注册登录 | 身份验证 | Backlog |
| C-P1-03 | Argon2id | 无明文 | Backlog |
| C-P1-04 | SQLite Session Store | 过期撤销 | Backlog |
| C-P1-05 | CSRF/限流/权限 | 隔离 | Backlog |
| C-P1-06 | 云存档REST | CRUD/CAS | Backlog |
| C-P1-07 | ApiClient/AuthClient | 统一错误 | Backlog |
| C-P1-08 | CloudSaveRepository | 共享接口 | Backlog |
| C-P1-09 | SaveSyncService | 冲突和重试 | Backlog |
| C-P1-10 | OpenAPI/Swagger UI | 文档与Schema | Backlog |
| C-P1-11 | 数据库备份恢复 | 恢复实测 | Backlog |
| C-P1-12 | Docker Compose/Nginx部署 | 同域/数据卷/健康 | Backlog |
| C-P1-13 | 安全与接口测试 | inject/临时DB | Backlog |

### P2

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| C-P2-01 | 好友房间与邀请码 | 最多4人 | Backlog |
| C-P2-02 | WS认证/连接管理 | Origin/Session/CSRF | Backlog |
| C-P2-03 | 位置同步 | 频率/校验 | Backlog |
| C-P2-04 | 断线重连/清理 | 快照/保留期 | Backlog |
| C-P2-05 | 五子棋权威服务 | 回合/版本/胜负 | Backlog |
| C-P2-06 | LLMProvider/OCR | 按批准范围 | Backlog |

## 成员 D

### INIT

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| D-INIT-01 | React UI原型与视觉规范 | 基础样式 | Backlog |
| D-INIT-02 | RTL/jsdom验证 | 组件可测 | Backlog |
| D-INIT-03 | 联合MiniGameInterface | 契约冻结 | Backlog |
| D-INIT-04 | MockGameState/MockCommands | 独立测试 | Backlog |

### P0

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| D-P0-01 | 像素风主题 | CSS Variables | Backlog |
| D-P0-02 | 主菜单 | 开始/继续 | Backlog |
| D-P0-03 | 新游戏界面 | 角色/课表编辑 | Backlog |
| D-P0-04 | HUD | 资源时间 | Backlog |
| D-P0-05 | 交互提示 | 正确对象 | Backlog |
| D-P0-06 | 课表课程面板 | 基础签到/课程安排/基础任务 | Backlog |
| D-P0-07 | MiniGameManager | 统一生命周期 | Backlog |
| D-P0-08 | 2048 | 规则计分结束 | Backlog |
| D-P0-09 | 横版跑酷 | 运动碰撞计分 | Backlog |
| D-P0-10 | 小游戏结算界面 | 展示B奖励 | Backlog |
| D-P0-11 | 食堂宿舍界面 | 业务命令 | Backlog |
| D-P0-12 | 存档设置 | C接口 | Backlog |
| D-P0-13 | 学期结算界面 | 成绩评价 | Backlog |
| D-P0-14 | 核心E2E | 真实流程 | Backlog |

### P1

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| D-P1-01 | 病毒清除贪吃蛇 | 可玩规则 | Backlog |
| D-P1-02 | 英语单词打地鼠 | 可玩规则 | Backlog |
| D-P1-03 | 随机签到补签界面 | 提示及校验 | Backlog |
| D-P1-04 | 事件对话公告板 | 选项 | Backlog |
| D-P1-05 | 猫咪互动合照 | 纪念界面 | Backlog |
| D-P1-06 | 服装商店衣柜 | 已解锁状态 | Backlog |
| D-P1-07 | 账号注册登录 | 会话反馈 | Backlog |
| D-P1-08 | 云存档冲突界面 | 明确选择 | Backlog |
| D-P1-09 | 学期成绩成就 | 完整展示 | Backlog |
| D-P1-10 | 音效反馈UI优化 | 人工试玩 | Backlog |

### P2

| 任务ID | 任务 | 验收产物 | 初始状态 |
| --- | --- | --- | --- |
| D-P2-01 | 好友房间界面 | 邀请码/列表 | Backlog |
| D-P2-02 | 五子棋UI | 权威棋盘 | Backlog |
| D-P2-03 | 断线重连提示 | 恢复/退出 | Backlog |
| D-P2-04 | AI NPC对话/OCR导入UI | 按批准范围 | Backlog |

## 关键依赖
A-INIT-04 联合各模块契约（B 参与 GameState、C-INIT-04、D-INIT-03）；A-INIT-03/C-INIT-01..03/D-INIT-01..02 并行验证。M1 依赖 A-P0-03/05/06/10/11、B-P0-01..07/10、C-P0-01..03、D-P0-04/07/08/10；先小闭环，不必完成全地图。完整 P0 前端不依赖后端。P1 以 M2 为准入，P2 以 M3 为准入。
