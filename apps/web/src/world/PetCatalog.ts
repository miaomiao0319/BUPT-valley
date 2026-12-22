import * as THREE from 'three';
import { createVoxelPalette, createVoxelPart, type VoxelPalette } from './PetModelBuilder';
import type { PetAnchors, PetId, PetPose, PetVisual } from './PetVisual';

export type PetVariantId =
  | 'cat-ginger'
  | 'cat-calico'
  | 'cat-tuxedo'
  | 'cat-ragdoll'
  | 'dog-shiba'
  | 'dog-corgi'
  | 'dog-retriever'
  | 'dog-husky';

export type PetVariantSpec = {
  variantId: PetVariantId;
  species: PetId;
  name: string;
  subtitle: string;
  styleTag: string;
  description: string;
  palette: {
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
  };
  proportions: {
    /** Voxel unit scale in meters (default ~0.02m). */
    u: number;
    /** Dimensions in voxel units. */
    bodyW: number;
    bodyH: number;
    bodyL: number;
    headW: number;
    headH: number;
    headL: number;
    legW: number;
    legH: number;
    snoutW: number;
    snoutH: number;
    snoutL: number;
    earStyle: 'pointed-cat' | 'shiba-tri' | 'corgi-big' | 'floppy' | 'husky-tall';
    tailStyle:
      'cat-up' | 'cat-fluffy' | 'shiba-curl' | 'corgi-nub' | 'retriever-long' | 'husky-plume';
    accessoryStyle:
      | 'bell-ribbon'
      | 'floral-bow'
      | 'bowtie'
      | 'pearl-velvet'
      | 'bandana'
      | 'bone-tag'
      | 'medal-leather'
      | 'adventure-buckle';
    fluffyNeck?: boolean;
    markPattern:
      'tabby' | 'calico' | 'tuxedo' | 'colorpoint' | 'shiba' | 'corgi' | 'solid' | 'husky';
  };
};

