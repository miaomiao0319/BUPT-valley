import * as THREE from 'three';
import { createBlockMesh, paint, pixelPaint } from './BlockMesh';
import { type BuildingKind } from './CampusLayout';

type Exterior = Exclude<BuildingKind, 'teaching' | 'library'>;
type Surface = THREE.MeshStandardMaterial;
type Collision = { x: number; z: number; width: number; depth: number; height: number };

export function campusMaterials() {
  return {
    brick: pixelPaint('brick', '#815951', ['#a46b5d', '#a97063', '#9a6559', '#a06a5e'], 0.42, 0.82),
    terracotta: pixelPaint('tile', '#a77865', ['#b78571', '#b4836d', '#ba8b76'], 0.22),
    gray: pixelPaint('brick', '#64666b', ['#777981', '#71757c', '#7a7d84'], 0.42, 0.82),
    dorm: pixelPaint('brick', '#8b8683', ['#a39a93', '#a8a096', '#9b948c'], 0.42, 0.82),
    stone: pixelPaint('tile', '#aca79a', ['#c5bfb2', '#cfc8bc', '#c4beb4'], 0.26),
    silver: pixelPaint('metal', '#8b9297', ['#bec4c7', '#aab5bf', '#a4b1bd'], 0.36),
    black: pixelPaint('tile', '#38454e', ['#4b5860', '#47525b', '#505d65'], 0.18),
    glass: pixelPaint('glass', '#30516a', ['#6189a5', '#7197ac', '#47718b', '#426681'], 0.75, 0.55),
    sash: paint(0x2e3d46),
    recess: paint(0x433d3b),
    concrete: paint(0xd9d1c4),
    louver: pixelPaint('metal', '#814630', ['#a77559', '#91634e', '#a47153'], 0.72),
    ochre: paint(0xe9a92c),
    floor: pixelPaint('tile', '#938b80', ['#b0a597', '#a79e93', '#b7aca0'], 0.32),
    yannanWall: pixelPaint(
      'brick',
      '#7d756d',
      ['#8e857d', '#948b83', '#857d75', '#8b837a'],
      0.36,
      0.85,
    ),
    yannanSpandrel: pixelPaint('tile', '#5e5650', ['#6b625b', '#635b54', '#706760'], 0.28, 0.88),
    yannanPortal: pixelPaint('tile', '#9e5332', ['#b5613b', '#aa5935', '#bd6840'], 0.24, 0.8),
    canteenGlow: new THREE.MeshStandardMaterial({
      color: 0xf7ebd2,
      emissive: new THREE.Color(0xffe1a8),
      emissiveIntensity: 0.48,
      roughness: 0.22,
    }),
    canteenAccent: paint(0x0ea672),
  };
}

function yannanVerticalSign(text: string, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 460;
  const ctx = canvas.getContext('2d')!;
  const chars = [...text];
  ctx.font = 'bold 96px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, idx) => {
    const y = ((idx + 0.5) / chars.length) * canvas.height;
    ctx.fillStyle = '#3b332d';
    ctx.fillText(ch, 84, y + 4);
    ctx.fillStyle = '#f4efe6';
    ctx.fillText(ch, 80, y);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    }),
  );
}

function yannanCornerPlaque(label: string, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8f9fb';
  ctx.fillRect(0, 0, 280, 128);
  ctx.fillStyle = '#2d6ab0';
  ctx.fillRect(8, 8, 172, 112);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('雁南园', 94, 52);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('YANNAN YUAN', 94, 94);
  const code = label.match(/S\d+/)?.[0] ?? 'S';
  ctx.fillStyle = '#c83e3b';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(code, 228, 66);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.45 }),
  );
}

export function campusSign(text: string, width: number, height: number, panel = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  if (panel) {
    ctx.fillStyle = '#31423e';
    ctx.fillRect(4, 4, 760, 104);
    ctx.fillStyle = '#e0b77a';
    ctx.fillRect(4, 4, 12, 104);
  }
  ctx.font = 'bold 64px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = panel ? '#f7e6c5' : '#49382e';
  ctx.fillText(text, panel ? 387 : 386, panel ? 59 : 61, 700);
  if (!panel) {
    ctx.fillStyle = '#fbefdb';
    ctx.fillText(text, 383, 57, 700);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
    }),
  );
  return sign;
}

