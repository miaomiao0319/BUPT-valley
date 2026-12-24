import { sites, toWorld } from './CampusLayout';
import type { CampusSolid } from './CampusScene';
import { PET_CATALOG, type PetVariantId } from './PetCatalog';
import type { PetId, PetPose } from './PetVisual';

export type PetSlotId = 'cat' | 'cat-2' | 'dog' | 'dog-2';

export const PET_SLOT_IDS: readonly PetSlotId[] = ['cat', 'cat-2', 'dog', 'dog-2'];

export function petSpeciesOf(slotId: PetSlotId): PetId {
  return slotId === 'cat' || slotId === 'cat-2' ? 'cat' : 'dog';
}

export function pickRandomPetVariants(
  rng: () => number = Math.random,
): Record<PetSlotId, PetVariantId> {
  const pickTwo = (species: PetId): [PetVariantId, PetVariantId] => {
    const pool = PET_CATALOG.filter((item) => item.species === species).map(
      (item) => item.variantId,
    );
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i]!;
      pool[i] = pool[j]!;
      pool[j] = tmp;
    }
    return [pool[0]!, pool[1] ?? pool[0]!];
  };
  const [cat1, cat2] = pickTwo('cat');
  const [dog1, dog2] = pickTwo('dog');
  return {
    cat: cat1,
    'cat-2': cat2,
    dog: dog1,
    'dog-2': dog2,
  };
}

export type PetWorldSpec = {
  id: PetId;
  slotId?: PetSlotId;
  name: string;
  spawnMap: readonly [number, number];
  spawnWorld: readonly [number, number];
  radius: number;
  height: number;
  interactRadius: number;
  speed: number;
};

export type NearbyPet = {
  id: PetId;
  slotId?: PetSlotId;
  distance: number;
  position: [number, number, number];
};

export type PetRuntimeState = {
  id: PetId;
  slotId?: PetSlotId;
  position: [number, number, number];
  rotationY: number;
  pose: PetPose;
  phase: number;
  visible: boolean;
  following: boolean;
  stuckTimer: number;
};

export type PhotoFraming = {
  playerPosition: [number, number, number];
  playerRotationY: number;
  petPosition: [number, number, number];
  petRotationY: number;
  focus: [number, number, number];
  cameraPosition: [number, number, number];
};

const CAT_SPAWN_MAP: readonly [number, number] = [1330, 676];
const CAT2_SPAWN_MAP: readonly [number, number] = [825, 650];
const DOG_SPAWN_MAP: readonly [number, number] = [1035, 668];
const DOG2_SPAWN_MAP: readonly [number, number] = [1210, 420];

export const PET_WORLD_CONFIG: Record<PetId, PetWorldSpec> = {
  cat: {
    id: 'cat',
    slotId: 'cat',
    name: '校园小猫',
    spawnMap: CAT_SPAWN_MAP,
    spawnWorld: toWorld(...CAT_SPAWN_MAP),
    radius: 0.32,
    height: 0.45,
    interactRadius: 3.2,
    speed: 5.4,
  },
  dog: {
    id: 'dog',
    slotId: 'dog',
    name: '校园小狗',
    spawnMap: DOG_SPAWN_MAP,
    spawnWorld: toWorld(...DOG_SPAWN_MAP),
    radius: 0.38,
    height: 0.62,
    interactRadius: 3.4,
    speed: 5.8,
  },
};

const PET_SLOT_CONFIG: Record<PetSlotId, PetWorldSpec> = {
  cat: PET_WORLD_CONFIG.cat,
  'cat-2': {
    ...PET_WORLD_CONFIG.cat,
    slotId: 'cat-2',
    spawnMap: CAT2_SPAWN_MAP,
    spawnWorld: toWorld(...CAT2_SPAWN_MAP),
  },
  dog: PET_WORLD_CONFIG.dog,
  'dog-2': {
    ...PET_WORLD_CONFIG.dog,
    slotId: 'dog-2',
    spawnMap: DOG2_SPAWN_MAP,
    spawnWorld: toWorld(...DOG2_SPAWN_MAP),
  },
};

