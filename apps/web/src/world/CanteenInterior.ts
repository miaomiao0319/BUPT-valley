import * as THREE from 'three';
import { createBlockMesh, paint } from './BlockMesh';
import { createCampusWalker } from './TeachingLot';

export type CanteenMoveInput = { x: number; z: number };

export type CanteenInteriorScene = {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  setFirstPerson(value: boolean): void;
  getPlayerPosition(): readonly [number, number];
  isAtExitDoor(): boolean;
  update(dt: number, move?: CanteenMoveInput): 'exit-door' | null;
  render(renderer: THREE.WebGLRenderer, aspect: number): void;
  dispose(): void;
};

type ObstacleBox = { minX: number; maxX: number; minZ: number; maxZ: number };

function createTileFloorMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#d4d3cc';
    ctx.fillRect(0, 0, 128, 128);
    // Subtle light-grey large ceramic tile variation
    const tiles = ['#d8d7d0', '#d1d0c8', '#d5d4cd', '#cecdc5'];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = tiles[(r * 2 + c) % tiles.length]!;
        ctx.fillRect(c * 64 + 1, r * 64 + 1, 62, 62);
      }
    }
    ctx.fillStyle = '#b9b8b0';
    ctx.fillRect(0, 0, 128, 2);
    ctx.fillRect(0, 63, 128, 2);
    ctx.fillRect(0, 0, 2, 128);
    ctx.fillRect(63, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 7);
  tex.magFilter = THREE.NearestFilter;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.06 });
}

function createMeshCeilingMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#30343a';
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = '#9aa1a8';
    ctx.lineWidth = 2;
    for (let i = -64; i <= 128; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 64, 64);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + 64, 0);
      ctx.lineTo(i, 64);
      ctx.stroke();
    }
    ctx.strokeStyle = '#c5cbd0';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, 61, 61);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 10);
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.6 });
}

function createSignMaterial(text: string, bg: string, fg: string, sub?: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 80);
    ctx.strokeStyle = '#ffffff44';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 250, 74);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
    ctx.fillText(text, 128, sub ? 32 : 41);
    if (sub) {
      ctx.font = 'bold 17px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#e5f5ee';
      ctx.fillText(sub, 128, 60);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.4,
    emissive: new THREE.Color(bg),
    emissiveIntensity: 0.16,
  });
}

function createExitFloorDecalMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f8a4b';
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = '#e6fff0';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 120, 56);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT 出口', 64, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color('#0f8a4b'),
    emissiveIntensity: 0.42,
    roughness: 0.35,
  });
}

/**
 * Detailed 3D interior of BUPT Shahe Student Canteen modeled after real campus photos:
 * - Light-grey tiled floor & bright white walls + concrete structural columns
 * - Signature rows of light-grey rectangular tables with emerald-green fixed plastic chairs
 * - Long concrete-grey & stainless-steel serving counter with dark-framed glass pass-through,
 *   meal card POS readers, warm dish trays, and white-uniformed canteen staff
 * - Suspended silver expanded-metal mesh ceiling & linear LED bar lights
 * - Vibrant crimson-red corridor accent wall with black metal railing & wood handrail
 * - Walkable double glass exit door returning to the campus plaza
 */
