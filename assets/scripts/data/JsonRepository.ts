/**
 * Loads game JSON from assets/resources/data.
 * Node/tests use filesystem; Cocos runtime can inject a reader.
 * Game content must never be hardcoded in callers.
 */

export type JsonReader = (relativePath: string) => Promise<unknown>;

let injectedReader: JsonReader | null = null;

/** Override reader (Cocos resources.load adapter or test doubles). */
export function setJsonReader(reader: JsonReader | null): void {
  injectedReader = reader;
}

export async function loadJson<T>(relativePath: string): Promise<T> {
  if (injectedReader) {
    return (await injectedReader(relativePath)) as T;
  }
  throw new Error(
    `JsonReader not set. Call setJsonReader before loadJson("${relativePath}")`,
  );
}

export async function loadJsonOrNull<T>(relativePath: string): Promise<T | null> {
  try {
    return await loadJson<T>(relativePath);
  } catch {
    return null;
  }
}
