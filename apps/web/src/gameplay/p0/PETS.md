# B-P1-06 校园动物 · 接入说明

依据 GAME_DESIGN 的猫咪阈值和新增小狗需求。内部候选接口，不改公共 contracts。初始好感 0，猫狗各自积累；观察和投喂从 0 开放，30 可抚摸，60 可跟随，80 可合照，能力累积。合照首次设置该动物的永久纪念徽章，重复拍照不发额外奖励。每只每天首次有效抚摸 +5，重复抚摸可播放动作，无额外好感。好感达到 100 自动获得最佳伙伴称号及专属动作，保留原能力。

试玩取值在 PET_RULES。风味餐厅每份专用粮 3 邮币，每类最多 20 份。每只每天最多投喂 2 次，每次消耗 1 份且好感 +10，最多 100。第 3 天可跟随，第 4 天可合照。按每天两次投喂、第 2 天起每日抚摸的路线，第 4 天达到 95，第 5 天只抚摸即可到 100。两只共花 48 邮币。每日计数与跟随在午夜、睡觉跨日或学期结束时清除。午夜后睡到同日 08:00 不二次重置。新学期保留好感、口粮和合照徽章。

## A / D

从 gameplay/p0 导入 petInfo、PET_RULES。UI 读取 petInfo(gameplay.stateReader.getState().pets, 'cat' 或 'dog') 的 affinity、food、feedsLeft、canStroke、canFollow、canPhoto、photoBadge、following、strokeAvailable、bestFriend、title、special。能力字段仅表示好感门槛。实际结果以命令返回为准。A 在可互动模式从世界传入可信 locationId 和 nearbyPetId（碰撞/距离检查），禁止由界面自行宣称靠近。暂停或隐藏时不转发普通互动。

```ts
const id = 'cat'; // 或 dog
gameplay.commands.petAction('buy', id, { locationId }); // 食堂
gameplay.commands.petAction('feed', id, { locationId, nearbyPetId });
// stroke、follow、photo、special 同样要求在对应动物附近
gameplay.commands.petAction('dismiss', id, { locationId }); // 可远程停止
```

- 同时只跟随一只。B subscribeEvents 在切换时先发旧伙伴 following:false，再发新伙伴 following:true，type 为 pet.followChanged，字段 petId。旧契约 catId 需联合更新。重复开始跟随不重复发事件。体力为零可解除跟随，不能购买、投喂等。挑战期间拒绝互动。
- 读档与初次进入场景根据 pets.following 重建，不能只等事件。A 实现模型、跟随距离、避障、切图安全落点及禁入区域暂时隐藏。D 实现投喂、抚摸、切换/解除、合照纪念页及反馈。
- 错误码 UNKNOWN_PET 未知动物、PET_NOT_NEARBY 未靠近、PET_FOOD_REQUIRED 缺少对应口粮、PET_FOOD_FULL 口粮已满、PET_AFFINITY_LOW 未解锁、PET_AFFINITY_FULL 好感已满、PET_NOT_FOLLOWING 当前没有该伙伴跟随。复用 DAILY_LIMIT、WRONG_LOCATION、INVALID_LOCATION、INSUFFICIENT_COINS、INSUFFICIENT_ENERGY、CHALLENGE_BUSY 等。失败不扣费、不耗粮。

## C / 存档

新建和恢复后均输出 modelVersion 2。仅 v1 允许将 catAffinity 占位或缺少 stroked 的六字段宠物数据补齐。完整 v1 保留当日状态，旧档没有互动日期，无法追溯旧客户端已写回的跨天残留。v2 要求完整七字段，其他版本拒绝恢复。旧版业务校验拒绝 v2。迁移不修改原档，A 在成功恢复后协调 C 按版本写回。外层版本、冲突控制和云端兼容性由 A/C 联调验证。

## 满好感奖励

- 任一合法途径达到 100 都自动解锁。好感跨日和学期保留，petInfo 从好感直接计算 title 和 special。两只各自拥有称号，不增加邮币或经验，无重复发放。A/D 在好感从不足 100 变到 100 时提示首次解锁。读档读取称号，不重播奖励。
- 猫咪挚友对应 head-bump（蹭蹭头），汪星挚友对应 high-five（击掌）。通过 petAction('special', id, context) 校验靠近及好感，成功后由 A/D 播放动作。可重复互动，无额外收益。动作仅在独立二维试玩页演示。
- 每天第一次成功加好感后持久化 stroked[id]。同日再次抚摸返回成功且无增量，D 按实际好感差展示。午夜后同日补觉不会再次开放奖励。