export function createCanteenInteriorScene(appearance?: {
  baseModelId?: string;
  jacketHex?: string;
  trimHex?: string;
}): CanteenInteriorScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdfe8ee);

  const camera = new THREE.PerspectiveCamera(44, 1, 0.12, 80);

  // Bright, clean indoor canteen lighting
  const hemi = new THREE.HemisphereLight(0xf6fbff, 0xc8c5bc, 1.55);
  scene.add(hemi);

  const mainLight = new THREE.DirectionalLight(0xfffaf0, 1.4);
  mainLight.position.set(6, 9, -5);
  scene.add(mainLight);

  const counterGlow = new THREE.PointLight(0xfff4df, 1.8, 16, 1.4);
  counterGlow.position.set(-5.2, 3.1, -1.0);
  scene.add(counterGlow);

  const hallGlow = new THREE.PointLight(0xf7fbff, 1.4, 18, 1.4);
  hallGlow.position.set(2.2, 3.3, 0.2);
  scene.add(hallGlow);

  const { box, finish } = createBlockMesh();
  const obstacles: ObstacleBox[] = [];

  // Materials
  const floorMat = createTileFloorMaterial();
  const wallWhite = paint(0xf0f2f0);
  const concreteCol = paint(0x9ea2a0);
  const counterBase = paint(0x8c908e);
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xcad0d5,
    roughness: 0.32,
    metalness: 0.58,
  });
  const darkFrame = paint(0x282d32);
  const ceilingDark = paint(0x25282c);
  const meshCeilingMat = createMeshCeilingMaterial();
  const pipeGrey = paint(0x666c72);
  const redWallMat = paint(0xc9181e);
  const woodRailMat = paint(0xb98a56);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeeff,
    roughness: 0.15,
    metalness: 0.12,
    transparent: true,
    opacity: 0.36,
  });
  const skyBackdropMat = new THREE.MeshStandardMaterial({
    color: 0xcde2f2,
    emissive: new THREE.Color(0xcde2f2),
    emissiveIntensity: 0.72,
    roughness: 0.9,
  });
  const ledLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xf6fbff),
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  // Dining table & signature emerald-green fixed chairs
  const tableTopMat = paint(0xe3e3de);
  const tableFrameMat = paint(0xd4d8dc);
  const chairGreenMat = new THREE.MeshStandardMaterial({
    color: 0x0ea672,
    roughness: 0.36,
    metalness: 0.04,
  });
  const footBlackMat = paint(0x232629);
  const kitchenWallMat = paint(0xf7f5ef);
  const chefWhiteMat = paint(0xf9fafb);
  const skinMat = paint(0xf0c5a0);
  const dishMats = [paint(0xd95638), paint(0x4b9e4b), paint(0xe5b842), paint(0x9e5332)];
  const posScreenMat = new THREE.MeshStandardMaterial({
    color: 0x1b2b34,
    emissive: new THREE.Color(0x3ad6a3),
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const exitDecalMat = createExitFloorDecalMaterial();
  const exitSignMat = createSignMaterial('安全出口 · 走出食堂', '#0f8a4b', '#ffffff');

  // Room dimensions: X in [-8.6, 8.6], Z in [-6.2, 6.2], H = 3.85
  const W = 17.2;
  const D = 12.4;
  const H = 3.85;

  // Floor
  box(W, 0.12, D, 0, -0.06, 0, floorMat);

  // Outer walls
  // North wall (-Z) with two large dark-framed daylight windows
  box(W, 0.95, 0.22, 0, 0.475, -D / 2, wallWhite);
  box(W, 0.65, 0.22, 0, H - 0.325, -D / 2, wallWhite);
  box(3.4, H, 0.22, -6.9, H / 2, -D / 2, wallWhite);
  box(2.5, H, 0.22, -1.2, H / 2, -D / 2, wallWhite);
  box(2.6, H, 0.22, 4.1, H / 2, -D / 2, wallWhite);
  box(1.5, H, 0.22, 7.85, H / 2, -D / 2, wallWhite);

  // Large north windows (with mullions & sky backdrop)
  for (const wx of [-3.8, 1.45, 6.25]) {
    const ww = wx === 6.25 ? 1.8 : 2.75;
    const wh = 2.25;
    const wy = 2.08;
    box(ww, wh, 0.04, wx, wy, -D / 2 - 0.14, skyBackdropMat);
    box(ww, wh, 0.05, wx, wy, -D / 2, glassMat);
    box(ww + 0.1, 0.08, 0.14, wx, wy - wh / 2, -D / 2, darkFrame);
    box(ww + 0.1, 0.08, 0.14, wx, wy + wh / 2, -D / 2, darkFrame);
    box(0.08, wh, 0.14, wx - ww / 2, wy, -D / 2, darkFrame);
    box(0.08, wh, 0.14, wx + ww / 2, wy, -D / 2, darkFrame);
    box(0.06, wh, 0.1, wx, wy, -D / 2, darkFrame);
    box(ww, 0.06, 0.1, wx, wy + 0.35, -D / 2, darkFrame);
  }

  // West wall behind open kitchen (-X)
  box(0.24, H, D, -W / 2, H / 2, 0, kitchenWallMat);

  // South wall (+Z) with walkable double glass exit/entrance door at x = 0.6
  const doorX = 0.6;
  const doorW = 2.5;
  box(
    doorX - doorW / 2 + W / 2,
    H,
    0.22,
    (-W / 2 + (doorX - doorW / 2)) / 2,
    H / 2,
    D / 2,
    wallWhite,
  );
  box(
    W / 2 - (doorX + doorW / 2),
    H,
    0.22,
    (W / 2 + (doorX + doorW / 2)) / 2,
    H / 2,
    D / 2,
    wallWhite,
  );
  box(doorW + 0.2, H - 2.65, 0.22, doorX, 2.65 + (H - 2.65) / 2, D / 2, wallWhite);

  // Double glass entrance/exit door (dark charcoal frame + stainless push bars + sky backdrop)
  box(doorW, 2.55, 0.04, doorX, 1.28, D / 2 + 0.12, skyBackdropMat);
  box(doorW - 0.12, 2.48, 0.05, doorX, 1.25, D / 2, glassMat);
  box(doorW + 0.12, 0.1, 0.16, doorX, 2.56, D / 2, darkFrame);
  box(0.1, 2.56, 0.16, doorX - doorW / 2, 1.28, D / 2, darkFrame);
  box(0.1, 2.56, 0.16, doorX + doorW / 2, 1.28, D / 2, darkFrame);
  box(0.06, 2.52, 0.12, doorX, 1.26, D / 2, darkFrame);
  // Stainless steel vertical handles on both door leaves
  for (const side of [-1, 1]) {
    box(0.04, 0.56, 0.08, doorX + side * 0.14, 1.12, D / 2 - 0.09, steelMat);
  }
  // Glowing green exit sign above the door & floor exit mat
  box(1.65, 0.34, 0.06, doorX, 2.86, D / 2 - 0.14, exitSignMat);
  box(2.1, 0.02, 1.05, doorX, 0.01, D / 2 - 0.65, paint(0x3a4844));
  box(0.85, 0.015, 0.42, doorX, 0.014, D / 2 - 1.5, exitDecalMat);

  // East wall (+X): iconic vibrant crimson-red accent wall + black metal horizontal railing & wood handrail!
  box(0.24, H, D, W / 2, H / 2, 0, redWallMat);
  // Black metal guardrail + warm wood top handrail along east corridor (from Photo 2)
  const railX = W / 2 - 0.38;
  box(0.08, 0.06, D - 2.4, railX, 1.04, -0.2, woodRailMat);
  for (const ry of [0.22, 0.42, 0.62, 0.82]) {
    box(0.04, 0.03, D - 2.4, railX, ry, -0.2, darkFrame);
  }
  for (let rz = -5.0; rz <= 4.6; rz += 1.2) {
    box(0.05, 1.02, 0.05, railX, 0.51, rz, darkFrame);
  }
  // Floor green exit decal along the east corridor (matching Photo 2)
  box(0.42, 0.015, 0.85, W / 2 - 1.45, 0.014, 2.8, exitDecalMat);
  obstacles.push({ minX: W / 2 - 0.55, maxX: W / 2, minZ: -D / 2, maxZ: D / 2 });

  // Ceiling: dark exposed industrial plenum over dining area + silver wire-mesh grid over serving counter & corridor
  box(W, 0.12, D, 0, H + 0.06, 0, ceilingDark);
  // Suspended silver expanded-metal mesh grid panels (over serving aisle & east corridor)
  box(5.6, 0.06, D - 0.6, -4.6, H - 0.36, 0, meshCeilingMat);
  box(3.4, 0.06, D - 0.6, 6.4, H - 0.36, 0, meshCeilingMat);
  // Ceiling grey conduits / pipes over dining hall
  for (const pz of [-3.4, -0.4, 2.6]) {
    box(8.8, 0.08, 0.08, 1.0, H - 0.22, pz, pipeGrey);
  }
  // Suspended bright white linear LED light bars (matching both photos)
  for (const lx of [-5.2, -3.2, 6.2]) {
    for (const lz of [-3.6, -0.8, 2.0, 4.4]) {
      box(0.12, 0.06, 1.65, lx, H - 0.42, lz, ledLightMat);
    }
  }
  for (const lz of [-3.8, -1.2, 1.4, 3.8]) {
    box(3.4, 0.06, 0.1, 1.2, H - 0.34, lz, ledLightMat);
  }

  // Square concrete-grey structural columns (matching Photo 2)
  for (const [cx, cz] of [
    [-2.4, -2.2],
    [-2.4, 2.4],
    [4.8, -2.2],
    [4.8, 2.4],
  ]) {
    box(0.62, H, 0.62, cx, H / 2, cz, concreteCol);
    obstacles.push({ minX: cx - 0.34, maxX: cx + 0.34, minZ: cz - 0.34, maxZ: cz + 0.34 });
  }

  // Long Serving Counter & Open Kitchen on the West side (matching Photo 2)
  const counterX = -5.65;
  const counterLen = 9.8;
  // Smooth concrete-grey counter base
  box(0.75, 0.94, counterLen, counterX, 0.47, -0.5, counterBase);
  // Brushed stainless-steel countertop ledge
  box(0.96, 0.07, counterLen + 0.06, counterX + 0.04, 0.97, -0.5, steelMat);
  // Dark-framed glass sneeze guard with pass-through gap (y = 1.0..1.58 open pass-through, y = 1.58..2.65 glass)
  box(0.08, 0.1, counterLen, counterX + 0.12, 1.56, -0.5, darkFrame);
  box(0.08, 0.1, counterLen, counterX + 0.12, 2.66, -0.5, darkFrame);
  box(0.04, 1.04, counterLen - 0.1, counterX + 0.12, 2.11, -0.5, glassMat);
  for (let bz = -5.3; bz <= 4.35; bz += 1.6) {
    box(0.09, 1.72, 0.09, counterX + 0.12, 1.82, bz, darkFrame);
  }
  // Serving window signs above the glass partition
  const windowTitles = [
    { z: -3.7, title: '大众自选', sub: '家常小炒 · 米饭' },
    { z: -1.3, title: '特色面食', sub: '拉面 · 刀削面' },
    { z: 1.1, title: '麻辣香锅', sub: '现炒现称' },
    { z: 3.3, title: '轻食盖饭', sub: '营养套餐' },
  ];
  for (const wSign of windowTitles) {
    const signMat = createSignMaterial(wSign.title, '#23423b', '#ffffff', wSign.sub);
    box(0.06, 0.48, 1.8, counterX + 0.16, 3.02, wSign.z, signMat);
  }
  // Meal card POS scanners & warm stainless food trays + canteen chefs behind the counter
  for (let i = 0; i < 6; i++) {
    const pz = -4.2 + i * 1.52;
    // Card-tap POS reader on stainless ledge
    box(0.18, 0.14, 0.2, counterX + 0.24, 1.07, pz + 0.25, darkFrame);
    box(0.08, 0.12, 0.14, counterX + 0.31, 1.13, pz + 0.25, posScreenMat);
    // Stainless warming tray with colorful food inside counter
    box(0.46, 0.1, 0.72, counterX - 0.26, 1.02, pz - 0.1, steelMat);
    box(0.38, 0.05, 0.62, counterX - 0.26, 1.08, pz - 0.1, dishMats[i % dishMats.length]!);
  }
  // 4 Canteen staff/chefs in crisp white uniforms & chef hats behind the windows
  for (const cz of [-3.8, -1.6, 0.8, 3.0]) {
    const chefX = -7.05;
    box(0.44, 0.68, 0.52, chefX, 1.12, cz, chefWhiteMat); // white jacket torso
    box(0.28, 0.28, 0.28, chefX + 0.04, 1.62, cz, skinMat); // head
    box(0.32, 0.24, 0.32, chefX + 0.04, 1.88, cz, chefWhiteMat); // tall white chef hat
  }
  // Back kitchen worktable
  box(0.85, 0.9, counterLen, -8.0, 0.45, -0.5, steelMat);
  obstacles.push({
    minX: -W / 2,
    maxX: counterX + 0.56,
    minZ: -5.45,
    maxZ: 4.5,
  });

  // Signature Canteen Dining Tables & Fixed Emerald-Green Chairs (3 columns × 3 rows = 9 sets)
  function addCanteenTableSet(tx: number, tz: number) {
    const tw = 1.48;
    const td = 0.78;
    // Light-grey rectangular tabletop
    box(tw, 0.05, td, tx, 0.75, tz, tableTopMat);
    // White powder-coated steel T-frame legs & central beam
    box(tw - 0.34, 0.05, 0.06, tx, 0.7, tz, tableFrameMat);
    box(tw - 0.34, 0.05, 0.06, tx, 0.2, tz, tableFrameMat);
    for (const sx of [-0.52, 0.52]) {
      box(0.06, 0.72, 0.06, tx + sx, 0.36, tz, tableFrameMat);
      box(0.06, 0.06, td + 0.62, tx + sx, 0.2, tz, tableFrameMat);
      // 2 fixed emerald-green molded plastic chairs per side (4 seats total)
      for (const sz of [-0.56, 0.56]) {
        const seatX = tx + sx * 0.76;
        const seatZ = tz + sz;
        const backOffset = sz > 0 ? 0.16 : -0.16;
        // Chair support leg + black rubber foot
        box(0.05, 0.4, 0.05, seatX, 0.2, seatZ, tableFrameMat);
        box(0.07, 0.04, 0.07, seatX, 0.02, seatZ, footBlackMat);
        // Emerald-green molded seat pan + curved-style backrest
        box(0.38, 0.06, 0.36, seatX, 0.43, seatZ, chairGreenMat);
        box(0.38, 0.34, 0.06, seatX, 0.62, seatZ + backOffset, chairGreenMat);
      }
    }
    obstacles.push({
      minX: tx - tw / 2 - 0.08,
      maxX: tx + tw / 2 + 0.08,
      minZ: tz - td / 2 - 0.42,
      maxZ: tz + td / 2 + 0.42,
    });
  }

  for (const tx of [-0.2, 2.45]) {
    for (const tz of [-3.9, -1.35, 1.2]) {
      addCanteenTableSet(tx, tz);
    }
  }
  // Extra pair of dining tables near the north-east bright window
  addCanteenTableSet(5.6, -3.9);
  addCanteenTableSet(5.6, -1.35);

  const hallGroup = finish();
  scene.add(hallGroup);

  // Player character
  const walker = createCampusWalker(appearance?.baseModelId);
  if (appearance?.jacketHex) walker.setOutfitColors(appearance.jacketHex, appearance.trimHex);
  scene.add(walker.group);

  let firstPerson = false;
  let playerX = doorX;
  let playerZ = D / 2 - 1.55;
  let playerYaw = Math.PI; // Facing into the canteen (-Z)
  let walkCycle = 0;
  let exitArmed = false; // Require stepping into the hall or waiting briefly before exit triggers
  let exitTriggered = false;
  let elapsed = 0;

  const PLAYER_RADIUS = 0.28;
  const ROOM_MIN_X = -W / 2 + 0.25;
  const ROOM_MAX_X = W / 2 - 0.25;
  const ROOM_MIN_Z = -D / 2 + 0.25;
  const ROOM_MAX_Z = D / 2 - 0.25;

  function collidesAt(x: number, z: number): boolean {
    if (
      x < ROOM_MIN_X + PLAYER_RADIUS ||
      x > ROOM_MAX_X - PLAYER_RADIUS ||
      z < ROOM_MIN_Z + PLAYER_RADIUS ||
      z > ROOM_MAX_Z - PLAYER_RADIUS
    ) {
      return true;
    }
    for (const obs of obstacles) {
      if (
        x + PLAYER_RADIUS > obs.minX &&
        x - PLAYER_RADIUS < obs.maxX &&
        z + PLAYER_RADIUS > obs.minZ &&
        z - PLAYER_RADIUS < obs.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  walker.group.position.set(playerX, 0.02, playerZ);
  walker.group.rotation.set(0, playerYaw, 0);
  camera.position.set(playerX, 3.25, playerZ + 3.4);
  camera.lookAt(playerX, 1.15, playerZ - 2.2);

  return {
    scene,
    camera,
    setFirstPerson(value: boolean) {
      firstPerson = value;
      walker.group.visible = !value;
    },
    getPlayerPosition() {
      return [playerX, playerZ] as const;
    },
    isAtExitDoor() {
      return Math.abs(playerX - doorX) <= 1.15 && playerZ >= D / 2 - 0.95;
    },
    update(dt: number, move: CanteenMoveInput = { x: 0, z: 0 }) {
      elapsed += dt;
      if (playerZ < D / 2 - 1.3 || elapsed > 0.8) {
        exitArmed = true;
      }

      const mag = Math.hypot(move.x, move.z);
      const isMoving = mag > 0.01;
      if (firstPerson) {
        if (Math.abs(move.x) > 0.01) {
          playerYaw -= move.x * 1.9 * dt;
        }
        if (Math.abs(move.z) > 0.01) {
          const speed = 3.5;
          const forward = -move.z;
          const dx = Math.sin(playerYaw) * forward * speed * dt;
          const dz = Math.cos(playerYaw) * forward * speed * dt;
          if (!collidesAt(playerX + dx, playerZ)) playerX += dx;
          if (!collidesAt(playerX, playerZ + dz)) playerZ += dz;
          walkCycle += dt * 11;
        }
      } else if (isMoving) {
        const speed = 3.7;
        const dx = (move.x / mag) * speed * dt;
        const dz = (move.z / mag) * speed * dt;
        if (!collidesAt(playerX + dx, playerZ)) playerX += dx;
        if (!collidesAt(playerX, playerZ + dz)) playerZ += dz;
        playerYaw = Math.atan2(dx, dz);
        walkCycle += dt * 11;
      }

      walker.group.visible = !firstPerson;
      walker.group.position.set(playerX, 0.02, playerZ);
      walker.group.rotation.set(0, playerYaw, 0);
      walker.stride(walkCycle, isMoving);

      if (firstPerson) {
        camera.position.set(playerX, 1.52, playerZ);
        camera.lookAt(playerX + Math.sin(playerYaw) * 4, 1.46, playerZ + Math.cos(playerYaw) * 4);
      } else {
        const targetCamX = THREE.MathUtils.clamp(playerX * 0.72, -4.8, 5.2);
        const targetCamZ = THREE.MathUtils.clamp(playerZ + 4.4, -1.2, D / 2 + 1.8);
        camera.position.lerp(
          new THREE.Vector3(targetCamX, 3.32, targetCamZ),
          Math.min(1, Math.max(0.18, dt * 6)),
        );
        camera.lookAt(playerX * 0.82, 1.12, playerZ - 1.35);
      }

      if (
        exitArmed &&
        !exitTriggered &&
        Math.abs(playerX - doorX) <= 1.15 &&
        playerZ >= D / 2 - 0.95
      ) {
        exitTriggered = true;
        return 'exit-door';
      }
      return null;
    },
    render(renderer: THREE.WebGLRenderer, aspect: number) {
      if (camera.aspect !== aspect) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      renderer.render(scene, camera);
    },
    dispose() {
      const mats = new Set<THREE.Material>();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const list = Array.isArray(obj.material) ? obj.material : [obj.material];
          list.forEach((m) => mats.add(m));
        }
      });
      mats.forEach((m) => {
        if (m instanceof THREE.MeshStandardMaterial && m.map) m.map.dispose();
        m.dispose();
      });
    },
  };
}
