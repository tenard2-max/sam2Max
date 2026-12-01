import { GameState } from '../../core/GameState';
import { SeededRng } from '../../core/SeededRng';
import { getBalanceCached, loadBalance } from '../../data/BalanceConfig';
import { AIController } from '../../engine/AIController';
import { Command, CommandResult, CommandType } from '../../engine/Command';
import { previewCommand, AdvisorPreviewResult } from '../../engine/AdvisorPreview';
import { Domestic } from '../../engine/Domestic';
import { OfficerPick } from '../../engine/OfficerPick';
import { GarrisonPlacement } from '../../engine/GarrisonPlacement';
import {
  assignPlayerHomeCity,
  assignPlayerSingleHomeCity,
  listPlayerHomeCandidates,
} from '../../engine/PlayerHomeCity';
import { Recruit } from '../../engine/Recruit';
import { Search } from '../../engine/Search';
import { TurnEngine, TurnLog } from '../../engine/TurnEngine';
import { General } from '../../data/types';
import { SaveManager } from '../../save/SaveManager';

export type StartSetupPhase = 'city' | 'officers' | 'done';
import { CityPanelLogic, CityPanelView } from './CityPanelLogic';
import { CommandPanelLogic, DraftCommand } from './CommandPanelLogic';
import { GeneralFilter, GeneralListLogic, GeneralListRow } from './GeneralListLogic';
import { loadMapUiConfig, MapUiConfig } from './MapConfig';
import { MapCityMarker, MapLogic } from './MapLogic';

/**
 * UI-facing session controller. Delegates all rule execution to TurnEngine.
 */
export class GameSession {
  private selectedCity: string | null = null;
  private playerFactionId = 'f01';
  private mapLogic: MapLogic | null = null;
  private cityPanel = new CityPanelLogic();
  private generalList: GeneralListLogic | null = null;
  private commandPanel: CommandPanelLogic | null = null;
  private config: MapUiConfig | null = null;
  private filter: GeneralFilter = { world: null, origin: null, job: null };
  private lastLog: TurnLog | null = null;
  private ai = new AIController();
  private aiEnabled = true;
  /** 등용+내응 shared once-per-faction-per-turn (UI immediate path). */
  private recruitFactionsThisTurn = new Set<string>();
  /** New-game setup: city pick → officer pick (max 20) before play. */
  private setupPhase: StartSetupPhase = 'done';
  private setupCityCandidates: string[] = [];
  private setupHomeCode: string | null = null;
  private officerPickSelected = new Set<number>();

  constructor(
    private state: GameState,
    private turnEngine: TurnEngine,
    private unknownLabel: string,
  ) {}

  async init(): Promise<void> {
    this.config = await loadMapUiConfig();
    this.mapLogic = new MapLogic(this.config);
    this.generalList = new GeneralListLogic(this.unknownLabel, this.config.statGaugeMax);
    this.commandPanel = new CommandPanelLogic(this.config.commandTypes);
    await this.turnEngine.ensureRules();
    await this.ai.ensureConfig();
  }

  setAiEnabled(enabled: boolean): void {
    this.aiEnabled = enabled;
  }

  getAI(): AIController {
    return this.ai;
  }

  setSaveManager(manager: SaveManager | null): void {
    this.turnEngine.setSaveManager(manager);
  }

  setPlayerFaction(factionId: string): void {
    this.playerFactionId =
      typeof factionId === 'string' && factionId.length > 0 ? factionId : 'f01';
    this.turnEngine.setPlayerFactionId(this.playerFactionId);
  }

  getPlayerFaction(): string {
    // Guard against bad bundle/runtime assignments (must stay a string id).
    return typeof this.playerFactionId === 'string' && this.playerFactionId
      ? this.playerFactionId
      : 'f01';
  }

  getMapUiConfig(): MapUiConfig | null {
    return this.config;
  }

  getState(): GameState {
    return this.state;
  }

