import { loadJson } from './JsonRepository';

export interface UiStrings {
  appTitle: string;
  worldSelect: {
    title: string;
    selectedPrefix: string;
    help?: string;
    confirm?: string;
    confirmNeedSelect?: string;
    continue?: string;
    continueMissing?: string;
    newGame?: string;
    load?: string;
  };
  map: {
    title: string;
    turnPrefix: string;
    endTurn: string;
    neutralOwner: string;
    enterCity: string;
    backToMap: string;
    selectHint: string;
    selectedPrefix: string;
    enterAllowed: string;
    enterDenied: string;
    enterDeniedHint: string;
    adviceDefault?: string;
    adviceExpandTitle?: string;
    adviceExpandBody?: string;
    hudMenu?: {
      appoint: string;
      talent: string;
      scheme: string;
      diplomacy: string;
      sanction: string;
    };
    hudHints?: {
      appoint: string;
      march: string;
      diplomacy: string;
      recruit: string;
      info: string;
      log: string;
    };
    foreignActions: {
      march: string;
      diplomacy: string;
      recruit: string;
      info: string;
    };
    foreignStub: {
      marchQueued: string;
      marchNeedOfficer: string;
      marchFailed: string;
      diplomacy: string;
      recruit: string;
      infoTitle: string;
      diplomacyTitle?: string;
      diplomacyBody?: string;
      recruitTitle?: string;
      recruitBody?: string;
      infoBodyPrefix?: string;
      infoBodySuffix?: string;
    };
    contextHelpOwned?: string;
    contextHelpForeign?: string;
    /** In-panel CityContext action labels (clearer than compact rail). */
    contextActions?: {
      enter: string;
      march: string;
      diplomacy: string;
      recruit: string;
      info: string;
    };
    minimapTitle?: string;
    minimapHelp?: string;
    save?: string;
    newGame?: string;
    newGameHint?: string;
    saveDone?: string;
    saveFailed?: string;
    battleResultTitle?: string;
    battleResultHint?: string;
    endingVictoryTitle?: string;
    endingDefeatTitle?: string;
    endingVictoryBody?: string;
    endingDefeatBody?: string;
    endingConfirm?: string;
  };
  domestic: {
    title: string;
    subtitle?: string;
    officerPick: string;
    officerEmpty: string;
    officerAuto: string;
    queueTitle: string;
    queueEmpty: string;
    confirm: string;
    cancel?: string;
    proceed?: string;
    rateLine?: string;
    adviceLine?: string;
    budgetExhausted?: string;
    notOwned: string;
    needOfficer: string;
    helpBody?: string;
    statsIntro?: string;
    generalsIntro?: string;
    closeHint?: string;
    officerDetailHint?: string;
  };
  /** 인물 사실 정보 표시 문구 (generals_history_bio / generals_bio_substitutes) */
  bio?: {
    substituteTag: string;
    yearsSeparator: string;
    substituteLegend: string;
    /** 상세 카드 한 줄 안내 */
    substituteCardNote: string;
  };
  /** 무장 상세 카드 문구 */
  officerDetail?: {
    ageSuffix: string;
    closeLabel: string;
  };
  officerPick?: {
    title?: string;
    hint?: string;
    confirm?: string;
    skip?: string;
  };
  cityPanel: {
    title: string;
    empty: string;
    population: string;
    gold: string;
    morale: string;
    defense: string;
    commerce: string;
    troops: string;
    food: string;
    garrison: string;
    owner: string;
  };
  generalList: {
    title: string;
    filterWorld: string;
    filterOrigin: string;
    filterJob: string;
    filterAll: string;
    unknown: string;
    empty?: string;
    stats: Record<string, string>;
  };
  commandPanel: {
    title: string;
    submit: string;
    clear: string;
    empty?: string;
    help?: string;
  };
  errors: {
    jsonLoadFailed: string;
    emptyData: string;
  };
}

let cached: UiStrings | null = null;

export async function loadUiStrings(): Promise<UiStrings> {
  if (cached) {
    return cached;
  }
  cached = await loadJson<UiStrings>('ui_strings.json');
  return cached;
}

export function resetUiStringsCache(): void {
  cached = null;
}
