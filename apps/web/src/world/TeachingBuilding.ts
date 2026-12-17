import * as THREE from 'three';
import { createBlockMesh, paint, pixelPaint } from './BlockMesh';

type Mass = { left: number; right: number; back: number; front: number; floors: number };

const floor = 2.62;
// Local survey-free proportions derived from the supplied oblique photograph.
// The visible west wing, recessed glass link and two tiered wings are modeled
// individually. Unseen elevations close the exterior with provisional masonry.
const west: Mass = { left: -21, right: -7, back: -9.3, front: 6.4, floors: 5 };
const center: Mass = { left: -7, right: 2.2, back: -9.3, front: 1.7, floors: 5 };
const east: Mass = { left: 3.5, right: 18.8, back: -12, front: -5.5, floors: 5 };
const wings: Mass[] = [
  { left: -7, right: 16.6, back: 1.7, front: 9.4, floors: 2 },
  { left: -7, right: 9.9, back: 1.7, front: 8.2, floors: 3 },
  { left: -7, right: 5.0, back: 1.7, front: 6.9, floors: 4 },
  { left: 10.8, right: 24.5, back: -5.5, front: -0.8, floors: 2 },
  { left: 8.8, right: 22.2, back: -5.5, front: -1.9, floors: 3 },
  { left: 6.6, right: 19.3, back: -5.5, front: -3.1, floors: 4 },
];
const link: Mass = { left: 2.2, right: 8.8, back: -5.5, front: 1.7, floors: 3 };
const volumes = [west, center, east, ...wings, link];
const signFacade = west.front;

