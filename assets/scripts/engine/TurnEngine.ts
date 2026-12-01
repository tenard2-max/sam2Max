import { GameState } from '../core/GameState';
import { SeededRng } from '../core/SeededRng';
import { BalanceConfig, loadBalance } from '../data/BalanceConfig';
import { loadJson } from '../data/JsonRepository';
import { Command, CommandResult, CommandType, TurnRules } from './Command';
import { Captive } from './Captive';
import { Domestic } from './Domestic';
import { Economy } from './Economy';
import { Loyalty } from './Loyalty';
import { MapEncounter } from './MapEncounter';
import { Recruit } from './Recruit';
import { Search } from './Search';
import { SaveManager } from '../save/SaveManager';
import { evaluateUnifyEnd, TurnEndResult } from './Victory';

export type { TurnEndResult };

export interface TurnLog {
  planned: Command[];
  results: CommandResult[];
  settleNotes: string[];
  endResult: TurnEndResult;
  turnAfter: number;
}

/**
 * Turn loop: plan → execute (domestic→diplomacy→move→battle) → settle → endTurn.
 */
export class TurnEngine {
  private queues = new Map<string, Command[]>();
  private rules: TurnRules | null = null;
  private balance: BalanceConfig | null = null;
  private lastLog: TurnLog | null = null;
  private recruitFactionsThisTurn = new Set<string>();
  private defeatCodesThisTurn = new Set<number>();
  private mapEncounter = new MapEncounter();
  private saveManager: SaveManager | null = null;
  private autosaveEnabled = true;
  /** Used by victory.mode=unify for 패배 (player wiped). Optional. */
  private playerFactionId: string | null = null;

  async ensureRules(): Promise<TurnRules> {
    if (!this.rules) {
      this.rules = await loadJson<TurnRules>('turn_rules.json');
    }
    if (!this.balance) {
      this.balance = await loadBalance();
    }
    await this.mapEncounter.ensureUnitTypes();
    if (this.saveManager) {
      await this.saveManager.ensureConfig();
    }
    return this.rules;
  }

  setSaveManager(manager: SaveManager | null): void {
    this.saveManager = manager;
  }

  setAutosaveEnabled(enabled: boolean): void {
    this.autosaveEnabled = enabled;
  }

  setRules(rules: TurnRules): void {
    this.rules = rules;
  }

  setBalance(balance: BalanceConfig): void {
    this.balance = balance;
  }

  plan(state: GameState, factionId: string, commands: Command[]): void {
    void state;
    const allowed = new Set(this.rules?.commandTypes ?? []);
    const cleaned = commands.filter((cmd) => {
      if (cmd.factionId !== factionId) {
        return false;
      }
      if (allowed.size > 0 && !allowed.has(cmd.type)) {
        return false;
      }
      return true;
    });
    this.queues.set(factionId, cleaned);
  }

  clearPlans(): void {
    this.queues.clear();
  }

  getPlanned(factionId: string): Command[] {
    return (this.queues.get(factionId) ?? []).slice();
  }

  execute(state: GameState): CommandResult[] {
    const rules = this.requireRules();
    const balance = this.requireBalance();
    const rng = new SeededRng(state.rngSeed + state.turn * 997);
    this.recruitFactionsThisTurn.clear();

    const all = this.collectCommandsInFactionOrder(state);
    const results: CommandResult[] = [];

    for (const phase of rules.phases) {
      const phaseCommands = all.filter((cmd) => this.commandBelongsToPhase(cmd.type, phase, rules));
      for (const cmd of phaseCommands) {
        try {
          results.push(this.executeOne(state, cmd, rules, balance, phase, rng));
        } catch (err) {
          results.push({
            command: cmd,
            ok: false,
            message: `command cancelled: ${String(err)}`,
          });
        }
      }
    }

    return results;
  }

  settle(state: GameState): string[] {
    const rules = this.requireRules();
    const balance = this.requireBalance();
    const breakdown = Economy.settle(state, balance, rules);
    const recoveryNotes = MapEncounter.applyCityRecovery(state, balance);
    const loyaltyNotes = Loyalty.applyTurn(state, balance, this.defeatCodesThisTurn);
    this.defeatCodesThisTurn.clear();
    return [
      ...breakdown.notes,
      ...recoveryNotes,
      `loyalty updated for ${loyaltyNotes.length} generals`,
    ];
  }

