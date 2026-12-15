import { InputManager } from './InputManager';
import { createWorld } from '../world/WorldRuntime';
import { EventBus } from './EventBus';
import { GameModeManager, type GameMode } from './GameModeManager';
import type { WorldSnapshot } from '../world/WorldSnapshot';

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
  }>();
  readonly getMode = this.modes.getState;
  readonly subscribeMode = this.modes.subscribe;
  readonly onModeChanged = (
    listener: (event: { previousMode: GameMode; mode: GameMode }) => void,
  ) => this.events.on('game.modeChanged', listener);
  private frame: number | undefined;
  private previousTime: number | undefined;
  private clock: GameplayClockPort | undefined;
  private visibilityChange = () => {
    this.previousTime = undefined;
  };

  constructor(clock?: GameplayClockPort) {
    this.clock = clock;
    this.modes.subscribe(() => {
      this.previousTime = undefined;
      this.input.setEnabled(this.getMode() === 'EXPLORING');
      this.world?.setEnabled(this.getMode() === 'EXPLORING');
    });
    document.addEventListener('visibilitychange', this.visibilityChange);
  }

  private tick = (now: number) => {
    if (this.disposed) return;
    if (this.getMode() === 'EXPLORING' && document.visibilityState === 'visible') {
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
      world.setEnabled(this.getMode() === 'EXPLORING');
      this.frame = requestAnimationFrame(this.tick);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  visit(id: string) {
    this.input.setEnabled(this.getMode() === 'EXPLORING');
    this.world?.visit(id);
  }
  showOverview() {
    this.input.setEnabled(this.getMode() === 'EXPLORING');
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
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.previousTime = undefined;
    this.clock = undefined;
    this.events.dispose();
    this.modes.dispose();
    this.input.dispose();
    this.world?.dispose();
    this.world = undefined;
  }
}