  getTurn(): number {
    return this.state.turn;
  }

  selectCity(cityCode: string | null): void {
    this.selectedCity = cityCode;
  }

  getSelectedCity(): string | null {
    return this.selectedCity;
  }

  cityMarkers(): MapCityMarker[] {
    return this.mapLogic!.markers(this.state);
  }

  cityPanelView(): CityPanelView {
    return this.cityPanel.build(this.state, this.selectedCity);
  }

  setFilter(partial: Partial<GeneralFilter>): void {
    this.filter = { ...this.filter, ...partial };
  }

  getFilter(): GeneralFilter {
    return { ...this.filter };
  }

  filteredGenerals(): GeneralListRow[] {
    return this.generalList!.list(this.state, this.filter);
  }

  filterOptions(): { origins: string[]; jobs: string[] } {
    return {
      origins: this.generalList!.availableOrigins(this.state),
      jobs: this.generalList!.availableJobs(this.state),
    };
  }

  addCommand(draft: Omit<DraftCommand, 'factionId'> & { factionId?: string }): boolean {
    const factionId = draft.factionId ?? this.getPlayerFaction();
    // Domestic / city orders only on cities owned by the acting faction.
    if (draft.cityCode) {
      if (!this.isCityOwnedBy(draft.cityCode, factionId)) {
        return false;
      }
    }
    return this.commandPanel!.add({
      ...draft,
      factionId,
    });
  }

  clearCommands(): void {
    this.commandPanel!.clear();
  }

  plannedCommands(): Command[] {
    return this.commandPanel!.toCommands();
  }

  /** Planned domestic drafts for one city (duplicates kept). */
  plannedDomesticForCity(cityCode: string): Command[] {
    const types = new Set(this.domesticCommandTypes());
    return this.plannedCommands().filter(
      (c) => c.cityCode === cityCode && types.has(c.type),
    );
  }

  commandTypes(): string[] {
    return this.config?.commandTypes ?? [];
  }

  /** Domestic menu types from ui_map / turn_rules (no 5-cap). */
  domesticCommandTypes(): string[] {
    return this.config?.domesticCommands?.slice() ?? [];
  }

  domesticColor(type: string): string | undefined {
    return this.config?.domesticColors?.[type];
  }

  isCityOwnedByPlayer(cityCode: string | null | undefined): boolean {
    if (!cityCode) {
      return false;
    }
    return this.isCityOwnedBy(cityCode, this.getPlayerFaction());
  }

  isSelectedCityOwnedByPlayer(): boolean {
    return this.isCityOwnedByPlayer(this.selectedCity);
  }

  /** First player-owned city code (runtime verify / smoke helpers). */
  firstOwnedCityCode(): string | null {
    const id = this.getPlayerFaction();
    for (const city of Array.from(this.state.cities.values())) {
      if (city.factionId === id) {
        return city.code;
      }
    }
    return null;
  }

  /** Player-owned city codes (after single-home start: usually length 1). */
  playerOwnedCityCodes(): string[] {
    const id = this.getPlayerFaction();
    return Array.from(this.state.cities.values())
      .filter((c) => c.factionId === id)
      .map((c) => c.code)
      .sort((a, b) => a.localeCompare(b));
  }

  /**
   * Fresh-game rule: human keeps exactly one random home city
   * (delegates to PlayerHomeCity; GameBootstrap also calls this on new games).
   */
  assignRandomStartingCity(rngSeed?: number): string | null {
    const code = assignPlayerSingleHomeCity(
      this.state,
      this.getPlayerFaction(),
      rngSeed ?? this.state.rngSeed,
    );
    if (code) {
      this.selectedCity = code;
    }
    return code;
  }

  cityOfficers(cityCode: string | null | undefined): Array<{ code: number; name: string }> {
    if (!cityCode) {
      return [];
    }
    return this.cityPanel.build(this.state, cityCode).garrison;
  }

