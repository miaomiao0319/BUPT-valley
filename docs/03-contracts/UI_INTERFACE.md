# D UI 与跨模块界面接口

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

D 负责 React UI/HUD、课程/任务/存档/设置面板、小游戏、对话、成绩单和 P1 登录/冲突/P2 房间。通过 App 注入接口，不直接 import B 私有 Store、A Mesh 或 C 数据库。D 只读订阅 GameStateReader（React useStore + selector），局部 UIState 用 useState；运行模式只读 AppState，退出/暂停请求交给 App。

| UI | 输入/读取 | 发出操作 |
|---|---|---|
| MainMenu/NewGame | SaveSummary、预设课表/设置 | newGame/load/delete/import（经 App/C）、课表配置 |
| GameScreen/HUD | mode、时钟、资源、交互提示 | E/菜单等输入经 InputManager |
| CoursePanel | CourseDefinition/Session/Progress/Record | 请求上课/签到/补签 |
| MiniGame | MiniGameConfig | MiniGameResult；App 调用 B 结算 |
| Shop/Dorm | 食品/资源/服装配置 | buyFood/rest/sleep/buyOutfit/equipOutfit |
| Event/Pet | EventState、PetState、描述/选项 | resolveEvent/feedCat/requestCatFollow |
| SemesterResult | B 已生成 SemesterResult | 新学期/主菜单，不能重新结算 |
| SavePanel | SaveSummary、同步状态/错误 | 保存、读档、确认删除/冲突处理 |
| Auth | 当前用户状态 | 注册登录退出、CSRF 由 C 管理 |
| Room/Gomoku | C RoomSnapshot/GomokuState | 创建加入退出、落子/表情请求 |

错误用稳定 error.code 映射本地化文案，不解析错误字符串；保存/加载禁重复提交，冲突明确提示，不能静默覆盖。主菜单可在 3D 未加载时展示；挂载容器与 world 生命周期由 A/D 合定，Strict Mode 不重复初始化。组件测试使用符合 Schema 的 Fixtures，E2E 使用真实模块。具体 UI port 与 selector 签名 M0 冻结。