  /** Battle step will call this when defeats are resolved. */
  markDefeat(generalCode: number): void {
    this.defeatCodesThisTurn.add(generalCode);
  }

  setPlayerFactionId(factionId: string | null): void {
    this.playerFactionId = factionId;
  }

  /**
   * Advance turn counter then evaluate ending.
   * - victory.mode `"none"` → always `'진행'` (default; integration 50-turn runs).
   * - victory.mode `"unify"` → 통일 시 `'승리'`, playerFaction 도시 0이면 `'패배'`.
   */
  endTurn(state: GameState): TurnEndResult {
    state.turn += 1;
    if (this.autosaveEnabled && this.saveManager) {
      this.saveManager.save(state, state.scenarioId);
    }
    const rules = this.requireRules();
    const mode = rules.victory.mode;
    if (mode === 'none') {
      return '진행';
    }
    if (mode === 'unify') {
      return evaluateUnifyEnd(state, this.playerFactionId);
    }
    console.warn(
      `[TurnEngine] victory.mode="${mode}" is unknown; returning 진행`,
    );
    return '진행';
  }

  async runTurn(state: GameState, plans: Record<string, Command[]>): Promise<TurnLog> {
    await this.ensureRules();
    this.clearPlans();
    for (const [factionId, commands] of Object.entries(plans)) {
      this.plan(state, factionId, commands);
    }
    const results = this.execute(state);
    const settleNotes = this.settle(state);
    const endResult = this.endTurn(state);
    this.lastLog = {
      planned: [...this.queues.values()].flat(),
      results,
      settleNotes,
      endResult,
      turnAfter: state.turn,
    };
    this.clearPlans();
    return this.lastLog;
  }

  getLastLog(): TurnLog | null {
    return this.lastLog;
  }

  private requireRules(): TurnRules {
    if (!this.rules) {
      throw new Error('TurnRules not loaded. Call ensureRules() or setRules() first.');
    }
    return this.rules;
  }

  private requireBalance(): BalanceConfig {
    if (!this.balance) {
      throw new Error('Balance not loaded. Call ensureRules() or setBalance() first.');
    }
    return this.balance;
  }

  private collectCommandsInFactionOrder(state: GameState): Command[] {
    const ordered: Command[] = [];
    const factionIds = Array.from(state.factions.keys()).sort();
    for (const id of factionIds) {
      ordered.push(...(this.queues.get(id) ?? []));
    }
    return ordered;
  }

  private commandBelongsToPhase(type: CommandType, phase: string, rules: TurnRules): boolean {
    switch (phase) {
      case 'domestic':
        return rules.domesticCommands.includes(type);
      case 'diplomacy':
        return false;
      case 'move':
        return rules.moveCommands.includes(type);
      case 'battle':
        return false;
      default:
        return false;
    }
  }

  private executeOne(
    state: GameState,
    cmd: Command,
    rules: TurnRules,
    balance: BalanceConfig,
    phase: string,
    rng: SeededRng,
  ): CommandResult {
    if (cmd.generalCode !== undefined) {
      const general = state.getGeneral(cmd.generalCode);
      if (!general) {
        return { command: cmd, ok: false, message: `unknown general ${cmd.generalCode}` };
      }
      if (rules.skipGeneralStatuses.includes(general.status)) {
        return {
          command: cmd,
          ok: false,
          skipped: true,
          message: `skipped: general status ${general.status}`,
        };
      }
    }

    switch (cmd.type) {
      case '농업개발':
      case '상업개발':
      case '방어강화':
      case '징병':
      case '치수':
      case '선정':
      case '포상':
      case '훈련':
      case '시장거래':
      case '무장보내기':
      case '물자보내기':
        // Queued turn path: no success RNG (deterministic). Immediate UI passes rng.
        return Domestic.apply(state, cmd, balance);
      case '등용':
        return Recruit.apply(
          state,
          cmd,
          balance,
          rng,
          this.recruitFactionsThisTurn,
        );
      case '탐색':
        return Search.apply(state, cmd, balance, rng);
      case '내응':
        return Search.applyPoach(state, cmd, balance, rng, this.recruitFactionsThisTurn);
      case '설득':
      case '석방':
      case '처형':
      case '투옥':
        return Captive.apply(state, cmd, balance, rng);
      case '출진':
        return this.mapEncounter.resolve(state, cmd, balance, (code) =>
          this.markDefeat(code),
        );
      default:
        return { command: cmd, ok: false, message: `unsupported command ${cmd.type}` };
    }
  }
}