export const PET_CATALOG: readonly PetVariantSpec[] = [
  {
    variantId: 'cat-ginger',
    species: 'cat',
    name: '胖橘猫',
    subtitle: '北邮学霸橘',
    styleTag: '圆润治愈风',
    description:
      '精细切角体素胖橘：圆润微胖身躯、虎斑背纹与额头M纹、奶油白腮帮与白手套、立体胡须、红项圈配金铃铛。',
    palette: {
      primary: 0xe39448,
      secondary: 0xf9efe0,
      accent: 0xb66024,
      innerEar: 0xf0b2b5,
      eye: 0x3b281c,
      eyeHighlight: 0xffffff,
      nose: 0xe48990,
      collar: 0xc94543,
      bell: 0xf2c95c,
    },
    proportions: {
      u: 0.02,
      bodyW: 14,
      bodyH: 11,
      bodyL: 21,
      headW: 12.5,
      headH: 11,
      headL: 11,
      legW: 3.4,
      legH: 7.5,
      snoutW: 5,
      snoutH: 3,
      snoutL: 2.5,
      earStyle: 'pointed-cat',
      tailStyle: 'cat-up',
      accessoryStyle: 'bell-ribbon',
      markPattern: 'tabby',
    },
  },
  {
    variantId: 'cat-calico',
    species: 'cat',
    name: '三花猫',
    subtitle: '教学楼小三花',
    styleTag: '灵巧花斑风',
    description:
      '精细切角体素三花：修长灵巧身型、雪白底色配不对称橘黑花斑、翠绿双眸、三色翘尾与薄荷绿蝴蝶结项圈。',
    palette: {
      primary: 0xf8f3ea,
      secondary: 0xfffcf6,
      accent: 0x363130,
      mark: 0xe58c42,
      innerEar: 0xf1b6ba,
      eye: 0x428056,
      eyeHighlight: 0xffffff,
      nose: 0xe69199,
      collar: 0x5aa88c,
      bell: 0xf4d678,
    },
    proportions: {
      u: 0.02,
      bodyW: 11,
      bodyH: 9.5,
      bodyL: 22,
      headW: 11,
      headH: 10,
      headL: 10.5,
      legW: 3,
      legH: 9,
      snoutW: 4.6,
      snoutH: 2.8,
      snoutL: 2.4,
      earStyle: 'pointed-cat',
      tailStyle: 'cat-up',
      accessoryStyle: 'floral-bow',
      markPattern: 'calico',
    },
  },
  {
    variantId: 'cat-tuxedo',
    species: 'cat',
    name: '奶牛猫',
    subtitle: '图书馆礼服猫',
    styleTag: '学院绅士风',
    description:
      '精细切角体素礼服猫：炭黑燕尾服配雪白倒V面纹与白胸襟、四只白手套、琥珀金眼与学院海军蓝小领结。',
    palette: {
      primary: 0x2c2f36,
      secondary: 0xf7f6f1,
      accent: 0x1a1c22,
      innerEar: 0xd99fa5,
      eye: 0xdca73e,
      eyeHighlight: 0xffffff,
      nose: 0xdd858e,
      collar: 0x365b82,
      bell: 0xe4e8ee,
      collarAccent: 0x233d59,
    },
    proportions: {
      u: 0.02,
      bodyW: 11.5,
      bodyH: 9.8,
      bodyL: 21.5,
      headW: 11.4,
      headH: 10.2,
      headL: 10.5,
      legW: 3.1,
      legH: 8.6,
      snoutW: 4.8,
      snoutH: 2.8,
      snoutL: 2.4,
      earStyle: 'pointed-cat',
      tailStyle: 'cat-up',
      accessoryStyle: 'bowtie',
      markPattern: 'tuxedo',
    },
  },
  {
    variantId: 'cat-ragdoll',
    species: 'cat',
    name: '布偶猫',
    subtitle: '毛绒重点色',
    styleTag: '蓬松优雅风',
    description:
      '精细切角体素布偶：蓬松奶油大围脖、海豹棕重点色面罩/双耳/手套、宝石蓝眼、毛绒大尾与薰衣草紫珍珠项圈。',
    palette: {
      primary: 0xf5eee2,
      secondary: 0xfffbf4,
      accent: 0x5c4436,
      mark: 0x866b59,
      innerEar: 0xd8bcb0,
      eye: 0x4592de,
      eyeHighlight: 0xffffff,
      nose: 0x543d33,
      collar: 0x8e6288,
      bell: 0xfbf7ee,
    },
    proportions: {
      u: 0.02,
      bodyW: 13.5,
      bodyH: 10.8,
      bodyL: 23,
      headW: 12.2,
      headH: 10.8,
      headL: 11,
      legW: 3.5,
      legH: 8.2,
      snoutW: 4.8,
      snoutH: 2.9,
      snoutL: 2.4,
      earStyle: 'pointed-cat',
      tailStyle: 'cat-fluffy',
      accessoryStyle: 'pearl-velvet',
      fluffyNeck: true,
      markPattern: 'colorpoint',
    },
  },
  {
    variantId: 'dog-shiba',
    species: 'dog',
    name: '赤柴犬',
    subtitle: '沙河元气柴',
    styleTag: '经典日系风',
    description:
      '精细切角体素赤柴：赤金毛色配奶油里白面颊、立体豆豆眉、阶梯三角耳、高卷肉桂卷尾、微笑粉舌与靛蓝三角方巾。',
    palette: {
      primary: 0xdc9347,
      secondary: 0xf9efdb,
      accent: 0xb26c29,
      innerEar: 0xf2d9c2,
      eye: 0x2a201c,
      eyeHighlight: 0xffffff,
      nose: 0x261f1e,
      collar: 0x2f5f82,
      bell: 0xf0c758,
      collarAccent: 0xf5efe0,
    },
    proportions: {
      u: 0.021,
      bodyW: 14.5,
      bodyH: 12,
      bodyL: 26,
      headW: 13.5,
      headH: 12,
      headL: 12,
      legW: 4,
      legH: 11.5,
      snoutW: 6.4,
      snoutH: 4.4,
      snoutL: 6.2,
      earStyle: 'shiba-tri',
      tailStyle: 'shiba-curl',
      accessoryStyle: 'bandana',
      fluffyNeck: true,
      markPattern: 'shiba',
    },
  },
  {
    variantId: 'dog-corgi',
    species: 'dog',
    name: '小柯基',
    subtitle: '短腿大耳朵',
    styleTag: '萌系短腿风',
    description:
      '精细切角体素柯基：长吐司身配超短白袜腿、超大阶梯狐狸耳、额头白线、标志性圆润白屁屁与红项圈骨头铭牌。',
    palette: {
      primary: 0xde9446,
      secondary: 0xfaf5e9,
      accent: 0xb86f2c,
      innerEar: 0xf3bab9,
      eye: 0x2b211d,
      eyeHighlight: 0xffffff,
      nose: 0x261f1f,
      collar: 0xc94740,
      bell: 0xf3d066,
    },
    proportions: {
      u: 0.021,
      bodyW: 15,
      bodyH: 11.5,
      bodyL: 29,
      headW: 13,
      headH: 11,
      headL: 11.8,
      legW: 3.8,
      legH: 6.8,
      snoutW: 6,
      snoutH: 4.2,
      snoutL: 6,
      earStyle: 'corgi-big',
      tailStyle: 'corgi-nub',
      accessoryStyle: 'bone-tag',
      markPattern: 'corgi',
    },
  },
  {
    variantId: 'dog-retriever',
    species: 'dog',
    name: '金毛犬',
    subtitle: '温柔大金毛',
    styleTag: '暖系大型风',
    description:
      '精细切角体素金毛：高大舒展体态、暖麦金层次胸鬃、柔顺阶梯垂耳、羽毛长摆尾、温柔粉舌与复古棕皮校园徽章项圈。',
    palette: {
      primary: 0xe3b568,
      secondary: 0xf7e1ad,
      accent: 0xc28d40,
      innerEar: 0xdca95d,
      eye: 0x2d2219,
      eyeHighlight: 0xffffff,
      nose: 0x2e2320,
      collar: 0x7a482c,
      bell: 0xeecc6c,
      collarAccent: 0x59321d,
    },
    proportions: {
      u: 0.022,
      bodyW: 15.5,
      bodyH: 13.5,
      bodyL: 30,
      headW: 13.5,
      headH: 11.8,
      headL: 12.6,
      legW: 4.2,
      legH: 14,
      snoutW: 6.8,
      snoutH: 5,
      snoutL: 7.2,
      earStyle: 'floppy',
      tailStyle: 'retriever-long',
      accessoryStyle: 'medal-leather',
      fluffyNeck: true,
      markPattern: 'solid',
    },
  },
  {
    variantId: 'dog-husky',
    species: 'dog',
    name: '哈士奇',
    subtitle: '二哈学长',
    styleTag: '酷飒撞色风',
    description:
      '精细切角体素哈士奇：银灰雪白利落撞色、经典三把火面纹、冰蓝双眸、高立狼耳、镰刀大狼尾与活力橙户外扣项圈。',
    palette: {
      primary: 0x6b7580,
      secondary: 0xf5f7f9,
      accent: 0x3e4650,
      innerEar: 0xe6e8ec,
      eye: 0x54c1ef,
      eyeHighlight: 0xffffff,
      nose: 0x25272c,
      collar: 0xdc6834,
      bell: 0xdce4ec,
      collarAccent: 0x9b451f,
    },
    proportions: {
      u: 0.022,
      bodyW: 15,
      bodyH: 13,
      bodyL: 29,
      headW: 13.2,
      headH: 11.6,
      headL: 12.2,
      legW: 4.1,
      legH: 13.5,
      snoutW: 6.2,
      snoutH: 4.6,
      snoutL: 7,
      earStyle: 'husky-tall',
      tailStyle: 'husky-plume',
      accessoryStyle: 'adventure-buckle',
      fluffyNeck: true,
      markPattern: 'husky',
    },
  },
];

