# 公共契约索引

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

本目录为已确认设计的文本基准，尚不是编译通过的 Schema 实现。M0 由 A 组织 B/C/D 创建 `packages/contracts/src/`，从 TypeBox Schema 推导需要校验的数据类型，纯行为接口用 TS interface；不重复手写两套类型。所有字段示例和未定细节在 M0 联合冻结，不允许独立实现不兼容版本。

- [GAME_STATE](GAME_STATE.md)
- [WORLD_INTERFACE](WORLD_INTERFACE.md)
- [GAMEPLAY_INTERFACE](GAMEPLAY_INTERFACE.md)
- [PERSISTENCE_INTERFACE](PERSISTENCE_INTERFACE.md)
- [UI_INTERFACE](UI_INTERFACE.md)
- [MINIGAME_INTERFACE](MINIGAME_INTERFACE.md)
- [APPLICATION_INTERFACE](APPLICATION_INTERFACE.md)
- [SAVE_SCHEMA](SAVE_SCHEMA.md)
- [API_CONTRACT](API_CONTRACT.md)
- [EVENT_CONTRACT](EVENT_CONTRACT.md)
- [WEBSOCKET_PROTOCOL](WEBSOCKET_PROTOCOL.md)
- [ERROR_CODES](ERROR_CODES.md)

目标契约目录：common/{result,errors,identifiers,coordinates}.ts；state/{game-state,player,clock,resources,course,semester,event,inventory,pet}.schema.ts；world/{world-interface.ts,world-snapshot.schema.ts,map.schema.ts,collider.schema.ts,interaction.schema.ts}；gameplay/{gameplay-interface,game-commands,command-results}.ts；application/{game-mode,application-interface}.ts；minigames/{minigame-config.schema,minigame-result.schema,minigame-interface}.ts；save/{save-data.schema,save-record.schema,save-repository}.ts；events/{game-events,event-bus}.ts；api/{auth,saves,rooms,common}.schema.ts；websocket/{room,message}.schema.ts。P0 优先，按需添加。

依赖只允许 TS/TypeBox 及跨平台纯类型/常量；禁止 DOM、Node 专用 API、React、Zustand、Three.js、Rapier、Fastify、Drizzle。Result 语义见 ERROR_CODES；任何边界输入需校验，Schema 合法不等于业务合法。各成员不得复制共享定义到模块内部。
