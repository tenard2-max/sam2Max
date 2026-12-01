import { loadJsonOrNull } from './JsonRepository';

/**
 * 무장의 인물 사실 정보(한자명·생몰년·초상) 조회.
 *
 * - generals_history_bio.json      : 외부 사료로 확인된 인물 (kind = 'actual')
 * - generals_bio_substitutes.json  : 확인되지 않은 무장이 능력치가 비슷한 기본 인물의 정보를 빌린 것 (kind = 'substitute')
 *
 * 두 파일은 선택 데이터다. 없거나 깨져도 게임은 계속되어야 하므로 실패 시 빈 카탈로그로 복구한다.
 */

export type GeneralBioKind = 'actual' | 'substitute';

export interface GeneralBioView {
  /** 조회한 무장코드 */
  code: number;
  kind: GeneralBioKind;
  hanjaName: string;
  birthYear: number;
  deathYear: number;
  /** 정보를 빌려 온(또는 본인인) 기본 인물의 무장코드 */
  sourceCode: number;
  /** 초상 이미지를 가진 무장코드. 없으면 null */
  portraitCode: number | null;
}

interface HistoryBioEntry {
  한자명: string;
  생년: number;
  몰년: number;
}

interface HistoryBioFile {
  bio?: Record<string, HistoryBioEntry>;
}

interface SubstituteEntry {
  대체원: number;
  초상원: number | null;
}

interface SubstituteFile {
  map?: Record<string, SubstituteEntry>;
}

interface ManifestLike {
  images?: Array<{ id: string; status?: string }>;
}

/** assets_manifest.json 의 초상 이미지 id 접두사 (tools/import_open_portraits.py 와 동일) */
export const PORTRAIT_MANIFEST_PREFIX = 'portrait.general.';

export class GeneralBioCatalog {
  constructor(
    private readonly actual: ReadonlyMap<number, HistoryBioEntry>,
    private readonly substitutes: ReadonlyMap<number, SubstituteEntry>,
    private readonly portraitCodes: ReadonlySet<number>,
  ) {}

  /** 연결된 정보가 없으면 null (화면은 정보 줄을 생략한다). */
  resolve(code: number): GeneralBioView | null {
    const own = this.actual.get(code);
    if (own) {
      return {
        code,
        kind: 'actual',
        hanjaName: own.한자명,
        birthYear: own.생년,
        deathYear: own.몰년,
        sourceCode: code,
        portraitCode: this.portraitCodes.has(code) ? code : null,
      };
    }
    const substitute = this.substitutes.get(code);
    const source = substitute ? this.actual.get(substitute.대체원) : undefined;
    if (!substitute || !source) {
      return null;
    }
    return {
      code,
      kind: 'substitute',
      hanjaName: source.한자명,
      birthYear: source.생년,
      deathYear: source.몰년,
      sourceCode: substitute.대체원,
      portraitCode:
        substitute.초상원 !== null && this.portraitCodes.has(substitute.초상원) ? substitute.초상원 : null,
    };
  }

  size(): { actual: number; substitutes: number; portraits: number } {
    return {
      actual: this.actual.size,
      substitutes: this.substitutes.size,
      portraits: this.portraitCodes.size,
    };
  }
}

function toNumberKeyedMap<T>(record: Record<string, T> | undefined): Map<number, T> {
  const out = new Map<number, T>();
  for (const [key, value] of Object.entries(record ?? {})) {
    const code = Number(key);
    if (Number.isInteger(code)) {
      out.set(code, value);
    }
  }
  return out;
}

function collectPortraitCodes(manifest: ManifestLike | null): Set<number> {
  const codes = new Set<number>();
  for (const image of manifest?.images ?? []) {
    if (image.id.startsWith(PORTRAIT_MANIFEST_PREFIX) && image.status === 'ready') {
      const code = Number(image.id.slice(PORTRAIT_MANIFEST_PREFIX.length));
      if (Number.isInteger(code)) {
        codes.add(code);
      }
    }
  }
  return codes;
}

let cached: GeneralBioCatalog | null = null;

export async function loadGeneralBioCatalog(): Promise<GeneralBioCatalog> {
  if (cached) {
    return cached;
  }
  const [history, substitutes, manifest] = await Promise.all([
    loadJsonOrNull<HistoryBioFile>('generals_history_bio.json'),
    loadJsonOrNull<SubstituteFile>('generals_bio_substitutes.json'),
    loadJsonOrNull<ManifestLike>('assets_manifest.json'),
  ]);
  cached = new GeneralBioCatalog(
    toNumberKeyedMap(history?.bio),
    toNumberKeyedMap(substitutes?.map),
    collectPortraitCodes(manifest),
  );
  return cached;
}

export function resetGeneralBioCache(): void {
  cached = null;
}

/** 화면 문구 (ui_strings.json 의 bio 섹션) */
export interface BioStrings {
  substituteTag: string;
  yearsSeparator: string;
  substituteLegend: string;
  substituteCardNote: string;
}

/** 한 줄 표시: `曹操 155~220` 또는 `[대체] 曹操 155~220` */
export function formatGeneralBioInline(view: GeneralBioView, strings: BioStrings): string {
  const core = `${view.hanjaName} ${view.birthYear}${strings.yearsSeparator}${view.deathYear}`;
  return view.kind === 'substitute' ? `[${strings.substituteTag}] ${core}` : core;
}

/** 초상 이미지의 assets_manifest.json id */
export function portraitManifestId(portraitCode: number): string {
  return `${PORTRAIT_MANIFEST_PREFIX}${portraitCode}`;
}

/**
 * resources.load 용 경로(확장자 없음, spriteFrame 하위 에셋 제외).
 * tools/import_open_portraits.py 가 `textures/portraits/portrait_<코드>.png` 로 복사하는 규칙과 같다.
 */
export function portraitResourcePath(portraitCode: number): string {
  return `textures/portraits/portrait_${portraitCode}`;
}

/** 초상이 없을 때 쓰는 원본 프로젝트의 폴백 이미지 (manifest id: portrait.unknown) */
export const PORTRAIT_UNKNOWN_RESOURCE_PATH = 'textures/portraits/portrait_unknown';
