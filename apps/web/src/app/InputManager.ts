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
    const key = event.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      event.preventDefault();
      this.keys.add(key);
    }
  };
  private keyup = (event: KeyboardEvent) => {
    this.keys.delete(event.key.toLowerCase());
  };
  private clear = () => {
    this.keys.clear();
  };
  constructor() {
    window.addEventListener('keydown', this.keydown);
    window.addEventListener('keyup', this.keyup);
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
    window.removeEventListener('keydown', this.keydown);
    window.removeEventListener('keyup', this.keyup);
    window.removeEventListener('blur', this.clear);
    this.clear();
  }
}