export const PET_IDS: readonly PetId[] = ['cat', 'dog'];

const FOLLOW_DISTANCE = 1.9;
const FOLLOW_LATERAL = 0.55;
const FOLLOW_START_DISTANCE = 2.35;
const FOLLOW_STOP_DISTANCE = 1.65;
const MAX_LEASH_DISTANCE = 18;
const STUCK_TIMEOUT_SECONDS = 1.5;
const BOUND_MARGIN = 0.7;
const STEER_ANGLES = [0, 0.38, -0.38, 0.78, -0.78, 1.25, -1.25, 1.75, -1.75, 2.35, -2.35] as const;

export function isPetPositionClear(
  x: number,
  z: number,
  radius: number,
  solids: readonly CampusSolid[],
  halfWidth: number,
  halfDepth: number,
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (Math.abs(x) > halfWidth - radius - BOUND_MARGIN) return false;
  if (Math.abs(z) > halfDepth - radius - BOUND_MARGIN) return false;
  for (const solid of solids) {
    if (
      Math.abs(x - solid.x) < solid.width / 2 + radius &&
      Math.abs(z - solid.z) < solid.depth / 2 + radius
    ) {
      return false;
    }
  }
  return true;
}

export function resolvePetCollision(
  x: number,
  z: number,
  radius: number,
  solids: readonly CampusSolid[],
  halfWidth: number,
  halfDepth: number,
): [number, number] {
  const maxX = halfWidth - radius - BOUND_MARGIN;
  const maxZ = halfDepth - radius - BOUND_MARGIN;
  let rx = Math.max(-maxX, Math.min(maxX, x));
  let rz = Math.max(-maxZ, Math.min(maxZ, z));

  for (let pass = 0; pass < 2; pass++) {
    for (const solid of solids) {
      const halfW = solid.width / 2 + radius;
      const halfD = solid.depth / 2 + radius;
      const dx = rx - solid.x;
      const dz = rz - solid.z;
      if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
        const pushX = halfW - Math.abs(dx);
        const pushZ = halfD - Math.abs(dz);
        if (pushX < pushZ) {
          rx += dx >= 0 ? pushX + 0.005 : -(pushX + 0.005);
        } else {
          rz += dz >= 0 ? pushZ + 0.005 : -(pushZ + 0.005);
        }
      }
    }
    rx = Math.max(-maxX, Math.min(maxX, rx));
    rz = Math.max(-maxZ, Math.min(maxZ, rz));
  }
  return [rx, rz];
}

export function hasClearSegment(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  radius: number,
  solids: readonly CampusSolid[],
  halfWidth: number,
  halfDepth: number,
): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(1, Math.ceil(dist / Math.max(0.25, radius * 0.75)));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    if (!isPetPositionClear(x, z, radius, solids, halfWidth, halfDepth)) return false;
  }
  return true;
}

export function findSafeFollowSpot(
  playerPos: readonly [number, number, number],
  playerYaw: number,
  petRadius: number,
  solids: readonly CampusSolid[],
  halfWidth: number,
  halfDepth: number,
): [number, number] {
  const px = playerPos[0];
  const pz = playerPos[2];
  const backAngle = playerYaw + Math.PI;
  const radii = [1.85, 2.4, 3.1, 1.35, 3.9];
  const angleOffsets = [
    0.28,
    -0.28,
    0,
    0.75,
    -0.75,
    1.3,
    -1.3,
    Math.PI / 2,
    -Math.PI / 2,
    2.2,
    -2.2,
    Math.PI,
  ];
  for (const dist of radii) {
    for (const offset of angleOffsets) {
      const a = backAngle + offset;
      const cx = px + Math.sin(a) * dist;
      const cz = pz + Math.cos(a) * dist;
      if (isPetPositionClear(cx, cz, petRadius, solids, halfWidth, halfDepth)) {
        return [cx, cz];
      }
    }
  }
  return resolvePetCollision(px, pz, petRadius, solids, halfWidth, halfDepth);
}

