import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import {
  createCatalogPetVisual,
  getPetVariantSpec,
  PET_CATALOG,
  type PetVariantId,
} from './PetCatalog';
import {
  createPetFoodBowl,
  createPetReactionFX,
  PET_HEART_STYLES,
  type PetHeartStyleId,
  type PetReactionFX,
} from './PetProps';
import type { PetPose, PetVisual } from './PetVisual';
import { createCampusWalker, type WalkerInteraction } from './TeachingLot';
import './pet-preview.css';

const POSES: readonly { id: PetPose; label: string }[] = [
  { id: 'idle', label: '待机 Idle' },
  { id: 'walk', label: '行走 Walk' },
  { id: 'eat', label: '进食 Eat' },
  { id: 'stroke', label: '抚摸 Stroke' },
  { id: 'head-bump', label: '蹭蹭头' },
  { id: 'high-five', label: '击掌' },
  { id: 'photo', label: '合照 Pose' },
];

function PetPreviewStudio() {
  const [variantId, setVariantId] = useState<PetVariantId>('cat-ginger');
  const [pose, setPose] = useState<PetPose>('eat');
  const [heartStyle, setHeartStyle] = useState<PetHeartStyleId>('classic-big');
  const [showWalker, setShowWalker] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [playing, setPlaying] = useState(true);

  const stageRef = useRef<HTMLDivElement>(null);
  const mainSlotRef = useRef<HTMLDivElement>(null);
  const frontSlotRef = useRef<HTMLDivElement>(null);
  const sideSlotRef = useRef<HTMLDivElement>(null);
  const backSlotRef = useRef<HTMLDivElement>(null);
  const topSlotRef = useRef<HTMLDivElement>(null);

  const poseRef = useRef<PetPose>(pose);
  const showWalkerRef = useRef(showWalker);
  const autoRotateRef = useRef(autoRotate);
  const playingRef = useRef(playing);

  useEffect(() => {
    poseRef.current = pose;
  }, [pose]);
  useEffect(() => {
    showWalkerRef.current = showWalker;
  }, [showWalker]);
  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  const spec = useMemo(() => getPetVariantSpec(variantId), [variantId]);
  const heartSpec = useMemo(
    () => PET_HEART_STYLES.find((item) => item.id === heartStyle) ?? PET_HEART_STYLES[0]!,
    [heartStyle],
  );
  const cats = useMemo(() => PET_CATALOG.filter((item) => item.species === 'cat'), []);
  const dogs = useMemo(() => PET_CATALOG.filter((item) => item.species === 'dog'), []);

  const orbitRef = useRef({ yaw: 0.65, pitch: 0.34, distance: 1.75 });
  const petHolderRef = useRef<THREE.Group | null>(null);
  const activeVisualRef = useRef<PetVisual | null>(null);
  const fxHolderRef = useRef<THREE.Group | null>(null);
  const activeFxRef = useRef<PetReactionFX | null>(null);

  // Swap active 3D model cleanly whenever variantId changes.
  useEffect(() => {
    const holder = petHolderRef.current;
    if (!holder) return;
    while (holder.children.length > 0) {
      const child = holder.children[0]!;
      holder.remove(child);
    }
    const visual = createCatalogPetVisual(variantId);
    activeVisualRef.current = visual;
    holder.add(visual.group);
  }, [variantId]);

  // Swap active heart reaction FX whenever user picks a heart style.
  useEffect(() => {
    const holder = fxHolderRef.current;
    if (!holder) return;
    while (holder.children.length > 0) {
      holder.remove(holder.children[0]!);
    }
    const fx = createPetReactionFX(heartStyle);
    activeFxRef.current = fx;
    holder.add(fx.group);
  }, [heartStyle]);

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

    const petHolder = new THREE.Group();
    petHolderRef.current = petHolder;
    const initialVisual = createCatalogPetVisual(variantId);
    activeVisualRef.current = initialVisual;
    petHolder.add(initialVisual.group);
    scene.add(petHolder);

    const catBowl = createPetFoodBowl('cat');
    const dogBowl = createPetFoodBowl('dog');
    const fxHolder = new THREE.Group();
    fxHolderRef.current = fxHolder;
    const initialFx = createPetReactionFX(heartStyle);
    activeFxRef.current = initialFx;
    fxHolder.add(initialFx.group);
    scene.add(catBowl.group, dogBowl.group, fxHolder);

    const walker = createCampusWalker();
    walker.group.position.set(-0.82, 0, -0.18);
    walker.group.rotation.y = 0.48;
    scene.add(walker.group);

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
          0.08,
          1.35,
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
          0.95,
          4.2,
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
      showHuman: boolean,
    ) => {
      if (!slot) return;
      const stageRect = stage.getBoundingClientRect();
      const rect = slot.getBoundingClientRect();
      const left = Math.max(0, Math.floor(rect.left - stageRect.left));
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const bottom = Math.max(0, Math.floor(stageRect.bottom - rect.bottom));

      walker.group.visible = showHuman;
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
        orbitRef.current.yaw += dt * 0.5;
      }

      const currentPose = poseRef.current;
      const activeVisual = activeVisualRef.current;
      activeVisual?.setPose(currentPose, phase);
      if (currentPose === 'idle' || currentPose === 'walk') {
        walker.stride(phase * 0.85, currentPose === 'walk');
      } else {
        walker.setInteraction(currentPose as WalkerInteraction, phase);
      }
      const isCat = activeVisual?.id !== 'dog';
      const eating = currentPose === 'eat';
      catBowl.setPlaced(eating && isCat, 0, 0.34, 0);
      dogBowl.setPlaced(eating && !isCat, 0, 0.44, 0);
      const showFx =
        currentPose === 'eat' ||
        currentPose === 'stroke' ||
        currentPose === 'head-bump' ||
        currentPose === 'high-five' ||
        currentPose === 'photo';
      activeFxRef.current?.update(showFx, 0, isCat ? 0.56 : 0.76, 0, phase);

      const { yaw, pitch, distance } = orbitRef.current;
      const focusX = showWalkerRef.current ? -0.35 : 0;
      const focusY = showWalkerRef.current ? 0.56 : 0.32;
      const camDist = showWalkerRef.current ? Math.max(distance, 2.35) : distance;
      mainCamera.position.set(
        focusX + Math.sin(yaw) * Math.cos(pitch) * camDist,
        focusY + Math.sin(pitch) * camDist,
        Math.cos(yaw) * Math.cos(pitch) * camDist,
      );
      mainCamera.lookAt(focusX, focusY, 0);
      renderViewport(mainSlotRef.current, mainCamera, showWalkerRef.current);

      const petFocusY = 0.27;
      // Front view
      fixedCamera.position.set(0, petFocusY + 0.06, 1.18);
      fixedCamera.lookAt(0, petFocusY, 0.06);
      renderViewport(frontSlotRef.current, fixedCamera, false);

      // Side view
      fixedCamera.position.set(1.28, petFocusY + 0.06, 0);
      fixedCamera.lookAt(0, petFocusY, 0);
      renderViewport(sideSlotRef.current, fixedCamera, false);

      // Back view
      fixedCamera.position.set(0, petFocusY + 0.06, -1.18);
      fixedCamera.lookAt(0, petFocusY, -0.04);
      renderViewport(backSlotRef.current, fixedCamera, false);

      // 45° Top / Iso view
      fixedCamera.position.set(0.92, 0.98, 0.96);
      fixedCamera.lookAt(0, petFocusY * 0.78, 0);
      renderViewport(topSlotRef.current, fixedCamera, false);

      frame = requestAnimationFrame(animate);
    };

    frame = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frame);
      listeners.abort();
      observer.disconnect();
      petHolderRef.current = null;
      activeVisualRef.current = null;
      fxHolderRef.current = null;
      activeFxRef.current = null;
      renderer.dispose();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="pet-studio">
      <aside className="pet-studio-sidebar">
        <div>
          <h1>猫狗 3D 模型多视角预览</h1>
          <p className="pet-studio-subtitle">
            共 8 种校园像素风方案（4 猫 + 4 狗），支持 5
            视角同步观察与动作检验。选定后可直接接入校园场景。
          </p>
        </div>

        <section className="pet-studio-group">
          <h2>校园猫咪（4 种风格）</h2>
          <div className="pet-variant-list">
            {cats.map((item) => (
              <button
                key={item.variantId}
                type="button"
                className={`pet-variant-btn${variantId === item.variantId ? ' active' : ''}`}
                onClick={() => setVariantId(item.variantId)}
              >
                <strong>{item.name}</strong>
                <span>{item.subtitle}</span>
                <span className="pet-variant-tag">{item.styleTag}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="pet-studio-group">
          <h2>校园小狗（4 种风格）</h2>
          <div className="pet-variant-list">
            {dogs.map((item) => (
              <button
                key={item.variantId}
                type="button"
                className={`pet-variant-btn${variantId === item.variantId ? ' active' : ''}`}
                onClick={() => setVariantId(item.variantId)}
              >
                <strong>{item.name}</strong>
                <span>{item.subtitle}</span>
                <span className="pet-variant-tag">{item.styleTag}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="pet-spec-card">
          <div>
            <strong>{spec.name}</strong>
            <code>{spec.variantId}</code>
          </div>
          <p style={{ margin: '6px 0 0' }}>{spec.description}</p>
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
        </section>

        <section className="pet-studio-group pet-controls">
          <h2>投喂/互动大爱心（4 个版本供挑选）</h2>
          <div className="pet-pose-grid">
            {PET_HEART_STYLES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pet-chip${heartStyle === item.id ? ' active' : ''}`}
                onClick={() => {
                  setHeartStyle(item.id);
                  if (pose === 'idle' || pose === 'walk') setPose('eat');
                }}
              >
                {item.name}
              </button>
            ))}
          </div>
          <p className="pet-studio-subtitle" style={{ marginTop: 6 }}>
            <strong>{heartSpec.name}</strong>：{heartSpec.description}
          </p>
          <div className="pet-toggle-row">
            <label>
              <input
                type="checkbox"
                checked={showWalker}
                onChange={(e) => setShowWalker(e.target.checked)}
              />
              主视角显示玩家角色（对比身高比例）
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
            主视角 · {spec.name}（{spec.variantId}）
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
    <PetPreviewStudio />
  </StrictMode>,
);
