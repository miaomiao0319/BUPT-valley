import { describe, expect, test, vi } from 'vitest';
import { createCatalogPetVisual, PET_CATALOG } from './PetCatalog';
import { createPetFoodBowl, createPetReactionFX, PET_HEART_STYLES } from './PetProps';
import type { PetPose } from './PetVisual';
import { createCampusWalker, type WalkerInteraction } from './TeachingLot';
import { campusMaterials, createExterior } from './CampusBuildings';
import { createDormInteriorScene } from './DormInterior';
import { sites } from './CampusLayout';

const ALL_POSES: readonly PetPose[] = [
  'idle',
  'walk',
  'eat',
  'stroke',
  'head-bump',
  'high-five',
  'photo',
];

const ALL_WALKER_INTERACTIONS: readonly WalkerInteraction[] = [
  'none',
  'eat',
  'stroke',
  'head-bump',
  'high-five',
  'photo',
];

describe('PetCatalog', () => {
  test('provides 4 distinct cat styles and 4 distinct dog styles implementing PetVisual', () => {
    const cats = PET_CATALOG.filter((item) => item.species === 'cat');
    const dogs = PET_CATALOG.filter((item) => item.species === 'dog');
    expect(cats).toHaveLength(4);
    expect(dogs).toHaveLength(4);

    for (const spec of PET_CATALOG) {
      const visual = createCatalogPetVisual(spec.variantId);
      expect(visual.id).toBe(spec.species);
      expect(visual.anchors.foot).toEqual([0, 0, 0]);
      expect(visual.anchors.head[1]).toBeGreaterThan(0.2);
      expect(visual.anchors.frontPaw[2]).toBeGreaterThan(0);

      for (const pose of ALL_POSES) {
        expect(() => visual.setPose(pose, 1.2)).not.toThrow();
      }
      visual.setVisible(false);
      expect(visual.group.visible).toBe(false);
      visual.setVisible(true);
      expect(visual.group.visible).toBe(true);
    }
  });

  test('supports food bowl props, all 4 larger heart FX styles, and synchronized walker interaction poses', () => {
    const catBowl = createPetFoodBowl('cat');
    const dogBowl = createPetFoodBowl('dog');
    expect(catBowl.group.visible).toBe(false);
    expect(dogBowl.group.visible).toBe(false);

    catBowl.setPlaced(true, 1.5, -2.0, 0.5);
    expect(catBowl.group.visible).toBe(true);
    expect(catBowl.group.position.x).toBeCloseTo(1.5);
    expect(catBowl.group.position.z).toBeCloseTo(-2.0);
    catBowl.setPlaced(false);
    expect(catBowl.group.visible).toBe(false);

    expect(PET_HEART_STYLES).toHaveLength(4);
    for (const styleSpec of PET_HEART_STYLES) {
      const fx = createPetReactionFX(styleSpec.id);
      expect(fx.style).toBe(styleSpec.id);
      expect(fx.group.visible).toBe(false);
      fx.update(true, 2, 0.7, -3, 1.4);
      expect(fx.group.visible).toBe(true);
      expect(fx.group.position.y).toBeGreaterThanOrEqual(0.7);
      fx.update(false, 2, 0.7, -3, 1.4);
      expect(fx.group.visible).toBe(false);
    }

    const walker = createCampusWalker();
    for (const action of ALL_WALKER_INTERACTIONS) {
      expect(() => walker.setInteraction(action, 1.5)).not.toThrow();
    }
    expect(() => walker.stride(1.5, true)).not.toThrow();
  });

  test('builds Yannan Yuan south-dorm exterior and 3D dorm interior sleep/wake phases', () => {
    const gradient = { addColorStop: vi.fn() };
    const ctx2d = {
      fillStyle: '',
      font: '',
      textAlign: '',
      textBaseline: '',
      fillRect: vi.fn(),
      fillText: vi.fn(),
      createLinearGradient: vi.fn(() => gradient),
    };
    const spy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(ctx2d as unknown as CanvasRenderingContext2D);
    try {
      const southDorms = sites.filter((site) => site.id.startsWith('south-dorm-'));
      expect(southDorms).toHaveLength(6);
      for (const dorm of southDorms) {
        expect(dorm.kind).toBe('south-dorm');
      }

      const materials = campusMaterials();
      const exterior = createExterior('south-dorm', 22, 6, '雁南园 S2', materials);
      expect(exterior.group.children.length).toBeGreaterThan(0);
      expect(exterior.collision.length).toBeGreaterThan(0);

      const interior = createDormInteriorScene();
      expect(interior.getPhase()).toBe('night-bed');
      expect(interior.update(0.25)).toBeNull();
      interior.setPhase('morning-wake');
      expect(interior.getPhase()).toBe('morning-wake');
      expect(interior.update(0.5)).toBeNull();
      interior.setPhase('morning-roam');
      expect(interior.getPhase()).toBe('morning-roam');
      const [startX, startZ] = interior.getPlayerPosition();
      interior.update(0.3, { x: 1, z: 0 });
      expect(interior.getPlayerPosition()[0]).toBeGreaterThan(startX);
      expect(interior.getPlayerPosition()[1]).toBeCloseTo(startZ);
      expect(() => interior.dispose()).not.toThrow();
    } finally {
      spy.mockRestore();
    }
  });
});