export function getPetVariantSpec(variantId: PetVariantId): PetVariantSpec {
  const found = PET_CATALOG.find((item) => item.variantId === variantId);
  if (!found) throw new Error(`Unknown pet variant: ${variantId}`);
  return found;
}

function buildTorso(spec: PetVariantSpec, m: VoxelPalette): THREE.Group {
  const p = spec.proportions;
  const t = createVoxelPart(p.u);
  const torsoY = p.legH + p.bodyH * 0.48;

  // Main beveled voxel torso (crisp chamfered edges instead of a raw single brick)
  t.bevel(p.bodyW, p.bodyH, p.bodyL, 0, torsoY, 0, m.primary, 1);

  // Sculpted chest prominence & cream underbelly
  t.bevel(
    p.bodyW * 0.78,
    p.bodyH * 0.44,
    p.bodyL * 0.78,
    0,
    torsoY - p.bodyH * 0.34,
    0.5,
    m.secondary,
    0.7,
  );
  t.bevel(
    p.bodyW * 0.72,
    p.bodyH * 0.66,
    p.bodyL * 0.24,
    0,
    torsoY - p.bodyH * 0.06,
    p.bodyL * 0.42,
    m.secondary,
    0.7,
  );

  // Clean voxel neck bridge connecting chest to head
  const neckW = p.bodyW * 0.56;
  t.bevel(neckW, 4.2, 5.2, 0, torsoY + p.bodyH * 0.36, p.bodyL * 0.37, m.primary, 0.6);
  t.v(neckW * 0.78, 3.2, 1.8, 0, torsoY + p.bodyH * 0.26, p.bodyL * 0.45, m.secondary);

  // Stepped fluffy neck ruff for Ragdoll / Shiba / Retriever / Husky
  if (p.fluffyNeck) {
    t.bevel(
      p.bodyW * 0.96,
      p.bodyH * 0.52,
      4.4,
      0,
      torsoY + p.bodyH * 0.14,
      p.bodyL * 0.38,
      m.secondary,
      0.8,
    );
    t.v(
      p.bodyW * 0.68,
      p.bodyH * 0.36,
      2.2,
      0,
      torsoY + p.bodyH * 0.04,
      p.bodyL * 0.48,
      m.secondary,
    );
  }

  // Breed-specific crisp voxel coat markings
  switch (p.markPattern) {
    case 'tabby': {
      for (const zOff of [-6, -0.5, 5]) {
        t.v(p.bodyW + 0.3, 2.4, 2.4, 0, torsoY + p.bodyH * 0.34, zOff, m.accent);
        t.v(p.bodyW - 1.6, 1.4, 2.4, 0, torsoY + p.bodyH * 0.48, zOff, m.accent);
      }
      t.v(2.6, 1.2, p.bodyL * 0.76, 0, torsoY + p.bodyH * 0.5, -0.5, m.accent);
      break;
    }
    case 'calico': {
      t.v(p.bodyW * 0.56, p.bodyH * 0.54, 7.5, p.bodyW * 0.24, torsoY + p.bodyH * 0.2, 3, m.mark);
      t.v(
        p.bodyW * 0.54,
        p.bodyH * 0.52,
        7,
        -p.bodyW * 0.25,
        torsoY + p.bodyH * 0.22,
        -4.5,
        m.accent,
      );
      t.v(p.bodyW * 0.42, p.bodyH * 0.38, 5, p.bodyW * 0.28, torsoY + p.bodyH * 0.08, -6.5, m.mark);
      break;
    }
    case 'tuxedo': {
      // Crisp white formal V-bib on chest + darker saddle
      t.v(
        p.bodyW * 0.48,
        p.bodyH * 0.52,
        2.2,
        0,
        torsoY - p.bodyH * 0.06,
        p.bodyL * 0.46,
        m.secondary,
      );
      t.v(
        p.bodyW * 0.28,
        p.bodyH * 0.26,
        2.2,
        0,
        torsoY - p.bodyH * 0.32,
        p.bodyL * 0.45,
        m.secondary,
      );
      t.v(p.bodyW * 0.72, 1.6, p.bodyL * 0.62, 0, torsoY + p.bodyH * 0.46, -1, m.accent);
      break;
    }
    case 'colorpoint': {
      t.bevel(p.bodyW * 0.84, 2.4, p.bodyL * 0.62, 0, torsoY + p.bodyH * 0.42, -1, m.mark, 0.6);
      break;
    }
    case 'shiba': {
      t.bevel(p.bodyW * 0.82, 2.2, p.bodyL * 0.6, 0, torsoY + p.bodyH * 0.42, -1, m.accent, 0.6);
      break;
    }
    case 'corgi': {
      // Broad white shoulder collar band
      t.bevel(p.bodyW + 0.4, p.bodyH * 0.78, 4.4, 0, torsoY - 0.2, p.bodyL * 0.3, m.secondary, 0.6);
      // Iconic sculpted Corgi fluffy white rump (two cute rounded voxel cheeks!)
      for (const side of [-1, 1]) {
        t.bevel(
          p.bodyW * 0.46,
          p.bodyH * 0.72,
          4.2,
          side * p.bodyW * 0.24,
          torsoY - 0.3,
          -p.bodyL * 0.46,
          m.secondary,
          0.7,
        );
      }
      break;
    }
    case 'husky': {
      t.bevel(p.bodyW * 0.84, 3.6, p.bodyL * 0.74, 0, torsoY + p.bodyH * 0.38, -1, m.accent, 0.7);
      t.v(
        p.bodyW + 0.2,
        p.bodyH * 0.44,
        p.bodyL * 0.68,
        0,
        torsoY - p.bodyH * 0.22,
        1,
        m.secondary,
      );
      break;
    }
    case 'solid':
    default: {
      t.bevel(p.bodyW * 0.8, 2.2, p.bodyL * 0.66, 0, torsoY + p.bodyH * 0.42, 0, m.accent, 0.6);
      // Feathered golden chest fur steps
      t.v(p.bodyW * 0.56, p.bodyH * 0.46, 2.2, 0, torsoY - 1.2, p.bodyL * 0.48, m.primaryLight);
      break;
    }
  }

  // Bespoke voxel collar & accessory
  const collarY = torsoY + p.bodyH * 0.2;
  const collarZ = p.bodyL * 0.43;
  const collarW = p.bodyW * 0.72;
  t.v(collarW, 1.8, 4.2, 0, collarY, collarZ - 0.6, m.collar);

  const frontY = collarY - 1.4;
  const frontZ = collarZ + 1.8;
  switch (p.accessoryStyle) {
    case 'bell-ribbon': {
      t.bevel(2.2, 2.2, 2.2, 0, frontY - 0.5, frontZ + 0.5, m.metal, 0.4);
      t.v(1.2, 0.5, 0.6, 0, frontY - 1.2, frontZ + 1.5, m.mouth);
      break;
    }
    case 'floral-bow': {
      t.v(2.0, 1.5, 1.0, -1.6, frontY, frontZ + 0.4, m.collar);
      t.v(2.0, 1.5, 1.0, 1.6, frontY, frontZ + 0.4, m.collar);
      t.v(1.2, 1.2, 1.2, 0, frontY, frontZ + 0.6, m.metal);
      break;
    }
    case 'bowtie': {
      t.v(2.2, 1.8, 1.0, -1.8, frontY + 0.3, frontZ + 0.5, m.collar);
      t.v(2.2, 1.8, 1.0, 1.8, frontY + 0.3, frontZ + 0.5, m.collar);
      t.v(1.3, 1.3, 1.2, 0, frontY + 0.3, frontZ + 0.7, m.collarAccent);
      break;
    }
    case 'pearl-velvet': {
      t.v(1.2, 1.0, 1.0, 0, frontY + 0.4, frontZ + 0.4, m.metal);
      t.bevel(2.0, 2.0, 2.0, 0, frontY - 0.8, frontZ + 0.6, m.metal, 0.4);
      break;
    }
    case 'bandana': {
      // Iconic stepped triangular Japanese Shiba bandana
      t.v(collarW * 0.92, 1.2, 1.4, 0, frontY + 0.8, frontZ + 0.2, m.collarAccent);
      t.v(collarW * 0.78, 1.8, 1.2, 0, frontY - 0.5, frontZ + 0.3, m.collar);
      t.v(collarW * 0.52, 1.8, 1.2, 0, frontY - 2.1, frontZ + 0.2, m.collar);
      t.v(collarW * 0.26, 1.5, 1.2, 0, frontY - 3.5, frontZ + 0.1, m.collar);
      t.bevel(1.8, 1.8, 1.8, 0, frontY + 0.2, frontZ + 1.1, m.metal, 0.3);
      break;
    }
    case 'bone-tag': {
      t.v(3.2, 1.1, 0.8, 0, frontY - 0.6, frontZ + 0.5, m.metal);
      for (const sx of [-1.5, 1.5]) {
        t.v(1.0, 1.8, 0.8, sx, frontY - 0.6, frontZ + 0.5, m.metal);
      }
      break;
    }
    case 'medal-leather': {
      t.v(1.4, 2.0, 1.6, 0, frontY + 0.8, frontZ + 0.2, m.collarAccent);
      t.bevel(2.4, 2.4, 0.9, 0, frontY - 0.8, frontZ + 0.6, m.metal, 0.4);
      break;
    }
    case 'adventure-buckle': {
      t.v(2.6, 1.8, 1.2, 0, frontY + 0.5, frontZ + 0.4, m.metal);
      t.v(1.8, 1.8, 0.9, 0, frontY - 1.1, frontZ + 0.6, m.metal);
      break;
    }
  }

  return t.finish();
}

