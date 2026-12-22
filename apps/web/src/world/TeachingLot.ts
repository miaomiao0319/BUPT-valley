import * as THREE from 'three';
import { createBlockMesh, paint, pixelPaint } from './BlockMesh';

export const lotHalfSize = 65;

export function createTeachingLot() {
  const { box, finish } = createBlockMesh();
  const lawn = pixelPaint('grass', '#90b850', ['#88b147', '#a0c45b', '#7fab49', '#b0ca62'], 0.22);
  const tiles = pixelPaint('tile', '#a8aba4', ['#cecec0', '#c8c9bd', '#d0d0c4', '#c3c4b8'], 0.5);
  const paving = pixelPaint(
    'brick',
    '#af826e',
    ['#bd8e74', '#c5977e', '#cf9c82', '#c19279'],
    0.27,
    0.58,
  );
  const road = pixelPaint('road', '#42484d', ['#454c51', '#3e4449', '#485056'], 0.3);
  const curb = paint(0xd1cabc);
  const yellow = paint(0xf0be56);
  const white = paint(0xe9e7da);
  const soil = paint(0x5a5143);

  // Standalone review lot. Its edge treatments approximate the grounds in the
  // photograph; the scene does not assign these coordinates to the campus map.
  box(250, 0.16, 250, 0, -0.101, 0, lawn);
  box(50, 0.065, 31.5, 1.5, -0.026, 0.6, tiles);
  box(45.4, 0.055, 2.8, 1, -0.022, 12.75, paving);
  box(130, 0.05, 2.7, 0, -0.022, 17.6, tiles);
  box(130, 0.05, 8.7, 0, -0.023, 23.3, road);
  box(130, 0.05, 2.7, 0, -0.022, 29, tiles);
  box(4.9, 0.045, 27.5, 29.2, -0.023, 2.3, road);
  for (const z of [18.99, 27.61]) box(130, 0.075, 0.18, 0, 0.023, z, curb);
  for (const z of [23.17, 23.4]) box(130, 0.013, 0.075, 0, 0.008, z, yellow);
  for (let x = -61; x < 63; x += 7.6) {
    for (const z of [21.15, 25.5]) box(2.1, 0.011, 0.085, x, 0.007, z, white);
  }
  for (let z = 19.45; z <= 27.3; z += 0.52) box(3.3, 0.012, 0.25, 28.9, 0.012, z, white);

  const trees = [
    [-22.5, 13],
    [-16, 13.4],
    [-9, 14],
    [-2, 14.35],
    [6.5, 14.25],
    [14.8, 14.35],
    [21.2, 12.5],
    [24, 7],
    [23.4, 4.4],
    [-26, 6],
    [-28, -4],
    [-27, -12],
    [21.8, -14],
    [15, -17],
    [6.4, -17],
    [-2, -17],
    [-9, -16.1],
    [-19, -15],
    [31.8, -8.7],
    [35.4, 4.4],
    [-30, 29],
    [-19, 29],
    [-6, 29],
    [8.4, 29],
    [20.4, 29],
    [34.5, 29],
  ] as const;
  const lamp = paint(0x485b64);
  const lampTop = paint(0x47759b);
  for (const x of [-25, -13, 0, 11, 23, 35]) {
    box(0.25, 0.15, 0.25, x, 0.075, 17.31, curb);
    box(0.1, 3.5, 0.1, x, 1.75, 17.31, lamp);
    box(0.11, 0.11, 0.6, x, 3.48, 17.59, lampTop);
    box(0.26, 0.12, 0.45, x, 3.48, 17.88, lampTop);
  }
  const plants = createBlockMesh();
  const bark = paint(0x77634d);
  const leaves = [paint(0x4c8b55), paint(0x70a958), paint(0x94b859), paint(0x609b64)];
  const planters = [
    [-20, 11.65, 3.8],
    [-10.6, 11.65, 4.6],
    [7.9, 11.7, 3.45],
    [18.15, 10.9, 3.9],
  ];
  for (const [x, z, width] of planters as [number, number, number][]) {
    box(width, 0.24, 0.84, x, 0.12, z, curb);
    box(width - 0.22, 0.08, 0.62, x, 0.24, z, soil);
    for (let i = 0; i < 12; i++) {
      plants.box(
        width / 12,
        0.26 + (i % 3) * 0.08,
        0.52,
        x + ((i - 5.5) * width) / 13,
        0.4,
        z,
        leaves[i % 3]!,
      );
    }
  }
  trees.forEach(([x, z], i) => {
    const size = 0.73 + ((i * 13) % 8) * 0.075;
    plants.box(1.16 * size, 0.07, 1.16 * size, x, 0.042, z, soil);
    plants.box(0.18 * size, 2.85 * size, 0.19 * size, x, 1.425 * size, z, bark);
    const canopy = [
      [0, 2.97, 0, 1.42, 0.96, 1.32],
      [0.48, 2.73, 0.17, 0.91, 0.76, 0.89],
      [-0.44, 2.88, -0.19, 0.83, 0.86, 0.96],
      [-0.12, 3.43, 0.08, 0.92, 0.56, 0.89],
      [0.18, 2.88, -0.45, 0.9, 0.83, 0.75],
    ] as const;
    canopy.forEach(([dx, y, dz, w, h, d], layer) => {
      plants.box(
        w * size,
        h * size,
        d * size,
        x + dx * size,
        y * size,
        z + dz * size,
        leaves[(i + layer) % leaves.length]!,
      );
    });
  });
  const group = finish(false);
  group.add(plants.finish());
  return group;
}

