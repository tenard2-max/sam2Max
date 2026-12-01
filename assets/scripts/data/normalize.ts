import { WorldId } from '../core/WorldId';
import { BalanceConfig } from './BalanceConfig';
import { City, CityRaw, General, GeneralRaw } from './types';
import {
  WorldRulesConfig,
  resolveCityWorld,
  resolveGeneralWorld,
  resolveOrigin,
} from './worldRules';

export interface NormalizeWarning {
  code?: number | string;
  message: string;
}

function clampStat(value: unknown, warnings: NormalizeWarning[], code: number, field: string): number {
  if (value === undefined || value === null) {
    return 0;
  }
  if (typeof value !== 'number' || Number.isNaN(value)) {
    warnings.push({ code, message: `${field} not numeric; using 0` });
    return 0;
  }
  if (value < 0 || value > 999) {
    warnings.push({ code, message: `${field}=${value} clamped to 0~999` });
    return Math.max(0, Math.min(999, value));
  }
  return value;
}

function normalizeGrade(
  grade: string | undefined,
  population: number,
): '대도시' | '중도시' | '소도시' {
  if (grade === '대도시' || grade === '중도시' || grade === '소도시') {
    return grade;
  }
  if (population >= 30) {
    return '대도시';
  }
  if (population >= 10) {
    return '중도시';
  }
  return '소도시';
}

export function normalizeGeneral(
  raw: GeneralRaw,
  rules: WorldRulesConfig,
  balance: BalanceConfig,
  warnings: NormalizeWarning[],
): General {
  const world = resolveGeneralWorld(raw, rules);
  const defaults = balance.defaults;
  return {
    code: raw.무장코드,
    name: raw.이름 ?? '',
    gender: raw.성별 ?? '',
    age: typeof raw.나이 === 'number' ? raw.나이 : 20,
    world,
    origin: resolveOrigin(raw, world, rules, defaults.unknownOrigin),
    race: raw.종족 && raw.종족.length > 0 ? raw.종족 : defaults.unknownRace,
    job: raw.직업 && raw.직업.length > 0 ? raw.직업 : defaults.unknownJob,
    stats: {
      force: clampStat(raw.무력, warnings, raw.무장코드, '무력'),
      intel: clampStat(raw.지력, warnings, raw.무장코드, '지력'),
      politics: clampStat(raw.정치, warnings, raw.무장코드, '정치'),
      charm: clampStat(raw.매력, warnings, raw.무장코드, '매력'),
      magic: clampStat(raw.법술, warnings, raw.무장코드, '법술'),
      science: clampStat(raw.과학, warnings, raw.무장코드, '과학'),
      stamina: clampStat(raw.내공, warnings, raw.무장코드, '내공'),
    },
  };
}

export function normalizeCity(
  raw: CityRaw,
  rules: WorldRulesConfig,
  balance: BalanceConfig,
  warnings: NormalizeWarning[],
): City {
  const world = resolveCityWorld(raw.도시코드, rules);
  const grade = normalizeGrade(raw.등급, raw.인구 ?? 0);
  const defaults = balance.defaults;
  const defenseDefault = defaults.cityDefense[grade] ?? 0;
  const commerceDefault = defaults.cityDefense[grade] ?? 0;

  let defense = raw.방어;
  let commerce = raw.상업;
  if (defense === undefined || defense === null) {
    defense = defenseDefault;
  } else if (typeof defense !== 'number') {
    warnings.push({ code: raw.도시코드, message: '방어 not numeric; using grade default' });
    defense = defenseDefault;
  }
  if (commerce === undefined || commerce === null) {
    commerce = commerceDefault;
  } else if (typeof commerce !== 'number') {
    warnings.push({ code: raw.도시코드, message: '상업 not numeric; using grade default' });
    commerce = commerceDefault;
  }

  return {
    code: raw.도시코드,
    name: raw.이름 ?? '',
    region: raw.지역 && raw.지역.length > 0 ? raw.지역 : (raw.국가 ?? ''),
    country: raw.국가 ?? '',
    population: typeof raw.인구 === 'number' ? raw.인구 : 0,
    grade,
    industry: raw.주산업 && raw.주산업.length > 0 ? raw.주산업 : defaults.cityIndustry,
    defense,
    commerce,
    world: world as WorldId,
  };
}
