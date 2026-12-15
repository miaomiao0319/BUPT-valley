/** Synchronous notifications about committed facts. A bad subscriber cannot stop others. */
export class EventBus<Events extends object> {
  private listeners = new Map<keyof Events, Set<(payload: never) => void>>();
  private disposed = false;

  constructor(
    private readonly onError: (error: unknown) => void = (error) => console.error(error),
  ) {}

  on<K extends keyof Events>(type: K, listener: (payload: Events[K]) => void): () => void {
    if (this.disposed) return () => {};
    let group = this.listeners.get(type);
    if (!group) {
      group = new Set();
      this.listeners.set(type, group);
    }
    const handler = listener as (payload: never) => void;
    group.add(handler);
    return () => {
      group.delete(handler);
      if (group.size === 0 && this.listeners.get(type) === group) this.listeners.delete(type);
    };
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    if (this.disposed) return;
    for (const listener of [...(this.listeners.get(type) ?? [])]) {
      try {
        listener(payload as never);
      } catch (error) {
        try {
          this.onError(error);
        } catch {
          // Reporting a subscriber error must not interrupt other subscribers.
        }
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    this.listeners.clear();
  }
}
