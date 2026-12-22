import * as THREE from 'three';
import { createBlockMesh, paint } from './BlockMesh';

export type PetId = 'cat' | 'dog';
export type PetPose = 'idle' | 'walk' | 'eat' | 'stroke' | 'head-bump' | 'high-five' | 'photo';

export type PetAnchors = {
  foot: readonly [number, number, number];
  head: readonly [number, number, number];
  frontPaw: readonly [number, number, number];
};

export interface PetVisual {
  readonly id: PetId;
  readonly group: THREE.Group;
  readonly anchors: PetAnchors;
  setPose(pose: PetPose, phase: number): void;
  setVisible(visible: boolean): void;
}

export type PetVisualFactory = (id: PetId) => PetVisual;

/**
 * Lightweight placeholder voxel visuals for campus cat and dog.
 * Swappable via PetVisualFactory once multi-angle 3D models are reviewed and approved.
 */
export function createPlaceholderPetVisual(id: PetId): PetVisual {
  const isCat = id === 'cat';
  const primary = paint(isCat ? 0xd98a4a : 0xcfa05a);
  const secondary = paint(isCat ? 0xf5ead6 : 0xf4e8ce);
  const accent = paint(isCat ? 0x9b5a2b : 0x6b472b);
  const eye = paint(0x282326);
  const nose = paint(isCat ? 0xd8888d : 0x352c2b);
  const collar = paint(isCat ? 0xc84e4b : 0x3b7496);

  const root = new THREE.Group();
  root.name = `pet-${id}`;
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const body = createBlockMesh();
  if (isCat) {
    body.box(0.24, 0.19, 0.42, 0, 0.21, 0, primary);
    body.box(0.18, 0.12, 0.28, 0, 0.17, 0.04, secondary);
    body.box(0.22, 0.04, 0.06, 0, 0.25, 0.18, collar);
  } else {
    body.box(0.32, 0.26, 0.56, 0, 0.31, 0, primary);
    body.box(0.24, 0.16, 0.34, 0, 0.26, 0.08, secondary);
    body.box(0.29, 0.05, 0.07, 0, 0.36, 0.22, collar);
  }
  bodyRoot.add(body.finish());

  const headMesh = createBlockMesh();
  if (isCat) {
    headMesh.box(0.22, 0.2, 0.21, 0, 0.05, 0.06, primary);
    headMesh.box(0.14, 0.09, 0.05, 0, 0.01, 0.16, secondary);
    headMesh.box(0.04, 0.03, 0.02, 0, 0.02, 0.19, nose);
    for (const side of [-1, 1]) {
      headMesh.box(0.06, 0.08, 0.05, side * 0.07, 0.17, 0.05, accent);
      headMesh.box(0.03, 0.04, 0.015, side * 0.055, 0.07, 0.168, eye);
    }
  } else {
    headMesh.box(0.28, 0.25, 0.26, 0, 0.07, 0.08, primary);
    headMesh.box(0.16, 0.12, 0.12, 0, 0.01, 0.22, secondary);
    headMesh.box(0.055, 0.045, 0.03, 0, 0.04, 0.285, nose);
    for (const side of [-1, 1]) {
      headMesh.box(0.08, 0.11, 0.06, side * 0.11, 0.19, 0.04, accent);
      headMesh.box(0.036, 0.045, 0.015, side * 0.07, 0.1, 0.213, eye);
    }
  }
  const head = headMesh.finish();
  head.position.set(0, isCat ? 0.29 : 0.42, isCat ? 0.21 : 0.28);
  bodyRoot.add(head);

  const tailMesh = createBlockMesh();
  if (isCat) {
    tailMesh.box(0.055, 0.24, 0.055, 0, 0.12, -0.02, accent);
  } else {
    tailMesh.box(0.075, 0.2, 0.075, 0, 0.1, -0.02, secondary);
  }
  const tail = tailMesh.finish();
  tail.position.set(0, isCat ? 0.25 : 0.37, isCat ? -0.2 : -0.27);
  tail.rotation.x = isCat ? -0.45 : -0.6;
  bodyRoot.add(tail);

  function createLeg(x: number, z: number) {
    const legMesh = createBlockMesh();
    const w = isCat ? 0.065 : 0.09;
    const h = isCat ? 0.15 : 0.22;
    legMesh.box(w, h, w, 0, -h / 2, 0, secondary);
    const pivot = legMesh.finish();
    pivot.position.set(x, h, z);
    bodyRoot.add(pivot);
    return pivot;
  }

  const legX = isCat ? 0.075 : 0.105;
  const legFrontZ = isCat ? 0.13 : 0.18;
  const legBackZ = isCat ? -0.13 : -0.18;
  const frontLeft = createLeg(-legX, legFrontZ);
  const frontRight = createLeg(legX, legFrontZ);
  const backLeft = createLeg(-legX, legBackZ);
  const backRight = createLeg(legX, legBackZ);

  root.traverse((object) => object.layers.enable(1));

  const anchors: PetAnchors = isCat
    ? {
        foot: [0, 0, 0],
        head: [0, 0.38, 0.24],
        frontPaw: [0, 0.14, 0.22],
      }
    : {
        foot: [0, 0, 0],
        head: [0, 0.54, 0.3],
        frontPaw: [0, 0.2, 0.28],
      };

  const baseHeadY = head.position.y;
  const baseBodyY = bodyRoot.position.y;

  return {
    id,
    group: root,
    anchors,
    setPose(pose: PetPose, phase: number) {
      bodyRoot.position.y = baseBodyY;
      head.position.y = baseHeadY;
      head.rotation.set(0, 0, 0);
      tail.rotation.set(isCat ? -0.45 : -0.6, 0, 0);
      frontLeft.rotation.set(0, 0, 0);
      frontRight.rotation.set(0, 0, 0);
      backLeft.rotation.set(0, 0, 0);
      backRight.rotation.set(0, 0, 0);

      switch (pose) {
        case 'walk': {
          const swing = Math.sin(phase) * 0.55;
          frontLeft.rotation.x = swing;
          backRight.rotation.x = swing;
          frontRight.rotation.x = -swing;
          backLeft.rotation.x = -swing;
          tail.rotation.z = Math.sin(phase * 1.4) * 0.25;
          break;
        }
        case 'eat': {
          head.rotation.x = 0.5 + Math.sin(phase * 3) * 0.18;
          head.position.y = baseHeadY - 0.06;
          tail.rotation.z = Math.sin(phase * 2.5) * 0.3;
          break;
        }
        case 'stroke': {
          bodyRoot.position.y = baseBodyY + Math.abs(Math.sin(phase * 2.4)) * 0.03;
          head.rotation.z = Math.sin(phase * 2.4) * 0.22;
          tail.rotation.z = Math.sin(phase * 4) * 0.4;
          break;
        }
        case 'head-bump': {
          head.rotation.x = -0.25 + Math.sin(phase * 3.5) * 0.32;
          bodyRoot.position.y = baseBodyY + Math.abs(Math.sin(phase * 3.5)) * 0.04;
          tail.rotation.z = Math.sin(phase * 4.5) * 0.45;
          break;
        }
        case 'high-five': {
          frontRight.rotation.x = -1.25 + Math.sin(phase * 4) * 0.22;
          bodyRoot.position.y = baseBodyY + 0.04;
          tail.rotation.z = Math.sin(phase * 5) * 0.5;
          break;
        }
        case 'photo': {
          head.rotation.z = isCat ? 0.12 : -0.12;
          tail.rotation.z = Math.sin(phase * 2) * 0.25;
          break;
        }
        case 'idle':
        default: {
          tail.rotation.z = Math.sin(phase) * 0.18;
          break;
        }
      }
    },
    setVisible(visible: boolean) {
      root.visible = visible;
    },
  };
}
