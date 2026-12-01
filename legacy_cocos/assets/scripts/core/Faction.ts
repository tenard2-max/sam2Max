export interface Faction {
  id: string;
  name: string;
  leaderCode: number;
  cities: string[];
  gold: number;
  food: number;
  troopsTotal: number;
  /** Prestige 0–100 (recruit optional mod; default 50). */
  prestige: number;
  /** Advisor (모사) general code — faction-wide. */
  advisorCode: number | null;
}
