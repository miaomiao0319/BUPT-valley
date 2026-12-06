# 资源工程与美术规范

> 工程基准 v1.0｜设计已确认，尚未实现；标注 TBD 的细节须验证或确认。

A 主导，D 确认视觉风格，B 确认交互/外观 ID。浓缩校园，低多边形+PNG像素贴图，固定斜视角；不追求真实比例。校园俯瞰与多视角照片→人工核对地图参数→JSON 地图/基础环境→Codex+Blender bpy 生成建筑→人工精修→GLB/PNG/JSON→glTF Transform/Validator→Three.js 加载验证。Blockbench/Blender 角色猫咪；Meshy/Tripo 可选，许可与质量审核。

- 右手坐标、Y up、XZ地面、米/弧度；统一原点、朝向、scale，模型与碰撞分离。角色胶囊、建筑简化静态 box/组合，Sensor 数据驱动。图例和坐标/比例/预算需原型确定。
- 原始素材 assets-source/{references,blender,blockbench,textures,licenses}；生成脚本 tools/asset-generation；最终运行资源 apps/web/public/assets/{models,textures,sprites,audio,fonts,maps}。稳定 ID、文件名英文小写可读，配置引用完整、大小写一致。所有实际使用资源必须可获得；生成脚本输出前备份人工精修，禁止覆盖。
- GLB/glTF2.0，PNG；像素纹理考虑 nearest filter、色彩空间、mipmap 与远景闪烁，具体视觉参数试验。重复资源复用实例；LoadingManager/cache、按场景加载及释放；glTF Transform/Validator 检查，实际浏览器显示/动画/碰撞。Meshopt/Draco/KTX2 后期按需，配套解码器。Stats.js/renderer.info/Rapier debug 记录真实帧率/Draw Calls/三角面/碰撞体。
- 小资源普通 Git；大 GLB、人工精修 .blend 按需 Git LFS（先确认额度/安装/CI 拉取），不全局忽略 *.glb 或 *.blend。可重建中间产物须有确定性脚本/参数/说明。精选参考照片脱敏、合法授权；不上传含个人肖像、车牌的原图。外部模型/字体/音效/AI 资源记录出处、作者、许可、修改、使用范围，来源不明不得用于正式发布。
- 原型先方块建筑，真实校园替换不阻塞 M1；验收资源引用、加载失败回退、穿模、场景转换、释放及实际设备性能。
