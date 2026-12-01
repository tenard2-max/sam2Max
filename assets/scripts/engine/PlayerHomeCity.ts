import { GameState } from '../core/GameState';
import { SeededRng } from '../core/SeededRng';

/**
 * Gameplay start rule: human faction keeps exactly one home city.
 * Other cities that were assigned to that faction become vacant (공백지):
 * - city.factionId → null
 * - garrison generals released to free pool (재야)
 * - city.troops / food remain on the vacant city
 * AI factions keep their full scenario assignments.
 */
export function listPlayerHomeCandidates(
  state: GameState,
  playerFactionId: string,
): string[] {
  return Array.from(state.cities.values())
    .filter((c) => c.factionId === playerFactionId)
    .map((c) => c.code)
    .sort((a, b) => a.localeCompare(b));
}

/** Explicit home city (도시 선택). Returns null if code is not owned by player. */
export function assignPlayerHomeCity(
  state: GameState,
  playerFactionId: string,
  homeCode: string,
): string | null {
  const owned = Array.from(state.cities.values()).filter(
    (c) => c.factionId === playerFactionId,
  );
  if (owned.length === 0) {
    return null;
  }
  const home = owned.find((c) => c.code === homeCode);
  if (!home) {
    return null;
  }
  for (const city of owned) {
    if (city.code === home.code) {
      continue;
    }
    vacateFormerPlayerCity(state, city.code, playerFactionId);
  }
  const faction = state.getFaction(playerFactionId);
  if (faction) {
    faction.cities = [home.code];
  }
  // Ensure lord is at home if present in catalog/state
  const lord = faction?.leaderCode;
  if (lord != null) {
    const g = state.getGeneral(lord);
    if (g && (g.factionId === playerFactionId || g.factionId === null)) {
      g.factionId = playerFactionId;
      g.cityCode = home.code;
      g.status = '대기';
      if (!home.garrison.includes(lord)) {
        home.garrison.push(lord);
      }
    }
  }
  return home.code;
}

/** Random home among player-owned scenario cities (fallback / 「기본만」). */
export function assignPlayerSingleHomeCity(
  state: GameState,
  playerFactionId: string,
  rngSeed = state.rngSeed,
): string | null {
  const codes = listPlayerHomeCandidates(state, playerFactionId);
  if (codes.length === 0) {
    return null;
  }
  const rng = new SeededRng((rngSeed >>> 0) ^ 0xA5A5_1234);
  const homeCode = codes[rng.nextInt(0, codes.length - 1)];
  return assignPlayerHomeCity(state, playerFactionId, homeCode);
}

function vacateFormerPlayerCity(
  state: GameState,
  cityCode: string,
  playerFactionId: string,
): void {
  const city = state.getCity(cityCode);
  if (!city || city.factionId !== playerFactionId) {
    return;
  }
  for (const gCode of city.garrison.slice()) {
    const g = state.getGeneral(gCode);
    if (g && g.factionId === playerFactionId) {
      g.factionId = null;
      g.cityCode = null;
      g.status = '재야';
      g.hidden = false;
    }
  }
  city.garrison = [];
  city.factionId = null;
}

/** First scenario faction id (sorted). Uses Array.from — spread iterators break in web-desktop bundle. */
export function defaultPlayerFactionId(state: GameState): string {
  const ids = Array.from(state.factions.keys()).sort();
  return ids[0] ?? 'f01';
}
