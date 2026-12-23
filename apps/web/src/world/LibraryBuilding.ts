import * as THREE from 'three';
import { createBlockMesh, paint, pixelPaint } from './BlockMesh';
import { campusSign } from './CampusBuildings';

type Collision = { x: number; z: number; width: number; depth: number; height: number };

function libraryVerticalSign(text: string, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 180;
  canvas.height = 520;
  const ctx = canvas.getContext('2d')!;
  const chars = [...text];
  ctx.font = 'bold 104px "KaiTi", "STKaiti", "SimSun", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, idx) => {
    const y = ((idx + 0.5) / chars.length) * (canvas.height - 40) + 20;
    // Embossed bronze-charcoal calligraphy matching the real Shahe library brick facade
    ctx.fillStyle = '#1c1411';
    ctx.fillText(ch, 94, y + 5);
    ctx.fillStyle = '#3b2b24';
    ctx.fillText(ch, 90, y);
    ctx.strokeStyle = '#d4b898';
    ctx.lineWidth = 2;
    ctx.strokeText(ch, 90, y);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.5,
      side: THREE.DoubleSide,
    }),
  );
}

export function createLibraryBuilding(w: number, d: number) {
  const { box, finish } = createBlockMesh();
  const collision: Collision[] = [];

  const redBrick = pixelPaint(
    'brick',
    '#7d3423',
    ['#9b442d', '#8e3d28', '#a34d35', '#873825'],
    0.42,
    0.84,
  );
  const darkBrick = pixelPaint('brick', '#5c2418', ['#6d2d1e', '#63281a'], 0.45, 0.88);
  const concrete = pixelPaint('tile', '#c6bfb2', ['#ddd6c9', '#d4cdc0', '#cfc8ba'], 0.24, 0.82);
  const louverLight = pixelPaint('metal', '#b9b4a8', ['#ded9ce', '#d3cec2', '#ccc7bc'], 0.32, 0.65);
  const louverAccent = pixelPaint('metal', '#cdd2d4', ['#e8ecee', '#dfe4e7'], 0.25, 0.58);
  const glass = pixelPaint(
    'glass',
    '#284960',
    ['#4f7c99', '#618fa8', '#3c657f', '#345870'],
    0.72,
    0.48,
  );
  const atriumGlass = pixelPaint('glass', '#3b3733', ['#5b5248', '#6a5e52', '#4c443c'], 0.68, 0.52);
  const sash = paint(0x283238);
  const recess = paint(0x261e1b);
  const roofDeck = pixelPaint('tile', '#7e7974', ['#8f8a84', '#86817c'], 0.28, 0.9);
  const plazaBrick = pixelPaint('tile', '#9b5845', ['#b56c56', '#aa624e', '#be755f'], 0.34, 0.86);
  const stepStone = pixelPaint('tile', '#9d988f', ['#b7b2a8', '#ada89e'], 0.3, 0.85);

  // Helper to carve a recessed vertical rectangular window on a red-brick podium wall
  function brickWindow(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    face: 'south' | 'west' | 'east',
  ) {
    if (face === 'south') {
      box(width, height, 0.42, x, y, z - 0.14, recess);
      box(width - 0.14, height - 0.14, 0.08, x, y, z - 0.04, sash);
      box(width - 0.26, height - 0.26, 0.04, x, y, z - 0.01, glass);
      box(width - 0.18, 0.07, 0.08, x, y + height * 0.18, z + 0.02, sash);
      box(width + 0.16, 0.12, 0.36, x, y - height / 2 - 0.04, z + 0.04, concrete);
    } else {
      const dir = face === 'west' ? -1 : 1;
      box(0.42, height, width, x - dir * 0.14, y, z, recess);
      box(0.08, height - 0.14, width - 0.14, x - dir * 0.04, y, z, sash);
      box(0.04, height - 0.26, width - 0.26, x - dir * 0.01, y, z, glass);
      box(0.08, 0.07, width - 0.18, x + dir * 0.02, y + height * 0.18, z, sash);
      box(0.36, 0.12, width + 0.16, x + dir * 0.04, y - height / 2 - 0.04, z, concrete);
    }
  }

  // 1. Entry red-brick plaza apron along the south approach
  box(w * 0.96, 0.08, d * 0.26, 0, 0.04, d * 0.37, plazaBrick);

  // 2. Main 2-story stepped red-brick podium wing (South-West & West wrap)
  const podW = w * 0.62;
  const podD = d * 0.26;
  const podX = -w * 0.14;
  const podZ = d * 0.22;
  const podH = 7.0;
  box(podW, podH, podD, podX, podH / 2, podZ, redBrick);
  box(podW + 0.22, 0.28, podD + 0.22, podX, podH + 0.14, podZ, concrete);
  box(podW - 0.6, 0.16, podD - 0.6, podX, podH + 0.06, podZ, roofDeck);
  // Concrete plinth along the base
  box(podW + 0.16, 0.38, podD + 0.16, podX, 0.19, podZ, concrete);
  collision.push({ x: podX, z: podZ, width: podW, depth: podD, height: podH });

  // Rhythmic deeply recessed vertical windows along the south & west upper podium
  const podFrontZ = podZ + podD / 2;
  const southWinCount = 5;
  for (let i = 0; i < southWinCount; i++) {
    const wx = podX - podW * 0.38 + (i * podW * 0.7) / Math.max(1, southWinCount - 1);
    brickWindow(wx, 5.1, podFrontZ, 1.55, 2.35, 'south');
    if (i < 4) {
      brickWindow(wx, 1.9, podFrontZ, 1.45, 2.5, 'south');
    }
  }
  const podWestX = podX - podW / 2;
  for (let i = 0; i < 3; i++) {
    const wz = podZ - podD * 0.3 + i * (podD * 0.3);
    brickWindow(podWestX, 5.1, wz, 1.5, 2.3, 'west');
  }

  // Deep shadowed ground-level passage portal on the east side of the red-brick corner
  const cornerEastX = podX + podW / 2;
  box(0.85, 3.2, 4.4, cornerEastX - 0.1, 1.6, podZ + 1.2, recess);
  box(0.45, 0.32, 4.8, cornerEastX + 0.1, 3.32, podZ + 1.2, darkBrick);

  // 3. Outer low stepped red-brick street wall / terrace (as seen behind the ginkgo trees)
  const wallH = 3.25;
  const wallZ = d * 0.415;
  const wallD = d * 0.1;
  // Left & right segments flanking a recessed street-level doorway
  const leftWallW = w * 0.34;
  const leftWallX = -w * 0.28;
  box(leftWallW, wallH, wallD, leftWallX, wallH / 2, wallZ, redBrick);
  box(leftWallW + 0.18, 0.24, wallD + 0.18, leftWallX, wallH + 0.12, wallZ, concrete);
  collision.push({ x: leftWallX, z: wallZ, width: leftWallW, depth: wallD, height: wallH });

  const rightWallW = w * 0.26;
  const rightWallX = w * 0.08;
  box(rightWallW, wallH, wallD, rightWallX, wallH / 2, wallZ, redBrick);
  box(rightWallW + 0.18, 0.24, wallD + 0.18, rightWallX, wallH + 0.12, wallZ, concrete);
  collision.push({ x: rightWallX, z: wallZ, width: rightWallW, depth: wallD, height: wallH });

  // Recessed pedestrian portal between the two low red-brick street walls
  const portalX = -w * 0.08;
  box(3.4, 2.7, wallD * 0.9, portalX, 1.35, wallZ - 0.2, recess);
  box(3.6, 0.55, wallD, portalX, 2.98, wallZ, redBrick);
  box(3.7, 0.24, wallD + 0.18, portalX, wallH + 0.12, wallZ, concrete);

  // Subtle vertical brick pilasters along the street-facing low wall
  for (let i = 0; i < 6; i++) {
    const px = -w * 0.42 + i * (w * 0.11);
    if (Math.abs(px - portalX) < 2.2) continue;
    box(0.32, wallH - 0.2, 0.22, px, wallH / 2, wallZ + wallD / 2 + 0.08, darkBrick);
  }

  // West low red-brick podium annex wrapping the curved drum
  const westWingW = w * 0.16;
  const westWingD = d * 0.56;
  const westWingX = -w * 0.39;
  const westWingZ = -d * 0.05;
  const westWingH = 6.2;
  box(westWingW, westWingH, westWingD, westWingX, westWingH / 2, westWingZ, redBrick);
  box(westWingW + 0.2, 0.26, westWingD + 0.2, westWingX, westWingH + 0.13, westWingZ, concrete);
  collision.push({
    x: westWingX,
    z: westWingZ,
    width: westWingW,
    depth: westWingD,
    height: westWingH,
  });
  for (let i = 0; i < 4; i++) {
    const wz = westWingZ - westWingD * 0.34 + i * (westWingD * 0.22);
    brickWindow(westWingX - westWingW / 2, 4.3, wz, 1.4, 2.1, 'west');
  }

  // 4. Iconic East-South Monumental Exterior Staircase flanked by red-brick wing walls
  const stairX = w * 0.29;
  const stairW = 5.4;
  const stairStartZ = d * 0.42;
  const stairRun = d * 0.22;
  const stairTopY = 3.6;
  const stepCount = 12;
  for (let i = 0; i < stepCount; i++) {
    const t = (i + 1) / stepCount;
    const h = stairTopY * t;
    const sz = stairStartZ - (i + 0.5) * (stairRun / stepCount);
    box(stairW, h, stairRun / stepCount + 0.06, stairX, h / 2, sz, stepStone);
  }
  // Stepped red-brick cheek walls flanking the monumental stairs
  for (const side of [-1, 1]) {
    const wallSideX = stairX + side * (stairW / 2 + 0.65);
    box(1.15, 5.2, stairRun * 0.55, wallSideX, 2.6, stairStartZ - stairRun * 0.72, redBrick);
    box(
      1.28,
      0.22,
      stairRun * 0.55 + 0.14,
      wallSideX,
      5.31,
      stairStartZ - stairRun * 0.72,
      concrete,
    );
    box(1.15, 3.3, stairRun * 0.48, wallSideX, 1.65, stairStartZ - stairRun * 0.24, redBrick);
    box(
      1.28,
      0.22,
      stairRun * 0.48 + 0.14,
      wallSideX,
      3.41,
      stairStartZ - stairRun * 0.24,
      concrete,
    );
  }
  // Upper landing terrace connecting stairs to the east atrium entrance
  box(stairW + 3.2, stairTopY, d * 0.14, stairX, stairTopY / 2, d * 0.13, redBrick);
  box(stairW + 3.3, 0.24, d * 0.14 + 0.12, stairX, stairTopY + 0.12, d * 0.13, concrete);
  collision.push({
    x: stairX,
    z: stairStartZ - stairRun * 0.5,
    width: stairW + 2.6,
    depth: stairRun + d * 0.12,
    height: 5.2,
  });

  // 5. Recessed South-East Tall Glass Atrium Chord & Slender Structural Columns
  const cx = 0.8;
  const cz = -d * 0.05;
  const rx = w * 0.42;
  const rz = d * 0.36;
  const drumTop = 15.6;
  const atriumAngleCenter = Math.PI * 0.26; // Front-right (+X, +Z) facing south-east plaza
  const atriumHalfSpan = Math.PI * 0.18;

  // Inner atrium recessed curtain wall behind the circular overhang
  const atriumX = cx + rx * 0.48;
  const atriumZ = cz + rz * 0.48;
  box(
    w * 0.26,
    drumTop - 0.6,
    0.45,
    atriumX - 1.2,
    (drumTop - 0.6) / 2,
    atriumZ - 1.2,
    atriumGlass,
  );
  // Warm interior floor slabs visible inside the recessed atrium
  for (const fy of [4.2, 7.8, 11.4]) {
    box(w * 0.27, 0.34, 1.1, atriumX - 1.2, fy, atriumZ - 0.9, concrete);
  }
  // Vertical bronze mullions across the recessed atrium glass
  for (let i = -3; i <= 3; i++) {
    box(
      0.14,
      drumTop - 0.6,
      0.55,
      atriumX - 1.2 + i * 1.65,
      (drumTop - 0.6) / 2,
      atriumZ - 1.15,
      sash,
    );
  }
  // Main drum collision box (inscribed within the elliptical footprint)
  collision.push({
    x: cx,
    z: cz,
    width: rx * 1.72,
    depth: rz * 1.72,
    height: drumTop + 1.2,
  });

  const group = finish();

  // 6. Upper Iconic Circular/Elliptical Drum: Glass Curtain Wall, Dense Vertical Louvers, Overhanging Roof
  const drumGroup = new THREE.Group();
  drumGroup.position.set(cx, 0, cz);
  const scaleZ = rz / rx;

  // Inner curved blue-teal glass drum
  const glassDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(rx - 0.55, rx - 0.55, drumTop - 0.4, 48, 1, false),
    glass,
  );
  glassDrum.position.y = (drumTop - 0.4) / 2;
  glassDrum.scale.set(1, 1, scaleZ);
  glassDrum.castShadow = true;
  glassDrum.receiveShadow = true;
  drumGroup.add(glassDrum);

  // Horizontal structural floor spandrel bands wrapping the curved glass drum
  for (const fy of [5.4, 9.0, 12.6]) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(rx - 0.32, rx - 0.32, 0.48, 48, 1, true),
      sash,
    );
    band.position.y = fy;
    band.scale.set(1, 1, scaleZ);
    drumGroup.add(band);
  }

  // Dense radial vertical sun-shading louver fins wrapping the drum (leaving the SE atrium open)
  const finCount = 68;
  const finGeom = new THREE.BoxGeometry(0.18, drumTop - 3.6, 0.68);
  const accentPanelGeom = new THREE.BoxGeometry(0.24, 2.3, 0.74);
  for (let i = 0; i < finCount; i++) {
    const angle = (i / finCount) * Math.PI * 2;
    // Skip the recessed SE atrium opening
    const delta = Math.atan2(
      Math.sin(angle - atriumAngleCenter),
      Math.cos(angle - atriumAngleCenter),
    );
    if (Math.abs(delta) < atriumHalfSpan) continue;

    const fx = Math.cos(angle) * (rx + 0.08);
    const fz = Math.sin(angle) * (rz + 0.08);
    const fin = new THREE.Mesh(finGeom, louverLight);
    fin.position.set(fx, 3.4 + (drumTop - 3.6) / 2, fz);
    fin.rotation.y = -angle;
    fin.castShadow = true;
    fin.receiveShadow = true;
    drumGroup.add(fin);

    // Staggered light-silver horizontal louver accent bands (signature detail from both photos)
    const bandTier = Math.floor(i / 6) % 3;
    if (bandTier === 0 || (bandTier === 1 && i % 2 === 0)) {
      const panelY = bandTier === 0 ? 7.6 : 11.2;
      const accent = new THREE.Mesh(accentPanelGeom, louverAccent);
      accent.position.set(fx, panelY, fz);
      accent.rotation.y = -angle;
      drumGroup.add(accent);
    }
  }

  // Tall slender columns framing the recessed SE atrium beneath the sweeping circular roof
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const angle = atriumAngleCenter - atriumHalfSpan + t * (atriumHalfSpan * 2);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, drumTop, 10), concrete);
    col.position.set(Math.cos(angle) * (rx + 0.05), drumTop / 2, Math.sin(angle) * (rz + 0.05));
    col.castShadow = true;
    drumGroup.add(col);
  }

  // Overhanging circular warm-concrete roof crown / cornice
  const corniceH = 1.25;
  const cornice = new THREE.Mesh(
    new THREE.CylinderGeometry(rx + 1.2, rx + 1.2, corniceH, 52, 1, false),
    concrete,
  );
  cornice.position.y = drumTop + corniceH / 2 - 0.1;
  cornice.scale.set(1, 1, scaleZ);
  cornice.castShadow = true;
  cornice.receiveShadow = true;
  drumGroup.add(cornice);

  // Recessed roof deck & central skylight drum for overview silhouette
  const topDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(rx + 0.4, rx + 0.4, 0.18, 48),
    roofDeck,
  );
  topDeck.position.y = drumTop + corniceH - 0.04;
  topDeck.scale.set(1, 1, scaleZ);
  topDeck.receiveShadow = true;
  drumGroup.add(topDeck);

  const skylight = new THREE.Mesh(
    new THREE.CylinderGeometry(rx * 0.34, rx * 0.38, 1.35, 32),
    louverLight,
  );
  skylight.position.y = drumTop + corniceH + 0.65;
  skylight.scale.set(1, 1, scaleZ);
  skylight.castShadow = true;
  drumGroup.add(skylight);

  const skylightGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(rx * 0.31, rx * 0.31, 0.15, 32),
    glass,
  );
  skylightGlass.position.y = drumTop + corniceH + 1.35;
  skylightGlass.scale.set(1, 1, scaleZ);
  drumGroup.add(skylightGlass);

  group.add(drumGroup);

  // 7. Signage: vertical calligraphy '圖書館' on the prominent SE red-brick corner + readable front sign
  const verticalSign = libraryVerticalSign('圖書館', 1.45, 4.1);
  verticalSign.position.set(cornerEastX - 1.55, 4.55, podFrontZ + 0.08);
  group.add(verticalSign);

  const frontSign = campusSign('图书馆', 6.4, 0.95);
  frontSign.position.set(podX - 2.0, podH - 0.65, podFrontZ + 0.1);
  group.add(frontSign);

  return { group, collision };
}