  /** 무장 정적 데이터(능력치·직업·출신 등). 없는 코드면 null. */
  generalData(code: number): General | null {
    return this.state.generalCatalog.get(code) ?? null;
  }

  cityActionBudget(cityCode: string | null | undefined): { left: number; max: number } {
    const city = cityCode ? this.state.getCity(cityCode) : null;
    return { left: city?.actionsLeft ?? 0, max: city?.actionsMax ?? 0 };
  }

  /**
   * Immediate domestic/recruit/search (지시서 §10.3). Uses SeededRng for success rolls.
   * 등용 requires `target` (재야 무장 코드).
   */
  async applyDomesticNow(draft: {
    type: CommandType;
    generalCode?: number;
    cityCode?: string;
    target?: string;
    targetCityCode?: string;
    amountGold?: number;
    amountFood?: number;
    amountTroops?: number;
  }): Promise<CommandResult> {
    const factionId = this.getPlayerFaction();
    const cityCode = draft.cityCode ?? this.selectedCity ?? undefined;
    if (!cityCode || !this.isCityOwnedBy(cityCode, factionId)) {
      return {
        command: { type: draft.type, factionId, cityCode },
        ok: false,
        message: 'city not owned',
      };
    }
    const balance = getBalanceCached() ?? (await loadBalance());
    const cmd: Command = {
      type: draft.type,
      factionId,
      generalCode: draft.generalCode,
      cityCode,
      target: draft.target,
      targetCityCode: draft.targetCityCode,
      amountGold: draft.amountGold,
      amountFood: draft.amountFood,
      amountTroops: draft.amountTroops,
    };
    const city = this.state.getCity(cityCode)!;
    const rng = new SeededRng(
      (this.state.rngSeed
        + this.state.turn * 997
        + cityCode.length * 13
        + (draft.generalCode ?? 0) * 17
        + (city.actionsLeft + 1) * 31) >>> 0,
    );
    if (draft.type === '등용') {
      return Recruit.apply(this.state, cmd, balance, rng, this.recruitFactionsThisTurn);
    }
    if (draft.type === '탐색') {
      return Search.apply(this.state, cmd, balance, rng);
    }
    if (draft.type === '내응') {
      return Search.applyPoach(
        this.state,
        cmd,
        balance,
        rng,
        this.recruitFactionsThisTurn,
      );
    }
    return Domestic.apply(this.state, cmd, balance, rng);
  }

  private isCityOwnedBy(cityCode: string, factionId: string): boolean {
    const city = this.state.getCity(cityCode);
    const owner = city?.factionId ?? null;
    return !!city && !!owner && owner === factionId;
  }

  /** End turn: AI plans + player commands → TurnEngine. */
  async endTurn(aiPlans?: Record<string, Command[]>): Promise<TurnLog> {
    const playerId = this.getPlayerFaction();
    const computedAi =
      aiPlans ?? (this.aiEnabled ? this.ai.planAll(this.state, playerId) : {});
    const plans: Record<string, Command[]> = {
      ...computedAi,
      [playerId]: this.commandPanel!.toCommands(),
    };
    this.lastLog = await this.turnEngine.runTurn(this.state, plans);
    this.commandPanel!.clear();
    this.recruitFactionsThisTurn.clear();
    return this.lastLog;
  }

  getLastLog(): TurnLog | null {
    return this.lastLog;
  }

  async previewDomestic(draft: {
    type: CommandType;
    generalCode?: number;
    cityCode?: string;
    target?: string;
  }): Promise<AdvisorPreviewResult> {
    const balance = getBalanceCached() ?? (await loadBalance());
    const cityCode = draft.cityCode ?? this.selectedCity ?? '';
    return previewCommand(this.state, balance, {
      type: draft.type,
      factionId: this.getPlayerFaction(),
      cityCode,
      generalCode: draft.generalCode,
      target: draft.target,
    });
  }

