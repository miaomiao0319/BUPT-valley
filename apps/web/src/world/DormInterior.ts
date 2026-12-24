import * as THREE from 'three';
import { createBlockMesh, paint, pixelPaint } from './BlockMesh';
import { createCampusWalker } from './TeachingLot';

export type DormScenePhase =
  'enter-roam' | 'bed-sit' | 'night-bed' | 'morning-wake' | 'morning-roam';

export type DormMoveInput = { x: number; z: number };

export type DormInteriorScene = {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  setPhase(phase: DormScenePhase): void;
  getPhase(): DormScenePhase;
  getPlayerPosition(): readonly [number, number];
  isAtExitDoor(): boolean;
  isNearPlayerBed(): boolean;
  hitTestPlayerBed(ndcX: number, ndcY: number): boolean;
  setOutfitColors(jacketHex: string, trimHex?: string): void;
  setBaseModel(modelId: string): void;
  update(dt: number, move?: DormMoveInput): 'exit-door' | null;
  render(renderer: THREE.WebGLRenderer, aspect: number): void;
  dispose(): void;
};

type QuiltTheme = 'sky-stripe' | 'starry-moon' | 'coral-plaid' | 'forest-leaf';

type ObstacleBox = { minX: number; maxX: number; minZ: number; maxZ: number };

function createWoodFloorMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const planks = ['#d8b992', '#cfb089', '#dec19b', '#d3b48c'];
  const plankH = 16;
  for (let row = 0; row < 8; row++) {
    ctx.fillStyle = planks[row % planks.length]!;
    ctx.fillRect(0, row * plankH, 128, plankH);
    ctx.fillStyle = '#b9966c';
    ctx.fillRect(0, (row + 1) * plankH - 1, 128, 1);
    const seam = ((row * 37 + 19) % 96) + 16;
    ctx.fillRect(seam, row * plankH, 1, plankH);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.magFilter = THREE.NearestFilter;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78 });
}

function createQuiltMaterial(theme: QuiltTheme) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  if (theme === 'sky-stripe') {
    // Stardew-style cozy sky-blue vertical stripes
    ctx.fillStyle = '#7bb4df';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#97c8ec';
    for (let x = 0; x < 64; x += 8) ctx.fillRect(x, 0, 4, 64);
    ctx.fillStyle = '#639cc8';
    ctx.fillRect(0, 0, 64, 5);
    ctx.fillRect(0, 59, 64, 5);
  } else if (theme === 'starry-moon') {
    // Stardew-style deep navy starry moon quilt
    ctx.fillStyle = '#2d3f80';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#3b519c';
    ctx.fillRect(4, 4, 56, 56);
    // Crescent moon
    ctx.fillStyle = '#fbd45b';
    ctx.fillRect(14, 22, 16, 18);
    ctx.fillStyle = '#3b519c';
    ctx.fillRect(20, 20, 12, 14);
    // Tiny pixel stars
    ctx.fillStyle = '#fff1a8';
    for (const [sx, sy] of [
      [42, 14],
      [50, 26],
      [38, 36],
      [48, 46],
      [20, 48],
      [10, 14],
      [34, 18],
    ]) {
      ctx.fillRect(sx, sy, 3, 3);
    }
  } else if (theme === 'coral-plaid') {
    // Stardew-style warm red & cream gingham plaid
    ctx.fillStyle = '#e78069';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#f6d8c4';
    for (let i = 0; i < 64; i += 16) {
      ctx.fillRect(i, 0, 8, 64);
      ctx.fillRect(0, i, 64, 8);
    }
    ctx.fillStyle = '#cf5a45';
    for (let y = 8; y < 64; y += 16) {
      for (let x = 8; x < 64; x += 16) {
        ctx.fillRect(x, y, 8, 8);
      }
    }
  } else {
    // Stardew-style forest green cozy botanical quilt
    ctx.fillStyle = '#479658';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#62b36d';
    for (let y = 6; y < 60; y += 14) {
      for (let x = 6; x < 60; x += 14) {
        ctx.fillRect(x, y, 6, 4);
        ctx.fillRect(x + 4, y + 4, 6, 4);
      }
    }
    ctx.fillStyle = '#367844';
    ctx.fillRect(0, 0, 64, 4);
    ctx.fillRect(0, 60, 64, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 });
}

