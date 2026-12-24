import * as THREE from 'three';
import { createBlockMesh } from './BlockMesh';
import { glossyPaint, mattePaint, metalPaint } from './PetModelBuilder';

export type WalkerInteraction = 'none' | 'eat' | 'stroke' | 'head-bump' | 'high-five' | 'photo';

export type PlayerAvatarId =
  'girl-linxi' | 'girl-suwan' | 'girl-xiaotao' | 'boy-chenyu' | 'boy-linmo' | 'boy-luoyang';

export type PlayerGender = 'female' | 'male';

export interface PlayerAvatarPalette {
  skin: string;
  hair: string;
  hairShade: string;
  eye: string;
  eyeLight: string;
  blush: string;
  accent: string;
  innerShirt: string;
  bottom: string;
  socks: string;
  shoe: string;
  sole: string;
  bag: string;
  bagAccent: string;
}

export interface PlayerAvatarSpec {
  id: PlayerAvatarId;
  name: string;
  gender: PlayerGender;
  styleTitle: string;
  tags: readonly [string, string];
  description: string;
  hairStyle:
    | 'high-ponytail'
    | 'long-straight'
    | 'twin-buns'
    | 'fluffy-crop'
    | 'parted-scholar'
    | 'wavy-wolf';
  bottomStyle:
    | 'pleated-skirt'
    | 'midi-skirt'
    | 'denim-culottes'
    | 'straight-trousers'
    | 'slim-slacks'
    | 'cargo-joggers';
  bagStyle:
    'school-pack' | 'canvas-tote' | 'mini-crossbody' | 'campus-pack' | 'messenger' | 'chest-sling';
  accessory:
    | 'ribbon-tie'
    | 'gold-glasses-scarf'
    | 'mint-hairpins'
    | 'layered-tee'
    | 'silver-glasses-collar'
    | 'retro-headphones';
  palette: PlayerAvatarPalette;
}

export const DEFAULT_PLAYER_AVATAR_ID: PlayerAvatarId = 'girl-linxi';

export const PLAYER_AVATARS: readonly PlayerAvatarSpec[] = [
  {
    id: 'girl-linxi',
    name: '形象1',
    gender: 'female',
    styleTitle: '元气高马尾 · 奶油学院风',
    tags: ['高马尾', '百褶裙'],
    description: '暖茶栗色空气刘海与动态高马尾，搭配水手领绯红领结、百褶裙与乐福鞋，清爽元气。',
    hairStyle: 'high-ponytail',
    bottomStyle: 'pleated-skirt',
    bagStyle: 'school-pack',
    accessory: 'ribbon-tie',
    palette: {
      skin: '#fce0cc',
      hair: '#5c3c31',
      hairShade: '#422820',
      eye: '#5a3629',
      eyeLight: '#c48660',
      blush: '#f59e9d',
      accent: '#d45a68',
      innerShirt: '#fffdf9',
      bottom: '#35455e',
      socks: '#fbf8f3',
      shoe: '#6e4435',
      sole: '#f3ece0',
      bag: '#8f4d46',
      bagAccent: '#e2b274',
    },
  },
  {
    id: 'girl-suwan',
    name: '形象2',
    gender: 'female',
    styleTitle: '温婉黑长直 · 法式书卷风',
    tags: ['金丝眼镜', '黑长直'],
    description: '丝缎乌木长直发点缀珍珠发卡、细框金丝眼镜与针织围巾，自带图书馆温柔书卷气。',
    hairStyle: 'long-straight',
    bottomStyle: 'midi-skirt',
    bagStyle: 'canvas-tote',
    accessory: 'gold-glasses-scarf',
    palette: {
      skin: '#fde6d6',
      hair: '#242530',
      hairShade: '#171820',
      eye: '#344157',
      eyeLight: '#7b93b5',
      blush: '#f6adb0',
      accent: '#d4af6a',
      innerShirt: '#faf3e8',
      bottom: '#65514c',
      socks: '#f7f2ea',
      shoe: '#473430',
      sole: '#e8dfd1',
      bag: '#efe6d5',
      bagAccent: '#967258',
    },
  },
  {
    id: 'girl-xiaotao',
    name: '形象3',
    gender: 'female',
    styleTitle: '俏皮双丸子 · 甜酷多巴胺',
    tags: ['双丸子头', '高帮帆布'],
    description: '焦糖橘棕饱满双丸子配薄荷发卡与丹宁短裙，灵动俏皮的校园甜酷少女。',
    hairStyle: 'twin-buns',
    bottomStyle: 'denim-culottes',
    bagStyle: 'mini-crossbody',
    accessory: 'mint-hairpins',
    palette: {
      skin: '#fbd8c0',
      hair: '#965139',
      hairShade: '#703a28',
      eye: '#59352b',
      eyeLight: '#d48d68',
      blush: '#f5968f',
      accent: '#6cc2a6',
      innerShirt: '#fffdf8',
      bottom: '#517394',
      socks: '#fcf9f3',
      shoe: '#3f5970',
      sole: '#f8f4ec',
      bag: '#e08f70',
      bagAccent: '#f5d6b0',
    },
  },
  {
    id: 'boy-chenyu',
    name: '形象4',
    gender: 'male',
    styleTitle: '清爽碎盖 · 阳光校草风',
    tags: ['蓬松碎盖', '复古板鞋'],
    description: '乌黑蓬松层次碎盖短发，叠穿白内搭与雾蓝休闲长裤，阳光干练的沙河工科少年。',
    hairStyle: 'fluffy-crop',
    bottomStyle: 'straight-trousers',
    bagStyle: 'campus-pack',
    accessory: 'layered-tee',
    palette: {
      skin: '#f3cfb4',
      hair: '#272b36',
      hairShade: '#191c24',
      eye: '#2d3748',
      eyeLight: '#6b83a3',
      blush: '#e7a493',
      accent: '#5982b0',
      innerShirt: '#faf8f3',
      bottom: '#394b5e',
      socks: '#f2efe8',
      shoe: '#324354',
      sole: '#f4efe4',
      bag: '#3d5570',
      bagAccent: '#cf9760',
    },
  },
  {
    id: 'boy-linmo',
    name: '形象5',
    gender: 'male',
    styleTitle: '冷调微分 · 清冷学霸风',
    tags: ['银框眼镜', '微分碎发'],
    description: '冷雾蓝灰三七微分碎发搭配银丝细框眼镜、立领细领带与德训鞋，清冷克制。',
    hairStyle: 'parted-scholar',
    bottomStyle: 'slim-slacks',
    bagStyle: 'messenger',
    accessory: 'silver-glasses-collar',
    palette: {
      skin: '#f8dcc7',
      hair: '#3d4454',
      hairShade: '#292e3a',
      eye: '#384860',
      eyeLight: '#85a0bf',
      blush: '#eab1a4',
      accent: '#c0cad6',
      innerShirt: '#f7f9fb',
      bottom: '#2c323d',
      socks: '#e8ecf0',
      shoe: '#efeae0',
      sole: '#bfa588',
      bag: '#313740',
      bagAccent: '#9aa7b8',
    },
  },
  {
    id: 'boy-luoyang',
    name: '形象6',
    gender: 'male',
    styleTitle: '焦糖微卷 · 复古潮男风',
    tags: ['头戴耳机', '工装束脚'],
    description: '焦糖微卷短发配复古暖橙头戴耳机、叠穿帽兜与卡其工装束脚裤，自在松弛。',
    hairStyle: 'wavy-wolf',
    bottomStyle: 'cargo-joggers',
    bagStyle: 'chest-sling',
    accessory: 'retro-headphones',
    palette: {
      skin: '#ecc09e',
      hair: '#613e2e',
      hairShade: '#442a1e',
      eye: '#4f3325',
      eyeLight: '#c48358',
      blush: '#df9984',
      accent: '#e08b42',
      innerShirt: '#f7f2e8',
      bottom: '#736856',
      socks: '#f3ede2',
      shoe: '#423d3a',
      sole: '#f0e6d5',
      bag: '#3f4c4d',
      bagAccent: '#e08b42',
    },
  },
];