export function computePhotoFraming(
  playerPos: readonly [number, number, number],
  playerYaw: number,
  petPos: readonly [number, number, number],
  petRadius: number,
  solids: readonly CampusSolid[],
  halfWidth: number,
  halfDepth: number,
): PhotoFraming {
  const px = playerPos[0];
  const py = playerPos[1];
  const pz = playerPos[2];
  let petX = petPos[0];
  let petZ = petPos[2];

  // Keep player and pet neatly framed side-by-side if they are too close or too far apart.
  const currentGap = Math.hypot(petX - px, petZ - pz);
  if (currentGap < 0.75 || currentGap > 2.2) {
    const rightAngle = playerYaw + Math.PI / 2;
    const candidates: [number, number][] = [
      [px + Math.sin(rightAngle) * 1.1, pz + Math.cos(rightAngle) * 1.1],
      [px - Math.sin(rightAngle) * 1.1, pz - Math.cos(rightAngle) * 1.1],
      [px + Math.sin(playerYaw) * 1.1, pz + Math.cos(playerYaw) * 1.1],
    ];
    for (const [cx, cz] of candidates) {
      if (isPetPositionClear(cx, cz, petRadius, solids, halfWidth, halfDepth)) {
        petX = cx;
        petZ = cz;
        break;
      }
    }
  }

  const midX = (px + petX) / 2;
  const midZ = (pz + petZ) / 2;
  const focus: [number, number, number] = [midX, 0.78, midZ];

  // Default front direction perpendicular to the player-pet line, biased toward player's facing.
  const pairDx = petX - px;
  const pairDz = petZ - pz;
  const pairLen = Math.hypot(pairDx, pairDz);
  let baseFrontYaw = playerYaw;
  if (pairLen > 0.1) {
    const n1 = Math.atan2(pairDz, -pairDx);
    const n2 = Math.atan2(-pairDz, pairDx);
    const d1 = Math.abs(normalizeAngle(n1 - playerYaw));
    const d2 = Math.abs(normalizeAngle(n2 - playerYaw));
    baseFrontYaw = d1 <= d2 ? n1 : n2;
  }

  const cameraDistance = 3.4;
  const cameraHeight = 1.38;
  const candidateOffsets = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0, Math.PI];
  let bestCamX = midX + Math.sin(baseFrontYaw) * cameraDistance;
  let bestCamZ = midZ + Math.cos(baseFrontYaw) * cameraDistance;
  let foundClear = false;

  for (const offset of candidateOffsets) {
    const yaw = baseFrontYaw + offset;
    const cx = midX + Math.sin(yaw) * cameraDistance;
    const cz = midZ + Math.cos(yaw) * cameraDistance;
    if (
      isPetPositionClear(cx, cz, 0.35, solids, halfWidth, halfDepth) &&
      hasClearSegment(midX, midZ, cx, cz, 0.28, solids, halfWidth, halfDepth)
    ) {
      bestCamX = cx;
      bestCamZ = cz;
      foundClear = true;
      break;
    }
  }

  if (!foundClear) {
    // Pull closer along the default direction until clear of solids.
    for (let dist = 2.6; dist >= 1.5; dist -= 0.25) {
      const cx = midX + Math.sin(baseFrontYaw) * dist;
      const cz = midZ + Math.cos(baseFrontYaw) * dist;
      if (isPetPositionClear(cx, cz, 0.3, solids, halfWidth, halfDepth)) {
        bestCamX = cx;
        bestCamZ = cz;
        break;
      }
    }
  }

  const playerRotationY = Math.atan2(bestCamX - px, bestCamZ - pz);
  const petRotationY = Math.atan2(bestCamX - petX, bestCamZ - petZ);

  return {
    playerPosition: [px, py, pz],
    playerRotationY,
    petPosition: [petX, 0.02, petZ],
    petRotationY,
    focus,
    cameraPosition: [bestCamX, cameraHeight, bestCamZ],
  };
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(current: number, target: number, factor: number): number {
  return current + normalizeAngle(target - current) * Math.min(1, factor);
}

