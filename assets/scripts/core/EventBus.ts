type Handler = (payload?: unknown) => void;

/**
 * Lightweight game-wide event bus.
 * Missing listeners are ignored silently (implementation guide 1절).
 */
export class EventBus {
  private static handlers = new Map<string, Set<Handler>>();

  static on(event: string, handler: Handler): void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler);
  }

  static off(event: string, handler: Handler): void {
    const set = this.handlers.get(event);
    if (!set) {
      return;
    }
    set.delete(handler);
    if (set.size === 0) {
      this.handlers.delete(event);
    }
  }

  static emit(event: string, payload?: unknown): void {
    const set = this.handlers.get(event);
    if (!set) {
      return;
    }
    for (const handler of Array.from(set)) {
      handler(payload);
    }
  }

  /** Test helper: clear all subscriptions. */
  static clear(): void {
    this.handlers.clear();
  }
}

/** Well-known event names. */
export const GameEvents = {
  WorldSelected: 'worldSelected',
  /** Load autosave and open Map (no new scenario). */
  ContinueAutosave: 'continueAutosave',
  /** Map open failed — WorldSelect should unlock and show message. */
  MapOpenFailed: 'mapOpenFailed',
} as const;
