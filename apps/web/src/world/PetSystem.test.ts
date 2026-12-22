import { describe, expect, test } from 'vitest';
import { sites, toWorld } from './CampusLayout';
import type { CampusSolid } from './CampusScene';
import {
  computePhotoFraming,
  findSafeFollowSpot,
  hasClearSegment,
  isPetPositionClear,
  PET_IDS,
  PET_WORLD_CONFIG,
  PetWorldController,
} from './PetSystem';

const campusSolids: CampusSolid[] = sites.flatMap((site) =>
  site.outline.map(([left, top, right, bottom]) => {
    const [minX, minZ] = toWorld(left, top);
    const [maxX, maxZ] = toWorld(right, bottom);
    return {
      x: (minX + maxX) / 2,
      z: (minZ + maxZ) / 2,
      width: maxX - minX,
      depth: maxZ - minZ,
      height: site.height ?? 10,
    };
  }),
);

describe('PetSystem', () => {
  test('cat and dog spawns sit on clear ground and do not block any building entrance', () => {
    for (const id of PET_IDS) {
      const spec = PET_WORLD_CONFIG[id];
      const [x, z] = spec.spawnWorld;
      expect(isPetPositionClear(x, z, spec.radius, campusSolids, 163, 105)).toBe(true);
      for (const site of sites) {
        const [ax, az] = toWorld(...site.approach);
        expect(Math.hypot(x - ax, z - az)).toBeGreaterThan(3.5);
      }
    }
  });

  test('detects real nearby pet distance, chooses the closest pet, and hides pets in restricted scenes', () => {
    const controller = new PetWorldController(campusSolids, 163, 105);
    const [catX, catZ] = PET_WORLD_CONFIG.cat.spawnWorld;
    const [dogX, dogZ] = PET_WORLD_CONFIG.dog.spawnWorld;

    expect(controller.getNearbyPet([catX + 1.5, 0.73, catZ])?.id).toBe('cat');
    expect(controller.getNearbyPet([catX + 5.0, 0.73, catZ])).toBeNull();
    expect(controller.getNearbyPet([dogX, 0.73, dogZ + 2.0])?.id).toBe('dog');

    // Move cat into follow position near dog and verify strictly closer pet wins.
    controller.setFollowing('cat', {
      reposition: true,
      playerPos: [dogX + 0.8, 0.73, dogZ],
      playerYaw: 0,
    });
    expect(controller.getNearbyPet([dogX + 0.1, 0.73, dogZ])?.id).toBe('dog');

    // Restricted / indoor scenes hide pets and reject proximity interaction.
    controller.onSceneRestored('dorm-interior', [dogX, 0.73, dogZ], 0);
    expect(controller.getNearbyPet([dogX, 0.73, dogZ])).toBeNull();
    expect(controller.getStates().cat.visible).toBe(false);
    expect(controller.getStates().dog.visible).toBe(false);

    // Returning to outdoor campus restores visibility and repositions follower safely.
    controller.onSceneRestored('shahe-campus', [0, 0.73, 0], 0);
    const catAfter = controller.getStates().cat;
    expect(catAfter.visible).toBe(true);
    expect(Math.hypot(catAfter.position[0], catAfter.position[2])).toBeLessThan(4.5);
    expect(
      isPetPositionClear(
        catAfter.position[0],
        catAfter.position[2],
        PET_WORLD_CONFIG.cat.radius,
        campusSolids,
        163,
        105,
      ),
    ).toBe(true);
  });

  test('following pet steers around a building solid without penetrating it', () => {
    const wall: CampusSolid = { x: 0, z: 0, width: 4, depth: 4, height: 8 };
    const controller = new PetWorldController([wall], 50, 50);
    controller.setFollowing('cat', {
      reposition: true,
      playerPos: [0, 0.73, -5],
      playerYaw: Math.PI,
    });
    // Player moves to the opposite side of the building.
    for (let i = 0; i < 180; i++) {
      controller.step(1 / 60, [0, 0.73, 5.5], 0);
      const state = controller.getStates().cat;
      expect(
        isPetPositionClear(
          state.position[0],
          state.position[2],
          PET_WORLD_CONFIG.cat.radius,
          [wall],
          50,
          50,
        ),
      ).toBe(true);
    }
    const finalCat = controller.getStates().cat;
    expect(Math.hypot(finalCat.position[0], finalCat.position[2] - 5.5)).toBeLessThan(3.5);
  });

  test('anti-stuck mechanism warps a trapped pet to a safe follow spot near the player', () => {
    // Enclose the pet's initial area inside four walls while the player stands outside.
    const boxWalls: CampusSolid[] = [
      { x: 0, z: -2, width: 5, depth: 0.6, height: 6 },
      { x: 0, z: 2, width: 5, depth: 0.6, height: 6 },
      { x: -2, z: 0, width: 0.6, depth: 5, height: 6 },
      { x: 2, z: 0, width: 0.6, depth: 5, height: 6 },
    ];
    const controller = new PetWorldController(boxWalls, 50, 50);
    controller.setFollowing('dog', {
      reposition: true,
      playerPos: [0, 0.73, 0],
      playerYaw: 0,
    });
    // Player stands outside the enclosure within leash range (< 18m).
    const playerPos: [number, number, number] = [10, 0.73, 0];
    for (let i = 0; i < 160; i++) {
      controller.step(1 / 60, playerPos, 0);
    }
    const dogState = controller.getStates().dog;
    expect(Math.hypot(dogState.position[0] - 10, dogState.position[2])).toBeLessThan(4.5);
    expect(
      isPetPositionClear(
        dogState.position[0],
        dogState.position[2],
        PET_WORLD_CONFIG.dog.radius,
        boxWalls,
        50,
        50,
      ),
    ).toBe(true);
  });

  test('photo framing keeps dual subjects visible and shifts camera away from occluding walls', () => {
    const frontWall: CampusSolid = { x: 0, z: 2.4, width: 6, depth: 1.2, height: 10 };
    const framing = computePhotoFraming(
      [0, 0.73, 0],
      0,
      [1.1, 0.02, 0],
      PET_WORLD_CONFIG.cat.radius,
      [frontWall],
      50,
      50,
    );
    expect(
      isPetPositionClear(
        framing.cameraPosition[0],
        framing.cameraPosition[2],
        0.35,
        [frontWall],
        50,
        50,
      ),
    ).toBe(true);
    expect(
      hasClearSegment(
        framing.focus[0],
        framing.focus[2],
        framing.cameraPosition[0],
        framing.cameraPosition[2],
        0.28,
        [frontWall],
        50,
        50,
      ),
    ).toBe(true);
  });

  test('findSafeFollowSpot avoids adjacent building solids', () => {
    const solid: CampusSolid = { x: 0, z: -2, width: 4, depth: 2, height: 8 };
    const [fx, fz] = findSafeFollowSpot([0, 0.73, 0], 0, 0.35, [solid], 50, 50);
    expect(isPetPositionClear(fx, fz, 0.35, [solid], 50, 50)).toBe(true);
  });
});
