import { GameState } from '../core/GameState';

export type TurnEndResult = '진행' | '승리' | '패배';

/**
 * End-of-turn victory / defeat evaluation.
 * Used when turn_rules.victory.mode === "unify".
 *
 * - 승리: one faction owns every claimed city (and at least one city) — 통일
 * - 패배: optional playerFactionId has zero owned cities (군주 세력 멸망)
 * - otherwise 진행
 */
export function evaluateUnifyEnd(
  state: GameState,
  playerFactionId: string | null = null,
): TurnEndResult {
  if (playerFactionId) {
    const player = state.getFaction(playerFactionId);
    const owned = player
      ? [...state.cities.values()].filter((c) => c.factionId === playerFactionId).length
      : 0;
    if (!player || owned === 0) {
      return '패배';
    }
  }

  if (isUnified(state)) {
    return '승리';
  }
  return '진행';
}

/** True when one faction owns every currently claimed city (and at least one). */
export function isUnified(state: GameState): boolean {
  const claimed = [...state.cities.values()].filter((c) => c.factionId !== null);
  if (claimed.length === 0) {
    return false;
  }
  const owner = claimed[0].factionId;
  return claimed.every((c) => c.factionId === owner);
}
