/**
 * Deterministic RNG for reproducible game state (same seed → same sequence).
 */
export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    // LCG (Numerical Recipes)
    this.state = (1664525 * this.state + 1013904223) >>> 0;
    return this.state / 0x100000000;
  }

  /** Inclusive integer range. */
  nextInt(min: number, max: number): number {
    if (max < min) {
      return min;
    }
    return min + Math.floor(this.next() * (max - min + 1));
  }
}
