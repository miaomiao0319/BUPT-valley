import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { OUTFIT_STYLES } from '../gameplay/p1/p1Features';
import { createCatalogPetVisual } from './PetCatalog';
import {
  buildPlayerAvatarWalker,
  DEFAULT_PLAYER_AVATAR_ID,
  PLAYER_AVATARS,
  resolvePlayerAvatar,
  type CampusWalkerHandle,
  type PlayerAvatarId,
  type WalkerInteraction,
} from './PlayerAvatarCatalog';
import './pet-preview.css';

type PreviewPose = 'idle' | 'walk' | Exclude<WalkerInteraction, 'none'>;

const POSES: readonly { id: PreviewPose; label: string }[] = [
  { id: 'idle', label: '待机 Idle' },
  { id: 'walk', label: '行走 Walk' },
  { id: 'eat', label: '投喂 Eat' },
  { id: 'stroke', label: '抚摸 Stroke' },
  { id: 'head-bump', label: '蹭蹭头' },
  { id: 'high-five', label: '击掌' },
  { id: 'photo', label: '合照 Pose' },
];

const OUTFIT_LABELS: readonly { id: string; label: string }[] = [
  { id: 'default', label: '校园常服' },
  { id: 'hoodie', label: '邮苑卫衣' },
  { id: 'scholar', label: '学霸礼服' },
  { id: 'friend', label: '毛爪外套' },
  { id: 'volunteer', label: '志愿者马甲' },
];

