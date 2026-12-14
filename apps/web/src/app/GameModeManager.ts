export type GameMode =
  | 'BOOTING'
  | 'MAIN_MENU'
  | 'LOADING'
  | 'EXPLORING'
  | 'PAUSED'
  | 'DIALOGUE'
  | 'MINIGAME'
  | 'MENU'
  | 'SEMESTER_RESULT';

const transitions: Record<GameMode, readonly GameMode[]> = {
  BOOTING: ['MAIN_MENU'],
  MAIN_MENU: ['LOADING'],
  LOADING: ['MAIN_MENU', 'EXPLORING', 'SEMESTER_RESULT'],
  EXPLORING: ['PAUSED', 'DIALOGUE', 'MINIGAME', 'MENU', 'LOADING', 'SEMESTER_RESULT'],
  PAUSED: ['EXPLORING', 'DIALOGUE', 'MINIGAME', 'MENU', 'MAIN_MENU'],
  DIALOGUE: ['EXPLORING', 'PAUSED'],
  MINIGAME: ['EXPLORING', 'PAUSED'],
  MENU: ['EXPLORING', 'PAUSED', 'LOADING', 'MAIN_MENU'],
  SEMESTER_RESULT: ['MAIN_MENU', 'LOADING'],
};

export class GameModeManager {
  private listeners = new Set<() => void>();
  private disposed = false;
  private pausedFrom: GameMode | undefined;
  constructor(private current: GameMode = 'BOOTING') {}

  getState = (): GameMode => this.current;

  subscribe = (listener: () => void): (() => void) => {
    if (this.disposed) return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  transition(next: GameMode): boolean {
    if (this.disposed) return false;
    if (this.current === next) return true;
    if (!transitions[this.current].includes(next)) return false;
    if (this.current === 'PAUSED' && next !== 'MAIN_MENU' && next !== this.pausedFrom) return false;
    if (next === 'PAUSED') this.pausedFrom = this.current;
    else if (this.current === 'PAUSED') this.pausedFrom = undefined;
    this.current = next;
    for (const listener of [...this.listeners]) {
      try {
        listener();
      } catch (error) {
        console.error(error);
      }
    }
    return true;
  }

  dispose(): void {
    this.disposed = true;
    this.listeners.clear();
  }
}