function createWindowBackdrop(mode: 'night' | 'morning') {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 180;
  const ctx = canvas.getContext('2d')!;
  if (mode === 'night') {
    const grad = ctx.createLinearGradient(0, 0, 0, 180);
    grad.addColorStop(0, '#0f1c38');
    grad.addColorStop(0.65, '#1d3258');
    grad.addColorStop(1, '#2b4269');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 320, 180);
    // Crescent moon
    ctx.fillStyle = '#faeec6';
    ctx.fillRect(230, 24, 26, 26);
    ctx.fillStyle = '#142444';
    ctx.fillRect(239, 21, 20, 20);
    // Stars
    ctx.fillStyle = '#fff7da';
    for (const [x, y] of [
      [34, 24],
      [78, 42],
      [136, 20],
      [182, 48],
      [278, 56],
      [62, 76],
      [158, 72],
      [210, 32],
    ]) {
      ctx.fillRect(x, y, 4, 4);
    }
    // Distant campus dorms at night
    ctx.fillStyle = '#152036';
    ctx.fillRect(0, 124, 320, 56);
    ctx.fillStyle = '#f3cb74';
    for (const [x, y] of [
      [28, 136],
      [56, 136],
      [112, 142],
      [196, 134],
      [252, 140],
    ]) {
      ctx.fillRect(x, y, 8, 6);
    }
  } else {
    // Bright sunny morning sky with a radiant pixel sun directly visible through the window
    const grad = ctx.createLinearGradient(0, 0, 0, 180);
    grad.addColorStop(0, '#5fb2eb');
    grad.addColorStop(0.55, '#a8dcf8');
    grad.addColorStop(1, '#fff0c4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 320, 180);
    // Glowing morning sun halo + bright core
    ctx.fillStyle = '#fff5b8';
    ctx.fillRect(132, 18, 56, 56);
    ctx.fillStyle = '#ffe678';
    ctx.fillRect(140, 26, 40, 40);
    ctx.fillStyle = '#fffce0';
    ctx.fillRect(148, 34, 24, 24);
    // Soft pixel clouds
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(26, 40, 54, 14);
    ctx.fillRect(36, 30, 32, 12);
    ctx.fillRect(224, 48, 60, 14);
    ctx.fillRect(236, 38, 34, 12);
    // Sunlit green campus trees & horizon
    ctx.fillStyle = '#8ec27e';
    ctx.fillRect(0, 136, 320, 44);
    ctx.fillStyle = '#73ab66';
    for (let x = 14; x < 310; x += 48) {
      ctx.fillRect(x, 120, 32, 24);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return new THREE.MeshBasicMaterial({ map: tex });
}

function createExitMatMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3b6f5c';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#f3d999';
  ctx.fillRect(4, 4, 120, 56);
  ctx.fillStyle = '#2d5748';
  ctx.fillRect(8, 8, 112, 48);
  ctx.fillStyle = '#fff6dc';
  ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('出门 ↓', 64, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
}

function createDoorPlaqueMaterial(roomNumber: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2e5c9a';
  ctx.fillRect(0, 0, 160, 64);
  ctx.fillStyle = '#f8f9fb';
  ctx.fillRect(5, 5, 150, 54);
  ctx.fillStyle = '#2e5c9a';
  ctx.fillRect(9, 9, 142, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(roomNumber, 80, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
}

/**
 * Detailed 4-person BUPT Shahe dorm room interior with Stardew-Valley-inspired cozy wooden beds,
 * bright sunny balcony window, and walkable morning exploration up to the exit door.
 */
export type PlayerAppearanceOptions = {
  baseModelId?: string;
  jacketHex?: string;
  trimHex?: string;
};

export function createDormInteriorScene(appearance?: PlayerAppearanceOptions): DormInteriorScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x162033);

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 45);

  // Lighting setup switched cleanly between cozy night and radiant sunny morning
  const hemi = new THREE.HemisphereLight(0x98b2de, 0x4b4036, 0.72);
  const sunLight = new THREE.DirectionalLight(0x9ab8f0, 0.95);
  sunLight.position.set(0.6, 4.2, -5.2);
  const deskLamp = new THREE.PointLight(0xffcb80, 2.0, 7.5, 1.4);
  deskLamp.position.set(-2.35, 1.25, -1.35);
  const roomFill = new THREE.PointLight(0xfff4df, 0.25, 12, 1.2);
  roomFill.position.set(0, 3.05, 0.2);
  scene.add(hemi, sunLight, deskLamp, roomFill);

  // Cozy pixel/voxel materials (smooth warm timber — no brick patterns on beds!)
  const floorMat = createWoodFloorMaterial();
  const wallMat = pixelPaint('tile', '#efe9dc', ['#f6f1e6', '#f2ece0', '#f8f4eb'], 0.08, 0.92);
  const wallDadoMat = paint(0xe3d6c1);
  const trimMat = paint(0xbfa482);
  const woodDark = paint(0x744729);
  const woodMid = paint(0x98613b);
  const woodLight = paint(0xbb8254);
  const woodKnob = paint(0xd69f68);
  const mattressMat = paint(0xf9f5eb);
  const pillowMat = paint(0xfffdf8);
  const pillowEdgeMat = paint(0xeae3d3);
  const quiltFoldMat = paint(0xf6f3ea);
  const curtainMat = paint(0xf2e8d4);
  const windowFrameMat = paint(0x56626b);
  const rugMainMat = pixelPaint('tile', '#d8b98f', ['#e3c69e', '#d2b287', '#e8cea8'], 0.15, 0.95);
  const rugBorderMat = paint(0xb56d55);
  const deskMat = paint(0xc49566);
  const chairMat = paint(0x885838);
  const metalMat = paint(0x525d66);
  const laptopMat = paint(0x3f4750);
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x7ab4e2,
    emissive: 0x3b6f9c,
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });
  const lampShadeMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: 0xffbc55,
    emissiveIntensity: 0.8,
    roughness: 0.45,
  });
  const plantPotMat = paint(0xb96848);
  const plantLeafMat = paint(0x569658);
  const posterA = paint(0xd47d64);
  const posterB = paint(0x6191b8);
  const posterC = paint(0xd9b25f);
  const doorMat = paint(0x8c5936);
  const doorHandleMat = paint(0xe0b958);
  const acMat = paint(0xf3f4f6);
  const waterMat = paint(0x88c9e8);

  const quilts: Record<QuiltTheme, THREE.MeshStandardMaterial> = {
    'sky-stripe': createQuiltMaterial('sky-stripe'),
    'starry-moon': createQuiltMaterial('starry-moon'),
    'coral-plaid': createQuiltMaterial('coral-plaid'),
    'forest-leaf': createQuiltMaterial('forest-leaf'),
  };

  const { box, finish } = createBlockMesh();
  const obstacles: ObstacleBox[] = [];

  // Room shell: 7.6m wide (X: -3.8..3.8) × 7.8m deep (Z: -3.9..3.9) × 3.3m tall
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.16, 7.8), floorMat);
  floorMesh.position.set(0, -0.08, 0);
  scene.add(floorMesh);

  // Open-top cutaway interior (no ceiling slab) so the camera is never obstructed by a white roof
  box(0.18, 3.3, 7.8, -3.82, 1.65, 0, wallMat);
  box(0.18, 3.3, 7.8, 3.82, 1.65, 0, wallMat);
  // Warm wainscoting (wall dado) + baseboard trim
  box(0.05, 0.85, 7.6, -3.7, 0.425, 0, wallDadoMat);
  box(0.05, 0.85, 7.6, 3.7, 0.425, 0, wallDadoMat);
  box(0.07, 0.12, 7.6, -3.69, 0.06, 0, trimMat);
  box(0.07, 0.12, 7.6, 3.69, 0.06, 0, trimMat);

  // North wall framed around a wide, sunny balcony window (x: -2.15..2.15, y: 0.62..2.85)
  box(1.72, 3.3, 0.18, -2.98, 1.65, -3.86, wallMat);
  box(1.72, 3.3, 0.18, 2.98, 1.65, -3.86, wallMat);
  box(4.36, 0.62, 0.18, 0, 0.31, -3.86, wallMat);
  box(4.36, 0.48, 0.18, 0, 3.06, -3.86, wallMat);
  // Window sill, crisp mullions, and airy morning curtains
  box(4.56, 0.09, 0.36, 0, 0.62, -3.76, trimMat);
  box(4.36, 0.08, 0.12, 0, 2.84, -3.82, windowFrameMat);
  box(0.08, 2.24, 0.12, -2.14, 1.73, -3.82, windowFrameMat);
  box(0.08, 2.24, 0.12, 2.14, 1.73, -3.82, windowFrameMat);
  box(0.07, 2.24, 0.1, -0.72, 1.73, -3.82, windowFrameMat);
  box(0.07, 2.24, 0.1, 0.72, 1.73, -3.82, windowFrameMat);
  box(4.85, 0.05, 0.05, 0, 2.98, -3.66, woodDark);
  box(0.55, 2.42, 0.12, -2.12, 1.76, -3.62, curtainMat);
  box(0.55, 2.42, 0.12, 2.12, 1.76, -3.62, curtainMat);

  // South exit wall kept low so the overhead third-person camera always has a crystal-clear view
  box(2.75, 0.95, 0.18, -2.42, 0.475, 3.84, wallDadoMat);
  box(2.75, 0.95, 0.18, 2.42, 0.475, 3.84, wallDadoMat);
  // Dorm exit door frame & door panel centered at x = 0, z = 3.84
  box(0.12, 2.1, 0.22, -0.68, 1.05, 3.84, woodDark);
  box(0.12, 2.1, 0.22, 0.68, 1.05, 3.84, woodDark);
  box(1.48, 0.12, 0.22, 0, 2.12, 3.84, woodDark);
  box(1.24, 2.02, 0.08, 0, 1.01, 3.88, doorMat);
  box(0.06, 0.06, 0.14, 0.46, 0.96, 3.8, doorHandleMat);

  // Room plaque & glowing exit doormat inside the south entrance
  const plaqueMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.22),
    createDoorPlaqueMaterial('402 寝室'),
  );
  plaqueMesh.position.set(0, 1.72, 3.82);
  plaqueMesh.rotation.y = Math.PI;
  scene.add(plaqueMesh);

  const exitMatMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.72), createExitMatMaterial());
  exitMatMesh.rotation.x = -Math.PI / 2;
  exitMatMesh.position.set(0, 0.014, 3.16);
  scene.add(exitMatMesh);

  // Central cozy woven rug & shared low coffee table
  box(2.2, 0.024, 3.5, 0, 0.012, -0.25, rugBorderMat);
  box(1.96, 0.028, 3.24, 0, 0.015, -0.25, rugMainMat);
  // Shared coffee table in the upper-center of the rug (leaves wide aisles around it)
  box(0.84, 0.06, 0.62, 0, 0.38, -1.15, woodLight);
  for (const [lx, lz] of [
    [-0.34, -1.38],
    [0.34, -1.38],
    [-0.34, -0.92],
    [0.34, -0.92],
  ]) {
    box(0.06, 0.36, 0.06, lx, 0.18, lz, woodDark);
  }
  // Small potted plant + fruit basket on coffee table
  box(0.16, 0.14, 0.16, -0.2, 0.48, -1.18, plantPotMat);
  box(0.24, 0.18, 0.24, -0.2, 0.62, -1.18, plantLeafMat);
  box(0.26, 0.09, 0.22, 0.18, 0.455, -1.12, posterC);
  obstacles.push({ minX: -0.48, maxX: 0.48, minZ: -1.52, maxZ: -0.78 });

  /**
   * Builds a Stardew-Valley-inspired cozy wooden bed with slatted headboard/footboard,
   * four finial posts with rounded wooden knobs, plush twin pillows, and a custom patterned quilt.
   */
  function addStardewBed(
    cx: number,
    cz: number,
    theme: QuiltTheme,
    includeQuilt = true,
  ): THREE.Group {
    const bedGroup = new THREE.Group();
    const b = createBlockMesh();
    const w = 1.24;
    const len = 2.08;
    const halfW = w / 2;
    const halfL = len / 2;

    // Warm timber side rails & under-bed frame (elevated slightly on 4 wooden legs)
    b.box(w - 0.08, 0.2, len - 0.12, 0, 0.24, 0, woodMid);
    b.box(w, 0.07, len - 0.06, 0, 0.35, 0, woodDark);

    // 4 corner posts with Stardew-style wooden ball finials
    for (const [px, pz, postH] of [
      [-halfW + 0.05, -halfL + 0.05, 1.02],
      [halfW - 0.05, -halfL + 0.05, 1.02],
      [-halfW + 0.05, halfL - 0.05, 0.68],
      [halfW - 0.05, halfL - 0.05, 0.68],
    ] as const) {
      b.box(0.1, postH, 0.1, px, postH / 2, pz, woodDark);
      b.box(0.13, 0.12, 0.13, px, postH + 0.05, pz, woodKnob);
    }

    // Slatted headboard with arched-stepped top crown (north end, z = -halfL + 0.05)
    b.box(w - 0.12, 0.12, 0.07, 0, 0.94, -halfL + 0.05, woodMid);
    b.box(w * 0.62, 0.1, 0.07, 0, 1.04, -halfL + 0.05, woodLight);
    b.box(w - 0.12, 0.09, 0.07, 0, 0.42, -halfL + 0.05, woodMid);
    for (let s = -2; s <= 2; s++) {
      b.box(0.08, 0.46, 0.05, s * 0.2, 0.68, -halfL + 0.05, woodLight);
    }

    // Low slatted footboard (south end, z = +halfL - 0.05)
    b.box(w - 0.12, 0.09, 0.07, 0, 0.62, halfL - 0.05, woodMid);
    b.box(w - 0.12, 0.08, 0.07, 0, 0.34, halfL - 0.05, woodMid);
    for (let s = -2; s <= 2; s++) {
      b.box(0.07, 0.24, 0.05, s * 0.2, 0.48, halfL - 0.05, woodLight);
    }

    // Plush cream mattress
    b.box(w - 0.14, 0.18, len - 0.18, 0, 0.45, 0, mattressMat);

    // Pair of soft puffy pillows
    for (const px of [-0.26, 0.26]) {
      b.box(0.46, 0.13, 0.34, px, 0.59, -halfL + 0.32, pillowEdgeMat);
      b.box(0.42, 0.15, 0.3, px, 0.61, -halfL + 0.32, pillowMat);
    }

    bedGroup.add(b.finish());

    if (includeQuilt) {
      // Soft patterned Stardew quilt + clean folded white top edge
      const quiltGeo = new THREE.BoxGeometry(w - 0.06, 0.17, len * 0.66);
      const quiltMesh = new THREE.Mesh(quiltGeo, quilts[theme]);
      quiltMesh.position.set(0, 0.55, 0.24);
      bedGroup.add(quiltMesh);

      const foldMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.19, 0.2), quiltFoldMat);
      foldMesh.position.set(0, 0.56, -0.38);
      bedGroup.add(foldMesh);
    }

    bedGroup.position.set(cx, 0, cz);
    scene.add(bedGroup);
    obstacles.push({
      minX: cx - halfW - 0.12,
      maxX: cx + halfW + 0.12,
      minZ: cz - halfL - 0.12,
      maxZ: cz + halfL + 0.12,
    });
    return bedGroup;
  }

  /**
   * Adds a paired study desk, chair, bookshelf, laptop, lamp, and wardrobe for each dorm resident.
   */
  function addStudyDeskAndWardrobe(side: 'west' | 'east', cz: number, hasLamp: boolean) {
    const wallX = side === 'west' ? -3.22 : 3.22;
    const faceSign = side === 'west' ? 1 : -1;
    // Study desk
    box(0.84, 0.07, 1.18, wallX, 0.76, cz, deskMat);
    box(0.07, 0.74, 1.14, wallX - faceSign * 0.36, 0.37, cz, woodDark);
    box(0.78, 0.74, 0.07, wallX, 0.37, cz - 0.54, woodDark);
    box(0.78, 0.74, 0.07, wallX, 0.37, cz + 0.54, woodDark);
    // Bookshelf hutch with colorful textbooks
    box(0.28, 0.86, 1.12, wallX - faceSign * 0.24, 1.22, cz, deskMat);
    box(0.16, 0.22, 0.08, wallX - faceSign * 0.18, 1.15, cz - 0.28, posterA);
    box(0.16, 0.26, 0.08, wallX - faceSign * 0.18, 1.17, cz - 0.18, posterB);
    box(0.16, 0.2, 0.08, wallX - faceSign * 0.18, 1.14, cz - 0.08, posterC);
    // Laptop on desk
    box(0.3, 0.03, 0.38, wallX + faceSign * 0.08, 0.81, cz + 0.08, laptopMat);
    box(0.03, 0.22, 0.36, wallX - faceSign * 0.06, 0.92, cz + 0.08, laptopMat);
    box(0.02, 0.18, 0.32, wallX - faceSign * 0.04, 0.92, cz + 0.08, screenMat);
    // Bedside lamp (for player's desk) or mug
    if (hasLamp) {
      box(0.14, 0.04, 0.14, wallX + faceSign * 0.14, 0.81, cz - 0.36, metalMat);
      box(0.04, 0.26, 0.04, wallX + faceSign * 0.14, 0.95, cz - 0.36, metalMat);
      box(0.22, 0.18, 0.22, wallX + faceSign * 0.14, 1.12, cz - 0.36, lampShadeMat);
    } else {
      box(0.1, 0.12, 0.1, wallX + faceSign * 0.16, 0.85, cz - 0.34, pillowMat);
    }
    // Tucked desk chair
    const chairX = wallX + faceSign * 0.62;
    box(0.42, 0.06, 0.42, chairX, 0.44, cz, chairMat);
    box(0.06, 0.44, 0.4, chairX + faceSign * 0.18, 0.68, cz, chairMat);
    box(0.05, 0.42, 0.05, chairX - 0.16, 0.21, cz - 0.16, metalMat);
    box(0.05, 0.42, 0.05, chairX - 0.16, 0.21, cz + 0.16, metalMat);
    box(0.05, 0.42, 0.05, chairX + 0.16, 0.21, cz - 0.16, metalMat);
    box(0.05, 0.42, 0.05, chairX + 0.16, 0.21, cz + 0.16, metalMat);

    obstacles.push({
      minX: Math.min(wallX - 0.48, chairX - 0.28),
      maxX: Math.max(wallX + 0.48, chairX + 0.28),
      minZ: cz - 0.64,
      maxZ: cz + 0.64,
    });
  }

  // === 4-PERSON DORM LAYOUT ===
  // 1. Player's bed (Northwest, sky-blue striped Stardew bed) — quilt managed separately for sleep/wake
  const playerBedGroup = addStardewBed(-2.82, -2.5, 'sky-stripe', false);
  // 2. Roommate 1's bed (Northeast, starry moon Stardew bed)
  addStardewBed(2.82, -2.5, 'starry-moon', true);
  // 3. Roommate 2's bed (Southwest, warm coral plaid Stardew bed)
  addStardewBed(-2.82, 1.95, 'coral-plaid', true);
  // 4. Roommate 3's bed (Southeast, forest green Stardew bed)
  addStardewBed(2.82, 1.95, 'forest-leaf', true);

  // 4 paired study desks in the middle zones along west & east walls
  addStudyDeskAndWardrobe('west', -0.68, true);
  addStudyDeskAndWardrobe('east', -0.68, false);
  addStudyDeskAndWardrobe('west', 0.48, false);
  addStudyDeskAndWardrobe('east', 0.48, false);

  // Tall corner wardrobes flanking the south door
  for (const wx of [-2.45, 2.45]) {
    box(1.05, 2.15, 0.62, wx, 1.075, 3.42, woodMid);
    box(0.46, 1.96, 0.05, wx - 0.25, 1.08, 3.1, woodLight);
    box(0.46, 1.96, 0.05, wx + 0.25, 1.08, 3.1, woodLight);
    box(0.04, 0.18, 0.05, wx - 0.06, 1.08, 3.06, woodDark);
    box(0.04, 0.18, 0.05, wx + 0.06, 1.08, 3.06, woodDark);
    obstacles.push({ minX: wx - 0.58, maxX: wx + 0.58, minZ: 3.02, maxZ: 3.8 });
  }

  // Dorm life details: wall-mounted AC, posters, water dispenser, potted corner plant
  box(0.24, 0.3, 1.05, -3.58, 2.65, -0.2, acMat);
  box(0.04, 0.55, 0.42, -3.69, 1.85, -2.4, posterB);
  box(0.04, 0.42, 0.58, -3.69, 1.92, 1.85, posterA);
  box(0.04, 0.58, 0.84, 3.69, 1.86, -0.1, posterC);
  // Water dispenser near east door side
  box(0.42, 0.92, 0.42, 1.48, 0.46, 3.42, acMat);
  box(0.28, 0.38, 0.28, 1.48, 1.12, 3.42, waterMat);
  obstacles.push({ minX: 1.22, maxX: 1.74, minZ: 3.15, maxZ: 3.72 });
  // Potted plant near northwest balcony corner
  box(0.28, 0.3, 0.28, -1.68, 0.15, -3.42, plantPotMat);
  box(0.44, 0.52, 0.44, -1.68, 0.54, -3.42, plantLeafMat);
  obstacles.push({ minX: -1.94, maxX: -1.42, minZ: -3.68, maxZ: -3.16 });

  const roomGroup = finish();
  scene.add(roomGroup);

  // Player bed's dynamic quilt (full tucked quilt for night sleep, neatly made bed for morning)
  const playerBedQuilt = new THREE.Group();
  const qMain = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.19, 1.38), quilts['sky-stripe']);
  qMain.position.set(0, 0.56, 0.22);
  const qFold = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.21, 0.2), quiltFoldMat);
  qFold.position.set(0, 0.57, -0.4);
  playerBedQuilt.add(qMain, qFold);
  playerBedQuilt.position.set(-2.82, 0, -2.5);
  scene.add(playerBedQuilt);

  // Window sky backdrop (swapped between starry night and radiant sunny morning)
  const nightSkyMat = createWindowBackdrop('night');
  const morningSkyMat = createWindowBackdrop('morning');
  const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.4), nightSkyMat);
  skyPlane.position.set(0, 1.74, -3.96);
  scene.add(skyPlane);

  // Warm golden morning sunbeams streaming from the north window across the dorm floor
  const sunbeamMat = new THREE.MeshBasicMaterial({
    color: 0xffe89e,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sunbeam = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 4.8), sunbeamMat);
  sunbeam.position.set(0, 1.08, -1.55);
  sunbeam.rotation.set(-0.62, 0, 0);
  sunbeam.visible = false;
  scene.add(sunbeam);

  // Player character (reusing campus walker with chosen model & outfit)
  const walker = createCampusWalker(appearance?.baseModelId);
  if (appearance?.jacketHex) walker.setOutfitColors(appearance.jacketHex, appearance.trimHex);
  scene.add(walker.group);

  let phase: DormScenePhase = 'night-bed';
  let elapsed = 0;
  let playerX = -1.62;
  let playerZ = -2.28;
  let playerYaw = 0.4;
  let walkCycle = 0;
  let exitTriggered = false;

  const PLAYER_RADIUS = 0.28;
  const ROOM_MIN_X = -3.42;
  const ROOM_MAX_X = 3.42;
  const ROOM_MIN_Z = -3.42;
  const ROOM_MAX_Z = 3.42;

  function collidesAt(x: number, z: number): boolean {
    if (
      x < ROOM_MIN_X + PLAYER_RADIUS ||
      x > ROOM_MAX_X - PLAYER_RADIUS ||
      z < ROOM_MIN_Z + PLAYER_RADIUS ||
      z > ROOM_MAX_Z - PLAYER_RADIUS
    ) {
      return true;
    }
    for (const boxObs of obstacles) {
      if (
        x + PLAYER_RADIUS > boxObs.minX &&
        x - PLAYER_RADIUS < boxObs.maxX &&
        z + PLAYER_RADIUS > boxObs.minZ &&
        z - PLAYER_RADIUS < boxObs.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  const bedRaycaster = new THREE.Raycaster();
  const bedPointer = new THREE.Vector2();
  const bedTargets: THREE.Object3D[] = [playerBedGroup, playerBedQuilt];

  function applyPhaseVisuals(next: DormScenePhase) {
    const prev = phase;
    phase = next;
    elapsed = 0;
    exitTriggered = false;
    const isNight = next === 'night-bed';

    scene.background = new THREE.Color(isNight ? 0x162033 : 0xd8eef9);
    skyPlane.material = isNight ? nightSkyMat : morningSkyMat;
    sunbeam.visible = !isNight;

    // Bright sunny room vs. calm cozy night lighting
    hemi.color.setHex(isNight ? 0x90acd8 : 0xfff8e6);
    hemi.groundColor.setHex(isNight ? 0x453b32 : 0xd8c5a8);
    hemi.intensity = isNight ? 0.72 : 1.95;
    sunLight.color.setHex(isNight ? 0x8eb2f2 : 0xffe6aa);
    sunLight.intensity = isNight ? 0.9 : 2.6;
    deskLamp.intensity = isNight ? 2.2 : 0.25;
    roomFill.intensity = isNight ? 0.2 : 1.25;
    lampShadeMat.emissiveIntensity = isNight ? 0.9 : 0.15;

    if (isNight) {
      // Neatly tucked in on player's Stardew bed (head resting on pillows, body under quilt)
      walker.group.position.set(-2.82, 0.72, -1.96);
      walker.group.rotation.set(-Math.PI / 2, 0, 0);
      walker.stride(0, false);
      playerBedQuilt.position.set(-2.82, 0.06, -2.5);
    } else if (next === 'bed-sit') {
      // Seated neatly on the bedside edge facing into the room
      playerX = -1.72;
      playerZ = -2.35;
      playerYaw = Math.PI / 2;
      walker.group.position.set(-2.22, 0.34, -2.35);
      walker.group.rotation.set(0, Math.PI / 2, 0);
      walker.stride(0, false);
      playerBedQuilt.position.set(-2.82, 0, -2.5);
    } else {
      if (next === 'morning-wake') {
        // Standing right by the sunny north window upon waking up
        playerX = 0;
        playerZ = -2.92;
        playerYaw = Math.PI;
      } else if (next === 'enter-roam' && prev !== 'bed-sit') {
        // Entered from the south door facing into the room
        playerX = 0;
        playerZ = 2.05;
        playerYaw = Math.PI;
      }
      walker.group.position.set(playerX, 0.02, playerZ);
      walker.group.rotation.set(0, playerYaw, 0);
      walker.stride(0, false);
      playerBedQuilt.position.set(-2.82, 0, -2.5);
    }
  }

  applyPhaseVisuals('night-bed');

  return {
    scene,
    camera,
    setPhase(next: DormScenePhase) {
      applyPhaseVisuals(next);
    },
    getPhase() {
      return phase;
    },
    getPlayerPosition() {
      return [playerX, playerZ] as const;
    },
    isAtExitDoor() {
      return Math.abs(playerX) <= 0.92 && playerZ >= 2.68;
    },
    isNearPlayerBed() {
      return Math.hypot(playerX - -1.95, playerZ - -2.35) <= 1.65;
    },
    hitTestPlayerBed(ndcX: number, ndcY: number) {
      bedPointer.set(ndcX, ndcY);
      bedRaycaster.setFromCamera(bedPointer, camera);
      return bedRaycaster.intersectObjects(bedTargets, true).length > 0;
    },
    setOutfitColors(jacketHex: string, trimHex?: string) {
      walker.setOutfitColors(jacketHex, trimHex);
    },
    setBaseModel(modelId: string) {
      walker.setBaseModel(modelId);
    },
    update(dt: number, move: DormMoveInput = { x: 0, z: 0 }) {
      elapsed += dt;
      if (phase === 'night-bed') {
        const breath = Math.sin(elapsed * 2.1) * 0.01;
        playerBedQuilt.position.y = 0.06 + breath;
        const sway = Math.sin(elapsed * 0.65) * 0.1;
        camera.position.set(-0.35 + sway, 2.75, 0.95 - Math.min(elapsed, 1.2) * 0.14);
        camera.lookAt(-2.35, 0.78, -2.35);
        return null;
      }

      if (phase === 'bed-sit') {
        const gentle = Math.sin(elapsed * 1.8) * 0.012;
        walker.group.position.set(-2.22, 0.34 + gentle, -2.35);
        walker.group.rotation.set(0, Math.PI / 2 + Math.sin(elapsed * 0.9) * 0.06, 0);
        camera.position.lerp(new THREE.Vector3(0.45, 2.35, -0.55), Math.min(1, dt * 6));
        camera.lookAt(-2.35, 0.88, -2.35);
        return null;
      }

      if (phase === 'morning-wake') {
        // Morning showcase shot: player standing by the sunny north window
        const pan = Math.min(1, elapsed / 1.1);
        const eased = 1 - Math.pow(1 - pan, 3);
        camera.position.set(0.65 - eased * 0.35, 2.55 - eased * 0.1, 0.95 + eased * 0.45);
        camera.lookAt(0, 1.12, -2.95);
        // Gentle idle look out the sunny window
        walker.group.rotation.y = Math.PI + Math.sin(elapsed * 1.4) * 0.12;
        return null;
      }

      // 'enter-roam' & 'morning-roam': walkable 4-person dorm exploration!
      const mag = Math.hypot(move.x, move.z);
      const isMoving = mag > 0.01;
      if (isMoving) {
        const speed = 3.15;
        const dx = (move.x / mag) * speed * dt;
        const dz = (move.z / mag) * speed * dt;
        const nextX = playerX + dx;
        const nextZ = playerZ + dz;
        if (!collidesAt(nextX, playerZ)) playerX = nextX;
        if (!collidesAt(playerX, nextZ)) playerZ = nextZ;
        playerYaw = Math.atan2(dx, dz);
        walkCycle += dt * 11;
      }
      walker.group.position.set(playerX, 0.02, playerZ);
      walker.group.rotation.set(0, playerYaw, 0);
      walker.stride(walkCycle, isMoving);

      // Smooth open-top follow camera that keeps the bright 4-person room unobstructed
      const targetCamX = THREE.MathUtils.clamp(playerX * 0.45, -1.3, 1.3);
      const targetCamZ = THREE.MathUtils.clamp(playerZ + 4.35, 2.6, 6.2);
      camera.position.lerp(new THREE.Vector3(targetCamX, 3.55, targetCamZ), Math.min(1, dt * 6));
      camera.lookAt(playerX * 0.55, 0.85, Math.min(playerZ - 0.9, 1.8));

      if (playerZ < 2.35) {
        exitTriggered = false;
      }
      if (!exitTriggered && Math.abs(playerX) <= 0.92 && playerZ >= 2.68) {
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
      const texs = new Set<THREE.Texture>();
      mats.forEach((m) => {
        if ('map' in m && m.map instanceof THREE.Texture) texs.add(m.map);
        m.dispose();
      });
      texs.forEach((t) => t.dispose());
      nightSkyMat.map?.dispose();
      nightSkyMat.dispose();
      morningSkyMat.map?.dispose();
      morningSkyMat.dispose();
    },
  };
}
