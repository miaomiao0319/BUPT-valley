import { sites, toWorld } from '../world/CampusLayout';

export type InteractionLocation = {
  id: string;
  name: string;
  action: 'checkIn' | 'meal' | 'rest';
  businessLocationId: string;
};
const actions: Record<string, InteractionLocation['action']> = {
  teaching: 'checkIn',
  activity: 'checkIn',
  flavor: 'meal',
  student: 'meal',
  staff: 'meal',
  'north-dorm-a': 'rest',
};
for (const site of sites) {
  if (site.id.startsWith('north-dorm-') || site.id.startsWith('south-dorm-'))
    actions[site.id] = 'rest';
}
export function findInteractionLocation(
  position: readonly [number, number, number],
): InteractionLocation | null {
  const candidates = sites
    .filter((site) => actions[site.id])
    .map((site) => {
      const [x, z] = toWorld(...site.approach);
      const entranceDistance = Math.hypot(position[0] - x, position[2] - z);
      const edgeDistance = Math.min(
        ...site.outline.map(([left, top, right, bottom]) => {
          const [minX, minZ] = toWorld(left, top);
          const [maxX, maxZ] = toWorld(right, bottom);
          return Math.hypot(
            Math.max(minX - position[0], 0, position[0] - maxX),
            Math.max(minZ - position[2], 0, position[2] - maxZ),
          );
        }),
      );
      return { site, distance: Math.min(entranceDistance, edgeDistance) };
    })
    .filter((item) => item.distance <= 9)
    .sort((a, b) => a.distance - b.distance);
  const nearest = candidates[0];
  return nearest
    ? {
        id: nearest.site.id,
        name: nearest.site.name,
        action: actions[nearest.site.id]!,
        businessLocationId:
          actions[nearest.site.id] === 'meal'
            ? 'flavor'
            : actions[nearest.site.id] === 'rest'
              ? 'north-dorm-a'
              : nearest.site.id,
      }
    : null;
}