type InternalPet = {
  slotId: PetSlotId;
  spec: PetWorldSpec;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  rotationY: number;
  pose: PetPose;
  phase: number;
  stuckTimer: number;
  reactionPose: 'eat' | 'stroke' | 'head-bump' | 'high-five' | null;
  reactionRemaining: number;
  wanderTarget: [number, number] | null;
  wanderPause: number;
  wanderStuck: number;
};

export type PetControllerOptions = {
  randomize?: boolean;
  roam?: boolean;
  rng?: () => number;
};

const CAMPUS_APPROACHES = sites.map((site) => toWorld(...site.approach));

export class PetWorldController {
  private pets: Record<PetSlotId, InternalPet>;
  private followingSlotId: PetSlotId | null = null;
  private activeSlotBySpecies: Record<PetId, PetSlotId> = { cat: 'cat', dog: 'dog' };
  private restrictedScene = false;
  private photoSlotId: PetSlotId | null = null;
  private readonly roamEnabled: boolean;
  private readonly rng: () => number;

  constructor(
    private readonly solids: readonly CampusSolid[],
    private readonly halfWidth: number,
    private readonly halfDepth: number,
    options: PetControllerOptions = {},
  ) {
    this.rng = options.rng ?? Math.random;
    this.roamEnabled = options.roam ?? Boolean(options.randomize);
    const occupied: [number, number][] = [];
    const initSlot = (slotId: PetSlotId): InternalPet => {
      const pet = this.createInitialPet(
        slotId,
        PET_SLOT_CONFIG[slotId],
        Boolean(options.randomize),
        occupied,
      );
      occupied.push([pet.x, pet.z]);
      return pet;
    };
    this.pets = {
      cat: initSlot('cat'),
      'cat-2': initSlot('cat-2'),
      dog: initSlot('dog'),
      'dog-2': initSlot('dog-2'),
    };
  }

  private pickRandomClearSpot(
    radius: number,
    avoidPoints: readonly [number, number][],
    minSpacing = 12,
  ): [number, number] | null {
    const spanX = Math.max(4, (this.halfWidth - radius - BOUND_MARGIN - 6) * 2);
    const spanZ = Math.max(4, (this.halfDepth - radius - BOUND_MARGIN - 6) * 2);
    for (let attempt = 0; attempt < 90; attempt++) {
      const cx = (this.rng() - 0.5) * spanX;
      const cz = (this.rng() - 0.5) * spanZ;
      if (!isPetPositionClear(cx, cz, radius + 0.35, this.solids, this.halfWidth, this.halfDepth)) {
        continue;
      }
      if (avoidPoints.some(([ax, az]) => Math.hypot(cx - ax, cz - az) < minSpacing)) {
        continue;
      }
      if (CAMPUS_APPROACHES.some(([ax, az]) => Math.hypot(cx - ax, cz - az) < 4.0)) {
        continue;
      }
      return [cx, cz];
    }
    return null;
  }

  private createInitialPet(
    slotId: PetSlotId,
    spec: PetWorldSpec,
    randomize: boolean,
    occupied: readonly [number, number][],
  ): InternalPet {
    const randomSpot = randomize ? this.pickRandomClearSpot(spec.radius, occupied) : null;
    const [sx, sz] = randomSpot
      ? randomSpot
      : isPetPositionClear(
            spec.spawnWorld[0],
            spec.spawnWorld[1],
            spec.radius,
            this.solids,
            this.halfWidth,
            this.halfDepth,
          )
        ? spec.spawnWorld
        : resolvePetCollision(
            spec.spawnWorld[0],
            spec.spawnWorld[1],
            spec.radius,
            this.solids,
            this.halfWidth,
            this.halfDepth,
          );
    return {
      slotId,
      spec,
      homeX: sx,
      homeZ: sz,
      x: sx,
      z: sz,
      rotationY: randomize ? this.rng() * Math.PI * 2 : 0,
      pose: 'idle',
      phase: randomize ? this.rng() * Math.PI * 2 : 0,
      stuckTimer: 0,
      reactionPose: null,
      reactionRemaining: 0,
      wanderTarget: null,
      wanderPause: randomize ? 0.4 + this.rng() * 1.8 : 2.0,
      wanderStuck: 0,
    };
  }

