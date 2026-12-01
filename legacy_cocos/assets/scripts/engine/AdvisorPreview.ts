import { GameState } from '../core/GameState';
import { SeededRng } from '../core/SeededRng';
import { BalanceConfig } from '../data/BalanceConfig';
import { CommandType } from './Command';
import {
  advisorAdvice,
  advisorErrorMax,
  advisorShownRate,
  domesticSuccessRate,
} from './DomesticSuccess';
import { domesticStatTriple, officerPower } from './OfficerPower';
import { previewEnvoyRate } from './EnvoyScore';
import { Search } from './Search';

export type AdvisorAdviceLabel = '추천' | '보통' | '비추천';

export interface AdvisorPreviewResult {
  trueRate: number | null;
  /** null when no advisor → UI shows "?" */
  shownRate: number | null;
  advice: AdvisorAdviceLabel | null;
  exact: boolean;
  advisorIntel: number | null;
  alwaysSucceeds: boolean;
  summary: string;
}

const ALWAYS_OK: CommandType[] = ['무장보내기', '물자보내기'];
const ENVOY_TYPES: CommandType[] = ['등용', '설득', '내응'];
const SEARCH_TYPES: CommandType[] = ['탐색'];
const ROLLED_DOMESTIC: CommandType[] = [
  '농업개발',
  '상업개발',
  '방어강화',
  '치수',
  '선정',
  '훈련',
  '징병',
  '포상',
  '시장거래',
  '첩보',
];

/**
 * Stable preview seed: same turn/city/cmd/officer/target → same shownRate.
 */
export function advisorPreviewSeed(
  rngSeed: number,
  turn: number,
  cityCode: string,
  commandType: string,
  generalCode: number,
  target = '',
): number {
  let h = (rngSeed ^ (turn * 997) ^ generalCode * 17) >>> 0;
  const key = `${cityCode}|${commandType}|${target}`;
  for (let i = 0; i < key.length; i += 1) {
    h = (Math.imul(h ^ key.charCodeAt(i), 16777619)) >>> 0;
  }
  return h;
}

export function previewCommand(
  state: GameState,
  balance: BalanceConfig,
  opts: {
    type: CommandType;
    factionId: string;
    cityCode: string;
    generalCode?: number;
    target?: string;
  },
): AdvisorPreviewResult {
  const alwaysSucceeds = ALWAYS_OK.includes(opts.type);
  const faction = state.getFaction(opts.factionId);
  const advisorCode = faction?.advisorCode ?? null;
  const advisorCat = advisorCode != null ? state.generalCatalog.get(advisorCode) : undefined;
  const advisorIntel = advisorCat?.stats.intel ?? null;

  let trueRate: number | null = alwaysSucceeds ? 1 : null;

  if (!alwaysSucceeds) {
    trueRate = resolveTrueRate(state, balance, opts);
  }

  const summary = buildSummary(state, opts, trueRate, alwaysSucceeds);

  if (trueRate == null) {
    return {
      trueRate: null,
      shownRate: null,
      advice: null,
      exact: false,
      advisorIntel,
      alwaysSucceeds,
      summary,
    };
  }

  if (advisorIntel == null) {
    return {
      trueRate,
      shownRate: null,
      advice: null,
      exact: false,
      advisorIntel: null,
      alwaysSucceeds,
      summary,
    };
  }

  const seed = advisorPreviewSeed(
    state.rngSeed,
    state.turn,
    opts.cityCode,
    opts.type,
    opts.generalCode ?? 0,
    opts.target ?? '',
  );
  const noise = new SeededRng(seed).next();
  const shown = advisorShownRate(trueRate, advisorIntel, noise, balance);
  const err = advisorErrorMax(advisorIntel, balance);
  return {
    trueRate,
    shownRate: shown,
    advice: advisorAdvice(shown, balance),
    exact: err < 1e-9,
    advisorIntel,
    alwaysSucceeds,
    summary,
  };
}

function resolveTrueRate(
  state: GameState,
  balance: BalanceConfig,
  opts: {
    type: CommandType;
    cityCode: string;
    generalCode?: number;
    target?: string;
  },
): number | null {
  const city = state.getCity(opts.cityCode);
  const officerCode = opts.generalCode;
  if (!city || officerCode === undefined) {
    return null;
  }
  const cat = state.generalCatalog.get(officerCode);
  const officer = state.getGeneral(officerCode);
  if (!cat || !officer) {
    return null;
  }

  if (SEARCH_TYPES.includes(opts.type)) {
    return Search.searchRate(cat.stats.intel, cat.stats.charm, city.morale, balance);
  }

  if (ENVOY_TYPES.includes(opts.type)) {
    const targetCode = opts.target ? Number(opts.target) : NaN;
    const target = Number.isFinite(targetCode) ? state.getGeneral(targetCode) : null;
    const loyalty = target?.loyalty ?? balance.gameState.freePoolLoyalty;
    const isLord = [...state.factions.values()].some((f) => f.leaderCode === targetCode);
    const kind = opts.type === '내응' ? 'poach' : opts.type === '설득' ? 'persuade' : 'recruit';
    return previewEnvoyRate(
      kind,
      cat.stats.charm,
      cat.stats.intel,
      cat.stats.politics,
      loyalty,
      balance,
      { isLord },
    );
  }

  if (ROLLED_DOMESTIC.includes(opts.type)) {
    const triple = domesticStatTriple(opts.type, cat.stats);
    if (!triple) {
      return 1;
    }
    const power = officerPower(triple.s1, triple.s2, triple.s3, officer.loyalty, balance);
    return domesticSuccessRate(power, balance);
  }

  return 1;
}

function buildSummary(
  state: GameState,
  opts: {
    type: CommandType;
    cityCode: string;
    generalCode?: number;
    target?: string;
  },
  trueRate: number | null,
  alwaysSucceeds: boolean,
): string {
  const officerName =
    opts.generalCode != null
      ? state.generalCatalog.get(opts.generalCode)?.name ?? String(opts.generalCode)
      : '(자동)';
  const rateText = alwaysSucceeds
    ? '100%'
    : trueRate == null
      ? '?'
      : `${Math.round(trueRate * 100)}%`;
  return `${opts.type} / 수행: ${officerName} / 기준성공률 ${rateText}`;
}

export function formatShownRateLine(preview: AdvisorPreviewResult): string {
  if (preview.alwaysSucceeds) {
    return '예상 성공률: 100% (자동 성공)';
  }
  if (preview.shownRate == null) {
    return '예상 성공률: ? (모사 없음)';
  }
  const pct = Math.round(preview.shownRate * 100);
  if (preview.exact) {
    return `예상 성공률: 정확 ${pct}%`;
  }
  return `예상 성공률: ${pct}%`;
}
