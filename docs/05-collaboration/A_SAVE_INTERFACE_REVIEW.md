# A 对 C-INIT-04 存档提案的反馈（待联合评审）

状态：A 的接口建议；尚非已冻结契约或可运行实现。C 的提案由用户于 2026-12-11 转交；未取得 B/C/D 对本稿的确认。现有基准见 ../03-contracts/PERSISTENCE_INTERFACE.md、SAVE_SCHEMA.md、APPLICATION_INTERFACE.md。C 现有分支及 main 尚无实际仓储实现；A 当前 GameApplication 只有世界原型与暂停功能。

## A 的反馈与职责

同意 P0 按 App → C 仓储调用：D 只调用注入的 App 端口并订阅只读状态，不访问 Dexie/API；A 采集同一业务边界的 B/World 纯数据快照并协调持久化，B 独占业务写入，C 在事务内执行版本检查、数据校验及迁移。挑战进行及结算未完成期间禁用手动保存；不保存小游戏运行态。此为 A 的建议，不替代 B/C/D 正式评审。

## 给 D 的 App 端口候选签名

以下仅为评审示意；统一 Result、错误码和 SaveSummary 等数据由最终共享 Schema 定义，不能视为已冻结 API。App 不向 UI 泄漏仓储实例或可写状态。

```ts
type LocalRevision = number;
type SaveStatus = 'idle' | 'saving' | 'saved' | 'save-failed' | 'loading' | 'load-failed' | 'conflict';
interface SaveViewState {
  readonly status: SaveStatus;
  readonly activeSaveId: string | null;
  readonly localRevision: LocalRevision | null;
  readonly dirty: boolean;
  readonly errorCode: string | null; // 待映射至共同确认的 ErrorCode
}
interface AppSavePort {
  getSaveState(): Readonly<SaveViewState>;
  subscribeSaveState(listener: () => void): () => void;
  listSaves(): Promise<Result<readonly SaveSummary[]>>;
  saveCurrent(): Promise<Result<void>>;
  retrySave(): Promise<Result<void>>;
  loadSave(saveId: string): Promise<Result<void>>;
  deleteSave(saveId: string, expectedRevision: LocalRevision): Promise<Result<void>>;
}
```

首次创建存档的 ID/名称及另存操作如何进入 App，待 D/C 确认；示意中的 saveCurrent 使用当前活动存档，不能暗示已解决首次创建。`SaveSummary` 候选字段为 ID、名称、学期、天数、游戏时间、更新时间及本地版本；由 D 确认显示需求。订阅需要稳定不可变快照、取消订阅，React 的 useSyncExternalStore/getServerSnapshot 或 Zustand 适配与 getInitialState 签名另行实测。只显示已写入本地的事实，不把本地成功称为云同步。

## 保存、冲突和恢复语义

1. 创建时 expectedRevision=null；更新/删除提供上次读取的 localRevision。C 在一个 IndexedDB 事务内比较并写入；创建 ID 已存在、版本不一致均保留原档并返回可区分的错误。现有文档同时出现 revision 和 localRevision，唯一权威字段与投影须 C/A 确认，不能混同云 revision/baseRevision。
2. 挑战期间禁用保存；建议挑战启动前确保最近检查点已成功写入，否则应显式提示并由 A/B/C/D 决定是否允许开始。没有成功检查点时不能承诺刷新可恢复。结算成功后只调用一次 B 的结算，再捕获一致快照并保存。
3. 写入确认后更新对应 revision 和 saved 状态；若写入期间游戏又有新修改，只能标记已写入的快照已保存，当前新修改仍 dirty。失败保留奖励和快照，retrySave 只重试保存，不再次结算；版本冲突先明确解决，不能静默覆盖或自动重试。超时/结果不确定时先读取核对，不能假设未写入。
4. 恢复前锁定重复操作、暂停现有会话；C 读取/校验/迁移并保护原始数据，B 验证业务快照，A 在独立准备阶段加载场景、检查位置。准备全部成功后以原子会话切换或可回滚方案提交；仅提交完成后通知恢复成功。失败释放临时资源，保留原会话和原档。恢复未结算挑战不续玩运行态，旧 challengeId 失效由 B 的状态设计与验证保证，不能由 UI 推断。
5. 异步操作要处理重复点击、会话切换及迟到响应；操作中途关闭页面只能恢复到最近一次确认成功的检查点。截图或游戏内部棋盘不存入 SaveData。

## 待 B/C/D 确认

- B：奖励与防重复标记、被中断挑战的旧 ID 失效和迟到结果验证、重试/签到/体力规则；2048 与跑酷正常结束、超时、取消/异常到 MiniGameResult 的映射与分数范围，需 B/D 一起确认。
- C：本地 localRevision 的命名及事务 CAS、冲突错误码、迁移备份/未知版本、写入结果不确定时的查询核对；更新时允许如何安全重试。
- D：摘要字段、首次创建与命名、冲突时 P0 是否支持另存或仅重新读取/取消；保存中/已保存/失败、读取中/失败和冲突的展示及订阅需求。
- A/B/C/D：挑战前没有成功检查点时如何处理；结算后保存失败和继续游戏的模式，恢复提交原子性与失败回滚；签名和 Schema 共同确认后才能正式实现。

## 联调验收

- 结算成功并显示已保存后刷新，位置、课程记录和奖励一致；保存期间新变更仍为待保存。
- 两标签基于同版本写入只成功一次；冲突保留数据；创建重复 ID 和过期版本删除不覆盖/误删。
- 已有检查点时挑战中刷新回上个检查点；无检查点的启动和提示按已确认策略；旧结果迟到不能发奖。
- 保存失败重试只写入，不重新结算；写入响应不确定时先核对；冲突不盲目重试。
- 损坏、未来版本或场景准备失败保留当前会话及原档；加载竞争/取消后迟到结果不能覆盖新会话。

以上为可评审提案；未引入公共接口代码，未宣称真实持久化和联调通过。
