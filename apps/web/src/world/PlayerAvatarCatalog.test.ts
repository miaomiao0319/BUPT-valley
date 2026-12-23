import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PLAYER_AVATAR_ID,
  PLAYER_AVATARS,
  resolvePlayerAvatar,
} from './PlayerAvatarCatalog';
import { createCampusWalker } from './TeachingLot';

describe('PlayerAvatarCatalog', () => {
  it('provides 3 female and 3 male selectable campus avatars with unique IDs', () => {
    const females = PLAYER_AVATARS.filter((a) => a.gender === 'female');
    const males = PLAYER_AVATARS.filter((a) => a.gender === 'male');
    expect(females).toHaveLength(3);
    expect(males).toHaveLength(3);
    expect(new Set(PLAYER_AVATARS.map((a) => a.id)).size).toBe(6);
  });

  it('maps legacy default and unknown baseModelId safely to default avatar', () => {
    expect(resolvePlayerAvatar('default').id).toBe(DEFAULT_PLAYER_AVATAR_ID);
    expect(resolvePlayerAvatar(undefined).id).toBe(DEFAULT_PLAYER_AVATAR_ID);
    expect(resolvePlayerAvatar('unknown-id').id).toBe(DEFAULT_PLAYER_AVATAR_ID);
    expect(resolvePlayerAvatar('boy-luoyang').name).toBe('洛阳');
  });

  it('builds 3D walkers for every avatar and switches models cleanly while keeping animations', () => {
    const walker = createCampusWalker('girl-linxi');
    expect(walker.getBaseModelId()).toBe('girl-linxi');
    expect(walker.group.children.length).toBeGreaterThan(0);

    walker.setOutfitColors('#4f78a8', '#223a54');
    for (const avatar of PLAYER_AVATARS) {
      walker.setBaseModel(avatar.id);
      expect(walker.getBaseModelId()).toBe(avatar.id);
      expect(walker.group.children.length).toBeGreaterThan(0);
      walker.stride(1.2, true);
      walker.setInteraction('photo', 0.5);
      walker.setInteraction('none', 0);
    }
  });
});