  private resolveSlot(petId: PetId, playerPos?: readonly [number, number, number]): PetSlotId {
    if (this.followingSlotId && petSpeciesOf(this.followingSlotId) === petId) {
      return this.followingSlotId;
    }
    if (playerPos) {
      const slots: PetSlotId[] = petId === 'cat' ? ['cat', 'cat-2'] : ['dog', 'dog-2'];
      let best = slots[0]!;
      let bestDist = Number.POSITIVE_INFINITY;
      for (const s of slots) {
        const p = this.pets[s];
        const d = Math.hypot(playerPos[0] - p.x, playerPos[2] - p.z);
        if (d < bestDist) {
          bestDist = d;
          best = s;
        }
      }
      this.activeSlotBySpecies[petId] = best;
      return best;
    }
    return this.activeSlotBySpecies[petId];
  }

  getFollowingPetId(): PetId | null {
    return this.followingSlotId ? petSpeciesOf(this.followingSlotId) : null;
  }

  getFollowingSlotId(): PetSlotId | null {
    return this.followingSlotId;
  }

  isRestrictedScene(): boolean {
    return this.restrictedScene;
  }

  setFollowing(
    petId: PetId | null,
    options: {
      reposition?: boolean;
      resetHome?: boolean;
      playerPos?: readonly [number, number, number];
      playerYaw?: number;
    } = {},
  ): void {
    const previous = this.followingSlotId;
    const nextSlot = petId ? this.resolveSlot(petId, options.playerPos) : null;
    this.followingSlotId = nextSlot;

    if (options.resetHome) {
      for (const slotId of PET_SLOT_IDS) {
        if (slotId !== nextSlot) this.resetSlotToHome(slotId);
      }
    } else if (previous && previous !== nextSlot) {
      this.pets[previous].stuckTimer = 0;
    }

    if (nextSlot && options.reposition && options.playerPos && !this.restrictedScene) {
      const pet = this.pets[nextSlot];
      const [fx, fz] = findSafeFollowSpot(
        options.playerPos,
        options.playerYaw ?? 0,
        pet.spec.radius,
        this.solids,
        this.halfWidth,
        this.halfDepth,
      );
      pet.x = fx;
      pet.z = fz;
      pet.rotationY = Math.atan2(options.playerPos[0] - fx, options.playerPos[2] - fz);
      pet.stuckTimer = 0;
      pet.wanderTarget = null;
    }
  }

  resetSlotToHome(slotId: PetSlotId): void {
    const pet = this.pets[slotId];
    const [sx, sz] = resolvePetCollision(
      pet.homeX,
      pet.homeZ,
      pet.spec.radius,
      this.solids,
      this.halfWidth,
      this.halfDepth,
    );
    pet.x = sx;
    pet.z = sz;
    pet.rotationY = 0;
    pet.stuckTimer = 0;
    pet.wanderTarget = null;
    pet.pose = 'idle';
  }

  resetPetToHome(petId: PetId): void {
    this.resetSlotToHome(this.activeSlotBySpecies[petId]);
  }

  onSceneRestored(
    sceneId: string,
    playerPos: readonly [number, number, number],
    playerYaw: number,
  ): void {
    this.restrictedScene = sceneId !== 'shahe-campus';
    if (this.restrictedScene) {
      for (const slotId of PET_SLOT_IDS) this.pets[slotId].stuckTimer = 0;
      return;
    }
    if (this.followingSlotId) {
      const pet = this.pets[this.followingSlotId];
      const [fx, fz] = findSafeFollowSpot(
        playerPos,
        playerYaw,
        pet.spec.radius,
        this.solids,
        this.halfWidth,
        this.halfDepth,
      );
      pet.x = fx;
      pet.z = fz;
      pet.rotationY = Math.atan2(playerPos[0] - fx, playerPos[2] - fz);
      pet.stuckTimer = 0;
      pet.pose = 'idle';
    }
  }

  triggerReaction(petId: PetId, pose: 'eat' | 'stroke' | 'head-bump' | 'high-five'): void {
    const slotId = this.activeSlotBySpecies[petId];
    const pet = this.pets[slotId];
    pet.reactionPose = pose;
    pet.reactionRemaining = 1.6;
    pet.pose = pose;
    pet.wanderTarget = null;
  }

