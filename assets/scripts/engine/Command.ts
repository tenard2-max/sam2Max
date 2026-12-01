export type CommandType =
  | '농업개발'
  | '상업개발'
  | '방어강화'
  | '징병'
  | '등용'
  | '출진'
  | '치수'
  | '선정'
  | '포상'
  | '탐색'
  | '훈련'
  | '시장거래'
  | '무장보내기'
  | '물자보내기'
  | '첩보'
  | '내응'
  | '설득'
  | '석방'
  | '처형'
  | '투옥';

export interface Command {
  type: CommandType;
  factionId: string;
  generalCode?: number;
  cityCode?: string;
  /** Recruit target code, conscript amount text, reward target, etc. */
  target?: string;
  targetCityCode?: string;
  amountGold?: number;
  amountFood?: number;
  amountTroops?: number;
}

export interface CommandResult {
  command: Command;
  ok: boolean;
  skipped?: boolean;
  message: string;
  /** Present when 출진 resolved through MapEncounter / AutoBattle. */
  battle?: {
    outcome: string;
    turns: number;
    remainingAttackerTroops: number;
    remainingDefenderTroops: number;
    remainingWallHp?: number;
  };
}

export interface TurnRules {
  phases: string[];
  commandTypes: string[];
  domesticCommands: string[];
  moveCommands: string[];
  battleCommands: string[];
  skipGeneralStatuses: string[];
  endResults: Array<'진행' | '승리' | '패배'>;
  victory: {
    mode: string;
    note?: string;
  };
  settle: {
    enabled: boolean;
    applyTax: boolean;
    applyFood: boolean;
    applyInjuryRecovery: boolean;
    applyMorale: boolean;
    note?: string;
  };
}