export type WalkerInteraction = 'none' | 'eat' | 'stroke' | 'head-bump' | 'high-five' | 'photo';

export function createCampusWalker() {
  const skin = paint(0xefb58d);
  const hair = paint(0x3f302d);
  const jacket = paint(0xf0e8d7);
  const trim = paint(0x684752);
  const pants = paint(0x364550);
  const shoe = paint(0x354049);
  const sole = paint(0xe6dfce);
  const pack = paint(0x9a4f44);
  const pocket = paint(0xbf7560);
  const eye = paint(0x322b2e);
  const torso = createBlockMesh();
  torso.box(0.42, 0.42, 0.23, 0, 0.96, 0, jacket);
  torso.box(0.42, 0.064, 0.24, 0, 0.779, 0, trim);
  torso.box(0.02, 0.32, 0.02, 0, 0.96, 0.119, trim);
  torso.box(0.13, 0.09, 0.135, 0, 1.18, 0, skin);
  torso.box(0.39, 0.38, 0.34, 0, 1.39, 0, skin);
  torso.box(0.41, 0.101, 0.36, 0, 1.556, -0.013, hair);
  torso.box(0.41, 0.207, 0.089, 0, 1.434, -0.142, hair);
  torso.box(0.22, 0.077, 0.08, -0.084, 1.498, 0.14, hair);
  torso.box(0.053, 0.15, 0.275, -0.179, 1.465, -0.025, hair);
  for (const side of [-1, 1]) {
    torso.box(0.033, 0.045, 0.01, side * 0.093, 1.387, 0.173, eye);
    torso.box(0.038, 0.315, 0.025, side * 0.135, 0.999, 0.127, pack);
  }
  torso.box(0.325, 0.344, 0.146, 0, 0.962, -0.172, pack);
  torso.box(0.252, 0.128, 0.045, 0, 0.925, -0.251, pocket);
  torso.box(0.136, 0.025, 0.018, 0, 0.951, -0.279, sole);

  const hipY = 0.66;
  const group = new THREE.Group();
  const upperBody = new THREE.Group();
  upperBody.position.set(0, hipY, 0);
  const torsoMesh = torso.finish();
  torsoMesh.position.y = -hipY;
  upperBody.add(torsoMesh);
  group.add(upperBody);

  function limb(side: number, arm: boolean) {
    const part = createBlockMesh();
    if (arm) {
      part.box(0.113, 0.304, 0.144, 0, -0.143, 0, jacket);
      part.box(0.114, 0.042, 0.145, 0, -0.283, 0, trim);
      part.box(0.103, 0.096, 0.128, 0, -0.34, 0, skin);
    } else {
      part.box(0.17, 0.56, 0.175, 0, -0.28, 0, pants);
      part.box(0.181, 0.108, 0.256, 0, -0.555, 0.045, shoe);
      part.box(0.184, 0.034, 0.259, 0, -0.617, 0.045, sole);
    }
    const pivot = part.finish();
    if (arm) {
      pivot.position.set(side * 0.275, 1.12 - hipY, 0);
      upperBody.add(pivot);
    } else {
      pivot.position.set(side * 0.105, 0.654, 0);
      group.add(pivot);
    }
    return pivot;
  }
  const leftArm = limb(-1, true);
  const rightArm = limb(1, true);
  const leftLeg = limb(-1, false);
  const rightLeg = limb(1, false);
  return {
    group,
    stride(phase: number, moving: boolean) {
      upperBody.rotation.set(0, 0, 0);
      leftArm.rotation.z = 0;
      rightArm.rotation.z = 0;
      const swing = moving ? Math.sin(phase) * 0.62 : 0;
      leftLeg.rotation.x = rightArm.rotation.x = swing;
      rightLeg.rotation.x = leftArm.rotation.x = -swing;
    },
    setInteraction(action: WalkerInteraction, phase: number) {
      upperBody.rotation.set(0, 0, 0);
      leftArm.rotation.set(0, 0, 0);
      rightArm.rotation.set(0, 0, 0);
      leftLeg.rotation.set(0, 0, 0);
      rightLeg.rotation.set(0, 0, 0);

      switch (action) {
        case 'eat': {
          // Gentle forward lean placing/serving food
          upperBody.rotation.x = 0.34;
          rightArm.rotation.x = -0.92 + Math.sin(phase * 3) * 0.12;
          leftArm.rotation.x = -0.24;
          break;
        }
        case 'stroke': {
          // Lean forward and pet smoothly with right hand
          upperBody.rotation.x = 0.42;
          rightArm.rotation.x = -1.04 + Math.sin(phase * 3.4) * 0.16;
          rightArm.rotation.z = -0.16 + Math.cos(phase * 3.4) * 0.14;
          leftArm.rotation.x = -0.2;
          break;
        }
        case 'head-bump': {
          // Warm forward crouch welcoming the cat's head bump
          upperBody.rotation.x = 0.46 + Math.sin(phase * 3.2) * 0.08;
          leftArm.rotation.x = -0.68;
          leftArm.rotation.z = 0.2;
          rightArm.rotation.x = -0.68;
          rightArm.rotation.z = -0.2;
          break;
        }
        case 'high-five': {
          // Reach right hand out to high-five the dog's raised paw
          upperBody.rotation.x = 0.22;
          rightArm.rotation.x = -1.16 + Math.sin(phase * 4) * 0.2;
          rightArm.rotation.z = -0.12;
          leftArm.rotation.x = -0.14;
          break;
        }
        case 'photo': {
          // Cheerful campus photo wave pose facing the camera
          upperBody.rotation.z = -0.05;
          rightArm.rotation.x = -2.42 + Math.sin(phase * 2.2) * 0.12;
          rightArm.rotation.z = -0.28;
          leftArm.rotation.x = -0.2;
          leftArm.rotation.z = 0.16;
          break;
        }
        case 'none':
        default:
          break;
      }
    },
    setOutfitColors(jacketHex: string, trimHex?: string) {
      jacket.color.set(jacketHex);
      if (trimHex) trim.color.set(trimHex);
    },
  };
}
