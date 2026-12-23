import * as THREE from 'three';

export interface BuildingOcclusionHit {
  distance: number;
  mesh: THREE.Mesh;
  building: THREE.Object3D;
}

export interface BuildingOcclusionResult {
  distance: number;
  occludingBuildings: THREE.Object3D[];
}

/**
 * Resolves third-person building occlusion strictly by making obstructing buildings
 * temporarily see-through while keeping camera distance constant (no sudden zoom-in).
 * Building collision remains enforced independently by Rapier physics colliders.
 */
export function resolveBuildingOcclusion(
  desiredDistance: number,
  hits: readonly BuildingOcclusionHit[],
): BuildingOcclusionResult {
  if (hits.length === 0) {
    return { distance: desiredDistance, occludingBuildings: [] };
  }

  const occludingBuildings: THREE.Object3D[] = [];
  const seen = new Set<THREE.Object3D>();
  for (const hit of hits) {
    if (hit.distance < desiredDistance && !seen.has(hit.building)) {
      seen.add(hit.building);
      occludingBuildings.push(hit.building);
    }
  }
  return { distance: desiredDistance, occludingBuildings };
}
