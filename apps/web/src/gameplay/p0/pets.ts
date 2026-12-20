import { fail, ok, type State, type GameplayEvent, type DeepReadonly } from './model.js';
import { isInt, isObject, isText } from './timetable.js';
import { applyResourceDelta } from '../resources/resourceSystem.js';

export type PetId = 'cat' | 'dog';
export type PetAction = 'buy' | 'feed' | 'stroke' | 'follow' | 'dismiss' | 'photo' | 'special';
export type PetContext = { locationId: string; nearbyPetId?: PetId };
export const PET_RULES = Object.freeze({
  price: 3,
  gain: 10,
  strokeGain: 5,
  dailyLimit: 2,
  capacity: 20,
});

export type PetState = {
  catAffinity: number;
  dogAffinity: number;
  food: Record<PetId, number>;
  fed: Record<PetId, number>;
  stroked: Record<PetId, boolean>;
  photoBadge: Record<PetId, boolean>;
  following: PetId | null;
};

export function initialPets(catAffinity = 0): PetState {
  return {
    catAffinity,
    dogAffinity: 0,
    food: { cat: 0, dog: 0 },
    fed: { cat: 0, dog: 0 },
    stroked: { cat: false, dog: false },
    photoBadge: { cat: false, dog: false },
    following: null,
  };
}

export function petInfo(pets: DeepReadonly<PetState>, id: PetId) {
  const affinity = id === 'cat' ? pets.catAffinity : pets.dogAffinity;
  return {
    affinity,
    food: pets.food[id],
    feedsLeft: PET_RULES.dailyLimit - pets.fed[id],
    canStroke: affinity >= 30,
    strokeAvailable: affinity >= 30 && affinity < 100 && !pets.stroked[id],
    bestFriend: affinity === 100,
    title: affinity === 100 ? (id === 'cat' ? '猫咪挚友' : '汪星挚友') : null,
    special: affinity === 100 ? (id === 'cat' ? 'head-bump' : 'high-five') : null,
    canFollow: affinity >= 60,
    canPhoto: affinity >= 80,
    photoBadge: pets.photoBadge[id],
    following: pets.following === id,
  };
}

export function readPets(value: unknown, completed: boolean, legacy = false): PetState | null {
  if (!isObject(value) || !isInt(value.catAffinity, 0, 100)) return null;
  // Only v1 may supply historical pet shapes.
  if (legacy && Object.keys(value).length === 1) return initialPets(value.catAffinity);
  if (legacy && Object.keys(value).length === 6 && !Object.hasOwn(value, 'stroked')) {
    return readPets({ ...value, stroked: { cat: false, dog: false } }, completed);
  }
  if (
    Object.keys(value).length !== 7 ||
    !isObject(value.stroked) ||
    Object.keys(value.stroked).length !== 2 ||
    !isInt(value.dogAffinity, 0, 100) ||
    !isObject(value.food) ||
    !isObject(value.fed) ||
    !isObject(value.photoBadge) ||
    [value.food, value.fed, value.photoBadge].some((v) => Object.keys(v).length !== 2) ||
    (value.following !== null && value.following !== 'cat' && value.following !== 'dog')
  )
    return null;
  for (const id of ['cat', 'dog'] as const) {
    const affinity = id === 'cat' ? value.catAffinity : value.dogAffinity;
    const fed = value.fed[id];
    if (
      !isInt(value.food[id], 0, PET_RULES.capacity) ||
      !isInt(fed, 0, PET_RULES.dailyLimit) ||
      affinity < fed * PET_RULES.gain ||
      typeof value.stroked[id] !== 'boolean' ||
      (value.stroked[id] && (completed || affinity < 30 + PET_RULES.strokeGain)) ||
      typeof value.photoBadge[id] !== 'boolean' ||
      (value.photoBadge[id] && affinity < 80) ||
      (value.following === id && (completed || affinity < 60)) ||
      (completed && fed !== 0)
    )
      return null;
  }
  return structuredClone(value) as unknown as PetState;
}

function changeFollower(pets: PetState, next: PetId | null, events: GameplayEvent[]) {
  const old = pets.following;
  if (old === next) return;
  if (old) events.push({ type: 'pet.followChanged', petId: old, following: false });
  pets.following = next;
  if (next) events.push({ type: 'pet.followChanged', petId: next, following: true });
}

export function endPetDay(pets: PetState, events: GameplayEvent[]) {
  changeFollower(pets, null, events);
  pets.stroked = { cat: false, dog: false };
  pets.fed = { cat: 0, dog: 0 };
}

/** Operates only on the command's private draft. App supplies verified proximity. */
export function interact(
  state: State,
  action: PetAction,
  id: PetId,
  context: PetContext,
  events: GameplayEvent[],
) {
  if (id !== 'cat' && id !== 'dog') return fail('UNKNOWN_PET');
  const pets = state.pets;
  const info = petInfo(pets, id);
  if (action === 'dismiss') {
    if (!info.following) return fail('PET_NOT_FOLLOWING');
    changeFollower(pets, null, events);
    return ok(petInfo(pets, id));
  }
  if (state.resources.energy === 0) return fail('INSUFFICIENT_ENERGY');
  if (!context || !isText(context.locationId)) return fail('INVALID_LOCATION');
  if (action === 'buy') {
    if (context.locationId !== state.rules.cafeteriaLocationId) return fail('WRONG_LOCATION');
    if (info.food >= PET_RULES.capacity) return fail('PET_FOOD_FULL');
    const tx = applyResourceDelta(state.resources, { coins: -PET_RULES.price });
    if (!tx.ok) return tx;
    state.resources = tx.data.after;
    pets.food[id]++;
  } else {
    if (context.nearbyPetId !== id) return fail('PET_NOT_NEARBY');
    switch (action) {
      case 'feed': {
        if (info.affinity === 100) return fail('PET_AFFINITY_FULL');
        if (!info.feedsLeft) return fail('DAILY_LIMIT');
        if (!info.food) return fail('PET_FOOD_REQUIRED');
        pets.food[id]--;
        pets.fed[id]++;
        const key = id === 'cat' ? 'catAffinity' : 'dogAffinity';
        pets[key] = Math.min(100, info.affinity + PET_RULES.gain);
        break;
      }
      case 'stroke': {
        if (!info.canStroke) return fail('PET_AFFINITY_LOW');
        if (!info.strokeAvailable) return ok(info);
        const key = id === 'cat' ? 'catAffinity' : 'dogAffinity';
        pets[key] = Math.min(100, info.affinity + PET_RULES.strokeGain);
        pets.stroked[id] = true;
        break;
      }
      case 'special':
        if (!info.bestFriend) return fail('PET_AFFINITY_LOW');
        return ok(info);
      case 'follow':
        if (!info.canFollow) return fail('PET_AFFINITY_LOW');
        changeFollower(pets, id, events);
        break;
      case 'photo':
        if (!info.canPhoto) return fail('PET_AFFINITY_LOW');
        pets.photoBadge[id] = true;
        break;
      default:
        return fail('INVALID_ACTION');
    }
  }
  return ok(petInfo(pets, id));
}