function AvatarPreviewStudio() {
  const [avatarId, setAvatarId] = useState<PlayerAvatarId>(DEFAULT_PLAYER_AVATAR_ID);
  const [pose, setPose] = useState<PreviewPose>('walk');
  const [outfitId, setOutfitId] = useState<string>('default');
  const [showPetRef, setShowPetRef] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [playing, setPlaying] = useState(true);

  const stageRef = useRef<HTMLDivElement>(null);
  const mainSlotRef = useRef<HTMLDivElement>(null);
  const frontSlotRef = useRef<HTMLDivElement>(null);
  const sideSlotRef = useRef<HTMLDivElement>(null);
  const backSlotRef = useRef<HTMLDivElement>(null);
  const topSlotRef = useRef<HTMLDivElement>(null);

  const poseRef = useRef<PreviewPose>(pose);
  const showPetRefState = useRef(showPetRef);
  const autoRotateRef = useRef(autoRotate);
  const playingRef = useRef(playing);

  useEffect(() => {
    poseRef.current = pose;
  }, [pose]);
  useEffect(() => {
    showPetRefState.current = showPetRef;
  }, [showPetRef]);
  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  const spec = useMemo(() => resolvePlayerAvatar(avatarId), [avatarId]);
  const females = useMemo(() => PLAYER_AVATARS.filter((item) => item.gender === 'female'), []);
  const males = useMemo(() => PLAYER_AVATARS.filter((item) => item.gender === 'male'), []);

  const orbitRef = useRef({ yaw: 0.48, pitch: 0.24, distance: 2.75 });
  const walkerRef = useRef<CampusWalkerHandle | null>(null);

  // Swap active 3D avatar model cleanly whenever avatarId changes.
  useEffect(() => {
    walkerRef.current?.setBaseModel(avatarId);
  }, [avatarId]);

  // Apply chosen outfit colors live to the active 3D avatar.
  useEffect(() => {
    const style = OUTFIT_STYLES[outfitId] ?? OUTFIT_STYLES.default!;
    walkerRef.current?.setOutfitColors(style.color, style.trimColor);
  }, [outfitId]);

  useEffect(() => {
    const stage = stageRef.current;
    const mainSlot = mainSlotRef.current;
    if (!stage || !mainSlot) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.className = 'pet-canvas-layer';
    stage.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc8dfe4);

    scene.add(new THREE.HemisphereLight(0xebf4ff, 0xc9b49a, 1.85));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.3);
    sun.position.set(3.2, 5.5, 4.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {
      left: -3,
      right: 3,
      top: 3,
      bottom: -3,
      near: 0.2,
      far: 16,
    });
    scene.add(sun);

    const rim = new THREE.DirectionalLight(0xdbeeff, 1.05);
    rim.position.set(-3.4, 2.8, -3.6);
    scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.6, 0.08, 40),
      new THREE.MeshStandardMaterial({ color: 0xd9e1c7, roughness: 0.92 }),
    );
    floor.position.y = -0.04;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(4, 16, 0x7b9485, 0xa8baa9);
    grid.position.y = 0.003;
    scene.add(grid);

    const walker = buildPlayerAvatarWalker(avatarId);
    const initOutfit = OUTFIT_STYLES[outfitId] ?? OUTFIT_STYLES.default!;
    walker.setOutfitColors(initOutfit.color, initOutfit.trimColor);
    walkerRef.current = walker;
    scene.add(walker.group);

    // Optional campus cat reference beside the avatar for scale comparison
    const catRef = createCatalogPetVisual('cat-ginger');
    catRef.group.position.set(0.62, 0, 0.2);
    catRef.group.rotation.y = -0.45;
    scene.add(catRef.group);

    const mainCamera = new THREE.PerspectiveCamera(36, 1, 0.05, 50);
    const fixedCamera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);

    const resize = () => {
      const width = Math.max(1, stage.clientWidth);
      const height = Math.max(1, stage.clientHeight);
      renderer.setSize(width, height, false);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();

    const listeners = new AbortController();
    let draggingPointer: number | undefined;
    mainSlot.addEventListener(
      'pointerdown',
      (event) => {
        draggingPointer = event.pointerId;
        mainSlot.setPointerCapture(event.pointerId);
      },
      { signal: listeners.signal },
    );
    mainSlot.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerId !== draggingPointer) return;
        orbitRef.current.yaw -= event.movementX * 0.01;
        orbitRef.current.pitch = THREE.MathUtils.clamp(
          orbitRef.current.pitch + event.movementY * 0.008,
          0.04,
          1.28,
        );
      },
      { signal: listeners.signal },
    );
    mainSlot.addEventListener(
      'lostpointercapture',
      () => {
        draggingPointer = undefined;
      },
      { signal: listeners.signal },
    );
    mainSlot.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        orbitRef.current.distance = THREE.MathUtils.clamp(
          orbitRef.current.distance * Math.exp(event.deltaY * 0.0012),
          1.45,
          5.2,
        );
      },
      { signal: listeners.signal, passive: false },
    );

    let frame = 0;
    let prev = 0;
    let phase = 0;

    const renderViewport = (
      slot: HTMLElement | null,
      cam: THREE.PerspectiveCamera,
      showPet: boolean,
    ) => {
      if (!slot) return;
      const stageRect = stage.getBoundingClientRect();
      const rect = slot.getBoundingClientRect();
      const left = Math.max(0, Math.floor(rect.left - stageRect.left));
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const bottom = Math.max(0, Math.floor(stageRect.bottom - rect.bottom));

      catRef.group.visible = showPet;
      cam.aspect = width / height;
      cam.updateProjectionMatrix();
      renderer.setViewport(left, bottom, width, height);
      renderer.setScissor(left, bottom, width, height);
      renderer.setScissorTest(true);
      renderer.render(scene, cam);
    };

    const animate = (now: number) => {
      const dt = prev ? Math.min((now - prev) / 1000, 0.05) : 0;
      prev = now;
      if (playingRef.current) phase += dt * 4.5;
      if (autoRotateRef.current && draggingPointer === undefined) {
        orbitRef.current.yaw += dt * 0.45;
      }

      const currentPose = poseRef.current;
      if (currentPose === 'idle' || currentPose === 'walk') {
        walker.stride(phase * 0.85, currentPose === 'walk');
        catRef.setPose(currentPose, phase);
      } else {
        walker.setInteraction(currentPose, phase);
        catRef.setPose(currentPose, phase);
      }

      const { yaw, pitch, distance } = orbitRef.current;
      const focusX = showPetRefState.current ? 0.14 : 0;
      const focusY = 0.88;
      mainCamera.position.set(
        focusX + Math.sin(yaw) * Math.cos(pitch) * distance,
        focusY + Math.sin(pitch) * distance,
        Math.cos(yaw) * Math.cos(pitch) * distance,
      );
      mainCamera.lookAt(focusX, focusY, 0);
      renderViewport(mainSlotRef.current, mainCamera, showPetRefState.current);

      const avatarFocusY = 0.86;
      // Front view
      fixedCamera.position.set(0, avatarFocusY + 0.08, 2.35);
      fixedCamera.lookAt(0, avatarFocusY, 0);
      renderViewport(frontSlotRef.current, fixedCamera, false);

      // Side view
      fixedCamera.position.set(2.35, avatarFocusY + 0.08, 0);
      fixedCamera.lookAt(0, avatarFocusY, 0);
      renderViewport(sideSlotRef.current, fixedCamera, false);

      // Back view
      fixedCamera.position.set(0, avatarFocusY + 0.08, -2.35);
      fixedCamera.lookAt(0, avatarFocusY, 0);
      renderViewport(backSlotRef.current, fixedCamera, false);

      // 45° Top / Iso view
      fixedCamera.position.set(1.65, 1.95, 1.72);
      fixedCamera.lookAt(0, avatarFocusY * 0.82, 0);
      renderViewport(topSlotRef.current, fixedCamera, false);

      frame = requestAnimationFrame(animate);
    };

    frame = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frame);
      listeners.abort();
      observer.disconnect();
      walkerRef.current = null;
      renderer.dispose();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="pet-studio">
      <aside className="pet-studio-sidebar">
        <div>
          <h1>人物角色 3D 模型多视角预览</h1>
          <p className="pet-studio-subtitle">
            共 6 套北邮校园角色方案（3 女生 + 3 男生），支持 5 视角同步检视、姿态动画与 5
            套校园服装实时试穿。
          </p>
        </div>

        <section className="pet-studio-group">
          <h2>女生角色（3 种风格）</h2>
          <div className="pet-variant-list">
            {females.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pet-variant-btn${avatarId === item.id ? ' active' : ''}`}
                onClick={() => setAvatarId(item.id)}
              >
                <strong>{item.name}</strong>
                <span>{item.styleTitle}</span>
                <span className="pet-variant-tag">{item.tags.join(' · ')}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="pet-studio-group">
          <h2>男生角色（3 种风格）</h2>
          <div className="pet-variant-list">
            {males.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pet-variant-btn${avatarId === item.id ? ' active' : ''}`}
                onClick={() => setAvatarId(item.id)}
              >
                <strong>{item.name}</strong>
                <span>{item.styleTitle}</span>
                <span className="pet-variant-tag">{item.tags.join(' · ')}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="pet-spec-card">
          <div>
            <strong>{spec.name}</strong>
            <code>{spec.id}</code>
          </div>
          <p style={{ margin: '6px 0 0' }}>{spec.description}</p>
        </section>

        <section className="pet-studio-group pet-controls">
          <h2>5 套校园服装实时试穿</h2>
          <div className="pet-pose-grid">
            {OUTFIT_LABELS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pet-chip${outfitId === item.id ? ' active' : ''}`}
                onClick={() => setOutfitId(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        <section className="pet-studio-group pet-controls">
          <h2>动作与展示控制</h2>
          <div className="pet-pose-grid">
            {POSES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pet-chip${pose === item.id ? ' active' : ''}`}
                onClick={() => setPose(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="pet-toggle-row">
            <label>
              <input
                type="checkbox"
                checked={showPetRef}
                onChange={(e) => setShowPetRef(e.target.checked)}
              />
              主视角显示校园猫咪（对比身高比例）
            </label>
            <label>
              <input
                type="checkbox"
                checked={autoRotate}
                onChange={(e) => setAutoRotate(e.target.checked)}
              />
              主视角自动缓慢旋转
            </label>
            <label>
              <input
                type="checkbox"
                checked={playing}
                onChange={(e) => setPlaying(e.target.checked)}
              />
              播放姿态动画
            </label>
          </div>
        </section>
      </aside>

      <main ref={stageRef} className="pet-studio-stage">
        <div ref={mainSlotRef} className="pet-viewport-main">
          <span className="pet-view-label">
            主视角 · {spec.name}（{spec.id}）
          </span>
          <span className="pet-view-hint">左键拖拽 360° 旋转 · 滚轮缩放</span>
        </div>
        <div className="pet-viewport-quad">
          <div ref={frontSlotRef} className="pet-viewport-cell">
            <span className="pet-view-label">正视图 Front</span>
          </div>
          <div ref={sideSlotRef} className="pet-viewport-cell">
            <span className="pet-view-label">侧视图 Side</span>
          </div>
          <div ref={backSlotRef} className="pet-viewport-cell">
            <span className="pet-view-label">背视图 Back</span>
          </div>
          <div ref={topSlotRef} className="pet-viewport-cell">
            <span className="pet-view-label">45° 俯视图 Iso</span>
          </div>
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AvatarPreviewStudio />
  </StrictMode>,
);
