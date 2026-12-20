import { InputManager } from './InputManager';
import { createWorld } from '../world/WorldRuntime';
import { EventBus } from './EventBus';
import { GameModeManager, type GameMode } from './GameModeManager';
import type { WorldSnapshot } from '../world/WorldSnapshot';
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
  }>();
  private location: InteractionLocation | null = null;
  private locationListeners = new Set<() => void>();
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
  private updateLocation() {
    const snapshot = this.world?.getSnapshot();
    const next = snapshot ? findInteractionLocation(snapshot.position) : null;
    if (next?.id === this.location?.id) return;
    const previous = this.location;
    this.location = next;
    this.events.emit('interaction.locationChanged', { previous, current: next });
    for (const listener of this.locationListeners) listener();
  }
  requestInteraction() {
    if (this.disposed || this.focusPaused || this.mapOpen || this.getMode() !== 'EXPLORING')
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
    const enabled = this.getMode() === 'EXPLORING' && !this.focusPaused && !this.mapOpen;
    this.input.setEnabled(enabled);
    this.world?.setEnabled(enabled);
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
      const world = await createWorld(container, () => this.input.direction());
      if (this.disposed) {
        world.dispose();
        return;
      }
      this.world = world;
      this.updateLocation();
      this.syncWorldEnabled();
      this.frame = requestAnimationFrame(this.tick);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  visit(id: string) {
    this.syncWorldEnabled();
    this.world?.visit(id);
  }
  setFirstPerson(value: boolean) {
    this.world?.setFirstPerson(value);
  }
  showOverview() {
    this.syncWorldEnabled();
    this.world?.showOverview();
  }
  getWorldSnapshot(): WorldSnapshot | null {
    return this.world?.getSnapshot() ?? null;
  }
  restoreWorldSnapshot(snapshot: WorldSnapshot): boolean {
    if (this.disposed || !this.world || this.getMode() !== 'LOADING') return false;
    return this.world.restoreSnapshot(snapshot);
  }
  setMode(mode: GameMode): boolean {
    if (this.disposed) return false;
    const previousMode = this.getMode();
    if (previousMode === mode) return true;
    if (!this.modes.transition(mode)) return false;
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
    this.events.dispose();
    this.locationListeners.clear();
    this.focusPauseListeners.clear();
    this.modes.dispose();
    this.input.dispose();
    this.world?.dispose();
    this.world = undefined;
  }
}
