import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { findOutfitStyle } from '../gameplay/p1/p1Features';
import {
  buildPlayerAvatarWalker,
  resolvePlayerAvatar,
  type CampusWalkerHandle,
} from '../world/PlayerAvatarCatalog';
import { AvatarPortrait } from './NewGameSetupModal';

function canUseWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

export function Avatar3DPreview({
  baseModelId,
  outfitId = 'default',
  outfitColor,
  outfitTrimColor,
  className = 'avatar-3d-preview',
  ariaLabel,
}: {
  baseModelId: string;
  outfitId?: string;
  outfitColor?: string;
  outfitTrimColor?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const walkerRef = useRef<CampusWalkerHandle | null>(null);
  const yawRef = useRef(0.28);
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const [webglReady, setWebglReady] = useState<boolean>(() => canUseWebGL());

  const spec = resolvePlayerAvatar(baseModelId);
  const resolvedOutfit = findOutfitStyle(outfitId);
  const mainColor = outfitColor ?? resolvedOutfit.color;
  const trimColor = outfitTrimColor ?? resolvedOutfit.trimColor;

  useEffect(() => {
    walkerRef.current?.setBaseModel(baseModelId);
    walkerRef.current?.setOutfitColors(mainColor, trimColor);
  }, [baseModelId, mainColor, trimColor]);

  useEffect(() => {
    if (!webglReady) return;
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      const id = window.requestAnimationFrame(() => setWebglReady(false));
      return () => window.cancelAnimationFrame(id);
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.className = 'avatar-3d-canvas';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xf3f8ff, 0xcab99f, 1.9));

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(2.8, 4.6, 3.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd9ecff, 1.0);
    rimLight.position.set(-2.8, 2.6, -3.0);
    scene.add(rimLight);

    const pedestalGeo = new THREE.CylinderGeometry(0.62, 0.7, 0.08, 32);
    const pedestalMat = new THREE.MeshStandardMaterial({ color: 0xdbe6d5, roughness: 0.88 });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.04;
    scene.add(pedestal);

    const walker = buildPlayerAvatarWalker(baseModelId);
    walker.setOutfitColors(mainColor, trimColor);
    walker.group.position.set(0, 0, 0);
    scene.add(walker.group);
    walkerRef.current = walker;

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 1.12, 2.55);
    camera.lookAt(0, 0.86, 0);

    const resize = () => {
      const w = Math.max(120, host.clientWidth || 180);
      const h = Math.max(140, host.clientHeight || 220);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();

    const observer =
      typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
    observer?.observe(host);

    let frame = 0;
    let last = performance.now();
    const animate = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (!dragRef.current.active) {
        yawRef.current += dt * 0.45;
      }
      walker.group.rotation.y = yawRef.current;
      walker.stride(now * 0.001, false);
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      walkerRef.current = null;
      pedestalGeo.dispose();
      pedestalMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
    // Initial model & outfit are synced by the separate effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webglReady]);

  if (!webglReady) {
    return (
      <AvatarPortrait
        spec={spec}
        outfitId={outfitId}
        outfitColor={mainColor}
        outfitTrimColor={trimColor}
        className={className}
      />
    );
  }

  return (
    <div
      ref={hostRef}
      className={className}
      role="img"
      aria-label={ariaLabel ?? `${spec.name} 3D模型预览`}
      title="按住左右拖拽可 360° 旋转查看"
      onPointerDown={(event) => {
        dragRef.current = { active: true, lastX: event.clientX };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!dragRef.current.active) return;
        const dx = event.clientX - dragRef.current.lastX;
        dragRef.current.lastX = event.clientX;
        yawRef.current += dx * 0.015;
      }}
      onPointerUp={(event) => {
        dragRef.current.active = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
      }}
    >
      <span className="avatar-3d-hint" aria-hidden="true">
        拖拽旋转 360°
      </span>
    </div>
  );
}
