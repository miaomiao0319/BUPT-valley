# A 世界接口与地图契约

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

```ts
type Vec3 = [number, number, number];
interface WorldSnapshot {
  sceneId: string;
  position: Vec3;
  rotationY: number;
}
interface InteractionContext {
  interactionId: string;
  sceneId: string;
  locationId: string;
  targetId: string;
  type: 'enter-scene' | 'course' | 'shop' | 'rest' | 'sleep' |
    'npc' | 'pet' | 'event' | 'notice-board';
}
interface SceneLoadRequest {
  sceneId: string;
  spawnId: string;
}
interface PlayerAppearance {
  baseModelId: string;
  outfitId: string;
}
interface WorldInterface {
  initialize(): Promise<void>;
  loadScene(request: SceneLoadRequest): Promise<Result<void>>;
  setSimulationEnabled(enabled: boolean): void;
  setInputEnabled(enabled: boolean): void;
  getSnapshot(): WorldSnapshot;
  restoreSnapshot(snapshot: WorldSnapshot): Promise<Result<void>>;
  getInteractionContext(): InteractionContext | null;
  setPlayerAppearance(appearance: PlayerAppearance): Promise<Result<void>>;
  dispose(): void;
}
```
签名为设计示例；新补充的 SceneLoadRequest/PlayerAppearance 字段须 M0 确认。A 私有 WorldState 包含 THREE.Vector3/Quaternion、速度、Mesh/Scene/Renderer、Rapier 对象；不进入 contracts 或存档。右手、Y up、XZ 地面、距离米、弧度；明确模型局部→世界变换，校园缩放 TBD。快照位置 finite、安全可达；非法位置用安全出生点，记录提示；加载失败回原场景。

## 地图/交互配置设计
| Schema | 必要概念 |
|---|---|
| Map | sceneId、模型资源ID/路径、变换、spawnId/位置/朝向、locationId |
| Collider | colliderId、shape（简化静态 box 或组合）、尺寸、位置、旋转、sensor flag；尺度与渲染一致 |
| Interaction | interactionId、类型、目标/地点、Sensor 范围、优先规则；场景传送需 targetSceneId/targetSpawnId/returnSpawnId |

```json
{"interactionId":"teaching_01_entrance","type":"enter-scene","targetSceneId":"teaching_01_interior","targetSpawnId":"main_entrance","returnSpawnId":"teaching_01_outdoor"}
```
示例仅为传送字段片段，正式完整 Schema 需包含地点、Sensor 等。所有引用需检查存在、ID 唯一；多个交互重叠时选择规则 TBD。E 键由 InputManager 路由，A 提供当前可信上下文，App 决定调用 B 或切换场景。A 不计算售价、课程奖励、好感度。P2 A 消费 RemotePlayerSnapshot 数据，插值不修改个人 WorldSnapshot。挂载及卸载、失败和恢复必须测试。