export function createExterior(
  kind: Exterior,
  w: number,
  d: number,
  name: string,
  m: ReturnType<typeof campusMaterials>,
) {
  const { box, finish } = createBlockMesh();
  const collision: Collision[] = [];
  const windows = (
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    face: 'front' | 'end',
    mullions = 1,
  ) => {
    const detail = (
      a: number,
      b: number,
      c: number,
      dx: number,
      dy: number,
      dz: number,
      surface: Surface,
    ) => {
      if (face === 'front') box(a, b, c, x + dx, y + dy, z + dz, surface);
      else box(c, b, a, x + dz, y + dy, z + dx, surface);
    };
    detail(width, height, 0.24, 0, 0, -0.18, m.recess);
    detail(width - 0.1, height - 0.1, 0.06, 0, 0, -0.051, m.sash);
    detail(width - 0.2, height - 0.2, 0.025, 0, 0, -0.023, m.glass);
    for (let divider = 1; divider < mullions; divider++) {
      detail(0.06, height - 0.1, 0.05, width * (divider / mullions - 0.5), 0, 0, m.sash);
    }
    detail(width - 0.14, 0.05, 0.045, 0, height * 0.19, 0, m.sash);
    detail(width + 0.11, 0.08, 0.24, 0, -height * 0.5, -0.04, m.concrete);
  };

  function facade(
    x: number,
    z: number,
    width: number,
    floorY: number,
    floorH: number,
    count: number,
    material: Surface,
    fraction: number,
    face: 'front' | 'end',
  ) {
    const spacing = width / count;
    const win = spacing * fraction;
    const opening = floorH * 0.64;
    const pier = (spacing - win) / 2;
    const detail = (a: number, b: number, c: number, pos: number, y: number) => {
      if (face === 'front') box(a, b, c, x + pos, y, z - c / 2, material);
      else box(c, b, a, x - c / 2, y, z + pos, material);
    };
    for (let bay = 0; bay < count; bay++) {
      const pos = (bay + 0.5) * spacing - width / 2;
      for (const side of [-1, 1]) {
        detail(pier, floorH, 0.31, pos + (side * (win + pier)) / 2, floorY);
        detail(win, (floorH - opening) / 2, 0.31, pos, floorY + (side * (floorH + opening)) / 4);
      }
      windows(
        x + (face === 'front' ? pos : 0),
        floorY,
        z + (face === 'end' ? pos : 0),
        win,
        opening,
        face,
        win > 1.5 ? 2 : 1,
      );
    }
  }

  function volume(
    x: number,
    z: number,
    width: number,
    depth: number,
    y: number,
    floors: number,
    floorH: number,
    material: Surface,
    treatment: 'narrow' | 'wide' | 'solid' = 'narrow',
  ) {
    const height = floors * floorH;
    const front = z + depth / 2;
    const right = x + width / 2;
    const back = z - depth / 2;
    box(width, height, 0.36, x, y + height / 2, back + 0.18, material);
    box(0.36, height, depth - 0.37, x - width / 2 + 0.18, y + height / 2, z + 0.01, material);
    box(width - 0.3, 0.2, depth - 0.3, x, y + height - 0.1, z, m.floor);
    if (treatment === 'solid') {
      box(width, height, 0.32, x, y + height / 2, front - 0.16, material);
      box(0.32, height, depth - 0.4, right - 0.16, y + height / 2, z, material);
    } else {
      const fraction = treatment === 'wide' ? 0.69 : 0.42;
      for (let floor = 0; floor < floors; floor++) {
        const center = y + (floor + 0.5) * floorH;
        facade(
          x,
          front,
          width,
          center,
          floorH,
          Math.max(2, Math.round(width / (treatment === 'wide' ? 2.7 : 1.78))),
          material,
          fraction,
          'front',
        );
        facade(
          right,
          z,
          depth - 0.35,
          center,
          floorH,
          Math.max(2, Math.round(depth / 2.4)),
          material,
          fraction,
          'end',
        );
      }
    }
    if (y === 0) {
      box(width + 0.08, 0.28, depth + 0.08, x, 0.14, z, m.stone);
      collision.push({ x, z, width, depth, height });
    }
    roofEdge(x, z, width, depth, y + height, material);
    return y + height;
  }

  function roofEdge(
    x: number,
    z: number,
    width: number,
    depth: number,
    y: number,
    surface: Surface,
  ) {
    for (const side of [-1, 1]) {
      box(width, 0.38, 0.22, x, y + 0.15, z + side * (depth / 2 - 0.105), surface);
      box(width + 0.06, 0.075, 0.25, x, y + 0.37, z + side * (depth / 2 - 0.105), m.concrete);
      box(0.22, 0.38, depth - 0.44, x + side * (width / 2 - 0.105), y + 0.15, z, surface);
      box(0.25, 0.075, depth - 0.45, x + side * (width / 2 - 0.105), y + 0.37, z, m.concrete);
    }
  }

  function glazing(
    x: number,
    z: number,
    y: number,
    width: number,
    height: number,
    divisions: number,
  ) {
    box(width, height, 0.3, x, y, z - 0.18, m.recess);
    box(width - 0.1, height - 0.1, 0.05, x, y, z, m.glass);
    for (let bay = 0; bay <= divisions; bay++) {
      box(0.065, height, 0.1, x + width * (bay / divisions - 0.5), y, z + 0.045, m.sash);
    }
    for (let bar = -height / 2; bar <= height / 2 + 0.01; bar += height / 4) {
      box(width, 0.065, 0.1, x, y + bar, z + 0.045, m.sash);
    }
  }

  function steps(x: number, z: number, width: number, rise: number, run: number, count: number) {
    for (let i = 1; i <= count; i++) {
      const y = (rise * i) / count;
      const stepZ = z + run * (1 - (i - 0.5) / count);
      box(width, y, run / count, x, y / 2, stepZ, m.stone);
      collision.push({ x, z: stepZ, width, depth: run / count, height: y });
    }
  }

  function rail(x: number, z: number, y: number, width: number, glazed: boolean) {
    box(width, 0.055, 0.095, x, y + 0.83, z, m.sash);
    if (glazed) box(width, 0.58, 0.055, x, y + 0.43, z, m.glass);
    else box(width, 0.045, 0.07, x, y + 0.37, z, m.sash);
    const n = Math.max(2, Math.ceil(width / 1.35));
    for (let i = 0; i <= n; i++)
      box(0.052, 0.86, 0.07, x + width * (i / n - 0.5), y + 0.43, z, m.sash);
  }

  let signX = 0;
  let signZ = d / 2;
  let signY = 1;
  let signWidth = Math.min(8, w * 0.47);
  switch (kind) {
    case 'student': {
      const front = volume(-w * 0.09, d * 0.12, w * 0.77, d * 0.73, 0, 2, 3, m.gray, 'narrow');
      // Keep the recessed upper glass hall aligned over an actual right-hand wing.
      volume(w * 0.365, -d * 0.12, w * 0.229, d * 0.58, 0, 2, 3, m.gray, 'wide');
      const hall = volume(w * 0.19, -d * 0.11, w * 0.58, d * 0.58, front, 1, 3.4, m.gray, 'solid');
      const lobbyX = w * 0.3;
      glazing(lobbyX, d * 0.203, 1.39, w * 0.19, 2.62, 3);
      for (const x of [w * 0.255, w * 0.475]) {
        box(0.49, 3, 0.52, x, 1.52, d * 0.419, m.gray);
        collision.push({ x, z: d * 0.419, width: 0.49, depth: 0.52, height: 3 });
      }
      volume(-w * 0.37, -d * 0.18, w * 0.25, d * 0.57, 0, 3, 3, m.gray, 'wide');
      glazing(-w * 0.375, d * 0.109, 4.53, w * 0.095, 8.61, 2);

      glazing(w * 0.19, d * 0.18 + 0.045, front + 1.7, w * 0.49, 2.9, 10);
      box(w * 0.63, 0.36, d * 0.63, w * 0.19, hall + 0.37, -d * 0.11, m.concrete);
      rail(-w * 0.12, d * 0.468, front, w * 0.71, true);
      box(w * 0.24, 0.24, d * 0.29, w * 0.365, 3.02, d * 0.31, m.concrete);
      rail(w * 0.365, d * 0.461, 3.17, w * 0.24, true);
      box(w * 0.175, 2.61, 0.19, -w * 0.18, 1.85, d * 0.489, m.gray);
      glazing(-w * 0.18, d * 0.493 + 0.13, 1.82, w * 0.146, 2.31, 4);
      // Walk-in double glass entrance door with warm interior glow, stainless push handles & welcome mat
      box(2.18, 2.24, 0.12, -w * 0.18, 1.66, d * 0.493 + 0.16, m.sash);
      box(1.96, 2.08, 0.06, -w * 0.18, 1.66, d * 0.493 + 0.19, m.canteenGlow);
      box(0.06, 2.12, 0.08, -w * 0.18, 1.66, d * 0.493 + 0.22, m.sash);
      for (const side of [-1, 1]) {
        box(0.04, 0.52, 0.08, -w * 0.18 + side * 0.14, 1.56, d * 0.493 + 0.26, m.silver);
      }
      box(1.5, 0.22, 0.08, -w * 0.18, 2.84, d * 0.493 + 0.25, m.canteenAccent);
      box(2.1, 0.03, 0.68, -w * 0.18, 0.565, d * 0.498 + 0.22, m.canteenAccent);
      box(w * 0.214, 0.24, 0.82, -w * 0.18, 3.01, d * 0.495, m.concrete);
      steps(-w * 0.18, d * 0.498, w * 0.24, 0.55, 1.35, 4);
      signX = -w * 0.12;
      signZ = d * 0.485;
      signY = 3.2;
      break;
    }
    case 'staff': {
      volume(-w * 0.08, -d * 0.08, w * 0.83, d * 0.75, 0, 3, 2.88, m.brick, 'wide');
      for (let i = 1; i <= 3; i++) {
        const height = i * 2.88;
        const projection = i === 3 ? 0.95 : 0.81;
        box(w * projection, 0.36, d * 0.29, -w * 0.064, height, d * 0.338, m.concrete);
        if (i < 3) rail(-w * 0.064, d * 0.483, height + 0.2, w * 0.8, false);
      }
      const upper = volume(
        -w * 0.1,
        -d * 0.035,
        w * 0.83,
        d * 0.76,
        8.64,
        1,
        2.55,
        m.brick,
        'wide',
      );
      box(w * 0.92, 0.33, d * 0.85, -w * 0.07, upper + 0.32, -d * 0.04, m.concrete);
      for (const x of [-w * 0.4, w * 0.14]) {
        box(0.36, 5.79, 0.39, x, 2.89, d * 0.42, m.stone);
        collision.push({ x, z: d * 0.42, width: 0.36, depth: 0.39, height: 5.79 });
      }
      steps(w * 0.3, d * 0.16, w * 0.2, 2.85, d * 0.32, 16);
      box(w * 0.31, 0.67, 0.18, -w * 0.1, 5.96, d * 0.478, m.brick);
      signX = -w * 0.1;
      signZ = d * 0.502;
      signY = 5.97;
      break;
    }
    case 'activity': {
      volume(0, -d * 0.1, w * 0.88, d * 0.77, 0, 2, 2.88, m.brick);
      box(w * 0.48, 4.35, d * 0.12, -w * 0.185, 3.31, d * 0.255, m.brick);
      volume(-w * 0.22, d * 0.01, w * 0.59, d * 0.88, 5.46, 1, 4.75, m.black, 'solid');
      volume(w * 0.29, -d * 0.1, w * 0.39, d * 0.76, 2.73, 1, 6.0, m.silver, 'solid');
      for (const dx of [-0.43, -0.24, -0.02]) {
        box(w * 0.15, 0.19, 0.07, dx * w, 6.89, d * 0.451, m.sash);
      }
      for (let j = 0; j < 6; j++) {
        const x = w * (0.13 + j * 0.054);
        windows(x, 6.86, d * 0.283, w * 0.032, 2.75, 'front');
      }
      for (const x of [w * 0.2, w * 0.4]) {
        box(0.41, 2.74, 0.43, x, 1.37, d * 0.25, m.stone);
        collision.push({ x, z: d * 0.25, width: 0.41, depth: 0.43, height: 2.74 });
      }
      box(w * 0.59, 0.25, d * 0.88, -w * 0.22, 5.42, d * 0.01, m.concrete);
      signX = -w * 0.19;
      for (let i = 0; i < 4; i++) {
        const x = w * (-0.38 + i * 0.1);
        box(0.22, 1.48, 0.068, x, 2.34, d * 0.318, m.sash);
      }
      signZ = d * 0.318;
      signY = 4.84;
      break;
    }
    case 'office': {
      volume(w * 0.095, -d * 0.095, w * 0.79, d * 0.76, 0, 1, 10.3, m.terracotta, 'solid');
      volume(-w * 0.38, -d * 0.025, w * 0.22, d * 0.79, 0, 1, 11.65, m.brick, 'solid');
      glazing(-w * 0.065, d * 0.287, 4.94, w * 0.16, 9.41, 4);
      for (let i = 0; i < 6; i++)
        windows(w * (0.11 + i * 0.053), 6.05 - i * 0.16, d * 0.286, 0.27, 3.5, 'front');
      box(w * 0.67, 0.24, d * 0.24, w * 0.035, 2.96, d * 0.37, m.stone);
      for (const x of [-w * 0.27, w * 0.31]) {
        box(0.38, 2.96, 0.4, x, 1.48, d * 0.458, m.stone);
        collision.push({ x, z: d * 0.458, width: 0.38, depth: 0.4, height: 2.96 });
      }
      steps(w * 0.18, d * 0.482, w * 0.13, 0.66, 1.6, 4);
      rail(w * 0.035, d * 0.487, 3.08, w * 0.66, false);
      signX = w * 0.235;
      signZ = d * 0.286;
      signY = 8.85;
      break;
    }
    case 'dorm': {
      volume(0, 0, w * 0.97, d * 0.87, 0, 6, 2.49, m.dorm, 'wide');
      const dormWidth = w * 0.97;
      const bays = Math.max(2, Math.round(dormWidth / 2.7));
      const spacing = dormWidth / bays;
      for (let i = 0; i < bays; i++) {
        const x = -dormWidth / 2 + i * spacing + spacing * 0.09;
        for (let level = 1; level < 6; level++) {
          const center = (level + 0.5) * 2.49;
          box(0.21, 1.65, 0.065, x, center, d * 0.437, m.louver);
          for (let line = 0; line < 13; line++)
            box(0.21, 0.024, 0.05, x, center - 0.74 + line * 0.122, d * 0.44, m.terracotta);
        }
      }
      for (let i = 1; i < 6; i++) {
        box(w * 0.974, 0.085, 0.098, 0, i * 2.49, d * 0.438, m.stone);
      }
      box(w * 0.16, 2.26, 0.24, -w * 0.24, 1.2, d * 0.453, m.ochre);
      glazing(-w * 0.24, d * 0.453 + 0.13, 1.08, w * 0.104, 1.85, 2);
      box(w * 0.19, 0.22, 0.85, -w * 0.24, 2.48, d * 0.453, m.stone);
      signX = -w * 0.24;
      signZ = d * 0.453 + 0.402;
      signY = 2.8;
      signWidth = Math.min(4, w * 0.38);
      break;
    }
    case 'south-dorm': {
      // BUPT Shahe Yannan Yuan (雁南园): 6-story warm taupe-gray grid facade,
      // dark horizontal-ribbed window spandrels, tall bronze louvers, recessed mid-level loggia,
      // and signature warm terracotta-orange ground-floor pass-through portal.
      const floors = 6;
      const floorH = 2.52;
      const totalH = floors * floorH;
      const bw = w * 0.97;
      const bd = d * 0.88;
      const frontZ = bd / 2;
      volume(0, 0, bw, bd, 0, floors, floorH, m.yannanWall, 'wide');
      // Roof parapet coping
      box(bw + 0.16, 0.22, bd + 0.16, 0, totalH + 0.11, 0, m.concrete);

      const bays = Math.max(2, Math.round(bw / 2.75));
      const spacing = bw / bays;
      for (let i = 0; i < bays; i++) {
        const bayCenter = -bw / 2 + (i + 0.5) * spacing;
        const louverX = -bw / 2 + i * spacing + spacing * 0.11;
        for (let level = 0; level < floors; level++) {
          const baseY = level * floorH;
          // Darker horizontal-ribbed spandrel directly beneath each window
          box(spacing * 0.58, 0.72, 0.08, bayCenter, baseY + 0.42, frontZ + 0.03, m.yannanSpandrel);
          box(
            spacing * 0.58,
            0.72,
            0.08,
            bayCenter,
            baseY + 0.42,
            -frontZ - 0.03,
            m.yannanSpandrel,
          );
          // Tall vertical bronze louver panel alternating between paired room windows
          if (level > 0 || i % 2 === 1) {
            const centerY = baseY + floorH * 0.52;
            box(0.32, 1.72, 0.075, louverX, centerY, frontZ + 0.038, m.louver);
            for (let slat = 0; slat < 11; slat++) {
              box(
                0.33,
                0.025,
                0.06,
                louverX,
                centerY - 0.72 + slat * 0.144,
                frontZ + 0.052,
                m.yannanSpandrel,
              );
            }
          }
        }
      }
      // Subtle horizontal floor bands
      for (let level = 1; level < floors; level++) {
        box(bw + 0.06, 0.09, 0.09, 0, level * floorH, frontZ + 0.03, m.stone);
        box(bw + 0.06, 0.09, 0.09, 0, level * floorH, -frontZ - 0.03, m.stone);
      }
      // Recessed mid-facade loggia cutout with railing (floors 2-3, visible on main elevations)
      if (bw >= 9.5) {
        const loggiaX = bw * 0.14;
        const loggiaW = Math.min(3.1, bw * 0.16);
        box(loggiaW, floorH * 1.92, 0.42, loggiaX, floorH * 2.96, frontZ - 0.1, m.recess);
        box(loggiaW + 0.16, 0.12, 0.46, loggiaX, floorH * 2.02, frontZ - 0.06, m.concrete);
        rail(loggiaX, frontZ + 0.04, floorH * 2.08, loggiaW - 0.1, false);
      }
      // Signature warm terracotta-orange ground-floor pass-through portal
      if (bw >= 10) {
        const portalX = bw * 0.22;
        const portalW = Math.min(4.6, bw * 0.24);
        const portalH = floorH * 1.18;
        // Deep recessed portal interior + terracotta lining walls & soffit
        box(portalW, portalH, 0.56, portalX, portalH / 2, frontZ - 0.12, m.recess);
        box(
          0.32,
          portalH,
          0.72,
          portalX - portalW / 2 + 0.16,
          portalH / 2,
          frontZ - 0.04,
          m.yannanPortal,
        );
        box(
          0.32,
          portalH,
          0.72,
          portalX + portalW / 2 - 0.16,
          portalH / 2,
          frontZ - 0.04,
          m.yannanPortal,
        );
        box(portalW, 0.28, 0.76, portalX, portalH - 0.12, frontZ - 0.04, m.yannanPortal);
        // Concrete lintel beam and low entry planter curb
        box(portalW + 0.6, 0.24, 0.32, portalX, portalH + 0.14, frontZ + 0.06, m.yannanWall);
        box(portalW * 0.42, 0.34, 0.9, portalX - portalW * 0.24, 0.17, frontZ + 0.36, m.stone);
      }
      // Recessed glass entrance lobby + accessible concrete ramp & silver handrail
      const entryX = bw >= 10 ? -bw * 0.22 : 0;
      const entryW = Math.min(3.4, bw * 0.34);
      box(entryW + 0.3, 2.38, 0.26, entryX, 1.22, frontZ + 0.08, m.yannanSpandrel);
      glazing(entryX, frontZ + 0.22, 1.12, entryW * 0.78, 1.98, 3);
      box(entryW + 0.5, 0.22, 0.92, entryX, 2.48, frontZ + 0.24, m.stone);
      // Accessible ramp + handrail
      box(entryW + 0.8, 0.24, 1.05, entryX, 0.12, frontZ + 0.62, m.concrete);
      rail(entryX, frontZ + 1.08, 0.24, entryW + 0.7, false);

      signX = entryX;
      signZ = frontZ + 0.68;
      signY = 2.86;
      signWidth = Math.min(4.2, w * 0.42);
      break;
    }
    case 'public': {
      volume(-w * 0.3, -d * 0.07, w * 0.39, d * 0.82, 0, 4, 2.93, m.brick);
      volume(w * 0.195, -d * 0.25, w * 0.61, d * 0.47, 0, 4, 3.05, m.brick, 'wide');
      const span = w * 0.6;
      const center = w * 0.19;
      box(span, 0.91, d * 0.5, center, 12.39, d * 0.225, m.brick);
      box(span + 0.09, 0.14, d * 0.506, center, 12.89, d * 0.225, m.concrete);
      for (let i = 0; i <= 5; i++) {
        const colX = center + span * (i / 5 - 0.5);
        box(0.64, 11.98, 0.68, colX, 6.0, d * 0.462, i < 2 ? m.stone : m.brick);
        collision.push({ x: colX, z: d * 0.462, width: 0.64, depth: 0.68, height: 11.98 });
      }
      // Tall glazing belongs in the eastern wall. The front remains an open portico.
      const endX = w * 0.489;
      facade(endX, d * 0.223, d * 0.46, 5.98, 11.96, 7, m.brick, 0.43, 'end');
      box(w * 0.058, 11.96, d * 0.479, endX - w * 0.032, 5.98, d * 0.224, m.recess);
      collision.push({
        x: endX - w * 0.027,
        z: d * 0.224,
        width: w * 0.063,
        depth: d * 0.48,
        height: 11.96,
      });
      for (let i = 0; i < 7; i++) {
        box(0.17, 0.22, d * 0.482, center + span * (i / 6 - 0.5), 11.99, d * 0.219, m.sash);
      }
      steps(w * 0.14, d * 0.194, w * 0.37, 2.08, d * 0.29, 13);
      // Solid landing terrace sealed flush against the back wall and continuous with the top step.
      const landingFront = d * 0.198;
      const landingBack = -d * 0.015;
      const landingDepth = landingFront - landingBack;
      const landingZ = (landingFront + landingBack) / 2;
      box(w * 0.37, 2.08, landingDepth, w * 0.14, 1.04, landingZ, m.stone);
      collision.push({
        x: w * 0.14,
        z: landingZ,
        width: w * 0.37,
        depth: landingDepth,
        height: 2.08,
      });
      signX = center;
      signZ = d * 0.478;
      signY = 12.38;
      break;
    }
    case 'design': {
      volume(0, -0.42, w * 0.93, d * 0.87, 0, 5, 2.68, m.brick, 'wide');
      for (const side of [-1, 1]) {
        box(w * 0.125, 13.7, 0.71, side * w * 0.448, 6.84, d * 0.414, m.stone);
        collision.push({
          x: side * w * 0.448,
          z: d * 0.414,
          width: w * 0.125,
          depth: 0.71,
          height: 13.7,
        });
      }
      box(w * 0.99, 0.52, 0.69, 0, 13.53, d * 0.415, m.stone);
      glazing(-w * 0.13, d * 0.427, 1.43, w * 0.45, 2.56, 6);
      box(w * 0.53, 0.26, 1.75, -w * 0.14, 2.86, d * 0.44, m.black);
      steps(-w * 0.14, d * 0.48, w * 0.47, 0.42, 1.15, 3);
      signZ = d * 0.415 + 0.368;
      signY = 13.45;
      break;
    }
    case 'automation': {
      volume(0, 0, w * 0.99, d * 0.99, 0, 4, 2.77, m.gray, 'wide');
      glazing(0, d * 0.502, 5.75, w * 0.2, 9.79, 3);
      box(w * 0.3, 2.8, 0.36, 0, 1.4, d * 0.508, m.stone);
      glazing(0, d * 0.532, 1.26, w * 0.23, 2.42, 3);
      signZ = d * 0.545;
      signY = 2.71;
      break;
    }
  }

  const group = finish();
  // Repeated dorm and teaching wing geometry stays independent of its sign.
  if (name) {
    const sign = campusSign(name, signWidth, Math.min(0.92, signWidth * 0.15));
    sign.position.set(signX, signY, signZ + 0.03);
    group.add(sign);
    if (kind === 'south-dorm') {
      // Vertical raised '雁南园' sign high on the corner + blue-white building plaque
      const bw = w * 0.97;
      const bd = d * 0.88;
      const vertical = yannanVerticalSign('雁南园', 1.25, 3.6);
      vertical.position.set(-bw * 0.36, 12.2, bd / 2 + 0.14);
      group.add(vertical);
      const plaque = yannanCornerPlaque(name, 1.45, 0.68);
      plaque.position.set(bw * 0.42, 5.2, bd / 2 + 0.14);
      group.add(plaque);
    }
  }
  return { group, collision };
}