  advisorLabel(): string {
    const f = this.state.getFaction(this.getPlayerFaction());
    if (!f?.advisorCode) {
      return '모사: (없음)';
    }
    const name = this.state.generalCatalog.get(f.advisorCode)?.name ?? String(f.advisorCode);
    const intel = this.state.generalCatalog.get(f.advisorCode)?.stats.intel;
    return intel != null ? `모사: ${name} (지력 ${intel})` : `모사: ${name}`;
  }

  governorLabel(cityCode: string | null | undefined): string {
    if (!cityCode) {
      return '성주: (없음)';
    }
    const city = this.state.getCity(cityCode);
    if (!city?.governorCode) {
      return '성주: (없음)';
    }
    const name = this.state.generalCatalog.get(city.governorCode)?.name
      ?? String(city.governorCode);
    return `성주: ${name}`;
  }

  /**
   * New campaign: snapshot home candidates (before vacate), start city-pick phase.
   * Call before Map play; do not random-assign home yet.
   */
  beginStartSetup(): void {
    this.setupCityCandidates = listPlayerHomeCandidates(this.state, this.getPlayerFaction());
    this.setupHomeCode = null;
    this.setupPhase = 'city';
    const faction = this.state.getFaction(this.getPlayerFaction());
    this.officerPickSelected = new Set();
    if (faction) {
      this.officerPickSelected.add(faction.leaderCode);
    }
  }

  /** @deprecated use beginStartSetup */
  beginOfficerPick(): void {
    this.beginStartSetup();
    if (this.setupCityCandidates.length === 1) {
      this.confirmSetupCity(this.setupCityCandidates[0]);
    }
  }

  playerLordCode(): number | null {
    return this.state.getFaction(this.getPlayerFaction())?.leaderCode ?? null;
  }

  isStartSetupPending(): boolean {
    return this.setupPhase === 'city' || this.setupPhase === 'officers';
  }

  /** @deprecated */
  isOfficerPickPending(): boolean {
    return this.isStartSetupPending();
  }

  startSetupPhase(): StartSetupPhase {
    return this.setupPhase;
  }

  setupHomeCandidates(): Array<{
    code: string;
    name: string;
    population: number;
    garrisonCount: number;
  }> {
    return this.setupCityCandidates.map((code) => {
      const runtime = this.state.getCity(code);
      const catalog = this.state.cityCatalog.get(code);
      return {
        code,
        name: catalog?.name ?? code,
        population: runtime?.population ?? catalog?.population ?? 0,
        garrisonCount: runtime?.garrison.length ?? 0,
      };
    });
  }

  setupSelectedHome(): string | null {
    return this.setupHomeCode;
  }

  /** Step 1 → 2: lock home city, vacate other player cities. */
  confirmSetupCity(homeCode: string): boolean {
    if (this.setupPhase !== 'city') {
      return false;
    }
    const applied = assignPlayerHomeCity(this.state, this.getPlayerFaction(), homeCode);
    if (!applied) {
      return false;
    }
    this.setupHomeCode = applied;
    this.selectedCity = applied;
    this.setupPhase = 'officers';
    const faction = this.state.getFaction(this.getPlayerFaction());
    this.officerPickSelected = new Set();
    if (faction) {
      this.officerPickSelected.add(faction.leaderCode);
    }
    return true;
  }

  officerPickCandidates(): General[] {
    const factionId = this.getPlayerFaction();
    const out: General[] = [];
    for (const g of this.state.generals.values()) {
      if (g.factionId === factionId && g.status === '대기') {
        const cat = this.state.generalCatalog.get(g.code);
        if (cat) {
          out.push(cat);
        }
      } else if (
        g.factionId === null
        && (g.status === '재야' || g.status === '대기')
        && !g.hidden
      ) {
        const cat = this.state.generalCatalog.get(g.code);
        if (cat) {
          out.push(cat);
        }
      }
    }
    return out;
  }

