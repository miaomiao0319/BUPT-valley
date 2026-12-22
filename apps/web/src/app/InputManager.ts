const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);

const CODE_TO_MOVE_KEY: Record<string, string> = {
  KeyW: 'w',
  KeyA: 'a',
  KeyS: 's',
  KeyD: 'd',
  ArrowUp: 'arrowup',
  ArrowDown: 'arrowdown',
  ArrowLeft: 'arrowleft',
  ArrowRight: 'arrowright',
};

function resolveMoveKey(event: KeyboardEvent): string | null {
  const key = event.key.toLowerCase();
  if (MOVE_KEYS.has(key)) return key;
  return CODE_TO_MOVE_KEY[event.code] ?? null;
}

export class InputManager {
  private keys = new Set<string>();
  private enabled = true;
  private keydown = (event: KeyboardEvent) => {
    if (
      !this.enabled ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement ||
      (event.target instanceof HTMLElement && event.target.isContentEditable)
    )
      return;
    const key = resolveMoveKey(event);
    if (key) {
      event.preventDefault();
      this.keys.add(key);
    }
  };
  private keyup = (event: KeyboardEvent) => {
    const key = resolveMoveKey(event);
    if (key) this.keys.delete(key);
    this.keys.delete(event.key.toLowerCase());
  };
  private clear = () => {
    this.keys.clear();
  };
  constructor() {
    window.addEventListener('keydown', this.keydown, true);
    window.addEventListener('keyup', this.keyup, true);
    window.addEventListener('blur', this.clear);
  }
  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.clear();
  }
  direction() {
    return {
      x:
        Number(this.keys.has('d') || this.keys.has('arrowright')) -
        Number(this.keys.has('a') || this.keys.has('arrowleft')),
      z:
        Number(this.keys.has('s') || this.keys.has('arrowdown')) -
        Number(this.keys.has('w') || this.keys.has('arrowup')),
    };
  }
  dispose() {
    window.removeEventListener('keydown', this.keydown, true);
    window.removeEventListener('keyup', this.keyup, true);
    window.removeEventListener('blur', this.clear);
    this.clear();
  }
}