const AVATAR_MAP = new Map<string, PlayerAvatarSpec>(PLAYER_AVATARS.map((a) => [a.id, a]));

export function resolvePlayerAvatar(id?: string | null): PlayerAvatarSpec {
  if (id && AVATAR_MAP.has(id)) {
    return AVATAR_MAP.get(id)!;
  }
  return AVATAR_MAP.get(DEFAULT_PLAYER_AVATAR_ID)!;
}

export interface CampusWalkerHandle {
  group: THREE.Group;
  stride(phase: number, moving: boolean): void;
  setInteraction(action: WalkerInteraction, phase: number): void;
  setOutfitColors(jacketHex: string, trimHex?: string): void;
  setBaseModel(modelId: string): void;
  getBaseModelId(): PlayerAvatarId;
}

/** Fine voxel grid unit (1.5 cm per voxel) matching PetModelBuilder craft. */
const U = 0.015;

type BlockBuilder = ReturnType<typeof createBlockMesh>;

function toHexNum(hex: string): number {
  return new THREE.Color(hex).getHex();
}

function shiftHex(hex: string, factor: number): number {
  const c = new THREE.Color(hex);
  if (factor >= 0) {
    c.lerp(new THREE.Color(0xffffff), factor);
  } else {
    c.lerp(new THREE.Color(0x000000), -factor);
  }
  return c.getHex();
}

function vox(
  b: BlockBuilder,
  w: number,
  h: number,
  d: number,
  cx: number,
  cy: number,
  cz: number,
  mat: THREE.MeshStandardMaterial,
): void {
  b.box(w * U, h * U, d * U, cx * U, cy * U, cz * U, mat);
}

/**
 * 1-voxel chamfered block (pure box composition, zero spheres/cylinders).
 * Keeps the crisp voxel identity while softening harsh blocky corners.
 */
function bevelVox(
  b: BlockBuilder,
  w: number,
  h: number,
  d: number,
  cx: number,
  cy: number,
  cz: number,
  mat: THREE.MeshStandardMaterial,
  inset = 1,
): void {
  const i = Math.min(inset, Math.floor(Math.min(w, h, d) / 3));
  if (i <= 0) {
    vox(b, w, h, d, cx, cy, cz, mat);
    return;
  }
  vox(b, w - 2 * i, h, d - 2 * i, cx, cy, cz, mat);
  vox(b, w, h - 2 * i, d - 2 * i, cx, cy, cz, mat);
  vox(b, w - 2 * i, h - 2 * i, d, cx, cy, cz, mat);
}

interface AvatarMaterials {
  skin: THREE.MeshStandardMaterial;
  skinShade: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  hairShade: THREE.MeshStandardMaterial;
  hairLight: THREE.MeshStandardMaterial;
  eyeDark: THREE.MeshStandardMaterial;
  eyeIris: THREE.MeshStandardMaterial;
  eyeLight: THREE.MeshStandardMaterial;
  eyeWhite: THREE.MeshStandardMaterial;
  blush: THREE.MeshStandardMaterial;
  mouth: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  accentShade: THREE.MeshStandardMaterial;
  innerShirt: THREE.MeshStandardMaterial;
  bottom: THREE.MeshStandardMaterial;
  bottomShade: THREE.MeshStandardMaterial;
  socks: THREE.MeshStandardMaterial;
  shoe: THREE.MeshStandardMaterial;
  shoeShade: THREE.MeshStandardMaterial;
  sole: THREE.MeshStandardMaterial;
  bag: THREE.MeshStandardMaterial;
  bagShade: THREE.MeshStandardMaterial;
  bagAccent: THREE.MeshStandardMaterial;
  goldMetal: THREE.MeshStandardMaterial;
  silverMetal: THREE.MeshStandardMaterial;
  pearl: THREE.MeshStandardMaterial;
  jacket: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
}

interface RigParts {
  bodyRoot: THREE.Group;
  torsoGroup: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  hairTailPivot: THREE.Group | null;
  baseBodyY: number;
  baseHeadY: number;
}

function createMaterials(
  spec: PlayerAvatarSpec,
  jacketMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
): AvatarMaterials {
  const p = spec.palette;
  return {
    skin: mattePaint(toHexNum(p.skin)),
    skinShade: mattePaint(shiftHex(p.skin, -0.1)),
    hair: mattePaint(toHexNum(p.hair)),
    hairShade: mattePaint(toHexNum(p.hairShade)),
    hairLight: mattePaint(shiftHex(p.hair, 0.2)),
    eyeDark: glossyPaint(0x1a171c),
    eyeIris: glossyPaint(toHexNum(p.eye)),
    eyeLight: glossyPaint(toHexNum(p.eyeLight)),
    eyeWhite: glossyPaint(0xffffff),
    blush: mattePaint(toHexNum(p.blush)),
    mouth: mattePaint(0xc9746f),
    accent: mattePaint(toHexNum(p.accent)),
    accentShade: mattePaint(shiftHex(p.accent, -0.18)),
    innerShirt: mattePaint(toHexNum(p.innerShirt)),
    bottom: mattePaint(toHexNum(p.bottom)),
    bottomShade: mattePaint(shiftHex(p.bottom, -0.16)),
    socks: mattePaint(toHexNum(p.socks)),
    shoe: mattePaint(toHexNum(p.shoe)),
    shoeShade: mattePaint(shiftHex(p.shoe, -0.16)),
    sole: mattePaint(toHexNum(p.sole)),
    bag: mattePaint(toHexNum(p.bag)),
    bagShade: mattePaint(shiftHex(p.bag, -0.16)),
    bagAccent: mattePaint(toHexNum(p.bagAccent)),
    goldMetal: metalPaint(0xdcb86a),
    silverMetal: metalPaint(0xcbd5e1),
    pearl: glossyPaint(0xfaf6ee),
    jacket: jacketMat,
    trim: trimMat,
  };
}

