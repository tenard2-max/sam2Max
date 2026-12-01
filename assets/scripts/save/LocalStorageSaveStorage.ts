import { MemorySaveStorage, SaveStorage } from './SaveManager';

export interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Persistent save backend using browser/Cocos localStorage.
 * Falls back to MemorySaveStorage when localStorage is unavailable.
 */
export class LocalStorageSaveStorage implements SaveStorage {
  constructor(
    private prefix: string,
    private store: WebStorageLike,
  ) {}

  write(slot: string, raw: string): void {
    this.store.setItem(this.key(slot), raw);
  }

  read(slot: string): string | null {
    return this.store.getItem(this.key(slot));
  }

  remove(slot: string): void {
    this.store.removeItem(this.key(slot));
  }

  private key(slot: string): string {
    return `${this.prefix}${slot}`;
  }
}

export function resolveWebStorage(): WebStorageLike | null {
  try {
    const g = globalThis as { localStorage?: WebStorageLike };
    if (!g.localStorage) {
      return null;
    }
    const probe = '__sam2ex_probe__';
    g.localStorage.setItem(probe, '1');
    g.localStorage.removeItem(probe);
    return g.localStorage;
  } catch {
    return null;
  }
}

/** Prefer localStorage; otherwise in-memory. */
export function createPersistentSaveStorage(keyPrefix: string): SaveStorage {
  const web = resolveWebStorage();
  if (web) {
    return new LocalStorageSaveStorage(keyPrefix, web);
  }
  return new MemorySaveStorage();
}
