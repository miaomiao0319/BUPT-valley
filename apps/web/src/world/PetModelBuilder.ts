import * as THREE from 'three';
import { createBlockMesh } from './BlockMesh';

export type VoxelPalette = {
  primary: THREE.MeshStandardMaterial;
  primaryDark: THREE.MeshStandardMaterial;
  primaryLight: THREE.MeshStandardMaterial;
  secondary: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  mark: THREE.MeshStandardMaterial;
  innerEar: THREE.MeshStandardMaterial;
  eye: THREE.MeshStandardMaterial;
  eyeIris: THREE.MeshStandardMaterial;
  eyeHighlight: THREE.MeshStandardMaterial;
  nose: THREE.MeshStandardMaterial;
  mouth: THREE.MeshStandardMaterial;
  tongue: THREE.MeshStandardMaterial;
  whisker: THREE.MeshStandardMaterial;
  collar: THREE.MeshStandardMaterial;
  collarAccent: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
};

function shiftColor(hex: number, factor: number): number {
  const c = new THREE.Color(hex);
  if (factor >= 0) {
    c.lerp(new THREE.Color(0xffffff), factor);
  } else {
    c.lerp(new THREE.Color(0x000000), -factor);
  }
  return c.getHex();
}

export function mattePaint(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0.02 });
}

export function glossyPaint(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.18, metalness: 0.06 });
}

export function metalPaint(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.72 });
}

export function createVoxelPalette(colors: {
  primary: number;
  secondary: number;
  accent: number;
  mark?: number;
  innerEar: number;
  eye: number;
  eyeHighlight?: number;
  nose: number;
  collar: number;
  bell?: number;
  collarAccent?: number;
  whisker?: number;
}): VoxelPalette {
  return {
    primary: mattePaint(colors.primary),
    primaryDark: mattePaint(shiftColor(colors.primary, -0.1)),
    primaryLight: mattePaint(shiftColor(colors.primary, 0.12)),
    secondary: mattePaint(colors.secondary),
    accent: mattePaint(colors.accent),
    mark: mattePaint(colors.mark ?? colors.accent),
    innerEar: mattePaint(colors.innerEar),
    eye: glossyPaint(0x1b191d),
    eyeIris: glossyPaint(colors.eye),
    eyeHighlight: glossyPaint(colors.eyeHighlight ?? 0xffffff),
    nose: glossyPaint(colors.nose),
    mouth: mattePaint(0x3a2c2b),
    tongue: mattePaint(0xea8592),
    whisker: mattePaint(colors.whisker ?? 0x5c514b),
    collar: mattePaint(colors.collar),
    collarAccent: mattePaint(colors.collarAccent ?? shiftColor(colors.collar, -0.18)),
    metal: metalPaint(colors.bell ?? 0xf2c95c),
  };
}

/**
 * Fine-voxel builder aligned to a uniform voxel unit `u` (default 0.02m),
 * merging all boxes per material into crisp low-draw-call meshes matching
 * `createCampusWalker`'s exact visual language.
 */
export function createVoxelPart(u = 0.02) {
  const mesh = createBlockMesh();

  /** Add a box in voxel-unit coordinates centered at (cx, cy, cz) with size (w, h, d). */
  const v = (
    w: number,
    h: number,
    d: number,
    cx: number,
    cy: number,
    cz: number,
    mat: THREE.MeshStandardMaterial,
  ) => {
    mesh.box(w * u, h * u, d * u, cx * u, cy * u, cz * u, mat);
  };

  /**
   * Add a 1-voxel-beveled block (core + slightly inset top/bottom & front/back caps)
   * for a clean MagicaVoxel chamfered silhouette without spheres or cones.
   */
  const bevel = (
    w: number,
    h: number,
    d: number,
    cx: number,
    cy: number,
    cz: number,
    mat: THREE.MeshStandardMaterial,
    inset = 1,
  ) => {
    const bw = Math.max(1, w - inset * 2);
    const bh = Math.max(1, h - inset * 2);
    const bd = Math.max(1, d - inset * 2);
    v(w, bh, bd, cx, cy, cz, mat);
    v(bw, h, bd, cx, cy, cz, mat);
    v(bw, bh, d, cx, cy, cz, mat);
  };

  return {
    u,
    v,
    bevel,
    finish(castShadow = true) {
      return mesh.finish(castShadow);
    },
  };
}