function buildVoxelFace(headB: BlockBuilder, spec: PlayerAvatarSpec, m: AvatarMaterials): void {
  const isGirl = spec.gender === 'female';
  // Head front face is at z = +9.5 (head depth = 19, centered at z = 0)
  const fz = 9.55;

  // Ears
  vox(headB, 2, 4, 2, -10.4, 9.5, 0.5, m.skin);
  vox(headB, 1.2, 2.2, 1.2, -10.5, 9.5, 1.0, m.skinShade);
  vox(headB, 2, 4, 2, 10.4, 9.5, 0.5, m.skin);
  vox(headB, 1.2, 2.2, 1.2, 10.5, 9.5, 1.0, m.skinShade);

  // Subtle eyebrows
  const browY = isGirl ? 13.4 : 13.6;
  const browH = isGirl ? 0.85 : 1.05;
  for (const side of [-1, 1]) {
    vox(headB, 3.8, browH, 0.6, side * 4.5, browY, fz, m.hairShade);
  }

  // Multi-pixel glossy anime-voxel eyes
  const eyeY = isGirl ? 9.7 : 10.1;
  const eyeH = isGirl ? 3.8 : 3.1;
  for (const side of [-1, 1]) {
    const ex = side * 4.5;
    // Sclera base
    vox(headB, 3.8, eyeH, 0.45, ex, eyeY, fz, m.eyeWhite);
    // Upper lash line
    vox(headB, 4.1, 0.85, 0.6, ex, eyeY + eyeH * 0.5 - 0.2, fz + 0.12, m.eyeDark);
    if (isGirl) {
      // Subtle winged outer lash pixel
      vox(headB, 0.9, 0.8, 0.55, ex + side * 2.25, eyeY + eyeH * 0.5 - 0.5, fz + 0.1, m.eyeDark);
    }
    // Colored iris block
    vox(headB, 2.5, eyeH - 0.7, 0.55, ex - side * 0.15, eyeY - 0.15, fz + 0.12, m.eyeIris);
    // Deep pupil center
    vox(headB, 1.5, eyeH - 1.5, 0.6, ex - side * 0.15, eyeY + 0.05, fz + 0.18, m.eyeDark);
    // Lower iris warm light pixel
    vox(headB, 2.1, 0.75, 0.58, ex - side * 0.15, eyeY - eyeH * 0.5 + 0.5, fz + 0.18, m.eyeLight);
    // Crisp glossy catchlight (upper-left)
    vox(headB, 0.95, 0.95, 0.65, ex - 0.75, eyeY + eyeH * 0.5 - 1.0, fz + 0.25, m.eyeWhite);
    // Secondary tiny sparkle
    if (isGirl) {
      vox(headB, 0.55, 0.55, 0.65, ex + 0.65, eyeY - 0.8, fz + 0.25, m.eyeWhite);
    }
  }

  // Tiny nose shadow pixel
  vox(headB, 1.0, 0.9, 0.65, 0, 7.6, fz + 0.1, m.skinShade);

  // Soft voxel blush cheeks
  const blushW = isGirl ? 2.8 : 2.1;
  const blushH = isGirl ? 1.2 : 0.9;
  for (const side of [-1, 1]) {
    vox(headB, blushW, blushH, 0.4, side * 6.4, 7.0, fz + 0.02, m.blush);
  }

  // Neat voxel smile
  if (isGirl) {
    vox(headB, 2.4, 0.75, 0.5, 0, 5.1, fz + 0.08, m.mouth);
    vox(headB, 0.65, 0.65, 0.5, -1.3, 5.45, fz + 0.08, m.mouth);
    vox(headB, 0.65, 0.65, 0.5, 1.3, 5.45, fz + 0.08, m.mouth);
  } else {
    vox(headB, 2.6, 0.7, 0.5, 0, 5.2, fz + 0.08, m.skinShade);
    vox(headB, 0.6, 0.55, 0.5, 1.35, 5.5, fz + 0.08, m.skinShade);
  }
}

function buildVoxelHair(
  headPivot: THREE.Group,
  headB: BlockBuilder,
  spec: PlayerAvatarSpec,
  m: AvatarMaterials,
): THREE.Group | null {
  let hairTailPivot: THREE.Group | null = null;

  // Base hair cap wrapping crown & upper back (chamfered voxel dome)
  bevelVox(headB, 22, 6, 21, 0, 17.5, -0.5, m.hair, 1);
  // Hair shine highlight band across crown
  vox(headB, 16, 1.2, 2.4, 0, 20.1, 4.5, m.hairLight);
  vox(headB, 12, 1.0, 1.6, 0, 20.2, 1.0, m.hairLight);

  // Upper back skull wrap
  vox(headB, 21, 11, 4, 0, 11.5, -9.2, m.hair);
  vox(headB, 19, 4, 3, 0, 4.5, -9.0, m.hairShade);

  // Side temple base coverage
  for (const side of [-1, 1]) {
    vox(headB, 2.4, 9, 13, side * 10.2, 13.0, -2.5, m.hair);
  }

  switch (spec.hairStyle) {
    case 'high-ponytail': {
      // Wispy air bangs with forehead gaps
      vox(headB, 3.6, 4.8, 2.2, -6.8, 15.2, 9.6, m.hair);
      vox(headB, 3.2, 4.0, 2.2, -2.6, 15.6, 9.9, m.hair);
      vox(headB, 3.2, 4.2, 2.2, 1.8, 15.5, 9.9, m.hair);
      vox(headB, 3.6, 4.9, 2.2, 6.4, 15.1, 9.6, m.hair);
      vox(headB, 2.2, 2.8, 1.8, -0.3, 16.4, 9.8, m.hairShade);
      // Cheek-framing side locks (鬓角)
      for (const side of [-1, 1]) {
        vox(headB, 2.6, 10.5, 3.2, side * 9.8, 9.2, 6.8, m.hair);
        vox(headB, 2.0, 4.5, 2.4, side * 9.5, 2.5, 6.4, m.hairShade);
      }
      // Cute ahoge (呆毛) on crown
      vox(headB, 1.6, 2.8, 1.6, -1.0, 21.8, 1.0, m.hair);
      vox(headB, 2.4, 1.4, 1.4, 0.6, 22.8, 1.0, m.hairLight);

      // Scrunchie / ribbon tie at upper back
      vox(headB, 5.2, 3.4, 3.2, 0, 16.8, -11.4, m.accent);
      vox(headB, 1.6, 4.2, 1.2, -1.8, 14.2, -12.4, m.accentShade);
      vox(headB, 1.6, 4.8, 1.2, 1.8, 13.8, -12.4, m.accent);

      // Swaying tiered voxel high ponytail
      hairTailPivot = new THREE.Group();
      hairTailPivot.position.set(0, 16.8 * U, -12.2 * U);
      headPivot.add(hairTailPivot);
      const tailB = createBlockMesh();
      bevelVox(tailB, 6.5, 6.5, 5.5, 0, -1.5, -2.2, m.hair, 1);
      vox(tailB, 5.5, 7.5, 4.5, 0, -7.2, -3.5, m.hair);
      vox(tailB, 4.2, 6.0, 3.6, 0, -12.8, -4.0, m.hairShade);
      vox(tailB, 2.6, 3.5, 2.4, 0, -16.8, -3.8, m.hairShade);
      vox(tailB, 4.4, 1.4, 1.2, 0, -3.5, -5.2, m.hairLight);
      hairTailPivot.add(tailB.finish(true));
      break;
    }

    case 'long-straight': {
      // Soft side-swept hime bangs
      vox(headB, 6.2, 4.4, 2.2, -6.0, 15.4, 9.7, m.hair);
      vox(headB, 4.8, 3.6, 2.2, -0.4, 16.0, 9.8, m.hair);
      vox(headB, 6.6, 4.8, 2.2, 5.8, 15.2, 9.7, m.hair);
      // Long sleek side locks framing cheeks
      for (const side of [-1, 1]) {
        vox(headB, 2.8, 14.0, 3.8, side * 10.1, 7.8, 5.8, m.hair);
        vox(headB, 2.4, 8.0, 3.2, side * 10.0, -2.0, 4.6, m.hairShade);
      }
      // Twin pearl hairpins on left temple
      vox(headB, 2.4, 0.9, 1.0, -7.4, 14.8, 10.7, m.goldMetal);
      vox(headB, 1.1, 1.1, 1.1, -6.0, 14.8, 10.8, m.pearl);
      vox(headB, 1.1, 1.1, 1.1, -8.5, 14.8, 10.8, m.pearl);

      // Flowing full-width stepped voxel long straight back hair
      hairTailPivot = new THREE.Group();
      hairTailPivot.position.set(0, 6.0 * U, -9.8 * U);
      headPivot.add(hairTailPivot);
      const tailB = createBlockMesh();
      vox(tailB, 21.0, 11.0, 4.2, 0, -5.0, -0.5, m.hair);
      vox(tailB, 19.6, 9.0, 3.6, 0, -13.5, -0.8, m.hair);
      vox(tailB, 17.4, 5.5, 2.8, 0, -19.5, -0.8, m.hairShade);
      // Glossy highlight strip on long back hair
      vox(tailB, 16.0, 1.3, 1.0, 0, -6.5, -2.6, m.hairLight);
      hairTailPivot.add(tailB.finish(true));
      break;
    }

    case 'twin-buns': {
      // Playful choppy bangs
      vox(headB, 4.2, 4.6, 2.2, -6.5, 15.2, 9.7, m.hair);
      vox(headB, 3.6, 3.8, 2.2, -2.0, 15.7, 9.9, m.hair);
      vox(headB, 3.6, 4.0, 2.2, 2.2, 15.6, 9.9, m.hair);
      vox(headB, 4.2, 4.6, 2.2, 6.6, 15.2, 9.7, m.hair);
      // Short bouncy cheek locks
      for (const side of [-1, 1]) {
        vox(headB, 2.6, 9.5, 3.2, side * 9.9, 9.6, 6.2, m.hair);
        vox(headB, 2.2, 3.2, 2.4, side * 9.8, 3.8, 5.5, m.hairShade);
      }
      // Twin chamfered voxel buns + mint ribbon wraps & dangling tails
      for (const side of [-1, 1]) {
        bevelVox(headB, 7.6, 7.6, 7.6, side * 9.8, 20.6, -2.5, m.hair, 1);
        vox(headB, 4.2, 1.4, 2.0, side * 9.8, 24.0, -1.5, m.hairLight);
        // Mint ribbon ring around bun base
        vox(headB, 8.2, 1.8, 8.2, side * 9.2, 17.6, -2.5, m.accent);
        // Ribbon tails
        vox(headB, 1.6, 5.2, 1.2, side * 12.2, 14.6, -3.5, m.accent);
        vox(headB, 1.4, 4.0, 1.2, side * 10.6, 15.0, -5.2, m.accentShade);
      }
      // Cute dual mint hairpins on right fringe
      vox(headB, 2.6, 0.9, 1.0, 6.2, 14.8, 10.8, m.accent);
      vox(headB, 2.2, 0.9, 1.0, 6.6, 13.5, 10.8, m.pearl);
      break;
    }

    case 'fluffy-crop': {
      // Textured layered fluffy fringe (碎盖)
      vox(headB, 4.4, 4.6, 2.4, -7.2, 15.3, 9.6, m.hair);
      vox(headB, 4.2, 5.2, 2.6, -2.8, 15.0, 10.0, m.hair);
      vox(headB, 4.0, 4.4, 2.4, 1.6, 15.5, 9.9, m.hair);
      vox(headB, 4.6, 5.0, 2.4, 6.4, 15.1, 9.7, m.hair);
      // Extra top volume blocks for airy silhouette
      bevelVox(headB, 19, 3.2, 18, 0, 20.4, 0.5, m.hair, 1);
      vox(headB, 4.0, 2.0, 4.0, -4.5, 21.4, 3.5, m.hairLight);
      vox(headB, 4.5, 1.8, 4.0, 3.5, 21.3, 2.5, m.hair);
      // Clean sideburns
      for (const side of [-1, 1]) {
        vox(headB, 2.2, 6.2, 3.2, side * 10.1, 10.8, 4.6, m.hairShade);
      }
      break;
    }

    case 'parted-scholar': {
      // Clean 3/7 comma-parted bangs revealing forehead on right-center
      vox(headB, 8.4, 5.2, 2.4, -5.6, 15.0, 9.8, m.hair);
      vox(headB, 3.6, 3.2, 2.2, -0.2, 16.4, 9.8, m.hair);
      vox(headB, 6.4, 4.6, 2.4, 6.4, 15.3, 9.7, m.hair);
      // Crisp comma tip curving inward
      vox(headB, 2.6, 2.4, 2.2, -2.0, 13.0, 10.0, m.hairShade);
      // Sleek tapered sides
      for (const side of [-1, 1]) {
        vox(headB, 2.0, 6.8, 3.6, side * 10.1, 11.2, 4.2, m.hair);
      }
      break;
    }

    case 'wavy-wolf': {
      // Tousled wavy wolf-cut bangs
      vox(headB, 4.6, 5.2, 2.6, -6.8, 14.8, 9.7, m.hair);
      vox(headB, 3.8, 4.2, 2.6, -2.4, 15.5, 10.0, m.hairLight);
      vox(headB, 4.4, 5.0, 2.6, 2.2, 15.0, 9.9, m.hair);
      vox(headB, 4.6, 5.4, 2.6, 6.8, 14.7, 9.7, m.hair);
      // Fluffy top curls
      vox(headB, 5.5, 2.6, 5.5, -4.5, 21.0, 1.5, m.hair);
      vox(headB, 5.5, 2.8, 5.5, 4.0, 21.1, 2.5, m.hairLight);
      vox(headB, 5.0, 2.2, 5.0, 0, 21.3, -2.5, m.hair);
      // Longer feathered wolf-cut side locks & flaring nape
      for (const side of [-1, 1]) {
        vox(headB, 2.6, 9.5, 3.6, side * 10.2, 9.5, 4.5, m.hair);
        vox(headB, 2.4, 4.0, 3.4, side * 10.6, 4.0, 2.0, m.hairShade);
      }
      vox(headB, 21.8, 5.5, 4.4, 0, 2.5, -9.4, m.hairShade);
      vox(headB, 22.8, 3.2, 3.6, 0, 0.2, -9.8, m.hair);
      break;
    }
  }

  return hairTailPivot;
}

