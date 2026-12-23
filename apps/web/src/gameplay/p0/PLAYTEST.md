# V1 试玩修复 · B 接入说明

本页适用于 2026-12-23 的八课方案。原 P1.md 仍描述四课存档。未改 App 入口、UI、服务端或共享 Schema。

## A 接入

从 gameplay/p0 导入 createV1Gameplay、termTimetable、validateTermTimetable、V1Timetable、TERM_RULES、pendingLesson、actionStamp、attendanceInfo、isFeatured、eventBoard、eventMarkers。createV1Gameplay() 和旧入口共用同一引擎与 Store。只创建一个正式实例。启动、新建、读档的预备实例均要切换，旧 createP1Gameplay() 保留四课兼容。新建不传 timetable 即使用新版，建档编辑器改用 termTimetable() 和 validateTermTimetable(table)，不可传四课默认表。新旧入口分别拒绝不匹配的新建课表。

所有命令检查 Result.ok。下文 g 是创建成功后的 data，c 是 g.commands，s 是最新 g.stateReader.getState()。ctx.locationId 由 A 按真实地点提供。前台可探索时才调用 g.advanceTime(deltaMs)，暂停和切回前台丢弃后台时长。命令立即推进，无需等待或另加 delta。成功后保存一次，失败只显示错误。取消确认不调用命令。

- 休息与用餐确认框打开时暂停世界并记录 stamp = actionStamp(s)，同次确认或重试复用该值。c.rest(ctx, 30 | 60 | 120, stamp) 分别恢复 15/30/60 体力。c.buyFood('meal', ctx, stamp) 先按 60 分钟计饥饿，再扣 10 邮币加 35 饱腹。读取实际 actualDelta。stamp 为可选兼容参数，正式接入请传入，防止重复扣费。时刻变化返回 STALE_CLOCK，时长不合法返回 INVALID_DURATION。原地点及满值限制有效。超出第七天午夜返回 TERM_OVERRUN，恰到午夜完成结算。跨普通午夜计入开始日，更新新日状态。
- 新学期从 08:00 起每跨一个 12 分钟边界饱腹减 1，最低 0。进度由游戏时钟含小数直接确定，睡眠也计时。无低饱腹惩罚或自然体力扣减。零体力沿用宿舍睡眠规则。
- 两处签到入口都调用 c.checkIn(sessionId,ctx)。新版签到只记出勤，原有签到 +30 文案需移除。读取 pendingLesson(s)，非空时阻止自由探索并展示课堂选择，读档后也检查。可关闭再打开选择，不自动结算。c.chooseLesson(sessionId,'study' 或 'leave',s.semester.semesterId) 使用打开时绑定的学期 ID。study 扣 15 体力，推进 90 分钟，按课程记知识；体力不足保留选择，可改为 leave。leave 保留出勤，不扣资源，无学习收益，无挑战。重复选择返回 NO_PENDING_LESSON。
- 仅选择结果 offer 为真或收到 course.offered 时展示邀请，两种路径择一。只对特色课调用 gameIdFor。挑战接受、独占检查点、确认、initializeFormal、一次结算、保存失败重试沿用 P1.md。暂停期间世界时间不动。已学习后的邀请在恢复时跳过，已接受的挑战按中断处理，保留学习收益。
- 旧档 legacyTerm=true 时仍按原 checkIn 回执直接处理邀请，生活操作、点名、课程、事件保持旧学期语义。换学期用 c.startNextSemester()，不要传旧表。

## D 展示与地图

|课名|ID|每次听课|游戏|
|---|---|---:|---|
|高等数学|math|40|2048|
|大学英语|english|40|word-whack|
|大学体育|pe|40|runner|
|计算机基础|computer|30|snake|
|大学物理|physics|50|无|
|思想政治理论|politics|50|无|
|大学语文|chinese|50|无|
|艺术鉴赏|art|50|无|

每天按 09:00、13:00、16:00 排列。周一数学/物理/英语，周二计算机/空/思政，周三语文/体育/艺术，周四数学/空/物理，周五英语/思政/计算机，周六空/体育/艺术，周日语文/计算机/空。体育在 activity，其他在 teaching。自定义表也须保证八课、每天 2–3 节且有特色课、每节 90 分钟、课间至少 60 分钟，每科至少两节且计算机至少三节。每日先保底，再补齐四款，剩余特色场次按 50% 预选。普通课不触发。知识封顶 100，成功 +20 知识和 +8 经验，正常失败 +2 经验，退出和异常无挑战奖励。每科 100 得奖章，八科全满才全科达成。

每天全局事件在 09:00–10:30 间激活，地点事件在 13:00–14:30 间激活，当日午夜失效。eventBoard(s) 只返回有效未处理项。global=true 的事件可在任意地点参加，地点事件必须匹配 locationId。c.resolveEvent(id,'join' 或 'ignore',ctx) 处理一次。eventMarkers(s) 是不泄题的地图数据，包含 id、locationId、day、active、startsAt、expiresAt、remainingMinutes。A 在 campus.activated、campus.expired、切回探索和读档时重新读取列表。跳时可连续产生激活和过期事件，弹窗前核对最新列表，按实例 ID 去重。地图坐标和弹窗由 A/D 实现。

## C 存档与验收

业务 modelVersion=4，legacyTerm 为必填布尔值。旧档先校验再由新版 restoreSnapshot(input,true) 在独占条件下迁移，历史和本学期保留，下一学期采用八课。新学期签到记录增加 lesson、studyKnowledge，不能丢弃。只写回验证通过的快照，保留备份和 CAS。旧入口拒绝恢复 v4。B 未调整外层版本。服务端校验复用 B 的 validateSnapshot，需同步部署并由 C 验证跨端真实读写。

回归命令为 node --test apps/web/src/gameplay/p0/term.node-test.mjs。完整学期场景使用合成小游戏回执。联合验收仍需验证双签到入口、跨建筑提示清理、重复点击、课中刷新、事件延迟展示、地图标记、跨端冲突、真实通勤与七天试玩。

## 局内更换角色（A/D/C）

四课 createP1Gameplay 和八课 createV1Gameplay 均提供 g.commands.setBaseModel(baseModelId)。由 A/D 在可操作的形象选择面板调用，传 A 的 PLAYER_AVATARS 中的 id，B 导出 BASE_MODEL_IDS。林汐 girl-linxi、苏晚 girl-suwan、晓桃 girl-xiaotao、陈宇 boy-chenyu、林墨 boy-linmo、洛阳 boy-luoyang。

成功回执 data 为 { baseModelId, changed }。仅 changed 为真时安排保存。App 现有对 snapshot.profile.baseModelId 的订阅负责同步世界模型。重复选择不发布状态。仅更换基础形象，保留服装、宠物、资源、时钟和课程。不收费，不推进时间。课堂待选择、挑战邀请或挑战中返回 CHALLENGE_BUSY，学期已结算返回 SEMESTER_COMPLETED。非法 ID 返回 UNKNOWN_BASE_MODEL。历史 default 及旧标识继续读档回退，新选择需传六个正式 ID 之一。沿用现有字段，不再升版。
