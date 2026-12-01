import { GameState } from '../core/GameState';
import { SeededRng } from '../core/SeededRng';
import { BalanceConfig } from '../data/BalanceConfig';

/**
 * Fill owned cities to garrisonMin–garrisonMax from free pool (재야).
 * scope=owned_start_cities; deterministic via SeededRng.
 */
export class GarrisonPlacement {
  static fillOwnedCities(state: GameState, balance: BalanceConfig, rng: SeededRng): number {
    const min = balance.placement?.min ?? 3;
    const max = balance.placement?.max ?? 12;
    const xor = balance.placement?.seedXor ?? 0xC1A7B340;
    let moved = 0;

    const free = [...state.generals.values()].filter(
      (g) => g.factionId === null && (g.status === '재야' || g.status === '대기') && !g.hidden,
    );

    const owned = [...state.cities.values()].filter((c) => c.factionId != null);
    // Stable order by city code
    owned.sort((a, b) => a.code.localeCompare(b.code));

    for (const city of owned) {
      const cityRng = new SeededRng((hashCode(city.code) ^ xor ^ state.rngSeed) >>> 0);
      const target = cityRng.nextInt(min, max);
      while (city.garrison.length < target && free.length > 0) {
        const idx = rng.nextInt(0, free.length - 1);
        const pick = free.splice(idx, 1)[0];
        pick.factionId = city.factionId;
        pick.cityCode = city.code;
        pick.status = '대기';
        pick.loyalty = balance.gameState.initialLoyalty;
        city.garrison.push(pick.code);
        moved += 1;
      }
    }
    return moved;
  }
}

function hashCode(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