function buildHeadAccessory(headB: BlockBuilder, spec: PlayerAvatarSpec, m: AvatarMaterials): void {
  const fz = 10.35;

  if (spec.accessory === 'gold-glasses-scarf' || spec.accessory === 'silver-glasses-collar') {
    const isGold = spec.accessory === 'gold-glasses-scarf';
    const frameMat = isGold ? m.goldMetal : m.silverMetal;
    const eyeY = spec.gender === 'female' ? 9.7 : 10.1;

    // Nose bridge
    vox(headB, 2.4, 0.65, 0.7, 0, eyeY + 0.5, fz, frameMat);

    // Open rectangular-voxel rims around each eye (never blocking the glossy eyes!)
    for (const side of [-1, 1]) {
      const cx = side * 4.5;
      // Top rim
      vox(headB, 5.4, 0.65, 0.75, cx, eyeY + 2.35, fz, frameMat);
      // Bottom rim (full for gold, subtle half-rim for silver)
      vox(headB, 5.2, isGold ? 0.6 : 0.45, 0.7, cx, eyeY - 2.15, fz, frameMat);
      // Inner vertical bar
      vox(headB, 0.6, 4.6, 0.7, cx - side * 2.4, eyeY + 0.1, fz, frameMat);
      // Outer vertical bar
      vox(headB, 0.6, 4.6, 0.7, cx + side * 2.4, eyeY + 0.1, fz, frameMat);
      // Side temples resting toward ears
      vox(headB, 0.6, 0.65, 10.0, side * 10.1, eyeY + 1.2, 5.5, frameMat);
    }
  }

  if (spec.accessory === 'retro-headphones') {
    // Sleek metallic voxel headband arching over crown
    vox(headB, 23.6, 1.8, 3.0, 0, 21.8, 0.2, m.silverMetal);
    vox(headB, 16.0, 1.0, 3.2, 0, 22.4, 0.2, m.bag);
    for (const side of [-1, 1]) {
      // Vertical arms down to ears
      vox(headB, 1.6, 11.2, 2.6, side * 11.4, 16.2, 0.2, m.silverMetal);
      // Ear cushions (dark foam) + retro warm orange outer earcups
      bevelVox(headB, 2.0, 7.0, 7.0, side * 11.2, 9.6, 0.4, m.bag, 1);
      bevelVox(headB, 2.4, 6.2, 6.2, side * 12.6, 9.6, 0.4, m.accent, 1);
      vox(headB, 0.8, 3.2, 3.2, side * 13.7, 9.6, 0.4, m.silverMetal);
    }
  }
}

