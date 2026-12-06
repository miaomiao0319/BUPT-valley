# 集成、准入与阶段验收

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

## 集成方式
M0→共享契约及真实 Fixtures→M1→全面并行 P0→P1→选择 P2。A 负责 Application 组合，D 协调端到端，B/C/A 各自提供测试。B 不需要 Three.js；A/D 用 MockGameplay；C 用 SaveData Fixtures；App 可注入内存 Repository。Mock 标记清楚，生产入口禁止未授权 Mock。共享 fixtures 计划：initial-game-state.json、sample-world-snapshot.json、sample-save-v1.json、sample-course-schedule.json、sample-minigame-result.json；M0 由联合 Schema 生成并验证（本包不伪造）。

## M0 准入（全部待实际验证）
- [ ] 四人克隆、统一依赖、前端/后端最小可运行。
- [ ] Three.js+Rapier真实浏览器原型、SQLite/Dexie/TypeBox/Docker验证。
- [ ] contracts ESM编译/导入、Fixtures校验、CI/测试、所有权及任务明确。

## M1 最小真实纵向闭环
- [ ] A WASD、建筑碰撞、Sensor E交互
- [ ] App 暂停输入、物理和游戏时间
- [ ] B 验证课程/场次、生成challengeId
- [ ] D 2048运行并返回合法结果
- [ ] B 奖励与记录正确，重复提交不重复发放
- [ ] D HUD更新
- [ ] App 恢复探索和时间
- [ ] C 保存真实本地快照
- [ ] 刷新后真实恢复世界及业务进度
- [ ] 真实模块调用、契约/测试/构建通过

## M2 P0
- [ ] 主菜单、新游戏、预设课表及编辑
- [ ] 基础校园、移动碰撞、室内外切换、宿舍教学楼食堂
- [ ] 时间暂停/恢复、五类资源、基础任务
- [ ] 基础签到与课程/2048/跑酷
- [ ] 完整7天学期、成绩及奖励结算
- [ ] 本地存读档、JSON备份、坏数据不覆盖
- [ ] 无需后端、刷新恢复、回归通过

## M3 P1
- [ ] P0回归、四种小游戏
- [ ] 随机签到/补签卡/请假条
- [ ] 6–8事件/公告板
- [ ] 猫咪投喂好感/跟随/合照徽章
- [ ] 服装商店换装、完整学期评价和成就
- [ ] 登录注册退出、权限隔离、Session/CSRF/限流
- [ ] 云存档CAS、冲突UI、响应丢失/多标签/上传时新修改
- [ ] Docker/Nginx/健康检查/一致性备份恢复
- [ ] 音效、视觉性能与实际设备测试

## M4 P2（仅被批准的功能）与发布
- [ ] 4人房间、邀请码、身份及容量、移动与插值、断线恢复/清理；五子棋权威回合与版本（若选中）。
- [ ] 个人世界及时间与房间隔离，退出恢复；会话过期、恶意消息、限流测试。
- [ ] P0/P1 回归；无未处理 S0/S1；S2/S3 记录并批准。
- [ ] 实际展示设备运行，发布说明、Git Tag、备份与恢复、启动说明、课程材料与备用录屏。

详见 TESTING_STANDARDS 用例、DEFINITION_OF_DONE。测试记录必须含执行命令、版本、真实结果；失败与未运行不可标绿。
