import * as THREE from 'three';
import { createVoxelPart, glossyPaint, mattePaint } from './PetModelBuilder';
import type { PetId } from './PetVisual';

export type PetFoodBowl = {
  readonly group: THREE.Group;
  setPlaced(visible: boolean, x?: number, z?: number, yaw?: number): void;
};

/**
 * Voxel ceramic food bowl with kibble mound, matching the campus voxel scale.
 * Shown right in front of the pet during the `eat` reaction.
 */
export function createPetFoodBowl(species: PetId): PetFoodBowl {
  const isCat = species === 'cat';
  const u = 0.018;
  const part = createVoxelPart(u);

  const rim = mattePaint(isCat ? 0xe58a8c : 0x5c94bd);
  const body = mattePaint(isCat ? 0xd46f73 : 0x4579a1);
  const emblem = mattePaint(0xfaf3e3);
  const kibble = mattePaint(0x7c4c29);
  const kibbleTop = mattePaint(0x9a6236);

  // Bowl base and beveled rim
  part.bevel(10, 2.2, 10, 0, 1.1, 0, body, 1);
  part.bevel(11, 1.2, 11, 0, 2.5, 0, rim, 1);

  // Kibble mound inside the bowl
  part.bevel(7.6, 1.8, 7.6, 0, 2.8, 0, kibble, 1);
  part.v(5.0, 1.0, 5.0, 0, 3.8, 0, kibbleTop);
  part.v(2.6, 0.8, 2.6, 0.6, 4.4, -0.4, kibble);

  // Tiny front emblem (fish for cat, bone for dog)
  if (isCat) {
    part.v(3.2, 1.2, 0.6, -0.4, 1.2, 5.1, emblem);
    part.v(1.2, 1.8, 0.6, 1.5, 1.2, 5.1, emblem);
  } else {
    part.v(3.4, 0.9, 0.6, 0, 1.2, 5.1, emblem);
    part.v(0.9, 1.7, 0.6, -1.6, 1.2, 5.1, emblem);
    part.v(0.9, 1.7, 0.6, 1.6, 1.2, 5.1, emblem);
  }

  const group = part.finish();
  group.name = `pet-food-bowl-${species}`;
  group.visible = false;
  group.traverse((obj) => obj.layers.enable(1));

  return {
    group,
    setPlaced(visible: boolean, x = 0, z = 0, yaw = 0) {
      group.visible = visible;
      if (visible) {
        group.position.set(x, 0.015, z);
        group.rotation.y = yaw;
      }
    },
  };
}

export type PetHeartStyleId = 'classic-big' | 'twin-bounce' | 'heart-sparkle' | 'pixel-bubble';

export type PetHeartStyleSpec = {
  id: PetHeartStyleId;
  name: string;
  description: string;
};

export const PET_HEART_STYLES: readonly PetHeartStyleSpec[] = [
  {
    id: 'classic-big',
    name: '经典大红心',
    description: '放大约 2.2 倍的饱满红粉像素爱心，旋转缓缓上升，第三人称远看也清晰醒目。',
  },
  {
    id: 'twin-bounce',
    name: '双心弹跳',
    description: '一大一小两颗饱满爱心左右并排弹性跳动，节奏轻快可爱。',
  },
  {
    id: 'heart-sparkle',
    name: '爱心星芒',
    description: '正中超大红心悬浮脉动，四周环绕 4 颗金色像素星光，投喂成就感拉满。',
  },
  {
    id: 'pixel-bubble',
    name: '像素气泡爱心',
    description: '物语系经典白色像素对话气泡 + 居中跳动大红心，极具治愈像素RPG风格。',
  },
];

export type PetReactionFX = {
  readonly group: THREE.Group;
  readonly style: PetHeartStyleId;
  update(active: boolean, x: number, baseY: number, z: number, phase: number): void;
};

function createVoxelHeart(color: number, u = 0.032): THREE.Group {
  const mat = glossyPaint(color);
  const h = createVoxelPart(u);
  // Crisp plump 7x6 pixel-art heart silhouette
  h.v(2.0, 1.5, 1.4, -1.6, 2.2, 0, mat);
  h.v(2.0, 1.5, 1.4, 1.6, 2.2, 0, mat);
  h.v(6.6, 1.8, 1.4, 0, 0.8, 0, mat);
  h.v(5.0, 1.5, 1.4, 0, -0.7, 0, mat);
  h.v(3.2, 1.4, 1.4, 0, -2.0, 0, mat);
  h.v(1.5, 1.2, 1.4, 0, -3.1, 0, mat);
  // Tiny glossy specular pixel on upper-left lobe
  h.v(0.9, 0.9, 0.4, -1.9, 2.2, 0.72, glossyPaint(0xffdce0));
  return h.finish(false);
}

function createVoxelSparkle(color: number, u = 0.018): THREE.Group {
  const mat = glossyPaint(color);
  const s = createVoxelPart(u);
  s.v(1.1, 3.6, 1.1, 0, 0, 0, mat);
  s.v(3.6, 1.1, 1.1, 0, 0, 0, mat);
  s.v(1.1, 1.1, 3.6, 0, 0, 0, mat);
  return s.finish(false);
}