function buildTorsoAndAccessories(
  torsoB: BlockBuilder,
  spec: PlayerAvatarSpec,
  m: AvatarMaterials,
): void {
  const isGirl = spec.gender === 'female';
  const torsoW = isGirl ? 16 : 18;
  const torsoH = isGirl ? 21 : 23;
  const torsoD = isGirl ? 10 : 11;

  // Main chamfered voxel jacket/top
  bevelVox(torsoB, torsoW, torsoH, torsoD, 0, torsoH * 0.5, 0, m.jacket, 1);

  // Inner shirt V-neck / crew reveal at upper front
  const fz = torsoD * 0.5;
  vox(torsoB, 6.4, 6.2, 1.2, 0, torsoH - 3.4, fz - 0.1, m.innerShirt);
  vox(torsoB, 4.2, 3.2, 1.3, 0, torsoH - 6.8, fz - 0.05, m.innerShirt);

  // Jacket lapel trim & center placket
  vox(torsoB, 1.6, 10.0, 1.2, -3.6, torsoH - 5.2, fz + 0.15, m.trim);
  vox(torsoB, 1.6, 10.0, 1.2, 3.6, torsoH - 5.2, fz + 0.15, m.trim);
  vox(torsoB, 1.4, torsoH - 7.0, 0.9, 0, (torsoH - 7.0) * 0.5 + 0.5, fz + 0.15, m.trim);
  // Subtle front buttons
  for (let b = 0; b < 3; b += 1) {
    vox(torsoB, 0.9, 0.9, 0.8, 0, torsoH - 9.2 - b * 3.4, fz + 0.45, m.pearl);
  }

  // Lower hem ribbing
  vox(torsoB, torsoW + 0.4, 2.2, torsoD + 0.4, 0, 1.2, 0, m.trim);

  // Side jacket pockets
  for (const side of [-1, 1]) {
    vox(torsoB, 3.6, 3.0, 0.8, side * (torsoW * 0.28), 5.0, fz + 0.2, m.trim);
  }

  // Character-specific outfit accessories on torso
  switch (spec.accessory) {
    case 'ribbon-tie': {
      // Sailor collar flap on back & shoulders with crisp white trim
      vox(torsoB, torsoW + 1.0, 2.2, torsoD + 1.2, 0, torsoH - 0.8, -0.3, m.trim);
      vox(torsoB, torsoW - 1.0, 6.8, 1.4, 0, torsoH - 4.2, -fz - 0.3, m.trim);
      vox(torsoB, torsoW - 2.6, 0.9, 0.8, 0, torsoH - 6.6, -fz - 0.85, m.innerShirt);
      // Crimson voxel bow & hanging ribbon tails on front
      vox(torsoB, 2.4, 2.2, 1.6, -2.0, torsoH - 5.6, fz + 0.8, m.accent);
      vox(torsoB, 2.4, 2.2, 1.6, 2.0, torsoH - 5.6, fz + 0.8, m.accent);
      vox(torsoB, 1.6, 1.6, 1.8, 0, torsoH - 5.6, fz + 0.95, m.accentShade);
      vox(torsoB, 1.4, 4.6, 1.0, -1.2, torsoH - 8.8, fz + 0.65, m.accent);
      vox(torsoB, 1.4, 4.6, 1.0, 1.2, torsoH - 8.8, fz + 0.65, m.accent);
      break;
    }

    case 'gold-glasses-scarf': {
      // Cozy wrapped knit voxel scarf around neck + hanging fringed tail
      bevelVox(torsoB, torsoW - 1.5, 4.2, torsoD + 2.4, 0, torsoH - 0.4, 0.2, m.bag, 1);
      vox(torsoB, torsoW - 2.5, 1.0, torsoD + 2.7, 0, torsoH - 0.4, 0.2, m.bagAccent);
      // Hanging front scarf tail
      vox(torsoB, 4.2, 9.5, 1.8, 3.2, torsoH - 6.6, fz + 1.0, m.bag);
      vox(torsoB, 4.2, 1.2, 1.9, 3.2, torsoH - 9.8, fz + 1.05, m.bagAccent);
      // Scarf fringe pixels
      for (let f = -1; f <= 1; f += 1) {
        vox(torsoB, 0.9, 1.6, 1.2, 3.2 + f * 1.4, torsoH - 12.0, fz + 0.9, m.bagAccent);
      }
      break;
    }

    case 'mint-hairpins': {
      // Sporty white collar trim + cute mint lapel pin
      vox(torsoB, torsoW + 0.6, 2.0, torsoD + 0.8, 0, torsoH - 0.6, 0, m.innerShirt);
      vox(torsoB, 2.0, 2.0, 1.0, 4.6, torsoH - 5.4, fz + 0.55, m.accent);
      vox(torsoB, 0.9, 0.9, 1.1, 4.6, torsoH - 5.4, fz + 0.7, m.pearl);
      break;
    }

    case 'layered-tee': {
      // Crisp white layered tee hem peeking below the jacket
      vox(torsoB, torsoW + 0.6, 2.4, torsoD + 0.6, 0, -0.8, 0, m.innerShirt);
      // Varsity collar stripe & chest crest patch
      vox(torsoB, torsoW + 0.4, 1.8, torsoD + 0.6, 0, torsoH - 0.6, 0, m.trim);
      vox(torsoB, 2.6, 2.8, 0.9, 4.8, torsoH - 5.8, fz + 0.45, m.accent);
      vox(torsoB, 1.2, 1.4, 1.0, 4.8, torsoH - 5.8, fz + 0.6, m.innerShirt);
      break;
    }

    case 'silver-glasses-collar': {
      // Crisp stand shirt collar
      vox(torsoB, 9.2, 2.4, 8.6, 0, torsoH + 0.2, 0.2, m.innerShirt);
      // Slim dark voxel necktie + metallic silver tie clip
      vox(torsoB, 2.2, 2.0, 1.3, 0, torsoH - 2.2, fz + 0.65, m.bottomShade);
      vox(torsoB, 1.8, 9.6, 1.1, 0, torsoH - 7.8, fz + 0.6, m.bottom);
      vox(torsoB, 1.2, 1.4, 1.1, 0, torsoH - 13.0, fz + 0.6, m.bottomShade);
      vox(torsoB, 2.2, 0.6, 1.3, 0, torsoH - 7.4, fz + 0.8, m.silverMetal);
      break;
    }

    case 'retro-headphones': {
      // Folded voxel hoodie hood resting on upper back + drawstrings
      bevelVox(torsoB, 12.6, 5.2, 5.2, 0, torsoH - 2.0, -fz - 2.0, m.trim, 1);
      vox(torsoB, 9.4, 3.0, 3.6, 0, torsoH - 1.6, -fz - 2.8, m.jacket);
      // White hoodie drawstrings on chest
      vox(torsoB, 0.7, 5.2, 0.8, -2.0, torsoH - 5.4, fz + 0.55, m.innerShirt);
      vox(torsoB, 0.7, 5.8, 0.8, 2.0, torsoH - 5.7, fz + 0.55, m.innerShirt);
      // Layered tee peek at bottom
      vox(torsoB, torsoW + 0.4, 2.0, torsoD + 0.4, 0, -0.6, 0, m.innerShirt);
      break;
    }
  }
}

