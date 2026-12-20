import { expect, test } from 'vitest';
import { sites, toWorld } from '../world/CampusLayout';
import { findInteractionLocation } from './InteractionAreas';

test.each([
  ['teaching', 'checkIn'],
  ['activity', 'checkIn'],
  ['flavor', 'meal'],
  ['student', 'meal'],
  ['staff', 'meal'],
  ['north-dorm-a', 'rest'],
  ['north-dorm-e', 'rest'],
  ['south-dorm-s6', 'rest'],
] as const)('recognizes %s at its entrance', (id, action) => {
  const [x, z] = toWorld(...sites.find((site) => site.id === id)!.approach);
  expect(findInteractionLocation([x, 0.73, z])).toMatchObject({ id, action });
});
test('recognizes a point near the side of the teaching building, away from the preset entrance', () => {
  const [x, z] = toWorld(1260, 900);
  expect(findInteractionLocation([x, 0.73, z])).toMatchObject({
    id: 'teaching',
    action: 'checkIn',
  });
});
test('does not report interaction in a distant location', () => {
  expect(findInteractionLocation([0, 0.73, 0])).toBeNull();
});
