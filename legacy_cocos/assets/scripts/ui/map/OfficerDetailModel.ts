import { BioStrings, GeneralBioView } from '../../data/GeneralBio';
import { General, GeneralStats } from '../../data/types';

/** 상세 카드에 보여 줄 능력치 순서 (ui_strings generalList.stats 키와 동일) */
export const OFFICER_STAT_KEYS: ReadonlyArray<keyof GeneralStats> = [
  'force',
  'intel',
  'politics',
  'charm',
  'magic',
  'science',
  'stamina',
];

export interface OfficerDetailTexts {
  /** generalList.stats */
  statLabels: Record<string, string>;
  /** generalList.unknown — 직업/출신이 비었을 때 */
  unknown: string;
  ageSuffix: string;
  bio: BioStrings | null;
}

export interface OfficerDetailView {
  code: number;
  name: string;
  /** `曹操 155~220`. 인물 정보가 없으면 null */
  hanjaLine: string | null;
  /** 대체 인물일 때만 "[대체] …" 안내. 실제 인물/정보 없음이면 null */
  substituteNote: string | null;
  /** 오른쪽 정보 열의 머리 줄 2개: 직업 / 출신·나이 */
  headerLines: [string, string];
  stats: Array<{ label: string; value: number }>;
  /** 초상 이미지를 가진 무장코드. 없으면 null (폴백 이미지 사용) */
  portraitCode: number | null;
}

function nonEmptyOr(value: string | undefined, fallback: string): string {
  return value && value.trim().length > 0 ? value : fallback;
}

/** General(정적 데이터) + 인물 정보 → 카드 표시 모델. 순수 함수. */
export function buildOfficerDetailView(
  general: General,
  bio: GeneralBioView | null,
  texts: OfficerDetailTexts,
): OfficerDetailView {
  const bioStrings = texts.bio;
  const hanjaLine =
    bio && bioStrings
      ? `${bio.hanjaName} ${bio.birthYear}${bioStrings.yearsSeparator}${bio.deathYear}`
      : null;
  const substituteNote =
    bio && bioStrings && bio.kind === 'substitute' ? bioStrings.substituteCardNote : null;
  const job = nonEmptyOr(general.job, texts.unknown);
  const origin = nonEmptyOr(general.origin, texts.unknown);
  return {
    code: general.code,
    name: general.name,
    hanjaLine,
    substituteNote,
    headerLines: [job, `${origin} · ${general.age}${texts.ageSuffix}`],
    stats: OFFICER_STAT_KEYS.map((key) => ({
      label: texts.statLabels[key] ?? key,
      value: general.stats[key],
    })),
    portraitCode: bio?.portraitCode ?? null,
  };
}