function buildVoxelBag(torsoB: BlockBuilder, spec: PlayerAvatarSpec, m: AvatarMaterials): void {
  const isGirl = spec.gender === 'female';
  const torsoW = isGirl ? 16 : 18;
  const torsoH = isGirl ? 21 : 23;
  const torsoD = isGirl ? 10 : 11;
  const bz = -torsoD * 0.5;
  const fz = torsoD * 0.5;

  switch (spec.bagStyle) {
    case 'school-pack': {
      // Structured vintage campus backpack with flap & dual gold buckles
      bevelVox(torsoB, 12.4, 14.2, 5.4, 0, 10.6, bz - 2.8, m.bag, 1);
      vox(torsoB, 12.6, 4.4, 5.8, 0, 15.2, bz - 2.8, m.bagShade);
      vox(torsoB, 1.6, 4.8, 1.0, -3.4, 12.6, bz - 5.6, m.bagAccent);
      vox(torsoB, 1.6, 4.8, 1.0, 3.4, 12.6, bz - 5.6, m.bagAccent);
      vox(torsoB, 1.8, 1.4, 1.2, -3.4, 10.4, bz - 5.7, m.goldMetal);
      vox(torsoB, 1.8, 1.4, 1.2, 3.4, 10.4, bz - 5.7, m.goldMetal);
      // Shoulder straps
      for (const side of [-1, 1]) {
        vox(torsoB, 1.8, 13.5, 1.2, side * 5.2, 12.8, fz + 0.35, m.bagShade);
        vox(torsoB, 1.8, 1.4, torsoD + 1.4, side * 5.2, torsoH + 0.2, 0, m.bagShade);
      }
      break;
    }

    case 'campus-pack': {
      // Athletic navy campus daypack with tan bottom & front zip pocket
      bevelVox(torsoB, 13.4, 16.0, 6.0, 0, 11.4, bz - 3.1, m.bag, 1);
      vox(torsoB, 13.4, 3.6, 6.1, 0, 4.8, bz - 3.1, m.bagAccent);
      vox(torsoB, 10.4, 6.2, 1.8, 0, 8.8, bz - 6.2, m.bagShade);
      vox(torsoB, 8.8, 0.8, 0.8, 0, 11.2, bz - 7.1, m.silverMetal);
      for (const side of [-1, 1]) {
        vox(torsoB, 2.0, 14.5, 1.2, side * 5.8, 13.4, fz + 0.35, m.bagShade);
        vox(torsoB, 2.0, 1.4, torsoD + 1.4, side * 5.8, torsoH + 0.2, 0, m.bagShade);
      }
      break;
    }

    case 'canvas-tote': {
      // Canvas tote slung on right hip-back with a book peeking out
      vox(torsoB, 4.0, 12.2, 10.4, torsoW * 0.5 + 2.4, 4.8, -1.6, m.bag);
      vox(torsoB, 4.2, 1.4, 10.6, torsoW * 0.5 + 2.4, 10.2, -1.6, m.bagAccent);
      // Book spine peeking out
      vox(torsoB, 2.2, 3.2, 6.0, torsoW * 0.5 + 2.2, 12.0, -2.2, m.bottom);
      // Tote shoulder strap
      vox(torsoB, 1.4, 11.0, 1.6, torsoW * 0.5 + 1.4, 15.2, -1.6, m.bagAccent);
      break;
    }

    case 'mini-crossbody': {
      // Cute diagonal voxel crossbody bag
      bevelVox(torsoB, 7.6, 6.4, 3.6, 6.8, 2.6, 2.6, m.bag, 1);
      vox(torsoB, 7.8, 2.6, 3.8, 6.8, 4.6, 2.6, m.bagAccent);
      vox(torsoB, 1.4, 1.4, 1.0, 6.8, 3.2, 4.5, m.goldMetal);
      // Stepped diagonal voxel strap across front & back
      for (let i = 0; i < 6; i += 1) {
        const sx = -5.6 + i * 2.2;
        const sy = torsoH - 1.5 - i * 3.0;
        vox(torsoB, 2.2, 2.2, 1.0, sx, sy, fz + 0.5, m.bagAccent);
        vox(torsoB, 2.2, 2.2, 1.0, sx, sy, bz - 0.5, m.bagAccent);
      }
      break;
    }

    case 'messenger': {
      // Sleek charcoal messenger bag at lower back-left
      bevelVox(torsoB, 13.6, 9.6, 4.4, -2.6, 5.0, bz - 2.6, m.bag, 1);
      vox(torsoB, 13.8, 4.6, 4.6, -2.6, 7.6, bz - 2.6, m.bagShade);
      vox(torsoB, 2.2, 1.2, 1.0, -2.6, 5.2, bz - 4.9, m.silverMetal);
      // Stepped diagonal strap
      for (let i = 0; i < 6; i += 1) {
        const sx = 6.2 - i * 2.1;
        const sy = torsoH - 1.5 - i * 3.0;
        vox(torsoB, 2.2, 2.2, 1.0, sx, sy, fz + 0.5, m.bagShade);
        vox(torsoB, 2.2, 2.2, 1.0, sx, sy, bz - 0.5, m.bagShade);
      }
      break;
    }

    case 'chest-sling': {
      // Techwear sling bag across upper back with warm orange accent buckle
      bevelVox(torsoB, 9.4, 12.2, 4.2, 1.2, 10.6, bz - 2.4, m.bag, 1);
      vox(torsoB, 7.6, 1.4, 1.0, 1.2, 13.2, bz - 4.6, m.bagAccent);
      vox(torsoB, 2.4, 1.8, 1.2, 1.2, 8.6, bz - 4.6, m.bagAccent);
      for (let i = 0; i < 6; i += 1) {
        const sx = -6.0 + i * 2.2;
        const sy = torsoH - 1.6 - i * 2.9;
        vox(torsoB, 2.4, 2.4, 1.1, sx, sy, fz + 0.55, m.bagShade);
      }
      // Front chest buckle
      vox(torsoB, 2.6, 2.0, 1.4, 0.2, torsoH - 9.0, fz + 0.75, m.bagAccent);
      break;
    }
  }
}

function buildSkirtOverlay(
  bodyB: BlockBuilder,
  spec: PlayerAvatarSpec,
  m: AvatarMaterials,
  hipY: number,
): void {
  if (
    spec.bottomStyle !== 'pleated-skirt' &&
    spec.bottomStyle !== 'midi-skirt' &&
    spec.bottomStyle !== 'denim-culottes'
  ) {
    return;
  }

  // Waistband
  vox(bodyB, 16.4, 2.4, 10.6, 0, hipY - 0.4, 0, m.bottomShade);
  vox(bodyB, 2.2, 1.8, 1.0, 0, hipY - 0.4, 5.5, m.goldMetal);

  if (spec.bottomStyle === 'pleated-skirt') {
    // Tiered A-line pleated voxel skirt
    vox(bodyB, 17.6, 4.4, 11.6, 0, hipY - 3.6, 0, m.bottom);
    vox(bodyB, 19.2, 5.2, 12.8, 0, hipY - 8.2, 0, m.bottom);
    // Crisp pleat ribs around front & back
    for (let px = -7.2; px <= 7.2; px += 3.6) {
      vox(bodyB, 1.4, 9.2, 0.8, px, hipY - 6.2, 6.45, m.bottomShade);
      vox(bodyB, 1.4, 9.2, 0.8, px, hipY - 6.2, -6.45, m.bottomShade);
    }
    // Crisp cream hem stripe
    vox(bodyB, 19.5, 0.9, 13.1, 0, hipY - 9.8, 0, m.innerShirt);
  } else if (spec.bottomStyle === 'midi-skirt') {
    // Graceful longer A-line midi skirt
    vox(bodyB, 17.2, 5.2, 11.4, 0, hipY - 4.0, 0, m.bottom);
    vox(bodyB, 18.6, 6.4, 12.4, 0, hipY - 9.6, 0, m.bottom);
    vox(bodyB, 20.0, 5.6, 13.4, 0, hipY - 15.4, 0, m.bottom);
    // Subtle vertical seam + front trim
    vox(bodyB, 1.2, 16.4, 0.7, 0, hipY - 9.8, 6.6, m.bottomShade);
  } else if (spec.bottomStyle === 'denim-culottes') {
    // Structured denim mini skirt with contrast stitching & pockets
    vox(bodyB, 17.2, 4.6, 11.4, 0, hipY - 3.7, 0, m.bottom);
    vox(bodyB, 18.0, 4.2, 12.0, 0, hipY - 7.8, 0, m.bottom);
    // Contrast hem & pocket stitching
    vox(bodyB, 18.3, 0.8, 12.3, 0, hipY - 9.2, 0, m.bagAccent);
    for (const side of [-1, 1]) {
      vox(bodyB, 3.8, 3.4, 0.8, side * 4.6, hipY - 4.6, 5.9, m.bottomShade);
    }
  }
}

