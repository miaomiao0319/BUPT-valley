# 目标目录与代码所有权

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

当前包只交付文档、AGENTS、协作模板和文档检查工具；下列代码文件是目标结构，按阶段创建，不预造空实现。根目录 package.json、package-lock、tsconfig.base、vitest/playwright/eslint/prettier/commitlint 配置、.nvmrc 在 M0 建立；仅一个根 lockfile。

```text
apps/web/
  public/assets/{models/{buildings,characters,animals,props},textures,sprites,audio,fonts,maps}/
  src/main.tsx
  src/app/                     A: bootstrap, GameApplication, GameSession
    GameModeManager.ts, InputManager.ts, EventBus.ts, SaveCoordinator.ts
  src/world/                   A: index.ts
    runtime/{WorldRuntime,GameLoop,WorldState}.ts
    rendering/{RendererManager,LightingManager,PixelStyle}.ts
    scenes/{SceneManager,CampusScene,InteriorScene}.ts
    camera/CameraController.ts
    player/{PlayerController,PlayerModel,PlayerAnimation}.ts
    physics/{PhysicsWorld,CharacterController,ColliderFactory,SensorManager}.ts
    assets/{AssetLoader,AssetCache}.ts
    map/{MapLoader,EnvironmentBuilder}.ts
    interaction/InteractionManager.ts
    animals/CatController.ts
    multiplayer/RemotePlayer.ts (P2)
    debug/{WorldDebugPanel,ColliderDebugRenderer}.ts
  src/gameplay/                B: index.ts
    state/{gameStore,initialState,selectors}.ts
    commands/GameCommands.ts
    systems/{TimeSystem,ResourceSystem,CourseSystem,SemesterSystem,EventSystem,PetSystem,InventorySystem,AchievementSystem}.ts
    rules/{resourceRules,courseRules,rewardRules}.ts
    data/{courses,schedules,food,events,rewards}.json
    random/RandomGenerator.ts
  src/infrastructure/          C: index.ts
    persistence/{LocalSaveRepository,CloudSaveRepository,SaveMigration,SaveSyncService,SaveImportExport,localDatabase}.ts
    http/{ApiClient,ApiError}.ts
    auth/AuthClient.ts
    websocket/{RoomClient,WebSocketClient,ReconnectManager}.ts
    settings/SettingsRepository.ts
  src/ui/                      D: index.ts, App.tsx
    screens/{MainMenu,GameScreen,LoginScreen,SemesterResult}.tsx
    hud/{ResourceHUD,ClockHUD,InteractionHint}.tsx
    panels/{CourseSchedule,Inventory,FoodShop,SavePanel,SettingsPanel}.tsx
    components/ dialogs/ hooks/
  src/minigames/               D: index.ts
    core/{MiniGameManager,MiniGameRegistry}.ts
    game-2048/ runner/ snake/ word-whack/ gomoku/ (P2)
  src/styles/{tokens,global,pixel-theme}.css   D
  src/config/                  A 协调
apps/server/                   C
  drizzle.config.ts, drizzle/ (SQL及meta必须提交)
  src/{main,app}.ts
  src/config/env.ts
  src/plugins/{database,session,security,swagger,websocket}.ts
  src/db/client.ts, schema/{users,saves,sessions}.ts
  src/modules/auth/{auth.routes,auth.service,auth.repository,password.service,SQLiteSessionStore}.ts
  src/modules/saves/{save.routes,save.service,save.repository}.ts
  src/modules/rooms/{room.routes,RoomManager,RoomRuntime,room.handlers}.ts (P2)
  src/modules/gomoku/{GomokuService,gomoku.rules}.ts (P2)
  src/modules/ai/{providers,prompts,ai.service.ts} (P2)
  src/common/{errors,utils}/
packages/contracts/            A协调、全员共同评审
  src/{index.ts,common/,state/,world/,gameplay/,application/,minigames/,save/,events/,api/,websocket/}
assets-source/                 A，references/campus,buildings; blender/buildings,interiors; blockbench/characters,animals; textures; licenses
 tools/asset-generation/{generators,configs,export}/  A
 tools/asset-validation/       A，validate-models/maps/references
 tools/config/ tools/scripts/  A协调，检查脚本
 tests/{fixtures,integration,e2e,manual}/    全员，D协调E2E
 deploy/{compose.yaml,Dockerfile.web,Dockerfile.server,nginx/default.conf,scripts/backup-db.sh,scripts/restore-db.sh}  C
 docs/ .github/                按文档所有权维护
```

花括号表示多个目标文件，不是实际文件名。单元测试就近存放，跨模块测试位于根 tests。各模块 index.ts 公开入口，contracts 包名建议 @campus-tales/contracts；不创建公共可任意写入的 store 目录。原始资源/工具/最终运行资源分离。参见 [分工](../05-collaboration/TEAM_ROLES.md)。
