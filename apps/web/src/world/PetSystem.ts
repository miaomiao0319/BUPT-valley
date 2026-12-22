import { toWorld } from './CampusLayout';
import type { CampusSolid } from './CampusScene';
import type { PetId, PetPose } from './PetVisual';

export type PetWorldSpec = {
  id: PetId;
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
  distance: number;
  position: [number, number, number];
};

export type PetRuntimeState = {
  id: PetId;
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
const DOG_SPAWN_MAP: readonly [number, number] = [1035, 668];

export const PET_WORLD_CONFIG: Record<PetId, PetWorldSpec> = {
  cat: {
    id: 'cat',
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
    name: '校园小狗',
    spawnMap: DOG_SPAWN_MAP,
    spawnWorld: toWorld(...DOG_SPAWN_MAP),
    radius: 0.38,
    height: 0.62,
    interactRadius: 3.4,
    speed: 5.8,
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
  spec: PetWorldSpec;
  x: number;
  z: number;
  rotationY: number;
  pose: PetPose;
  phase: number;
  stuckTimer: number;
  reactionPose: 'eat' | 'stroke' | 'head-bump' | 'high-five' | null;
  reactionRemaining: number;
};

export class PetWorldController {
  private pets: Record<PetId, InternalPet>;
  private followingPetId: PetId | null = null;
  private restrictedScene = false;
  private photoPetId: PetId | null = null;

  constructor(
    private readonly solids: readonly CampusSolid[],
    private readonly halfWidth: number,
    private readonly halfDepth: number,
  ) {
    this.pets = {
      cat: this.createInitialPet(PET_WORLD_CONFIG.cat),
      dog: this.createInitialPet(PET_WORLD_CONFIG.dog),
    };
  }

  private createInitialPet(spec: PetWorldSpec): InternalPet {
    const [sx, sz] = isPetPositionClear(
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
      spec,
      x: sx,
      z: sz,
      rotationY: 0,
      pose: 'idle',
      phase: 0,
      stuckTimer: 0,
      reactionPose: null,
      reactionRemaining: 0,
    };
  }

  getFollowingPetId(): PetId | null {
    return this.followingPetId;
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
    const previous = this.followingPetId;
    this.followingPetId = petId;

    if (options.resetHome) {
      for (const id of PET_IDS) {
        if (id !== petId) this.resetPetToHome(id);
      }
    } else if (previous && previous !== petId) {
      this.pets[previous].stuckTimer = 0;
    }

    if (petId && options.reposition && options.playerPos && !this.restrictedScene) {
      const pet = this.pets[petId];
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
    }
  }

  resetPetToHome(petId: PetId): void {
    const pet = this.pets[petId];
    const [sx, sz] = resolvePetCollision(
      pet.spec.spawnWorld[0],
      pet.spec.spawnWorld[1],
      pet.spec.radius,
      this.solids,
      this.halfWidth,
      this.halfDepth,
    );
    pet.x = sx;
    pet.z = sz;
    pet.rotationY = 0;
    pet.stuckTimer = 0;
    pet.pose = 'idle';
  }

  onSceneRestored(
    sceneId: string,
    playerPos: readonly [number, number, number],
    playerYaw: number,
  ): void {
    this.restrictedScene = sceneId !== 'shahe-campus';
    if (this.restrictedScene) {
      for (const id of PET_IDS) this.pets[id].stuckTimer = 0;
      return;
    }
    if (this.followingPetId) {
      const pet = this.pets[this.followingPetId];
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
    const pet = this.pets[petId];
    pet.reactionPose = pose;
    pet.reactionRemaining = 1.6;
    pet.pose = pose;
  }

  setPhotoTarget(petId: PetId | null, position?: readonly [number, number, number], yaw?: number) {
    this.photoPetId = petId;
    if (petId && position) {
      const pet = this.pets[petId];
      pet.x = position[0];
      pet.z = position[2];
      if (yaw !== undefined) pet.rotationY = yaw;
      pet.pose = 'photo';
      pet.stuckTimer = 0;
    }
  }

  getNearbyPet(playerPos: readonly [number, number, number]): NearbyPet | null {
    if (this.restrictedScene) return null;
    let nearest: NearbyPet | null = null;
    for (const id of PET_IDS) {
      const pet = this.pets[id];
      const dist = Math.hypot(playerPos[0] - pet.x, playerPos[2] - pet.z);
      if (dist <= pet.spec.interactRadius && (!nearest || dist < nearest.distance)) {
        nearest = {
          id,
          distance: dist,
          position: [pet.x, 0.02, pet.z],
        };
      }
    }
    return nearest;
  }

  step(dt: number, playerPos: readonly [number, number, number], playerYaw: number): void {
    if (dt <= 0) return;

    for (const id of PET_IDS) {
      const pet = this.pets[id];
      pet.phase += dt * 4.2;

      if (this.photoPetId === id) {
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

      if (this.followingPetId === id) {
        this.stepFollowingPet(pet, dt, playerPos, playerYaw);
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
      cat: this.toState('cat'),
      dog: this.toState('dog'),
    };
  }

  private toState(id: PetId): PetRuntimeState {
    const pet = this.pets[id];
    return {
      id,
      position: [pet.x, 0.02, pet.z],
      rotationY: pet.rotationY,
      pose: pet.pose,
      phase: pet.phase,
      visible: !this.restrictedScene,
      following: this.followingPetId === id,
      stuckTimer: pet.stuckTimer,
    };
  }
}