export function createTeachingBuilding() {
  const { box, finish } = createBlockMesh();
  const brick = pixelPaint(
    'brick',
    '#8d5d55',
    ['#a46b5d', '#ac7363', '#9a6559', '#a97063', '#a36c60'],
    0.42,
    0.82,
  );
  const roof = pixelPaint('tile', '#8b8280', ['#9d938d', '#a09690', '#9c918b'], 0.26);
  const stone = pixelPaint('tile', '#a2998e', ['#c5bdb0', '#c1b9ac', '#bcb6a9'], 0.28);
  const coping = paint(0xd6caba);
  const reveal = paint(0x513e3c);
  const frame = paint(0x2c414d);
  const glass = pixelPaint(
    'glass',
    '#2f5269',
    ['#557f9a', '#658ea5', '#416982', '#395970'],
    0.84,
    0.52,
  );
  const dark = paint(0x263840);
  const steel = pixelPaint('metal', '#38515a', ['#557780', '#64818a', '#506f78'], 0.45);

  const wallWidth = 0.27;
  const slab = 0.3;
  const roofHeight = (mass: Mass) => mass.floors * floor;

  function frontWindow(x: number, y: number, z: number, width: number, height: number) {
    box(width, height, 0.12, x, y, z - 0.21, reveal);
    box(width - 0.14, height - 0.12, 0.065, x, y, z - 0.12, frame);
    box(width - 0.26, height - 0.24, 0.025, x, y, z - 0.079, glass);
    box(width - 0.15, 0.045, 0.045, x, y + height * 0.16, z - 0.055, frame);
    if (width >= 1.3) box(0.045, height - 0.12, 0.045, x + width * 0.17, y, z - 0.055, frame);
    box(width + 0.04, 0.075, 0.24, x, y - height / 2 + 0.012, z - 0.09, coping);
  }

  function front(
    left: number,
    right: number,
    z: number,
    level: number,
    bays: number,
    opening: (bay: number) => 'slit' | 'wide' | 'loggia' | 'wall',
  ) {
    const pitch = (right - left) / bays;
    const y = (level + 0.5) * floor;
    for (let bay = 0; bay < bays; bay++) {
      const x = left + (bay + 0.5) * pitch;
      const type = opening(bay);
      if (type === 'wall') {
        box(pitch, floor, wallWidth, x, y, z - wallWidth / 2, brick);
        continue;
      }
      const width = pitch * (type === 'slit' ? 0.47 : type === 'loggia' ? 0.8 : 0.68);
      const height = type === 'loggia' ? 1.72 : 1.54;
      const pier = (pitch - width) / 2;
      for (const sign of [-1, 1]) {
        box(pier, floor, wallWidth, x + (sign * (width + pier)) / 2, y, z - wallWidth / 2, brick);
        const spandrel = (floor - height) / 2;
        box(
          width,
          spandrel,
          wallWidth,
          x,
          y + (sign * (height + spandrel)) / 2,
          z - wallWidth / 2,
          brick,
        );
      }
      if (type === 'loggia') {
        box(width, height, 0.2, x, y, z - 1.05, dark);
        box(width, 0.1, 1.0, x, y - height / 2, z - 0.55, stone);
        for (const sign of [-1, 1]) {
          box(0.12, height, 1, x + (sign * width) / 2, y, z - 0.55, reveal);
        }
      } else {
        frontWindow(x, y, z, width, height);
      }
    }
  }

  function endWindows(x: number, back: number, front: number, level: number, sign: number) {
    const y = (level + 0.5) * floor;
    const length = front - back;
    const count = Math.max(1, Math.floor(length / 1.25));
    const pitch = length / count;
    for (let i = 0; i < count; i++) {
      const z = back + (i + 0.5) * pitch;
      const width = pitch * 0.45;
      const height = 1.56;
      const pier = (pitch - width) / 2;
      for (const side of [-1, 1]) {
        box(
          wallWidth,
          floor,
          pier,
          x - (sign * wallWidth) / 2,
          y,
          z + (side * (width + pier)) / 2,
          brick,
        );
        box(
          wallWidth,
          (floor - height) / 2,
          width,
          x - (sign * wallWidth) / 2,
          y + (side * (floor + height)) / 4,
          z,
          brick,
        );
      }
      box(0.07, height, width, x - sign * 0.16, y, z, frame);
      box(0.03, height - 0.13, width - 0.12, x - sign * 0.108, y, z, glass);
      box(0.23, 0.07, width + 0.03, x - sign * 0.1, y - height / 2, z, coping);
    }
  }

  function cap(width: number, depth: number, x: number, y: number, z: number) {
    box(width, 0.54, depth, x, y + 0.27, z, brick);
    box(width + 0.07, 0.085, depth + 0.07, x, y + 0.56, z, coping);
  }

  for (const mass of volumes) {
    const { left, right, back, front: face, floors } = mass;
    const width = right - left;
    const depth = face - back;
    const x = (left + right) / 2;
    const z = (back + face) / 2;
    const top = roofHeight(mass);
    const wingIndex = wings.indexOf(mass);
    const firstLevel = wingIndex > 0 && wingIndex !== 3 ? wings[wingIndex - 1]!.floors : 0;
    const bottom = firstLevel * floor;
    box(width - wallWidth, slab, depth - wallWidth, x, top - slab / 2, z, roof);
    box(width, top - bottom, wallWidth, x, (top + bottom) / 2, back + wallWidth / 2, brick);
    if (!firstLevel) box(width + 0.072, 0.33, depth + 0.072, x, 0.165, z, stone);
    if (mass === center) {
      const signDepth = signFacade - face;
      box(width - 0.012, floor, signDepth, x, top - floor / 2, face + signDepth / 2, brick);
      box(
        width - 0.02,
        slab,
        signDepth - 0.29,
        x,
        top - slab / 2 + 0.02,
        face + signDepth / 2,
        roof,
      );
      cap(width, 0.22, x, top, signFacade - 0.115);
      cap(0.22, signDepth - 0.22, right - 0.115, top, face + signDepth / 2 - 0.11);
    } else {
      cap(width, 0.22, x, top, face - 0.115);
    }
    cap(width, 0.22, x, top, back + 0.115);
    cap(0.22, depth - 0.44, left + 0.115, top, z);
    cap(0.22, depth - 0.44, right - 0.115, top, z);
    for (let level = firstLevel; level < floors; level++) {
      if (mass === west || mass === east) endWindows(left, back, face, level, -1);
      endWindows(right, back, face, level, 1);
      if (mass === link) continue;
      // The sign has its own blank strip above the upper openings of the center volume.
      if (mass === center && level === floors - 1) continue;
      front(
        left,
        right,
        face,
        level,
        mass === west ? (level === 4 ? 19 : 11) : mass === east ? 13 : 9,
        (bay) => {
          if (mass === west) return level !== 4 && bay % 4 === 1 ? 'loggia' : 'slit';
          if (mass === east) return level === 4 && bay % 5 === 0 ? 'loggia' : 'slit';
          if (level === floors - 1 && wings.includes(mass) && bay >= 5)
            return bay === 7 ? 'loggia' : 'wall';
          return bay % 4 === 1 ? 'wide' : 'slit';
        },
      );
    }
  }

  // Vertical glazed stairwell at the break in the long curtain of narrow windows.
  function curtain(
    x: number,
    z: number,
    width: number,
    bottom: number,
    height: number,
    columns: number,
  ) {
    box(width, height, 0.29, x, bottom + height / 2, z - 0.16, dark);
    box(width - 0.095, height - 0.09, 0.08, x, bottom + height / 2, z, glass);
    for (let i = 0; i <= columns; i++)
      box(
        0.052,
        height,
        0.09,
        x - width / 2 + (i * width) / columns,
        bottom + height / 2,
        z + 0.06,
        frame,
      );
    for (let y = bottom; y <= bottom + height + 0.01; y += height / 8)
      box(width, 0.05, 0.09, x, y, z + 0.07, frame);
  }
  curtain(-11.0, west.front + 0.03, 1.78, 0.58, 10.15, 3);
  curtain(5.235, link.front, 5.82, 0.35, roofHeight(link) - 0.45, 15);
  box(6.32, 1.65, 0.13, 5.43, 7.26, link.front + 0.136, steel);
  box(6.44, 0.13, 0.36, 5.43, 8.11, link.front + 0.12, coping);

  // Rooftop utility volumes visible above the parapet in the supplied photograph.
  box(4.05, 0.94, 3.44, -12.7, roofHeight(west) + 0.42, -1, brick);
  box(4.15, 0.09, 3.54, -12.7, roofHeight(west) + 0.925, -1, coping);
  box(3.1, 0.73, 2.7, 9.4, roofHeight(east) + 0.32, -9.05, brick);
  box(3.19, 0.09, 2.79, 9.4, roofHeight(east) + 0.72, -9.05, coping);

  // The stair flights descend along the front edge of the stepped roofs.
  for (const [low, high] of [
    [wings[0]!, wings[1]!],
    [wings[1]!, wings[2]!],
    [wings[4]!, wings[5]!],
  ] as const) {
    const top = roofHeight(low);
    const run = (low.right - high.right) * 0.89;
    const step = run / 14;
    const z = low.front - 0.76;
    for (let i = 0; i < 14; i++) {
      const h = ((14 - i) * floor) / 14;
      const x = high.right + (i + 0.5) * step;
      box(step, h, 1.05, x, top + h / 2, z, brick);
      box(step + 0.014, 0.066, 1.08, x, top + h + 0.032, z, coping);
      box(step, h + 0.31, 0.18, x, top + (h + 0.31) / 2, z + 0.56, brick);
      box(step, 0.071, 0.24, x, top + h + 0.35, z + 0.56, coping);
    }
    box(0.72, 0.38, 0.59, low.right - 1.22, top + 0.2, low.front - 2.17, stone);
  }

  // Granite plinth and shallow entry steps seen at the base of the west elevation.
  for (let i = 0; i < 4; i++) {
    const depth = 1.74 - i * 0.33;
    box(13.8, 0.105, depth, -14, 0.05 + i * 0.105, west.front + depth / 2, stone);
  }
  box(1.9, 2.22, 0.12, -11, 1.52, west.front + 0.12, frame);
  box(1.65, 1.98, 0.06, -11, 1.52, west.front + 0.2, glass);
  box(0.05, 1.98, 0.06, -11, 1.52, west.front + 0.25, frame);

  const group = finish();
  const sign = document.createElement('canvas');
  sign.width = 768;
  sign.height = 114;
  const ctx = sign.getContext('2d')!;
  ctx.font = '600 82px "KaiTi", "STKaiti", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [i, char] of [...'教学实验综合楼'].entries()) {
    const x = 63 + i * 106;
    ctx.fillStyle = '#3b2928';
    ctx.fillText(char, x + 3, 62);
    ctx.fillStyle = '#fff1da';
    ctx.fillText(char, x, 56);
  }
  const texture = new THREE.CanvasTexture(sign);
  texture.colorSpace = THREE.SRGBColorSpace;
  const letters = new THREE.Mesh(
    new THREE.PlaneGeometry(6.88, 1.02),
    new THREE.MeshStandardMaterial({ map: texture, transparent: true, alphaTest: 0.38 }),
  );
  letters.position.set(-2.49, 12.18, signFacade + 0.025);
  letters.receiveShadow = true;
  group.add(letters);
  group.name = '教学实验综合楼';
  return { group, volumes: volumes.map((mass) => ({ ...mass, height: roofHeight(mass) })) };
}
