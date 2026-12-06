# 存档结构、版本与同步

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

```ts
interface SaveData {
  schemaVersion: number;
  contentVersion: string;
  game: GameStateSnapshot;
  world: WorldSnapshot;
}
interface SaveRecord {
  saveId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  data: SaveData;
}
interface SaveSummary {
  saveId: string;
  name: string;
  revision: number;
  schemaVersion: number;
  contentVersion: string;
  summary: { semesterNumber: number; day: number; minuteOfDay: number };
  updatedAt: string;
}
interface LocalSaveRecord extends SaveRecord {
  ownerScope: string;
  localRevision: number;
  syncStatus: 'local-only' | 'pending' | 'synced' | 'conflict';
  baseRevision: number | null;
}
```
本地 `revision` 如沿用 SaveRecord，则映射该仓储的 localRevision；云 revision 只由服务端生成，baseRevision 单独保存，不混用。实现时可通过明确的本地记录投影消除重复版本字段（M0 契约确认）。dirty 由同步状态/本地版本判断，不维护互相矛盾的两份值。时间为 ISO UTC；数据库 Unix ms；游戏 minuteOfDay 独立。

| 版本 | 作用 |
|---|---|
| Dexie/Drizzle 数据库版本 | 存储结构变化 |
| schemaVersion | JSON 结构迁移 |
| contentVersion | 地图、课程、道具等引用兼容性 |
| localRevision | 本地多标签 CAS |
| revision / baseRevision | 云端 CAS / 本地基于的云端版本 |

只存可序列化纯数据，不含 Session/密钥、Three/Rapier 对象、函数、Zustand 实例、临时 UI 或 P2 房间。SaveRecord 不信任上传 userId；账号由 Session 决定。导出 JSON 只包含必要存档元数据/快照，导入先验证大小、版本、引用、业务约束，冲突时生成新 ID 或明确确认；不静默覆盖。游客存档上传须主动选择，退出后隐藏原账号缓存；本地隔离不等于设备级保密。

## 保存/恢复
安全时点：新游戏、手动、课程结算、次日、学期结算、按需场景切换、定期（建议60s且有变化）。加载/半结算/每帧不保存，不承诺关页前写入。App 同步提取 A/B 一致快照；C 队列串行且 CAS；多标签页 IndexedDB 事务；本地成功才排队云上传。恢复先暂停、读/校验/迁移、B 验证、A 准备场景合法位置，再共同提交；失败保留旧会话/备份；历史奖励不重放。内容变更可能需安全出生点；未结算小游戏恢复安全探索，不续内部计时。

## 云同步
创建服务端 revision=1，更新条件 id+user_id+expectedRevision。设备 A/B 都基于5，A 更新到6，B 仍传5则409；保留本地，玩家选择使用云端（先备份本地）、保留本地、另存新ID、明确覆盖（重新获取当前 revision 再 CAS）。不做 CRDT/自动合并，不提供跳过版本校验接口。上传期间 localRevision 再变，成功仅更新对应上传基准，最新状态仍 pending；超时后先查询版本/内容确认实际写入。删除也按版本校验，云端删除与本地删除分别确认。

迁移备份、存档数量/大小初始值及表设计见 [DATABASE_DESIGN](../02-architecture/DATABASE_DESIGN.md) 和 [API_CONTRACT](API_CONTRACT.md)。精确结构 M0 冻结，后续破坏变更需 migration、ADR/契约更新、Fixtures、测试。
