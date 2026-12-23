import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { resolveBuildingOcclusion } from './CameraAvoidance';

describe('CameraAvoidance / Building Occlusion (V1-08)', () => {
  const buildingA = new THREE.Group();
  const buildingB = new THREE.Group();
  const meshA1 = new THREE.Mesh();
  const meshA2 = new THREE.Mesh();
  const meshB = new THREE.Mesh();

  it('keeps desired distance and fades nothing when unobstructed', () => {
    const result = resolveBuildingOcclusion(12, []);
    expect(result.distance).toBe(12);
    expect(result.occludingBuildings).toEqual([]);
  });

  it('keeps camera distance strictly constant (no sudden zoom-in) and returns only obstructing buildings', () => {
    const result = resolveBuildingOcclusion(12, [
      { distance: 5.5, mesh: meshA1, building: buildingA },
      { distance: 6.2, mesh: meshA2, building: buildingA },
      { distance: 14.0, mesh: meshB, building: buildingB },
    ]);
    expect(result.distance).toBe(12);
    expect(result.occludingBuildings).toEqual([buildingA]);
  });

  it('deduplicates multiple hits on the same building and restores immediately when cleared', () => {
    const blocked = resolveBuildingOcclusion(12, [
      { distance: 2.1, mesh: meshA1, building: buildingA },
      { distance: 3.4, mesh: meshB, building: buildingB },
    ]);
    expect(blocked.distance).toBe(12);
    expect(blocked.occludingBuildings).toEqual([buildingA, buildingB]);

    const cleared = resolveBuildingOcclusion(12, []);
    expect(cleared.distance).toBe(12);
    expect(cleared.occludingBuildings).toEqual([]);
  });
});
