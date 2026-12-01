/**
 * City garrison troop recovery + injury HP recovery.
 * 병력 회복량 = 민심/100 × 최대병력 × troopRecoveryBase × recoveryRate
 *
 * injuryHpRecovery is called from Economy.settle when
 * turn_rules.settle.applyInjuryRecovery === true (default on).
 * Full HP (내공) clears status 부상 → 대기.
 */
export class Recovery {
  static troopRecoveryAmount(
    morale: number,
    troopMax: number,
    troopRecoveryBase: number,
    recoveryRate: number,
  ): number {
    return Math.floor((morale / 100) * troopMax * troopRecoveryBase * recoveryRate);
  }

  /** Per-turn HP gain for injured generals: floor(내공 × 0.05 × recoveryRate). */
  static injuryHpRecovery(stamina: number, recoveryRate: number): number {
    return Math.floor(stamina * 0.05 * recoveryRate);
  }
}