function buildVoxelLeg(
  spec: PlayerAvatarSpec,
  m: AvatarMaterials,
  legLen: number,
  side: -1 | 1,
): THREE.Group {
  const pivot = new THREE.Group();
  const legB = createBlockMesh();
  const isGirl = spec.gender === 'female';
  const isSkirt =
    spec.bottomStyle === 'pleated-skirt' ||
    spec.bottomStyle === 'midi-skirt' ||
    spec.bottomStyle === 'denim-culottes';
  const legW = isGirl ? 5.6 : 6.4;
  const legD = isGirl ? 6.0 : 6.8;

  if (isSkirt) {
    // Bare thigh + tall campus socks
    const sockTop = spec.bottomStyle === 'midi-skirt' ? 12.0 : 14.5;
    const thighH = legLen - sockTop - 4.0;
    vox(legB, legW, thighH, legD, 0, -thighH * 0.5, 0, m.skin);
    vox(
      legB,
      legW + 0.3,
      sockTop - 4.0,
      legD + 0.3,
      0,
      -thighH - (sockTop - 4.0) * 0.5,
      0,
      m.socks,
    );
    // Cute colored sock cuff stripe
    vox(legB, legW + 0.5, 1.0, legD + 0.5, 0, -thighH - 1.2, 0, m.bottom);
  } else {
    // Trousers / slacks / cargo joggers
    const pantH = legLen - 5.2;
    vox(legB, legW + 0.4, pantH, legD + 0.4, 0, -pantH * 0.5, 0, m.bottom);
    if (spec.bottomStyle === 'cargo-joggers') {
      // Side cargo bellows pocket on outer thigh
      vox(legB, 1.4, 6.2, 5.2, side * (legW * 0.5 + 0.6), -11.0, 0.2, m.bottomShade);
      // Tapered jogger cuff
      vox(legB, legW + 0.7, 2.0, legD + 0.7, 0, -pantH + 1.0, 0, m.bottomShade);
    } else if (spec.bottomStyle === 'straight-trousers') {
      // Turned-up trouser cuff
      vox(legB, legW + 0.8, 2.2, legD + 0.8, 0, -pantH + 1.2, 0, m.bottomShade);
    }
    // Peek of sock above sneaker
    vox(legB, legW - 0.6, 2.2, legD - 0.6, 0, -pantH - 1.0, 0, m.socks);
  }

  // Detailed two-tone beveled voxel shoe (bottom strictly at y = -legLen)
  const shoeTopY = -legLen + 4.4;
  // Thick crisp sole
  vox(legB, legW + 1.2, 1.8, legD + 3.6, 0, -legLen + 0.9, 1.2, m.sole);
  // Shoe upper body
  bevelVox(legB, legW + 0.8, 3.0, legD + 3.0, 0, shoeTopY - 1.4, 1.0, m.shoe, 1);
  // White/contrast toe cap or loafer strap
  if (spec.bottomStyle === 'pleated-skirt' || spec.bottomStyle === 'midi-skirt') {
    // Classic loafer penny strap
    vox(legB, legW + 1.0, 1.0, 2.0, 0, shoeTopY - 0.4, 1.6, m.shoeShade);
    vox(legB, 1.6, 0.8, 1.0, 0, shoeTopY - 0.2, 2.2, m.goldMetal);
  } else if (spec.bottomStyle === 'slim-slacks') {
    // German Army Trainer suede toe cap
    vox(legB, legW + 0.9, 1.6, 2.4, 0, -legLen + 2.4, 3.8, m.sole);
  } else {
    // Sporty sneaker white toe bumper & heel tab
    vox(legB, legW + 1.0, 1.6, 1.8, 0, -legLen + 2.3, 4.1, m.sole);
    vox(legB, legW + 0.9, 1.2, 1.4, 0, shoeTopY - 0.5, -legD * 0.5 - 0.2, m.accent);
  }

  pivot.add(legB.finish(true));
  return pivot;
}

function buildVoxelArm(spec: PlayerAvatarSpec, m: AvatarMaterials, armLen: number): THREE.Group {
  const pivot = new THREE.Group();
  const armB = createBlockMesh();
  const isGirl = spec.gender === 'female';
  const armW = isGirl ? 4.4 : 5.0;
  const armD = isGirl ? 4.8 : 5.4;

  // Shoulder cap + sleeve
  const sleeveLen = armLen - 5.2;
  bevelVox(armB, armW + 0.4, sleeveLen, armD + 0.4, 0, -sleeveLen * 0.5 + 0.6, 0, m.jacket, 1);
  // Contrasting cuff band
  vox(armB, armW + 0.7, 2.2, armD + 0.7, 0, -sleeveLen + 0.8, 0, m.trim);
  // Cute voxel hand
  bevelVox(armB, armW - 0.4, 4.8, armD - 0.6, 0, -sleeveLen - 2.6, 0, m.skin, 1);

  pivot.add(armB.finish(true));
  return pivot;
}

function buildAvatarRig(
  spec: PlayerAvatarSpec,
  jacketMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
): RigParts {
  const m = createMaterials(spec, jacketMat, trimMat);
  const isGirl = spec.gender === 'female';

  // Stylized 3.5-head chibi-campus proportions (~1.53m girl / ~1.61m boy)
  const scale = isGirl ? 1.28 : 1.32;
  const legLen = isGirl ? 34 : 36;
  const torsoH = isGirl ? 21 : 23;
  const torsoW = isGirl ? 16 : 18;
  const armLen = isGirl ? 23 : 25;

  const bodyRoot = new THREE.Group();
  bodyRoot.scale.setScalar(scale);
  const baseBodyY = legLen * U * scale;
  bodyRoot.position.y = baseBodyY;

  // Pelvis / hip core + skirt overlay (merged into one crisp voxel group)
  const hipB = createBlockMesh();
  vox(hipB, torsoW - 0.8, 4.2, (isGirl ? 10 : 11) - 0.6, 0, -1.2, 0, m.bottom);
  buildSkirtOverlay(hipB, spec, m, 0.6);
  bodyRoot.add(hipB.finish(true));

  // Legs
  const legOffsetX = isGirl ? 4.0 : 4.6;
  const leftLegPivot = buildVoxelLeg(spec, m, legLen, -1);
  leftLegPivot.position.set(-legOffsetX * U, 0, 0);
  bodyRoot.add(leftLegPivot);

  const rightLegPivot = buildVoxelLeg(spec, m, legLen, 1);
  rightLegPivot.position.set(legOffsetX * U, 0, 0);
  bodyRoot.add(rightLegPivot);

  // Torso + Outfit Accessories + Bag + Neck (merged cleanly)
  const torsoGroup = new THREE.Group();
  bodyRoot.add(torsoGroup);
  const torsoB = createBlockMesh();
  buildTorsoAndAccessories(torsoB, spec, m);
  buildVoxelBag(torsoB, spec, m);
  // Neck
  vox(torsoB, 5.2, 3.6, 5.2, 0, torsoH + 1.2, 0, m.skin);
  vox(torsoB, 5.4, 1.0, 5.4, 0, torsoH + 2.4, 0, m.skinShade);
  torsoGroup.add(torsoB.finish(true));

  // Arms
  const armOffsetX = torsoW * 0.5 + (isGirl ? 2.5 : 2.9);
  const armY = torsoH - 2.4;
  const leftArmPivot = buildVoxelArm(spec, m, armLen);
  leftArmPivot.position.set(-armOffsetX * U, armY * U, 0);
  torsoGroup.add(leftArmPivot);

  const rightArmPivot = buildVoxelArm(spec, m, armLen);
  rightArmPivot.position.set(armOffsetX * U, armY * U, 0);
  torsoGroup.add(rightArmPivot);

  // Head pivot
  const headPivot = new THREE.Group();
  const baseHeadY = (torsoH + 2.4) * U;
  headPivot.position.set(0, baseHeadY, 0);
  torsoGroup.add(headPivot);

  const headB = createBlockMesh();
  // Chamfered voxel head (20w × 19h × 19d, base at y=0, center at y=9.5)
  bevelVox(headB, 20, 19, 19, 0, 9.5, 0, m.skin, 1);
  buildVoxelFace(headB, spec, m);
  const hairTailPivot = buildVoxelHair(headPivot, headB, spec, m);
  buildHeadAccessory(headB, spec, m);
  headPivot.add(headB.finish(true));

  return {
    bodyRoot,
    torsoGroup,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    hairTailPivot,
    baseBodyY,
    baseHeadY,
  };
}