function buildHead(spec: PetVariantSpec, m: VoxelPalette): THREE.Group {
  const p = spec.proportions;
  const h = createVoxelPart(p.u);
  const cy = p.headH * 0.34;
  const cz = p.headL * 0.22;

  // Main beveled voxel cranium
  h.bevel(p.headW, p.headH, p.headL, 0, cy, cz, m.primary, 1);

  // Puffy stepped cheeks on left & right (adds adorable width & facial warmth)
  const cheekMat =
    p.markPattern === 'shiba' ||
    p.markPattern === 'corgi' ||
    p.markPattern === 'husky' ||
    p.markPattern === 'tuxedo' ||
    p.markPattern === 'tabby'
      ? m.secondary
      : m.primary;
  for (const side of [-1, 1]) {
    h.v(
      2.2,
      p.headH * 0.44,
      p.headL * 0.54,
      side * (p.headW * 0.46),
      cy - p.headH * 0.16,
      cz + p.headL * 0.14,
      cheekMat,
    );
  }

  const faceZ = cz + p.headL * 0.5;

  // Breed-specific facial markings (clean pixel-grid aligned)
  if (p.markPattern === 'shiba') {
    h.v(p.headW * 0.86, p.headH * 0.42, 2.2, 0, cy - p.headH * 0.22, faceZ - 0.4, m.secondary);
    // Iconic Shiba oval "豆豆眉"
    for (const side of [-1, 1]) {
      h.v(1.8, 1.1, 0.8, side * p.headW * 0.22, cy + p.headH * 0.24, faceZ + 0.2, m.secondary);
    }
  } else if (p.markPattern === 'corgi') {
    h.v(p.headW * 0.84, p.headH * 0.4, 2.2, 0, cy - p.headH * 0.22, faceZ - 0.4, m.secondary);
    // Crisp white forehead blaze
    h.v(2.0, p.headH * 0.56, 0.9, 0, cy + p.headH * 0.16, faceZ + 0.1, m.secondary);
  } else if (p.markPattern === 'husky') {
    // Snowy face mask + dark wolf crown + classic "三把火" forehead flames
    h.v(p.headW * 0.88, p.headH * 0.54, 2.2, 0, cy - p.headH * 0.14, faceZ - 0.4, m.secondary);
    h.v(p.headW * 0.88, p.headH * 0.34, p.headL * 0.82, 0, cy + p.headH * 0.36, cz + 0.4, m.accent);
    h.v(1.6, 3.6, 0.9, 0, cy + p.headH * 0.26, faceZ + 0.2, m.secondary);
    for (const side of [-1, 1]) {
      h.v(1.2, 2.4, 0.9, side * 2.2, cy + p.headH * 0.22, faceZ + 0.2, m.secondary);
    }
  } else if (p.markPattern === 'colorpoint') {
    h.bevel(
      p.headW * 0.64,
      p.headH * 0.52,
      1.8,
      0,
      cy - p.headH * 0.04,
      faceZ - 0.2,
      m.accent,
      0.5,
    );
  } else if (p.markPattern === 'tuxedo') {
    h.v(p.headW * 0.62, p.headH * 0.34, 1.6, 0, cy - p.headH * 0.24, faceZ - 0.1, m.secondary);
    h.v(p.headW * 0.34, p.headH * 0.24, 1.6, 0, cy - p.headH * 0.02, faceZ - 0.1, m.secondary);
  } else if (p.markPattern === 'calico') {
    h.v(
      p.headW * 0.46,
      p.headH * 0.48,
      p.headL * 0.58,
      -p.headW * 0.26,
      cy + p.headH * 0.24,
      cz + 1.2,
      m.accent,
    );
    h.v(
      p.headW * 0.44,
      p.headH * 0.44,
      p.headL * 0.52,
      p.headW * 0.27,
      cy + p.headH * 0.26,
      cz + 1.2,
      m.mark,
    );
  } else if (p.markPattern === 'tabby') {
    // Classic tabby "M" forehead stripes
    h.v(1.1, 2.4, 0.8, 0, cy + p.headH * 0.28, faceZ + 0.1, m.accent);
    for (const side of [-1, 1]) {
      h.v(1.0, 2.0, 0.8, side * 1.9, cy + p.headH * 0.26, faceZ + 0.1, m.accent);
    }
  }

  // Sculpted voxel snout, nose, mouth, whiskers (cat) or tongue (dog)
  const snoutZ = faceZ + p.snoutL * 0.46;
  const snoutY = cy - p.headH * 0.18;
  const snoutMat =
    p.markPattern === 'colorpoint'
      ? m.accent
      : p.markPattern === 'solid'
        ? m.primaryLight
        : m.secondary;

  if (spec.species === 'cat') {
    // Cute twin whisker pads + small nose + chin + crisp voxel whiskers
    for (const side of [-1, 1]) {
      h.v(
        p.snoutW * 0.48,
        p.snoutH * 0.72,
        p.snoutL,
        side * (p.snoutW * 0.24),
        snoutY,
        snoutZ,
        snoutMat,
      );
    }
    h.v(
      p.snoutW * 0.56,
      p.snoutH * 0.42,
      p.snoutL * 0.7,
      0,
      snoutY - p.snoutH * 0.42,
      snoutZ - 0.2,
      snoutMat,
    );
    // Tiny nose & philtrum
    h.v(1.6, 1.0, 1.0, 0, snoutY + p.snoutH * 0.34, snoutZ + p.snoutL * 0.45, m.nose);
    h.v(0.6, 0.9, 0.5, 0, snoutY - 0.1, snoutZ + p.snoutL * 0.52, m.mouth);
    // Clean delicate voxel whiskers (2 per side, crisp & unobtrusive)
    for (const side of [-1, 1]) {
      h.v(2.8, 0.32, 0.32, side * (p.snoutW * 0.5 + 1.3), snoutY + 0.4, snoutZ + 0.2, m.whisker);
      h.v(2.5, 0.32, 0.32, side * (p.snoutW * 0.5 + 1.15), snoutY - 0.45, snoutZ + 0.2, m.whisker);
    }
  } else {
    // Stepped voxel dog snout + nose bridge + dark nose + smile + cute pink tongue
    h.bevel(p.snoutW, p.snoutH, p.snoutL, 0, snoutY, snoutZ, snoutMat, 0.6);
    // Upper nose bridge blending cleanly into forehead
    h.v(
      p.snoutW * 0.62,
      p.snoutH * 0.44,
      p.snoutL * 0.76,
      0,
      snoutY + p.snoutH * 0.36,
      snoutZ - p.snoutL * 0.14,
      p.markPattern === 'solid' || p.markPattern === 'shiba' ? m.primary : snoutMat,
    );
    // Crisp sculpted dog nose
    h.bevel(
      p.snoutW * 0.4,
      p.snoutH * 0.38,
      1.5,
      0,
      snoutY + p.snoutH * 0.28,
      snoutZ + p.snoutL * 0.48,
      m.nose,
      0.3,
    );
    // Happy smile + cute pink tongue
    h.v(p.snoutW * 0.56, 0.55, 0.8, 0, snoutY - p.snoutH * 0.26, snoutZ + p.snoutL * 0.44, m.mouth);
    h.v(1.6, 1.6, 0.7, 0, snoutY - p.snoutH * 0.46, snoutZ + p.snoutL * 0.46, m.tongue);
  }

  // Crisp glossy pixel eyes with iris accent + white sparkle highlight
  const hasColoredIris =
    spec.variantId === 'cat-calico' ||
    spec.variantId === 'cat-tuxedo' ||
    spec.variantId === 'cat-ragdoll' ||
    spec.variantId === 'dog-husky';
  for (const side of [-1, 1]) {
    const ex = side * p.headW * 0.27;
    const ey = cy + p.headH * 0.06;
    const ez = faceZ + 0.15;
    h.v(1.9, 2.2, 0.8, ex, ey, ez, hasColoredIris ? m.eyeIris : m.eye);
    if (hasColoredIris) {
      h.v(1.0, 1.6, 0.5, ex, ey, ez + 0.35, m.eye);
    }
    h.v(0.7, 0.7, 0.4, ex - 0.42, ey + 0.52, ez + 0.52, m.eyeHighlight);
  }

  // Stepped pixel-art ears by breed style
  for (const side of [-1, 1]) {
    const earColor =
      p.markPattern === 'calico'
        ? side < 0
          ? m.accent
          : m.mark
        : p.markPattern === 'colorpoint' || p.markPattern === 'husky'
          ? m.accent
          : p.earStyle === 'floppy'
            ? m.accent
            : m.primary;

    if (p.earStyle === 'pointed-cat') {
      const ex = side * p.headW * 0.31;
      const ey = cy + p.headH * 0.5;
      const ez = cz + 0.4;
      h.v(3.4, 1.8, 2.4, ex, ey + 0.7, ez, earColor);
      h.v(2.4, 1.8, 2.0, ex + side * 0.15, ey + 2.3, ez, earColor);
      h.v(1.4, 1.4, 1.6, ex + side * 0.25, ey + 3.7, ez, earColor);
      // Recessed pink inner ear
      h.v(1.9, 1.5, 0.7, ex, ey + 0.9, ez + 1.0, m.innerEar);
      h.v(1.1, 1.2, 0.6, ex + side * 0.1, ey + 2.1, ez + 0.9, m.innerEar);
    } else if (p.earStyle === 'shiba-tri') {
      const ex = side * p.headW * 0.33;
      const ey = cy + p.headH * 0.5;
      const ez = cz + 0.8;
      h.v(3.8, 2.0, 2.6, ex, ey + 0.8, ez, earColor);
      h.v(2.8, 2.0, 2.2, ex + side * 0.15, ey + 2.6, ez + 0.3, earColor);
      h.v(1.6, 1.6, 1.6, ex + side * 0.25, ey + 4.2, ez + 0.5, earColor);
      h.v(2.0, 1.8, 0.7, ex, ey + 1.1, ez + 1.1, m.innerEar);
      h.v(1.2, 1.4, 0.6, ex + side * 0.1, ey + 2.4, ez + 1.2, m.innerEar);
    } else if (p.earStyle === 'corgi-big') {
      // Iconic big wide-set Corgi fox ears!
      const ex = side * p.headW * 0.38;
      const ey = cy + p.headH * 0.48;
      const ez = cz + 0.2;
      h.v(4.8, 2.2, 2.4, ex, ey + 1.0, ez, earColor);
      h.v(4.2, 2.4, 2.2, ex + side * 0.5, ey + 3.1, ez, earColor);
      h.v(3.2, 2.2, 1.8, ex + side * 0.9, ey + 5.2, ez, earColor);
      h.v(2.0, 1.6, 1.5, ex + side * 1.1, ey + 6.9, ez, earColor);
      // Pink inner ear
      h.v(3.0, 2.2, 0.7, ex + side * 0.3, ey + 1.5, ez + 1.0, m.innerEar);
      h.v(2.2, 2.2, 0.7, ex + side * 0.7, ey + 3.6, ez + 0.9, m.innerEar);
      h.v(1.2, 1.4, 0.6, ex + side * 0.9, ey + 5.2, ez + 0.8, m.innerEar);
    } else if (p.earStyle === 'husky-tall') {
      const ex = side * p.headW * 0.29;
      const ey = cy + p.headH * 0.5;
      const ez = cz + 0.4;
      h.v(3.6, 2.0, 2.4, ex, ey + 0.9, ez, earColor);
      h.v(2.8, 2.2, 2.2, ex + side * 0.1, ey + 2.9, ez, earColor);
      h.v(2.0, 2.0, 1.8, ex + side * 0.15, ey + 4.8, ez, earColor);
      h.v(1.2, 1.4, 1.4, ex + side * 0.2, ey + 6.3, ez, earColor);
      // Snowy inner ear
      h.v(2.0, 2.0, 0.7, ex, ey + 1.3, ez + 1.0, m.secondary);
      h.v(1.3, 2.0, 0.6, ex + side * 0.1, ey + 3.2, ez + 0.9, m.secondary);
    } else if (p.earStyle === 'floppy') {
      // Soft stepped drooping Golden Retriever ears hugging the sides of the head
      const ex = side * (p.headW * 0.5 + 1.1);
      const ey = cy + p.headH * 0.12;
      const ez = cz + 0.6;
      h.v(2.2, 3.0, 4.4, ex, ey + 1.4, ez, earColor);
      h.v(2.4, 3.6, 4.0, ex + side * 0.4, ey - 1.5, ez + 0.2, earColor);
      h.v(2.0, 2.4, 3.2, ex + side * 0.5, ey - 4.1, ez + 0.4, m.primary);
    }
  }

  return h.finish();
}

