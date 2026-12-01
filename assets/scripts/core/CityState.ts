export type CityDisaster = null | '홍수' | '메뚜기' | '역병';

export interface CityState {
  code: string;
  factionId: string | null;
  population: number;
  morale: number;
  defense: number;
  commerce: number;
  garrison: number[];
  troops: number;
  food: number;
  /** City treasury (taxes land here). Migrated from faction gold on old saves. */
  gold: number;
  /** Flood control 0–999. */
  flood: number;
  /** Training 0–100. */
  training: number;
  disaster: CityDisaster;
  /** Governor general code (must garrison this city). */
  governorCode: number | null;
  /** Domestic action budget frozen at turn start. */
  actionsMax: number;
  actionsLeft: number;
}