function createSpeechBubbleHeart(u = 0.024): { root: THREE.Group; heart: THREE.Group } {
  const root = new THREE.Group();
  const bg = mattePaint(0xfffdf6);
  const border = mattePaint(0x3a2f2e);
  const b = createVoxelPart(u);
  // Crisp white rounded pixel speech bubble with dark outline & bottom tail
  b.v(11.6, 8.6, 1.2, 0, 1.2, -0.2, border);
  b.v(10.2, 9.8, 1.2, 0, 1.2, -0.2, border);
  b.v(10.6, 7.6, 1.5, 0, 1.2, 0, bg);
  b.v(9.2, 8.8, 1.5, 0, 1.2, 0, bg);
  // Speech bubble tail pointing down to pet
  b.v(3.0, 1.6, 1.2, -0.8, -3.8, -0.2, border);
  b.v(1.8, 1.6, 1.2, -1.4, -5.0, -0.2, border);
  b.v(2.0, 1.4, 1.5, -0.8, -3.6, 0, bg);
  root.add(b.finish(false));

  const heart = createVoxelHeart(0xe84a5f, u * 0.92);
  heart.position.set(0, 1.2 * u, 0.9 * u);
  root.add(heart);

  return { root, heart };
}

/**
 * Larger, clearly readable floating voxel heart reaction FX with 4 selectable
 * styles so the user can preview and choose their preferred version.
 */
export function createPetReactionFX(style: PetHeartStyleId = 'classic-big'): PetReactionFX {
  const group = new THREE.Group();
  group.name = `pet-reaction-fx-${style}`;
  group.visible = false;

  if (style === 'twin-bounce') {
    const leftHeart = createVoxelHeart(0xe84a5f, 0.032);
    const rightHeart = createVoxelHeart(0xff8fa3, 0.025);
    group.add(leftHeart, rightHeart);
    group.traverse((obj) => obj.layers.enable(1));
    return {
      group,
      style,
      update(active, x, baseY, z, phase) {
        group.visible = active;
        if (!active) return;
        group.position.set(x, baseY + 0.14, z);
        const bounceL = Math.abs(Math.sin(phase * 1.35)) * 0.22;
        const bounceR = Math.abs(Math.sin(phase * 1.35 + 0.85)) * 0.2;
        leftHeart.position.set(-0.14, bounceL, 0.02);
        leftHeart.rotation.set(0, phase * 0.7, 0.12);
        leftHeart.scale.setScalar(0.95 + Math.sin(phase * 2.7) * 0.1);
        rightHeart.position.set(0.15, bounceR + 0.06, -0.02);
        rightHeart.rotation.set(0, -phase * 0.7, -0.14);
        rightHeart.scale.setScalar(0.92 + Math.cos(phase * 2.7) * 0.1);
      },
    };
  }

  if (style === 'heart-sparkle') {
    const centerHeart = createVoxelHeart(0xe84a5f, 0.038);
    const sparkles = [
      createVoxelSparkle(0xf7cb65, 0.019),
      createVoxelSparkle(0xfff1a8, 0.016),
      createVoxelSparkle(0xf7cb65, 0.018),
      createVoxelSparkle(0xffb3c1, 0.015),
    ];
    group.add(centerHeart, ...sparkles);
    group.traverse((obj) => obj.layers.enable(1));
    return {
      group,
      style,
      update(active, x, baseY, z, phase) {
        group.visible = active;
        if (!active) return;
        group.position.set(x, baseY + 0.22, z);
        const pulse = 1 + Math.sin(phase * 2.6) * 0.14;
        centerHeart.position.set(0, Math.sin(phase * 1.4) * 0.07, 0);
        centerHeart.scale.setScalar(pulse);
        centerHeart.rotation.y = phase * 0.85;
        sparkles.forEach((sp, i) => {
          const ang = phase * 1.25 + (i * Math.PI) / 2;
          const r = 0.24 + Math.sin(phase * 2 + i) * 0.04;
          sp.position.set(
            Math.cos(ang) * r,
            Math.sin(phase * 1.8 + i * 1.4) * 0.12,
            Math.sin(ang) * r,
          );
          sp.scale.setScalar(0.65 + Math.abs(Math.sin(phase * 2.2 + i)) * 0.55);
          sp.rotation.y = -phase * 1.5;
        });
      },
    };
  }

  if (style === 'pixel-bubble') {
    const bubble = createSpeechBubbleHeart(0.024);
    group.add(bubble.root);
    group.traverse((obj) => obj.layers.enable(1));
    return {
      group,
      style,
      update(active, x, baseY, z, phase) {
        group.visible = active;
        if (!active) return;
        group.position.set(x, baseY + 0.24 + Math.sin(phase * 1.6) * 0.05, z);
        bubble.root.rotation.y = Math.sin(phase * 0.7) * 0.28;
        bubble.heart.scale.setScalar(0.95 + Math.sin(phase * 3.2) * 0.16);
      },
    };
  }

  // Default: 'classic-big' — larger, bold rising voxel hearts
  const hearts = [
    createVoxelHeart(0xe84a5f, 0.032),
    createVoxelHeart(0xff8fa3, 0.026),
    createVoxelHeart(0xf7cb65, 0.022),
  ];
  for (const heart of hearts) {
    group.add(heart);
  }
  group.traverse((obj) => obj.layers.enable(1));

  return {
    group,
    style: 'classic-big',
    update(active: boolean, x: number, baseY: number, z: number, phase: number) {
      group.visible = active;
      if (!active) return;
      group.position.set(x, baseY + 0.08, z);
      hearts.forEach((heart, index) => {
        const cycle = (((phase * 0.26 + index * 0.33) % 1) + 1) % 1;
        const angle = index * 2.1 + phase * 0.65;
        const radius = 0.12 + cycle * 0.11;
        heart.position.set(Math.cos(angle) * radius, cycle * 0.56, Math.sin(angle) * radius);
        const scale = Math.sin(cycle * Math.PI) * 0.95 + 0.15;
        heart.scale.setScalar(scale);
        heart.rotation.y = phase * 0.9 + index;
      });
    },
  };
}