function buildTail(
  spec: PetVariantSpec,
  m: VoxelPalette,
): { group: THREE.Group; baseRotX: number } {
  const p = spec.proportions;
  const tail = createVoxelPart(p.u);
  let baseRotX: number;

  switch (p.tailStyle) {
    case 'cat-up': {
      // Cohesive stepped S-curve upright cat tail (single pivot!)
      const isTabby = p.markPattern === 'tabby';
      const isCalico = p.markPattern === 'calico';
      const isTuxedo = p.markPattern === 'tuxedo';
      tail.v(2.5, 4.2, 2.5, 0, 2.0, -0.3, isCalico ? m.accent : m.primary);
      tail.v(2.4, 4.2, 2.4, 0, 5.8, -0.8, isTabby ? m.accent : m.primary);
      tail.v(2.2, 4.0, 2.2, 0, 9.4, -0.4, isCalico ? m.mark : m.primary);
      tail.v(2.0, 3.4, 2.0, 0, 12.6, 0.7, isTabby ? m.accent : m.primary);
      tail.v(1.9, 2.6, 2.2, 0, 14.8, 2.0, isTuxedo || isTabby ? m.secondary : m.accent);
      baseRotX = -0.26;
      break;
    }
    case 'cat-fluffy': {
      // Plush stepped bottlebrush Ragdoll tail
      tail.bevel(4.2, 5.0, 4.2, 0, 2.4, -0.5, m.mark, 0.6);
      tail.bevel(4.8, 5.4, 4.8, 0, 6.8, -1.0, m.accent, 0.7);
      tail.bevel(4.2, 4.6, 4.2, 0, 11.2, -0.4, m.accent, 0.7);
      tail.bevel(3.0, 3.2, 3.0, 0, 14.4, 0.5, m.mark, 0.5);
      baseRotX = -0.42;
      break;
    }
    case 'shiba-curl': {
      // Iconic stepped cinnamon-roll curled Shiba tail resting cleanly over the back!
      tail.bevel(3.8, 4.4, 3.8, 0, 2.0, -0.4, m.primary, 0.6);
      tail.bevel(3.8, 4.0, 4.2, 0, 5.4, 0.6, m.primary, 0.6);
      tail.bevel(3.6, 3.4, 4.6, 0, 7.2, 3.2, m.primary, 0.6);
      tail.v(3.0, 2.4, 3.2, 0, 5.6, 4.4, m.secondary);
      baseRotX = -0.1;
      break;
    }
    case 'corgi-nub': {
      // Adorable fluffy white bunny-puff nub tail
      tail.bevel(3.6, 3.4, 3.4, 0, 1.6, -0.6, m.secondary, 0.6);
      tail.v(2.2, 2.0, 1.8, 0, 2.6, -1.6, m.secondary);
      baseRotX = -0.32;
      break;
    }
    case 'retriever-long': {
      // Gently sloped feathered golden voxel tail
      tail.v(3.4, 4.4, 3.4, 0, 2.0, -0.4, m.primary);
      tail.v(3.2, 4.8, 3.2, 0, 6.2, -0.8, m.primary);
      tail.v(2.6, 4.6, 2.6, 0, 10.4, -0.6, m.primary);
      tail.v(2.0, 3.6, 2.0, 0, 14.0, 0.1, m.secondary);
      // Soft lighter feathered underside fringe
      tail.v(2.2, 8.2, 1.6, 0, 7.6, 0.9, m.secondary);
      baseRotX = -0.92;
      break;
    }
    case 'husky-plume':
    default: {
      // Sickle-curved wolf brush tail (dark top, snowy white underside & tip)
      tail.bevel(4.0, 4.8, 4.0, 0, 2.2, -0.6, m.accent, 0.6);
      tail.bevel(4.4, 5.2, 4.4, 0, 6.6, -1.0, m.accent, 0.6);
      tail.bevel(3.8, 4.6, 4.0, 0, 10.8, 0.2, m.primary, 0.6);
      tail.bevel(3.0, 3.4, 3.4, 0, 13.6, 2.0, m.secondary, 0.5);
      tail.v(3.0, 8.6, 2.0, 0, 7.4, 1.2, m.secondary);
      baseRotX = -0.38;
      break;
    }
  }

  return { group: tail.finish(), baseRotX };
}

