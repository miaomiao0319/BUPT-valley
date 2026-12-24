import { InputManager } from './InputManager';
import { createWorld } from '../world/WorldRuntime';
import { EventBus } from './EventBus';
import { GameModeManager, type GameMode } from './GameModeManager';
import type { WorldSnapshot } from '../world/WorldSnapshot';
import type { NearbyPet, PetRuntimeState, PetSlotId } from '../world/PetSystem';
import type { PetVariantId } from '../world/PetCatalog';
import type { PetId } from '../world/PetVisual';
import type { DormScenePhase } from '../world/DormInterior';
import { findInteractionLocation, type InteractionLocation } from './InteractionAreas';

export type { GameMode } from './GameModeManager';

// A narrow injection point until the shared gameplay contract is jointly agreed.
export interface GameplayClockPort {
  advanceTime(realDeltaMs: number): void;
}

export class GameApplication {
  private input = new InputManager();
  private world: Awaited<ReturnType<typeof createWorld>> | undefined;
  private disposed = false;
  private modes = new GameModeManager('EXPLORING');
  private events = new EventBus<{
    'game.modeChanged': { previousMode: GameMode; mode: GameMode };
    'interaction.locationChanged': {
      previous: InteractionLocation | null;
      current: InteractionLocation | null;
    };
    'interaction.requested': InteractionLocation;
    'pet.nearbyChanged': {
      previous: NearbyPet | null;
      current: NearbyPet | null;
    };
  }>();
  private location: InteractionLocation | null = null;
  private locationListeners = new Set<() => void>();
  private nearbyPet: NearbyPet | null = null;
  private nearbyPetListeners = new Set<() => void>();
  private photoPetId: PetId | null = null;
  private photoListeners = new Set<() => void>();
  private pendingFollowSync: {
    petId: PetId | null;
    options?: { reposition?: boolean; resetHome?: boolean };
  } | null = null;
  readonly getInteractionLocation = () => this.location;
  readonly subscribeInteractionLocation = (listener: () => void) => {
    this.locationListeners.add(listener);
    return () => {
      this.locationListeners.delete(listener);
    };
  };
  readonly onInteractionLocationChanged = (
    listener: (event: {
      previous: InteractionLocation | null;
      current: InteractionLocation | null;
    }) => void,
  ) => this.events.on('interaction.locationChanged', listener);
  readonly onInteractionRequested = (listener: (location: InteractionLocation) => void) =>
    this.events.on('interaction.requested', listener);
  readonly getNearbyPet = () => this.nearbyPet;
  readonly subscribeNearbyPet = (listener: () => void) => {
    this.nearbyPetListeners.add(listener);
    return () => {
      this.nearbyPetListeners.delete(listener);
    };
  };
  readonly onNearbyPetChanged = (
    listener: (event: { previous: NearbyPet | null; current: NearbyPet | null }) => void,
  ) => this.events.on('pet.nearbyChanged', listener);
  readonly getPhotoPetId = () => this.photoPetId;
  readonly subscribePhotoPet = (listener: () => void) => {
    this.photoListeners.add(listener);
    return () => {
      this.photoListeners.delete(listener);
    };
  };
  private updateLocation() {
    const snapshot = this.world?.getSnapshot();
    const next = snapshot ? findInteractionLocation(snapshot.position) : null;
    if (next?.id !== this.location?.id) {
      const previous = this.location;
      this.location = next;
      this.events.emit('interaction.locationChanged', { previous, current: next });
      for (const listener of this.locationListeners) listener();
    }
    const nextPet = this.world?.getNearbyPet?.() ?? null;
    if (nextPet?.id !== this.nearbyPet?.id) {
      const previous = this.nearbyPet;
      this.nearbyPet = nextPet;
      this.events.emit('pet.nearbyChanged', { previous, current: nextPet });
      for (const listener of this.nearbyPetListeners) listener();
    } else if (nextPet && this.nearbyPet) {
      this.nearbyPet = nextPet;
    }
  }
  requestInteraction() {
    if (
      this.disposed ||
      this.focusPaused ||
      this.mapOpen ||
      this.dormRoomActive ||
      this.photoPetId !== null ||
      this.getMode() !== 'EXPLORING'
    )
      return false;
    this.updateLocation();
    if (!this.location) return false;
    this.events.emit('interaction.requested', this.location);
    return true;
  }
  readonly getMode = this.modes.getState;
  readonly subscribeMode = this.modes.subscribe;
  readonly onModeChanged = (
    listener: (event: { previousMode: GameMode; mode: GameMode }) => void,
  ) => this.events.on('game.modeChanged', listener);
  private frame: number | undefined;
  private previousTime: number | undefined;
  private clock: GameplayClockPort | undefined;
  private focusPaused = document.visibilityState === 'hidden';
  private mapOpen = false;
  private dormRoomActive = false;
  private dormPhase: DormScenePhase = 'night-bed';
  private dormExitListeners = new Set<(dormId: string) => void>();
  readonly onDormExitRequested = (listener: (dormId: string) => void) => {
    this.dormExitListeners.add(listener);
    return () => {
      this.dormExitListeners.delete(listener);
    };
  };
  private dormBedClickListeners = new Set<(dormId: string) => void>();
  readonly onDormBedClicked = (listener: (dormId: string) => void) => {
    this.dormBedClickListeners.add(listener);
    return () => {
      this.dormBedClickListeners.delete(listener);
    };
  };
  private nearDormBed = false;
  private nearDormBedListeners = new Set<() => void>();
  readonly isNearDormBed = () => this.nearDormBed;
  readonly subscribeNearDormBed = (listener: () => void) => {
    this.nearDormBedListeners.add(listener);
    return () => {
      this.nearDormBedListeners.delete(listener);
    };
  };
  private canteenActive = false;
  private canteenEnterListeners = new Set<(canteenId: string) => void>();
  private canteenExitListeners = new Set<(canteenId: string) => void>();
  readonly onCanteenEnterRequested = (listener: (canteenId: string) => void) => {
    this.canteenEnterListeners.add(listener);
    return () => {
      this.canteenEnterListeners.delete(listener);
    };
  };
  readonly onCanteenExitRequested = (listener: (canteenId: string) => void) => {
    this.canteenExitListeners.add(listener);
    return () => {
      this.canteenExitListeners.delete(listener);
    };
  };
  readonly isCanteenActive = () => this.canteenActive;
  setMapOpen(open: boolean) {
    if (this.disposed) return;
    this.mapOpen = open;
    this.previousTime = undefined;
    this.syncWorldEnabled();
  }
  private focusPauseListeners = new Set<() => void>();
  readonly isFocusPaused = () => this.focusPaused;
  readonly subscribeFocusPause = (listener: () => void) => {
    this.focusPauseListeners.add(listener);
    return () => {
      this.focusPauseListeners.delete(listener);
    };
  };
  private syncWorldEnabled() {
    const worldEnabled =
      this.getMode() === 'EXPLORING' &&
      !this.focusPaused &&
      !this.mapOpen &&
      !this.dormRoomActive &&
      !this.canteenActive &&
      this.photoPetId === null;
    const dormWalkEnabled =
      this.dormRoomActive &&
      (this.dormPhase === 'enter-roam' || this.dormPhase === 'morning-roam') &&
      !this.focusPaused &&
      !this.mapOpen;
    const canteenWalkEnabled =
      this.canteenActive && this.getMode() === 'EXPLORING' && !this.focusPaused && !this.mapOpen;
    this.input.setEnabled(worldEnabled || dormWalkEnabled || canteenWalkEnabled);
    this.world?.setEnabled(worldEnabled || canteenWalkEnabled);
  }
  private pauseForFocusLoss = () => {
    if (this.disposed || this.focusPaused) return;
    this.focusPaused = true;
    this.previousTime = undefined;
    this.syncWorldEnabled();
    for (const listener of [...this.focusPauseListeners]) listener();
  };
  resumeAfterFocusLoss() {
    if (
      this.disposed ||
      !this.focusPaused ||
      document.visibilityState !== 'visible' ||
      !document.hasFocus()
    )
      return false;
    this.focusPaused = false;
    this.previousTime = undefined;
    this.syncWorldEnabled();
    for (const listener of [...this.focusPauseListeners]) listener();
    return true;
  }
  private visibilityChange = () => {
    this.previousTime = undefined;
    if (document.visibilityState === 'hidden') this.pauseForFocusLoss();
  };