  setPhotoTarget(
    petId: PetId | null,
    position?: readonly [number, number, number],
    yaw?: number,
    slotOverride?: PetSlotId,
  ) {
    if (!petId) {
      this.photoSlotId = null;
      return;
    }
    const slotId = slotOverride ?? this.activeSlotBySpecies[petId];
    this.photoSlotId = slotId;
    if (position) {
      const pet = this.pets[slotId];
      pet.x = position[0];
      pet.z = position[2];
      if (yaw !== undefined) pet.rotationY = yaw;
      pet.pose = 'photo';
      pet.stuckTimer = 0;
      pet.wanderTarget = null;
    }
  }

  getNearbyPet(playerPos: readonly [number, number, number]): NearbyPet | null {
    if (this.restrictedScene) return null;
    let nearest: NearbyPet | null = null;
    for (const slotId of PET_SLOT_IDS) {
      const pet = this.pets[slotId];
      const dist = Math.hypot(playerPos[0] - pet.x, playerPos[2] - pet.z);
      if (dist <= pet.spec.interactRadius && (!nearest || dist < nearest.distance)) {
        const species = petSpeciesOf(slotId);
        nearest = {
          id: species,
          slotId,
          distance: dist,
          position: [pet.x, 0.02, pet.z],
        };
      }
    }
    if (nearest?.slotId) {
      this.activeSlotBySpecies[nearest.id] = nearest.slotId;
    }
    return nearest;
  }

  step(dt: number, playerPos: readonly [number, number, number], playerYaw: number): void {
    if (dt <= 0) return;

    for (const slotId of PET_SLOT_IDS) {
      const pet = this.pets[slotId];
      pet.phase += dt * 4.2;

      if (this.photoSlotId === slotId) {
        pet.pose = 'photo';
        continue;
      }

      if (pet.reactionRemaining > 0 && pet.reactionPose) {
        pet.reactionRemaining = Math.max(0, pet.reactionRemaining - dt);
        pet.pose = pet.reactionPose;
        const lookYaw = Math.atan2(playerPos[0] - pet.x, playerPos[2] - pet.z);
        pet.rotationY = lerpAngle(pet.rotationY, lookYaw, dt * 8);
        if (pet.reactionRemaining === 0) pet.reactionPose = null;
        continue;
      }

      if (this.restrictedScene) {
        pet.pose = 'idle';
        continue;
      }

      if (this.followingSlotId === slotId) {
        this.stepFollowingPet(pet, dt, playerPos, playerYaw);
      } else if (this.roamEnabled) {
        this.stepRoamingPet(pet, dt, playerPos);
      } else {
        pet.pose = 'idle';
        const distToPlayer = Math.hypot(playerPos[0] - pet.x, playerPos[2] - pet.z);
        if (distToPlayer <= pet.spec.interactRadius + 2) {
          const lookYaw = Math.atan2(playerPos[0] - pet.x, playerPos[2] - pet.z);
          pet.rotationY = lerpAngle(pet.rotationY, lookYaw, dt * 5);
        }
      }
    }
  }

