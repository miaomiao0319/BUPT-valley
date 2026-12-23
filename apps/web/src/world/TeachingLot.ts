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

import {
  buildPlayerAvatarWalker,
  type CampusWalkerHandle,
  type WalkerInteraction,
} from './PlayerAvatarCatalog';

export type { CampusWalkerHandle, WalkerInteraction };

export function createCampusWalker(baseModelId?: string): CampusWalkerHandle {
  return buildPlayerAvatarWalker(baseModelId);
}