function buildLeg(
  spec: PetVariantSpec,
  m: VoxelPalette,
  x: number,
  z: number,
  isFront: boolean,
): THREE.Group {
  const p = spec.proportions;
  const leg = createVoxelPart(p.u);

  const upperMat =
    p.markPattern === 'corgi' || p.markPattern === 'husky'
      ? m.secondary
      : p.markPattern === 'calico' && !isFront && x < 0
        ? m.accent
        : m.primary;
  const pawMat = p.markPattern === 'colorpoint' ? m.accent : m.secondary;

  // Upper shoulder / thigh block
  leg.v(
    p.legW * (isFront ? 1.12 : 1.2),
    p.legH * 0.38,
    p.legW * (isFront ? 1.15 : 1.28),
    0,
    -p.legH * 0.19,
    isFront ? 0 : -0.25,
    upperMat,
  );
  // Slim lower leg shaft
  leg.v(p.legW * 0.92, p.legH * 0.42, p.legW * 0.92, 0, -p.legH * 0.56, 0, upperMat);
  // Crisp white sock / glove cuff
  leg.v(p.legW * 0.96, p.legH * 0.18, p.legW * 0.98, 0, -p.legH * 0.8, 0.1, pawMat);
  // Stepped forward-jutting voxel paw resting cleanly at y = -p.legH
  const pawH = Math.max(1.5, p.legH * 0.18);
  leg.bevel(
    p.legW * 1.08,
    pawH,
    p.legW * 1.28,
    0,
    -p.legH + pawH * 0.5,
    p.legW * 0.18,
    pawMat,
    0.35,
  );

  const pivot = leg.finish();
  pivot.position.set(x * p.u, p.legH * p.u, z * p.u);
  return pivot;
}