  private stepRoamingPet(
    pet: InternalPet,
    dt: number,
    playerPos: readonly [number, number, number],
  ): void {
    const distToPlayer = Math.hypot(playerPos[0] - pet.x, playerPos[2] - pet.z);
    // Pause politely and face the player when they walk up close to interact.
    if (distToPlayer <= pet.spec.interactRadius + 0.8) {
      pet.pose = 'idle';
      const lookYaw = Math.atan2(playerPos[0] - pet.x, playerPos[2] - pet.z);
      pet.rotationY = lerpAngle(pet.rotationY, lookYaw, dt * 5.5);
      return;
    }

    if (!pet.wanderTarget) {
      pet.pose = 'idle';
      pet.wanderPause -= dt;
      if (pet.wanderPause > 0) return;

      // Pick a free-roaming waypoint anywhere on walkable campus ground (10m..32m away).
      for (let attempt = 0; attempt < 24; attempt++) {
        const dir = this.rng() * Math.PI * 2;
        const dist = 10 + this.rng() * 22;
        const tx = pet.x + Math.sin(dir) * dist;
        const tz = pet.z + Math.cos(dir) * dist;
        if (
          isPetPositionClear(
            tx,
            tz,
            pet.spec.radius + 0.2,
            this.solids,
            this.halfWidth,
            this.halfDepth,
          )
        ) {
          pet.wanderTarget = [tx, tz];
          pet.wanderStuck = 0;
          break;
        }
      }
      if (!pet.wanderTarget) {
        pet.wanderPause = 1.0;
      }
      return;
    }

    const [tx, tz] = pet.wanderTarget;
    const distToTarget = Math.hypot(tx - pet.x, tz - pet.z);
    if (distToTarget < 0.85) {
      pet.wanderTarget = null;
      pet.wanderPause = 1.6 + this.rng() * 3.0;
      pet.pose = 'idle';
      return;
    }

    const desiredYaw = Math.atan2(tx - pet.x, tz - pet.z);
    const roamSpeed = pet.spec.id === 'cat' ? 1.85 : 2.25;
    const stepDist = Math.min(distToTarget, roamSpeed * dt);
    const lookahead = Math.min(2.2, Math.max(1.0, distToTarget));

    let chosenYaw: number | null = null;
    for (const offset of STEER_ANGLES) {
      const candidateYaw = desiredYaw + offset;
      const probeX = pet.x + Math.sin(candidateYaw) * lookahead;
      const probeZ = pet.z + Math.cos(candidateYaw) * lookahead;
      if (
        hasClearSegment(
          pet.x,
          pet.z,
          probeX,
          probeZ,
          pet.spec.radius,
          this.solids,
          this.halfWidth,
          this.halfDepth,
        )
      ) {
        chosenYaw = candidateYaw;
        break;
      }
    }

    if (chosenYaw === null) {
      pet.wanderTarget = null;
      pet.wanderPause = 0.8 + this.rng() * 1.4;
      pet.pose = 'idle';
      return;
    }

    const rawNextX = pet.x + Math.sin(chosenYaw) * stepDist;
    const rawNextZ = pet.z + Math.cos(chosenYaw) * stepDist;
    const [nextX, nextZ] = resolvePetCollision(
      rawNextX,
      rawNextZ,
      pet.spec.radius,
      this.solids,
      this.halfWidth,
      this.halfDepth,
    );
    const moved = Math.hypot(nextX - pet.x, nextZ - pet.z);
    pet.x = nextX;
    pet.z = nextZ;
    if (moved < stepDist * 0.2) {
      pet.wanderStuck += dt;
      if (pet.wanderStuck >= 1.0) {
        pet.wanderTarget = null;
        pet.wanderPause = 0.8 + this.rng() * 1.2;
        pet.pose = 'idle';
        return;
      }
    } else {
      pet.wanderStuck = 0;
    }

    pet.rotationY = lerpAngle(pet.rotationY, chosenYaw, dt * 6.5);
    pet.pose = 'walk';
    pet.phase += dt * 3.0;
  }