  officerPickSelection(): Set<number> {
    return new Set(this.officerPickSelected);
  }

  toggleOfficerPick(code: number): void {
    const faction = this.state.getFaction(this.getPlayerFaction());
    if (faction && code === faction.leaderCode) {
      return;
    }
    if (this.officerPickSelected.has(code)) {
      this.officerPickSelected.delete(code);
      return;
    }
    const balance = getBalanceCached();
    const max = OfficerPick.maxSelect(balance ?? { officerPick: { maxSelect: 20 } } as never);
    if (this.officerPickSelected.size >= max) {
      return;
    }
    this.officerPickSelected.add(code);
  }

  /**
   * Step 2 confirm: place officers (≤12 home, rest reserve) + garrison fill AI cities.
   */
  async commitStartSetup(selected?: number[]): Promise<void> {
    if (this.setupPhase === 'city') {
      // Require city first
      return;
    }
    const balance = getBalanceCached() ?? (await loadBalance());
    const faction = this.state.getFaction(this.getPlayerFaction());
    const home = this.setupHomeCode ?? this.selectedCity ?? this.firstOwnedCityCode();
    if (!faction || !home) {
      this.setupPhase = 'done';
      return;
    }
    const codes = OfficerPick.clampSelection(
      selected ?? [...this.officerPickSelected],
      faction.leaderCode,
      balance,
    );
    const city = this.state.getCity(home);
    if (!city) {
      this.setupPhase = 'done';
      return;
    }

    // Release non-selected player officers at home to 재야
    for (const code of [...city.garrison]) {
      if (codes.includes(code)) {
        continue;
      }
      const g = this.state.getGeneral(code);
      if (g && g.factionId === faction.id && code !== faction.leaderCode) {
        g.factionId = null;
        g.cityCode = null;
        g.status = '재야';
        city.garrison = city.garrison.filter((c) => c !== code);
      }
    }

    const cap = balance.officerPick?.homeGarrisonCap ?? 12;
    let placed = 0;
    for (const code of codes) {
      const g = this.state.getGeneral(code);
      if (!g) {
        continue;
      }
      if (g.factionId && g.factionId !== faction.id) {
        continue;
      }
      if (g.cityCode && g.cityCode !== home) {
        const prev = this.state.getCity(g.cityCode);
        if (prev) {
          prev.garrison = prev.garrison.filter((c) => c !== code);
        }
      }
      g.factionId = faction.id;
      g.loyalty = balance.gameState.initialLoyalty;
      g.hidden = false;
      g.status = '대기';
      if (placed < cap) {
        g.cityCode = home;
        if (!city.garrison.includes(code)) {
          city.garrison.push(code);
        }
        placed += 1;
      } else {
        // Reserve: affiliated, no city
        g.cityCode = null;
        city.garrison = city.garrison.filter((c) => c !== code);
      }
    }

    try {
      const rng = new SeededRng(this.state.rngSeed ^ (balance.placement?.seedXor ?? 0));
      GarrisonPlacement.fillOwnedCities(this.state, balance, rng);
    } catch {
      // placement optional
    }

    this.selectedCity = home;
    this.setupPhase = 'done';
  }

  /** @deprecated */
  async commitOfficerPick(selected?: number[]): Promise<void> {
    await this.commitStartSetup(selected);
  }

  /** Random home + officer phase skip (lord only) + fill. */
  async skipStartSetup(): Promise<void> {
    if (this.setupPhase === 'city') {
      assignPlayerSingleHomeCity(this.state, this.getPlayerFaction(), this.state.rngSeed);
      this.setupHomeCode = this.firstOwnedCityCode();
      this.selectedCity = this.setupHomeCode;
    }
    this.setupPhase = 'officers';
    await this.commitStartSetup([...this.officerPickSelected]);
  }

  skipOfficerPick(): void {
    void this.skipStartSetup();
  }
}