export function createCatalogPetVisual(variantId: PetVariantId): PetVisual {
  const spec = getPetVariantSpec(variantId);
  const p = spec.proportions;
  const m = createVoxelPalette({
    ...spec.palette,
    whisker: spec.variantId === 'cat-tuxedo' ? 0xf5f4ef : 0x5c514b,
  });

  const root = new THREE.Group();
  root.name = `pet-${spec.variantId}`;
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const torsoY = p.legH + p.bodyH * 0.48;
  bodyRoot.add(buildTorso(spec, m));

  const head = buildHead(spec, m);
  head.position.set(0, (torsoY + p.bodyH * 0.36) * p.u, p.bodyL * 0.44 * p.u);
  bodyRoot.add(head);

  const builtTail = buildTail(spec, m);
  const tail = builtTail.group;
  tail.position.set(0, (torsoY + p.bodyH * 0.2) * p.u, -p.bodyL * 0.46 * p.u);
  tail.rotation.x = builtTail.baseRotX;
  bodyRoot.add(tail);

  const legX = p.bodyW * 0.32;
  const legFrontZ = p.bodyL * 0.31;
  const legBackZ = -p.bodyL * 0.31;
  const frontLeft = buildLeg(spec, m, -legX, legFrontZ, true);
  const frontRight = buildLeg(spec, m, legX, legFrontZ, true);
  const backLeft = buildLeg(spec, m, -legX, legBackZ, false);
  const backRight = buildLeg(spec, m, legX, legBackZ, false);
  bodyRoot.add(frontLeft, frontRight, backLeft, backRight);

  root.traverse((object) => object.layers.enable(1));

  const anchors: PetAnchors = {
    foot: [0, 0, 0],
    head: [
      0,
      (torsoY + p.bodyH * 0.36 + p.headH * 0.44) * p.u,
      (p.bodyL * 0.44 + p.headL * 0.32) * p.u,
    ],
    frontPaw: [legX * p.u, p.legH * 0.45 * p.u, (legFrontZ + p.legW) * p.u],
  };

  const baseHeadY = head.position.y;
  const baseBodyY = bodyRoot.position.y;
  const baseTailRotX = builtTail.baseRotX;

  return {
    id: spec.species,
    group: root,
    anchors,
    setPose(pose: PetPose, phase: number) {
      bodyRoot.position.y = baseBodyY;
      bodyRoot.rotation.set(0, 0, 0);
      head.position.y = baseHeadY;
      head.rotation.set(0, 0, 0);
      tail.rotation.set(baseTailRotX, 0, 0);
      frontLeft.rotation.set(0, 0, 0);
      frontRight.rotation.set(0, 0, 0);
      backLeft.rotation.set(0, 0, 0);
      backRight.rotation.set(0, 0, 0);

      switch (pose) {
        case 'walk': {
          const swing = Math.sin(phase) * 0.54;
          frontLeft.rotation.x = swing;
          backRight.rotation.x = swing;
          frontRight.rotation.x = -swing;
          backLeft.rotation.x = -swing;
          bodyRoot.position.y = baseBodyY + Math.abs(Math.sin(phase)) * 0.015;
          tail.rotation.z = Math.sin(phase * 1.4) * 0.24;
          break;
        }
        case 'eat': {
          head.rotation.x = 0.52 + Math.sin(phase * 3.2) * 0.14;
          head.position.y = baseHeadY - 0.06;
          tail.rotation.z = Math.sin(phase * 3) * 0.28;
          break;
        }
        case 'stroke': {
          bodyRoot.position.y = baseBodyY + Math.abs(Math.sin(phase * 2.2)) * 0.022;
          head.rotation.z = Math.sin(phase * 2.1) * 0.22;
          tail.rotation.z = Math.sin(phase * 4.2) * 0.36;
          break;
        }
        case 'head-bump': {
          head.rotation.x = -0.2 + Math.sin(phase * 3.6) * 0.3;
          bodyRoot.position.y = baseBodyY + Math.abs(Math.sin(phase * 3.6)) * 0.03;
          tail.rotation.z = Math.sin(phase * 4.4) * 0.38;
          break;
        }
        case 'high-five': {
          bodyRoot.rotation.x = -0.1;
          bodyRoot.position.y = baseBodyY + 0.026;
          frontRight.rotation.x = -1.25 + Math.sin(phase * 4) * 0.2;
          head.rotation.x = -0.12;
          tail.rotation.z = Math.sin(phase * 4.8) * 0.42;
          break;
        }
        case 'photo': {
          head.rotation.z = spec.species === 'cat' ? 0.15 : -0.15;
          tail.rotation.z = Math.sin(phase * 2.0) * 0.24;
          break;
        }
        case 'idle':
        default: {
          bodyRoot.position.y = baseBodyY + Math.sin(phase * 0.85) * 0.007;
          tail.rotation.z = Math.sin(phase * 1.2) * 0.18;
          break;
        }
      }
    },
    setVisible(visible: boolean) {
      root.visible = visible;
    },
  };
}