  private stepFollowingPet(
    pet: InternalPet,
    dt: number,
    playerPos: readonly [number, number, number],
    playerYaw: number,
  ): void {
    const px = playerPos[0];
    const pz = playerPos[2];
    const distToPlayer = Math.hypot(px - pet.x, pz - pet.z);

    if (distToPlayer > MAX_LEASH_DISTANCE) {
      const [fx, fz] = findSafeFollowSpot(
        playerPos,
        playerYaw,
        pet.spec.radius,
        this.solids,
        this.halfWidth,
        this.halfDepth,
      );
      pet.x = fx;
      pet.z = fz;
      pet.rotationY = Math.atan2(px - fx, pz - fz);
      pet.stuckTimer = 0;
      pet.pose = 'idle';
      return;
    }

    const backYaw = playerYaw + Math.PI;
    const rightYaw = playerYaw + Math.PI / 2;
    const targetX = px + Math.sin(backYaw) * FOLLOW_DISTANCE + Math.sin(rightYaw) * FOLLOW_LATERAL;
    const targetZ = pz + Math.cos(backYaw) * FOLLOW_DISTANCE + Math.cos(rightYaw) * FOLLOW_LATERAL;
    const distToTarget = Math.hypot(targetX - pet.x, targetZ - pet.z);

    const shouldMove =
      distToPlayer > FOLLOW_START_DISTANCE ||
      (pet.pose === 'walk' && distToPlayer > FOLLOW_STOP_DISTANCE && distToTarget > 0.45);

    if (!shouldMove) {
      pet.pose = 'idle';
      pet.stuckTimer = 0;
      const lookYaw = Math.atan2(px - pet.x, pz - pet.z);
      pet.rotationY = lerpAngle(pet.rotationY, lookYaw, dt * 6);
      return;
    }

    const desiredYaw = Math.atan2(targetX - pet.x, targetZ - pet.z);
    const speed = distToPlayer > 5.5 ? pet.spec.speed * 1.18 : pet.spec.speed;
    const stepDist = Math.min(distToTarget, speed * dt);
    const lookahead = Math.min(2.2, Math.max(1.1, distToTarget));

    let chosenYaw: number | null = null;
    for (const offset of STEER_ANGLES) {
      const candidateYaw = desiredYaw + offset;
      const probeX = pet.x + Math.sin(candidateYaw) * lookahead;
      const probeZ = pet.z + Math.cos(candidateYaw) * lookahead;
      if (
        hasClearSegment(
          pet.x,
          pet.z,
          probeX,
          probeZ,
          pet.spec.radius,
          this.solids,
          this.halfWidth,
          this.halfDepth,
        )
      ) {
        chosenYaw = candidateYaw;
        break;
      }
    }

    const moveYaw = chosenYaw ?? desiredYaw;
    const rawNextX = pet.x + Math.sin(moveYaw) * stepDist;
    const rawNextZ = pet.z + Math.cos(moveYaw) * stepDist;
    const [nextX, nextZ] = resolvePetCollision(
      rawNextX,
      rawNextZ,
      pet.spec.radius,
      this.solids,
      this.halfWidth,
      this.halfDepth,
    );

    const moved = Math.hypot(nextX - pet.x, nextZ - pet.z);
    pet.x = nextX;
    pet.z = nextZ;

    if (moved < stepDist * 0.15) {
      pet.stuckTimer += dt;
      if (pet.stuckTimer >= STUCK_TIMEOUT_SECONDS) {
        const [fx, fz] = findSafeFollowSpot(
          playerPos,
          playerYaw,
          pet.spec.radius,
          this.solids,
          this.halfWidth,
          this.halfDepth,
        );
        pet.x = fx;
        pet.z = fz;
        pet.rotationY = Math.atan2(px - fx, pz - fz);
        pet.stuckTimer = 0;
        pet.pose = 'idle';
        return;
      }
    } else {
      pet.stuckTimer = 0;
    }

    pet.rotationY = lerpAngle(pet.rotationY, moveYaw, dt * 10);
    pet.pose = 'walk';
    pet.phase += dt * 4.5;
  }

  getStates(): Record<PetId, PetRuntimeState> {
    return {
      cat: this.toState(this.activeSlotBySpecies.cat),
      dog: this.toState(this.activeSlotBySpecies.dog),
    };
  }

  getAllStates(): Record<PetSlotId, PetRuntimeState> {
    return {
      cat: this.toState('cat'),
      'cat-2': this.toState('cat-2'),
      dog: this.toState('dog'),
      'dog-2': this.toState('dog-2'),
    };
  }

  private toState(slotId: PetSlotId): PetRuntimeState {
    const pet = this.pets[slotId];
    return {
      id: petSpeciesOf(slotId),
      slotId,
      position: [pet.x, 0.02, pet.z],
      rotationY: pet.rotationY,
      pose: pet.pose,
      phase: pet.phase,
      visible: !this.restrictedScene,
      following: this.followingSlotId === slotId,
      stuckTimer: pet.stuckTimer,
    };
  }
}
