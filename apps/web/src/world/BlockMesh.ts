import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Paint = THREE.MeshStandardMaterial;

// All dimensions are in scene units. UVs are expressed in the same units so a
// given brick or paving tile keeps its size even when it crosses mesh boundaries.
export function createBlockMesh() {
  const batches = new Map<Paint, THREE.BufferGeometry[]>();
  const box = (
    width: number,
    height: number,
    depth: number,
    x: number,
    y: number,
    z: number,
    paint: Paint,
  ) => {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i) + x;
      const py = position.getY(i) + y;
      const pz = position.getZ(i) + z;
      uv.setXY(i, normal.getX(i) ? pz : px, normal.getY(i) ? pz : py);
    }
    geometry.translate(x, y, z);
    add(paint, geometry);
  };
  function add(paint: Paint, geometry: THREE.BufferGeometry) {
    let batch = batches.get(paint);
    if (!batch) {
      batch = [];
      batches.set(paint, batch);
    }
    batch.push(geometry);
  }
  return {
    box,
    finish(castShadow = true) {
      const group = new THREE.Group();
      for (const [paint, batch] of batches) {
        const mesh = new THREE.Mesh(mergeGeometries(batch), paint);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = true;
        group.add(mesh);
        batch.forEach((part) => part.dispose());
      }
      batches.clear();
      return group;
    },
  };
}

export function paint(color: number) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
}

export type PixelPattern = 'brick' | 'tile' | 'grass' | 'road' | 'glass' | 'metal';

export function pixelPaint(
  pattern: PixelPattern,
  base: string,
  shades: readonly string[],
  repeatX: number,
  repeatY = repeatX,
) {
  const canvas = document.createElement('canvas');
  const size = 128;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  let seed = 25;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const shade = () => shades[Math.floor(random() * shades.length)]!;
  if (pattern === 'brick' || pattern === 'tile') {
    const height = pattern === 'brick' ? 8 : 32;
    const width = pattern === 'brick' ? 16 : 32;
    for (let y = 0; y < size; y += height) {
      for (let x = 0; x < size; x += width) {
        const offset = (y / height) % 2 && pattern === 'brick' ? width / 2 : 0;
        ctx.fillStyle = shade();
        ctx.fillRect(x - offset + 1, y + 1, width - 1, height - 1);
        if (x === 0 && offset) ctx.fillRect(size - offset + 1, y + 1, offset - 1, height - 1);
      }
    }
  } else if (pattern === 'glass' || pattern === 'metal') {
    for (let x = 0; x < size; x += pattern === 'metal' ? 8 : 32) {
      ctx.fillStyle = shade();
      ctx.fillRect(x, 0, pattern === 'metal' ? 5 : 32, size);
    }
    if (pattern === 'glass') {
      for (let y = 0; y < 62; y += 5) {
        ctx.fillStyle = 'rgba(181,222,237,0.17)';
        ctx.fillRect(0, y, size - y * 2, 5);
      }
      ctx.fillStyle = 'rgba(13,30,50,0.24)';
      ctx.fillRect(0, 82, size, 46);
    }
  } else {
    const block = pattern === 'grass' ? 4 : 2;
    for (let i = 0; i < (pattern === 'grass' ? 190 : 1600); i++) {
      ctx.fillStyle = shade();
      const x = Math.floor(random() * (size / block)) * block;
      const y = Math.floor(random() * (size / block)) * block;
      ctx.fillRect(x, y, block * (random() < 0.15 ? 2 : 1), block);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.repeat.set(repeatX, repeatY);
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 });
}