  constructor(clock?: GameplayClockPort) {
    this.clock = clock;
    this.modes.subscribe(() => {
      this.previousTime = undefined;
      this.syncWorldEnabled();
    });
    document.addEventListener('visibilitychange', this.visibilityChange);
    window.addEventListener('blur', this.pauseForFocusLoss);
    this.syncWorldEnabled();
  }

  private tick = (now: number) => {
    if (this.disposed) return;
    this.updateLocation();
    if (
      this.getMode() === 'EXPLORING' &&
      !this.focusPaused &&
      !this.mapOpen &&
      !this.dormRoomActive &&
      this.photoPetId === null &&
      document.visibilityState === 'visible'
    ) {
      if (this.previousTime !== undefined && now >= this.previousTime) {
        this.clock?.advanceTime(now - this.previousTime);
      }
      this.previousTime = now;
    } else {
      this.previousTime = undefined;
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  setGameplayClock(clock: GameplayClockPort | undefined) {
    if (this.disposed) return;
    this.clock = clock;
    this.previousTime = undefined;
  }
  async initialize(container: HTMLElement) {
    try {
      const world = await createWorld(container, () => this.input.direction(), {
        onDormExitDoor: (dormId) => {
          for (const listener of [...this.dormExitListeners]) listener(dormId);
        },
        onDormBedClick: (dormId) => {
          for (const listener of [...this.dormBedClickListeners]) listener(dormId);
        },
        onDormNearBedChange: (near) => {
          if (this.nearDormBed === near) return;
          this.nearDormBed = near;
          for (const listener of [...this.nearDormBedListeners]) listener();
        },
        onCanteenEnterDoor: (canteenId) => {
          for (const listener of [...this.canteenEnterListeners]) listener(canteenId);
        },
        onCanteenExitDoor: (canteenId) => {
          for (const listener of [...this.canteenExitListeners]) listener(canteenId);
        },
      });
      if (this.disposed) {
        world.dispose();
        return;
      }
      this.world = world;
      if (this.pendingFollowSync) {
        const pending = this.pendingFollowSync;
        this.pendingFollowSync = null;
        world.setFollowingPet?.(pending.petId, pending.options);
      }
      if (this.pendingBaseModelId) {
        const modelId = this.pendingBaseModelId;
        this.pendingBaseModelId = null;
        world.setPlayerBaseModel?.(modelId);
      }
      if (this.pendingOutfit) {
        const outfit = this.pendingOutfit;
        this.pendingOutfit = null;
        world.setPlayerOutfit?.(outfit.jacketHex, outfit.trimHex);
      }
      if (this.pendingTimeOfDay !== null) {
        const minute = this.pendingTimeOfDay;
        this.pendingTimeOfDay = null;
        world.setTimeOfDay?.(minute);
      }
      this.updateLocation();
      this.syncWorldEnabled();
      this.frame = requestAnimationFrame(this.tick);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  visit(id: string) {
    if (this.photoPetId !== null) this.exitPhotoMode();
    this.syncWorldEnabled();
    this.world?.visit(id);
    this.updateLocation();
  }
  setFirstPerson(value: boolean) {
    this.world?.setFirstPerson(value);
  }
  showOverview() {
    if (this.photoPetId !== null) this.exitPhotoMode();
    this.syncWorldEnabled();
    this.world?.showOverview();
  }
  getWorldSnapshot(): WorldSnapshot | null {
    return this.world?.getSnapshot() ?? null;
  }
  restoreWorldSnapshot(snapshot: WorldSnapshot): boolean {
    if (this.disposed || !this.world || this.getMode() !== 'LOADING') return false;
    if (this.photoPetId !== null) this.exitPhotoMode();
    const restored = this.world.restoreSnapshot(snapshot);
    if (restored) this.updateLocation();
    return restored;
  }
  syncFollowingPet(petId: PetId | null, options?: { reposition?: boolean; resetHome?: boolean }) {
    if (this.disposed) return;
    if (!this.world) {
      this.pendingFollowSync = { petId, options };
      return;
    }
    this.world.setFollowingPet?.(petId, options);
    this.updateLocation();
  }
  playPetReaction(petId: PetId, pose: 'eat' | 'stroke' | 'head-bump' | 'high-five') {
    if (this.disposed) return;
    this.world?.playPetReaction?.(petId, pose);
  }
  getPetStates(): Record<PetId, PetRuntimeState> | null {
    return this.world?.getPetStates?.() ?? null;
  }
  getAllPetStates(): Record<PetSlotId, PetRuntimeState> | null {
    return this.world?.getAllPetStates?.() ?? null;
  }
  getPetVariants(): Record<PetId, PetVariantId> {
    return this.world?.getPetVariants?.() ?? { cat: 'cat-ginger', dog: 'dog-shiba' };
  }
  getAllPetVariants(): Partial<Record<PetSlotId, PetVariantId>> {
    return this.world?.getAllPetVariants?.() ?? this.getPetVariants();
  }
  enterDormRoom(dormId: string, phase: DormScenePhase = 'night-bed'): boolean {
    if (this.disposed || !this.world?.enterDormRoom) return false;
    if (this.photoPetId !== null) this.exitPhotoMode();
    const entered = this.world.enterDormRoom(dormId, phase);
    if (!entered) return false;
    this.dormRoomActive = true;
    this.dormPhase = phase;
    this.previousTime = undefined;
    this.syncWorldEnabled();
    return true;
  }
  setDormPhase(phase: DormScenePhase) {
    if (this.disposed || !this.dormRoomActive) return;
    this.dormPhase = phase;
    this.world?.setDormPhase?.(phase);
    this.syncWorldEnabled();
  }
  exitDormRoom(dormId?: string) {
    if (!this.dormRoomActive) return;
    this.dormRoomActive = false;
    this.dormPhase = 'night-bed';
    this.world?.exitDormRoom?.(dormId);
    this.previousTime = undefined;
    this.updateLocation();
    this.syncWorldEnabled();
  }
  enterCanteen(canteenId = 'student'): boolean {
    if (this.disposed || !this.world?.enterCanteen) return false;
    if (this.photoPetId !== null) this.exitPhotoMode();
    const entered = this.world.enterCanteen(canteenId);
    if (!entered) return false;
    this.canteenActive = true;
    this.previousTime = undefined;
    this.syncWorldEnabled();
    return true;
  }
  exitCanteen(canteenId?: string) {
    if (!this.canteenActive) return;
    this.canteenActive = false;
    this.world?.exitCanteen?.(canteenId);
    this.previousTime = undefined;
    this.updateLocation();
    this.syncWorldEnabled();
  }
  getCameraYaw(): number {
    return this.world?.getCameraYaw?.() ?? 0;
  }
  enterPhotoMode(petId: PetId): boolean {
    if (this.disposed || this.focusPaused || this.mapOpen || this.getMode() !== 'EXPLORING')
      return false;
    this.updateLocation();
    if (this.nearbyPet?.id !== petId) return false;
    const entered = this.world?.enterPhotoMode ? this.world.enterPhotoMode(petId) : true;
    if (!entered) return false;
    this.photoPetId = petId;
    this.previousTime = undefined;
    this.syncWorldEnabled();
    for (const listener of [...this.photoListeners]) listener();
    return true;
  }
  exitPhotoMode() {
    if (this.photoPetId === null) return;
    this.photoPetId = null;
    this.world?.exitPhotoMode?.();
    this.previousTime = undefined;
    this.syncWorldEnabled();
    for (const listener of [...this.photoListeners]) listener();
  }
  private pendingBaseModelId: string | null = null;
  setPlayerBaseModel(modelId: string) {
    if (this.disposed) return;
    if (this.world?.setPlayerBaseModel) {
      this.world.setPlayerBaseModel(modelId);
    } else {
      this.pendingBaseModelId = modelId;
    }
  }
  private pendingOutfit: { jacketHex: string; trimHex?: string } | null = null;
  setPlayerOutfit(jacketHex: string, trimHex?: string) {
    if (this.disposed) return;
    if (this.world?.setPlayerOutfit) {
      this.world.setPlayerOutfit(jacketHex, trimHex);
    } else {
      this.pendingOutfit = { jacketHex, ...(trimHex ? { trimHex } : {}) };
    }
  }
  private pendingTimeOfDay: number | null = null;
  setTimeOfDay(minuteOfDay: number) {
    if (this.disposed) return;
    if (this.world?.setTimeOfDay) {
      this.world.setTimeOfDay(minuteOfDay);
    } else {
      this.pendingTimeOfDay = minuteOfDay;
    }
  }
  private eventMarkers: readonly {
    id: string;
    locationId: string;
    day: number;
    startsAt: number;
    expiresAt: number;
    active: boolean;
    remainingMinutes: number;
  }[] = [];
  private eventMarkerListeners = new Set<() => void>();
  readonly getEventMarkers = () => this.eventMarkers;
  readonly subscribeEventMarkers = (listener: () => void) => {
    this.eventMarkerListeners.add(listener);
    return () => {
      this.eventMarkerListeners.delete(listener);
    };
  };
  setEventMarkers(
    markers: readonly {
      id: string;
      locationId: string;
      day: number;
      startsAt: number;
      expiresAt: number;
      active: boolean;
      remainingMinutes: number;
    }[],
  ) {
    if (this.disposed) return;
    if (
      this.eventMarkers.length === markers.length &&
      this.eventMarkers.every(
        (prev, index) =>
          prev.id === markers[index]!.id &&
          prev.locationId === markers[index]!.locationId &&
          prev.remainingMinutes === markers[index]!.remainingMinutes &&
          prev.active === markers[index]!.active,
      )
    ) {
      return;
    }
    this.eventMarkers = markers;
    for (const listener of [...this.eventMarkerListeners]) listener();
  }
  setMode(mode: GameMode): boolean {
    if (this.disposed) return false;
    const previousMode = this.getMode();
    if (previousMode === mode) return true;
    if (!this.modes.transition(mode)) return false;
    if (mode !== 'EXPLORING' && this.photoPetId !== null) this.exitPhotoMode();
    this.events.emit('game.modeChanged', { previousMode, mode });
    return true;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.visibilityChange);
    window.removeEventListener('blur', this.pauseForFocusLoss);
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.previousTime = undefined;
    this.clock = undefined;
    this.photoPetId = null;
    this.dormRoomActive = false;
    this.pendingFollowSync = null;
    this.events.dispose();
    this.locationListeners.clear();
    this.nearbyPetListeners.clear();
    this.photoListeners.clear();
    this.dormExitListeners.clear();
    this.focusPauseListeners.clear();
    this.eventMarkerListeners.clear();
    this.modes.dispose();
    this.input.dispose();
    this.world?.dispose();
    this.world = undefined;
  }
}
