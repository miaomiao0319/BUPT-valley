import type { Snapshot } from './model.js';

export type Listener = (state: Snapshot, previous: Snapshot) => void;
export type StateReader = {
  getState: () => Snapshot;
  getInitialState: () => Snapshot;
  subscribe: (listener: Listener) => () => void;
};

/** Structural subset of Zustand StoreApi<Snapshot>; A supplies createStore when available. */
export type WritableStore = {
  getState: () => Snapshot;
  getInitialState: () => Snapshot;
  subscribe: (listener: Listener) => () => void;
  setState: (next: Snapshot, replace: true) => void;
};
export type StoreFactory = (initial: Snapshot) => WritableStore;

/** Dependency-free implementation for standalone P0/testing; not a Zustand package replacement. */
export const createMemoryStore: StoreFactory = (initial) => {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    getState: () => state,
    getInitialState: () => initial,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setState: (next) => {
      if (state === next) return;
      const previous = state;
      state = next;
      for (const listener of [...listeners]) {
        try {
          listener(state, previous);
        } catch {
          /* committed state is authoritative */
        }
      }
    },
  };
};