export function buildPlayerAvatarWalker(initialModelId?: string): CampusWalkerHandle {
  const group = new THREE.Group();
  let currentSpec = resolvePlayerAvatar(initialModelId);

  const jacketMat = mattePaint(0x4f78a8);
  const trimMat = mattePaint(0x27405c);

  let rig = buildAvatarRig(currentSpec, jacketMat, trimMat);
  group.add(rig.bodyRoot);

  let activeInteraction: WalkerInteraction = 'none';

  const resetPose = () => {
    rig.bodyRoot.position.y = rig.baseBodyY;
    rig.bodyRoot.rotation.set(0, 0, 0);
    rig.torsoGroup.rotation.set(0, 0, 0);
    rig.headPivot.position.y = rig.baseHeadY;
    rig.headPivot.rotation.set(0, 0, 0);
    rig.leftArmPivot.rotation.set(0, 0, 0.08);
    rig.rightArmPivot.rotation.set(0, 0, -0.08);
    rig.leftLegPivot.rotation.set(0, 0, 0);
    rig.rightLegPivot.rotation.set(0, 0, 0);
    if (rig.hairTailPivot) {
      rig.hairTailPivot.rotation.set(0, 0, 0);
    }
  };

  resetPose();

  return {
    group,
    stride(phase: number, moving: boolean) {
      if (activeInteraction !== 'none') return;
      if (!moving) {
        const breath = Math.sin(phase * 1.8) * 0.008;
        rig.bodyRoot.position.y = rig.baseBodyY + breath;
        rig.bodyRoot.rotation.set(0, 0, 0);
        rig.torsoGroup.rotation.set(0, 0, 0);
        rig.headPivot.rotation.set(Math.sin(phase * 1.1) * 0.03, Math.sin(phase * 0.7) * 0.04, 0);
        rig.leftArmPivot.rotation.set(0, 0, 0.08 + Math.sin(phase * 1.8) * 0.02);
        rig.rightArmPivot.rotation.set(0, 0, -0.08 - Math.sin(phase * 1.8) * 0.02);
        rig.leftLegPivot.rotation.set(0, 0, 0);
        rig.rightLegPivot.rotation.set(0, 0, 0);
        if (rig.hairTailPivot) {
          rig.hairTailPivot.rotation.set(0.05 + Math.sin(phase * 1.8) * 0.04, 0, 0);
        }
        return;
      }

      const swing = Math.sin(phase) * 0.56;
      const bounce = Math.abs(Math.sin(phase)) * 0.032;
      rig.bodyRoot.position.y = rig.baseBodyY + bounce;
      rig.bodyRoot.rotation.set(0.05, 0, Math.sin(phase) * 0.03);
      rig.torsoGroup.rotation.set(0, Math.sin(phase) * 0.06, 0);
      rig.headPivot.rotation.set(-0.03, -Math.sin(phase) * 0.04, 0);
      rig.leftLegPivot.rotation.set(swing, 0, 0);
      rig.rightLegPivot.rotation.set(-swing, 0, 0);
      rig.leftArmPivot.rotation.set(-swing * 0.78, 0, 0.1);
      rig.rightArmPivot.rotation.set(swing * 0.78, 0, -0.1);
      if (rig.hairTailPivot) {
        rig.hairTailPivot.rotation.set(
          0.16 + Math.abs(Math.sin(phase)) * 0.14,
          0,
          Math.sin(phase) * 0.1,
        );
      }
    },

    setInteraction(action: WalkerInteraction, phase: number) {
      activeInteraction = action;
      resetPose();
      if (action === 'none') return;

      if (action === 'eat') {
        const nod = Math.sin(phase * 6) * 0.12;
        rig.headPivot.rotation.set(0.18 + nod, 0, 0);
        rig.rightArmPivot.rotation.set(-1.05 + Math.sin(phase * 6) * 0.18, -0.2, -0.15);
        rig.leftArmPivot.rotation.set(-0.25, 0, 0.12);
      } else if (action === 'stroke') {
        rig.torsoGroup.rotation.set(0.42, 0, 0);
        rig.headPivot.rotation.set(0.24, 0, 0);
        rig.rightArmPivot.rotation.set(-0.95 + Math.sin(phase * 5) * 0.22, 0, -0.18);
        rig.leftArmPivot.rotation.set(-0.4, 0, 0.14);
      } else if (action === 'head-bump') {
        const bump = Math.sin(phase * 4.5) * 0.16;
        rig.torsoGroup.rotation.set(0.32, 0, 0);
        rig.headPivot.rotation.set(0.35 + bump, 0, Math.sin(phase * 3) * 0.08);
        rig.leftArmPivot.rotation.set(-0.35, 0, 0.24);
        rig.rightArmPivot.rotation.set(-0.35, 0, -0.24);
      } else if (action === 'high-five') {
        const wave = Math.sin(phase * 6) * 0.2;
        rig.bodyRoot.position.y = rig.baseBodyY + Math.abs(Math.sin(phase * 3)) * 0.04;
        rig.rightArmPivot.rotation.set(-2.25 + wave, 0, -0.28);
        rig.leftArmPivot.rotation.set(0.18, 0, 0.2);
        rig.headPivot.rotation.set(-0.08, -0.06, 0.06);
      } else if (action === 'photo') {
        rig.bodyRoot.position.y = rig.baseBodyY + Math.sin(phase * 2.4) * 0.012;
        rig.torsoGroup.rotation.set(0, -0.12, 0);
        rig.headPivot.rotation.set(-0.04, 0.1, 0.12);
        rig.rightArmPivot.rotation.set(-1.35, -0.22, -0.42);
        rig.leftArmPivot.rotation.set(-0.2, 0, 0.22);
      }
    },

    setOutfitColors(jacketHex: string, trimHex?: string) {
      jacketMat.color.set(jacketHex);
      if (trimHex) {
        trimMat.color.set(trimHex);
      } else {
        trimMat.color.set(jacketHex).multiplyScalar(0.68);
      }
    },

    setBaseModel(modelId: string) {
      const nextSpec = resolvePlayerAvatar(modelId);
      if (nextSpec.id === currentSpec.id) return;
      currentSpec = nextSpec;
      group.remove(rig.bodyRoot);
      rig = buildAvatarRig(currentSpec, jacketMat, trimMat);
      group.add(rig.bodyRoot);
      activeInteraction = 'none';
      resetPose();
    },

    getBaseModelId() {
      return currentSpec.id;
    },
  };
}
