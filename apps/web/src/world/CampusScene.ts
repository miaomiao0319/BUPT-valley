import * as THREE from 'three';
import { createBlockMesh, paint, pixelPaint } from './BlockMesh';
import { campusMaterials, campusSign, createExterior } from './CampusBuildings';
import {
  futureParcels,
  lake,
  lawns,
  mapBounds,
  roads,
  sites,
  sports,
  toWorld,
  type MapPoint,
  type Rect,
} from './CampusLayout';
import { createLibraryBuilding } from './LibraryBuilding';
import { createTeachingBuilding } from './TeachingBuilding';

export type CampusSolid = { x: number; z: number; width: number; depth: number; height: number };
export const halfWidth = 163;
export const halfDepth = 105;

function area(rect: Rect) {
  const [left, front] = toWorld(rect[0], rect[1]);
  const [right, back] = toWorld(rect[2], rect[3]);
  return { x: (left + right) / 2, z: (front + back) / 2, width: right - left, depth: back - front };
}

function polygon(points: readonly MapPoint[], material: THREE.Material, y: number) {
  const shape = new THREE.Shape(
    points.map(([x, z]) => {
      const [wx, wz] = toWorld(x, z);
      return new THREE.Vector2(wx, -wz);
    }),
  );
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

export function createCampusScene() {
  const { box, finish } = createBlockMesh();
  const materials = campusMaterials();
  const solids: CampusSolid[] = [];
  const group = new THREE.Group();
  const grass = pixelPaint('grass', '#90b850', ['#88b147', '#a0c45b', '#7fab49', '#b0ca62'], 0.22);
  const garden = pixelPaint('grass', '#a2bb6b', ['#99b463', '#94b069', '#aec376'], 0.21);
  const plaza = pixelPaint('tile', '#a8aba4', ['#cecec0', '#c8c9bd', '#d0d0c4', '#c3c4b8'], 0.5);
  const road = pixelPaint('road', '#42484d', ['#454c51', '#3e4449', '#485056'], 0.3);
  const water = pixelPaint(
    'road',
    '#4c778d',
    ['#4f7d95', '#477389', '#5a8796', '#638e9b'],
    0.09,
    0.23,
  );
  const vacant = pixelPaint('grass', '#bdb387', ['#b1a67b', '#c6bb8d', '#c1b98b'], 0.11);
  const track = pixelPaint('road', '#af6657', ['#ab5e4d', '#b46b58', '#be7460'], 0.33);
  const court = paint(0x4b8e86);
  const white = paint(0xe8e7da);
  const yellow = paint(0xe4ba66);
  const placeholder = paint(0x9da6a2);
  const placeholderBase = paint(0xb2b9ab);
  const placeholderRoof = paint(0xbec1b4);
  const dark = paint(0x485c63);
  const lamp = paint(0x457394);
  const land = (rect: Rect, y: number, material: THREE.MeshStandardMaterial) => {
    const p = area(rect);
    box(p.width, 0.055, p.depth, p.x, y - 0.0275, p.z, material);
  };
  box(900, 0.17, 655, 0, -0.11, 0, grass);
  land(mapBounds, -0.01, garden);
  for (const rect of futureParcels) land(rect, 0.001, vacant);
  for (const rect of lawns) land(rect, 0.016, grass);
  // Sidewalks follow the roads from the diagram. Slight height offsets keep junctions free of coplanar flicker.
  roads.forEach(([a, b, c, d], i) => land([a - 5, b - 5, c + 5, d + 5], 0.023 + i * 0.0001, plaza));
  roads.forEach((rect, i) => land(rect, 0.031 + i * 0.0001, road));
  const main = area(roads[0]!);
  for (let x = main.x - main.width / 2 + 2; x < main.x + main.width / 2 - 2; x += 6.75) {
    box(2.55, 0.014, 0.09, x, 0.049, main.z, yellow);
  }
  for (const mapX of [549, 791, 991, 1202, 1604, 1938]) {
    const [x, z] = toWorld(mapX - 32, 675);
    for (let i = -3; i <= 3; i++) box(1.95, 0.014, 0.27, x, 0.053, z + i * 0.67, white);
  }
  group.add(polygon(lake, water, 0.02));

  const field = area(sports);
  land(sports, 0.035, plaza);
  const oval = (
    x: number,
    z: number,
    width: number,
    depth: number,
    y: number,
    material: THREE.Material,
  ) => {
    const curve = new THREE.EllipseCurve(x, -z, width / 2, depth / 2, 0, Math.PI * 2);
    const mesh = new THREE.Mesh(
      new THREE.ShapeGeometry(new THREE.Shape(curve.getPoints(72))),
      material,
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const trackX = field.x - field.width * 0.13;
  const trackZ = field.z - field.depth * 0.102;
  for (let i = 0; i < 7; i++) {
    oval(
      trackX,
      trackZ,
      field.width * 0.71 - i * 0.75,
      field.depth * 0.78 - i * 0.75,
      0.039 + i * 0.0012,
      i % 2 ? white : track,
    );
  }
  oval(trackX, trackZ, field.width * 0.71 - 4.5, field.depth * 0.78 - 4.5, 0.052, grass);
  const pitchW = field.width * 0.38;
  const pitchD = field.depth * 0.438;
  for (const sign of [-1, 1]) {
    box(0.09, 0.01, pitchD, trackX + (sign * pitchW) / 2, 0.063, trackZ, white);
    box(pitchW, 0.01, 0.09, trackX, 0.063, trackZ + (sign * pitchD) / 2, white);
  }
  box(pitchW, 0.01, 0.09, trackX, 0.063, trackZ, white);
  oval(trackX, trackZ, 4.6, 4.6, 0.056, white);
  oval(trackX, trackZ, 4.42, 4.42, 0.057, grass);
  for (let i = 0; i < 5; i++) {
    const x = field.x + field.width * 0.38;
    const z = field.z - field.depth * 0.29 + i * 6.5;
    box(5.9, 0.031, 5.45, x, 0.054, z, court);
    box(5.6, 0.009, 0.06, x, 0.078, z, white);
    for (const sign of [-1, 1]) box(0.06, 0.009, 5.12, x + sign * 2.72, 0.078, z, white);
  }

  const teaching = createTeachingBuilding();
  let canteenDoor: { x: number; z: number; exitX: number; exitZ: number; radius: number } | null =
    null;
  const location = new Map<
    string,
    {
      eye: readonly [number, number];
      walk: readonly [number, number];
      angle: number;
      distance: number;
    }
  >();
  for (const site of sites) {
    const theta = ((site.facing ?? 0) * Math.PI) / 2;
    const pts = site.outline;
    const bounds: Rect = [
      Math.min(...pts.map((p) => p[0])),
      Math.min(...pts.map((p) => p[1])),
      Math.max(...pts.map((p) => p[2])),
      Math.max(...pts.map((p) => p[3])),
    ];
    const total = area(bounds);
    const walk = toWorld(...site.approach);
    // Show each exterior from its approach, including approaches to placeholder groups.
    const approachYaw = Math.atan2(walk[0] - total.x, walk[1] - total.z);
    const angle = site.kind ? theta + 0.63 : approachYaw + 0.43;
    const distance = Math.max(35, Math.min(65, Math.hypot(total.width, total.depth) * 1.23));
    location.set(site.id, { eye: [total.x, total.z], walk, angle, distance });
    if (site.kind === 'teaching') {
      // Keep the accepted artwork and collision dimensions. The map determines its transform.
      const x = total.x + 1.75;
      const z = total.z - 1.3;
      teaching.group.position.set(x, 0, z);
      teaching.group.rotation.y = theta;
      teaching.group.userData.building = true;
      group.add(teaching.group);
      for (const v of teaching.volumes) {
        solids.push({
          x: x - (v.left + v.right) / 2,
          z: z - (v.back + v.front) / 2,
          width: v.right - v.left,
          depth: v.front - v.back,
          height: v.height,
        });
      }
      land([1241, 702, 1567, 962], 0.009, plaza);
      continue;
    }
    if (site.kind === 'library') {
      const library = createLibraryBuilding(total.width, total.depth);
      library.group.position.set(total.x, 0, total.z);
      library.group.rotation.y = theta;
      library.group.userData.building = true;
      group.add(library.group);
      for (const v of library.collision) {
        solids.push({
          x: total.x + Math.cos(theta) * v.x + Math.sin(theta) * v.z,
          z: total.z - Math.sin(theta) * v.x + Math.cos(theta) * v.z,
          width: v.width,
          depth: v.depth,
          height: v.height,
        });
      }
      land(bounds, 0.008, plaza);
      continue;
    }
    if (site.kind) {
      for (const [i, rect] of pts.entries()) {
        const p = area(rect);
        const sideways = (site.facing ?? 0) % 2 === 1;
        const model = createExterior(
          site.kind,
          sideways ? p.depth : p.width,
          sideways ? p.width : p.depth,
          i === 0 ? site.name : '',
          materials,
        );
        model.group.position.set(p.x, 0, p.z);
        model.group.rotation.y = theta;
        model.group.userData.building = true;
        group.add(model.group);
        if (site.kind === 'student' && i === 0) {
          const localW = sideways ? p.depth : p.width;
          const localD = sideways ? p.width : p.depth;
          const lx = -localW * 0.18;
          const lzDoor = localD * 0.498 + 0.52;
          const lzExit = localD * 0.498 + 2.65;
          canteenDoor = {
            x: p.x + Math.cos(theta) * lx + Math.sin(theta) * lzDoor,
            z: p.z - Math.sin(theta) * lx + Math.cos(theta) * lzDoor,
            exitX: p.x + Math.cos(theta) * lx + Math.sin(theta) * lzExit,
            exitZ: p.z - Math.sin(theta) * lx + Math.cos(theta) * lzExit,
            radius: 1.55,
          };
        }
        for (const v of model.collision) {
          solids.push({
            x: p.x + Math.cos(theta) * v.x + Math.sin(theta) * v.z,
            z: p.z - Math.sin(theta) * v.x + Math.cos(theta) * v.z,
            width: sideways ? v.depth : v.width,
            depth: sideways ? v.width : v.depth,
            height: v.height,
          });
        }
        land(rect, 0.006, plaza);
      }
    } else {
      const height = site.height ?? 7;
      const placeholderBlocks = createBlockMesh();
      for (const rect of pts) {
        const p = area(rect);
        placeholderBlocks.box(p.width, height, p.depth, p.x, height / 2, p.z, placeholder);
        placeholderBlocks.box(
          p.width + 0.07,
          0.29,
          p.depth + 0.07,
          p.x,
          0.15,
          p.z,
          placeholderBase,
        );
        placeholderBlocks.box(
          p.width - 0.16,
          0.12,
          p.depth - 0.16,
          p.x,
          height + 0.052,
          p.z,
          placeholderRoof,
        );
        solids.push({ ...p, height });
      }
      const placeholderGroup = placeholderBlocks.finish();
      placeholderGroup.userData.building = true;
      const sign = campusSign(
        site.name + ' · 占位',
        Math.max(6, Math.min(total.width * 0.93, 15)),
        1.35,
        true,
      );
      const roof = area(pts[0]!);
      sign.position.set(roof.x, height + 0.121, roof.z);
      sign.rotation.x = -Math.PI / 2;
      placeholderGroup.add(sign);
      group.add(placeholderGroup);
    }
  }

  const trees = createBlockMesh();
  const trunk = paint(0x756252);
  const leaves = [paint(0x4f8e57), paint(0x78a961), paint(0x99b86b), paint(0x5b9a66)];
  function placeTree(x: number, z: number, index: number, scale = 1) {
    const size = scale * (0.83 + ((index * 17) % 9) * 0.044);
    trees.box(0.18 * size, 2.99 * size, 0.19 * size, x, 1.49 * size, z, trunk);
    const canopy = [
      [0, 3.03, 0, 1.58, 1.07, 1.4],
      [0.48, 2.78, 0.29, 1.0, 0.84, 0.88],
      [-0.45, 2.88, -0.29, 0.95, 0.81, 0.99],
      [-0.16, 3.56, 0.08, 0.96, 0.64, 0.88],
    ];
    for (const [j, [cx, cy, cz, w, h, d]] of canopy.entries()) {
      trees.box(
        w! * size,
        h! * size,
        d! * size,
        x + cx! * size,
        cy! * size,
        z + cz! * size,
        leaves[(index + j) % 4]!,
      );
    }
  }
  lawns.forEach((rect, index) => {
    const p = area(rect);
    const count = Math.ceil(p.width / 7.2);
    for (let i = 0; i < count; i++)
      placeTree(p.x + ((i + 0.5) / count - 0.5) * p.width, p.z, i + index);
  });
  const lampBulbMaterial = new THREE.MeshStandardMaterial({
    color: 0xf6ebd2,
    emissive: new THREE.Color(0xffc966),
    emissiveIntensity: 0,
    roughness: 0.3,
    metalness: 0.05,
  });
  const lampPoolMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd27d,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const lampPoolGeometry = new THREE.CircleGeometry(2.8, 16);
  lampPoolGeometry.rotateX(-Math.PI / 2);
  const lampPoolGroup = new THREE.Group();
  lampPoolGroup.visible = false;
  const lampPositions: [number, number, number][] = [];

  for (let i = 0; i < 27; i++) {
    const x = main.x + (i / 26 - 0.5) * (main.width - 12);
    const z = main.z - main.depth / 2 - 1.1;
    box(0.17, 3.38, 0.17, x, 1.7, z, dark);
    box(0.8, 0.13, 0.31, x + 0.26, 3.34, z, lamp);
    box(0.52, 0.06, 0.22, x + 0.36, 3.25, z, lampBulbMaterial);
    lampPositions.push([x + 0.36, 3.2, z]);
    const pool = new THREE.Mesh(lampPoolGeometry, lampPoolMaterial);
    pool.position.set(x + 0.36, 0.058, z);
    lampPoolGroup.add(pool);
  }
  // Planting around the library and east lake shore reads as a landscape buffer.
  for (let i = 0; i < 8; i++) {
    const [x, z] = toWorld(1230 + i * 43, 628 + (i % 2) * 7);
    placeTree(x, z, i, 1.13);
  }
  // The reference for the activity centre shows bamboo along the brick entrance.
  const bamboo = paint(0x747844);
  const bambooLeaves = [paint(0x8fa64b), paint(0x779744), paint(0xb1b855)];
  for (let n = 0; n < 34; n++) {
    const [x, z] = toWorld(1026 + n * 2.18, 585 + (n % 4) * 2.2);
    const height = 1.37 + ((n * 5) % 11) * 0.11;
    trees.box(0.037, height, 0.038, x, height / 2, z, bamboo);
    for (let tier = 0; tier < 3; tier++)
      trees.box(
        0.21 + (tier % 2) * 0.08,
        0.13,
        0.19,
        x + (tier - 1) * 0.055,
        height - tier * 0.37,
        z,
        bambooLeaves[(n + tier) % 3]!,
      );
  }
  group.add(finish(), trees.finish(), lampPoolGroup);
  function setLampGlow(intensity: number) {
    const clamped = Math.max(0, Math.min(1, intensity));
    lampBulbMaterial.emissiveIntensity = clamped * 2.5;
    lampPoolMaterial.opacity = clamped * 0.26;
    lampPoolGroup.visible = clamped > 0.02;
  }
  return { group, solids, location, lampPositions, setLampGlow, canteenDoor };
}
