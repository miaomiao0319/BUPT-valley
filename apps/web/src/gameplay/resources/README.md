# B-P0-04 Resource System

纯 TypeScript 资源规则模块。当前不依赖 GameState、Zustand、React、World、Application 或存档仓储；由后续 B Commands 在完成地点、时间和活动条件校验后调用。

## 资源状态

| 字段 | 初始值 | 范围 | 说明 |
| --- | ---: | ---: | --- |
| `energy` | 80 | 0–100 | 体力 |
| `hunger` | 70 | 0–100 | 饱腹值，越高越饱 |
| `coins` | 50 | 非负安全整数 | 邮币 |
| `campusExp` | 0 | 非负安全整数 | 校园经验 |

课程知识按课程单独保存，不属于本模块的全局资源状态。

## 初始行为资源变化

| 行为 ID | 体力 | 饱腹 | 邮币 | 校园经验 |
| --- | ---: | ---: | ---: | ---: |
| `courseAttendance` | -15 | -5 | 0 | 0 |
| `cafeteriaMeal` | 0 | +35 | -10 | 0 |
| `campusActivity` | -10 | -5 | 0 | 0 |
| `campusPartTime` | -18 | -8 | +20 | 0 |
| `dormRest` | +30 | -5 | 0 | 0 |
| `sleep` | 恢复至100 | 不变 | 不变 | 不变 |

数值来自 V1.1 初始参考表及用户已确认的睡觉规则。它们集中定义在 `RESOURCE_ACTION_DELTAS`，便于后续试玩调参。

## API

- `createInitialResources()`：返回独立、冻结的初始资源对象。
- `validateResourceState(input)`：校验资源边界和整数要求。
- `applyResourceDelta(current, delta)`：原子应用可信业务变化，返回前后状态、请求变化量、实际变化量和触顶/触底字段。
- `applyResourceAction(current, actionId)`：应用表内命名行为；体力为0时除 `sleep` 外拒绝所有命名活动。
- `restoreEnergyForSleep(current)`：睡觉时体力恢复至100，其他资源不变。宿舍位置、时间推进和晚归事件由调用方校验/协调。

所有函数均为纯函数，不修改输入对象。体力、邮币和校园经验支出不足时整笔拒绝，不产生部分变化；体力和饱腹增加时上限为100；饱腹消耗触底为0。

## 尚未在本任务决定的规则

- 饱腹对体力消耗的影响系数仍为 TBD。本模块不根据饱腹值额外扣体力，也不因饱腹为0额外禁止活动。
- 兼职/活动的时间、地点、次数、冷却由对应 B 业务命令校验，不在资源模块处理。
- `applyResourceDelta` 是受信任的 B 内部业务入口；外部 UI 不得直接调用它或修改资源状态。
- 体力为0时允许玩家基础移动回宿舍，但移动和场景状态属于 A/World；本模块只拒绝命名资源活动并允许睡觉恢复。
- 资源状态与 GameState/存档的正式类型尚待 A/B/C 联合契约冻结，本次不修改共享 contracts。

## 独立测试

```powershell
node --experimental-strip-types --test apps/web/src/gameplay/resources/resourceSystem.node-test.mjs
```
