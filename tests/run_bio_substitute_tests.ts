/**
 * 인물 정보 대체 매핑(generals_bio_substitutes.json)과 GeneralBioCatalog 테스트.
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  formatGeneralBioInline,
  loadGeneralBioCatalog,
  PORTRAIT_MANIFEST_PREFIX,
  PORTRAIT_UNKNOWN_RESOURCE_PATH,
  portraitResourcePath,
  resetGeneralBioCache,
} from '../assets/scripts/data/GeneralBio';
import { installNodeJsonReader } from './nodeJsonReader';

interface SubstituteFile {
  meta: { params: { cap: number; portrait_cap: number }; counts: { targets: number } };
  map: Record<string, { 대체원: number; 거리: number; 초상원: number | null }>;
}

const DATA_DIR = path.join(__dirname, '..', 'assets', 'resources', 'data');
const PORTRAIT_DIR = path.join(__dirname, '..', 'assets', 'resources', 'textures', 'portraits');

let failed = 0;

function assert(condition: boolean, message: string): void {
  if (!condition) {
    failed += 1;
    console.error(`FAIL: ${message}`);
  } else {
    console.log(`PASS: ${message}`);
  }
}

function readJson<T>(fileName: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, fileName), 'utf8')) as T;
}

async function main(): Promise<void> {
  installNodeJsonReader();
  resetGeneralBioCache();

  const generals = readJson<{ generals: Array<{ 무장코드: number; 이름: string }> }>('generals_all_3000.json').generals;
  const bio = readJson<{ bio: Record<string, { 한자명: string; 생년: number; 몰년: number }> }>(
    'generals_history_bio.json',
  ).bio;
  const substitutes = readJson<SubstituteFile>('generals_bio_substitutes.json');
  const manifest = readJson<{ images: Array<{ id: string; path: string; status: string }> }>('assets_manifest.json');

  const linkedCodes = new Set(Object.keys(bio).map(Number));
  const substituteCodes = Object.keys(substitutes.map).map(Number);

  assert(
    substituteCodes.length === generals.length - linkedCodes.size,
    `substitutes cover every unlinked general (${substituteCodes.length})`,
  );
  assert(substituteCodes.every((code) => !linkedCodes.has(code)), 'linked generals are never substituted');
  assert(
    Object.values(substitutes.map).every((entry) => linkedCodes.has(entry.대체원)),
    'every 대체원 is a linked general',
  );

  const usage = new Map<number, number>();
  for (const entry of Object.values(substitutes.map)) {
    usage.set(entry.대체원, (usage.get(entry.대체원) ?? 0) + 1);
  }
  assert(Math.max(...usage.values()) <= substitutes.meta.params.cap, 'reuse cap is respected');

  const portraitImages = manifest.images.filter((image) => image.id.startsWith(PORTRAIT_MANIFEST_PREFIX));
  const portraitCodes = new Set(portraitImages.map((image) => Number(image.id.slice(PORTRAIT_MANIFEST_PREFIX.length))));
  assert(portraitImages.length > 0, `manifest has portrait entries (${portraitImages.length})`);
  assert(
    portraitImages.every((image) => fs.existsSync(path.join(__dirname, '..', 'assets', 'resources', image.path))),
    'every portrait manifest entry has a file',
  );
  const unknownFallback = manifest.images.find((image) => image.id === 'portrait.unknown');
  assert(
    unknownFallback?.path === `${PORTRAIT_UNKNOWN_RESOURCE_PATH}.png` &&
      fs.existsSync(path.join(__dirname, '..', 'assets', 'resources', unknownFallback.path)),
    'portrait.unknown fallback exists and matches the loader path',
  );
  const generalPortraitFiles = fs
    .readdirSync(PORTRAIT_DIR)
    .filter((f) => f.endsWith('.png') && f !== path.basename(`${PORTRAIT_UNKNOWN_RESOURCE_PATH}.png`));
  assert(generalPortraitFiles.length === portraitImages.length, 'portrait files match manifest');
  assert(
    portraitImages.every((image) => image.path === `${portraitResourcePath(Number(image.id.slice(PORTRAIT_MANIFEST_PREFIX.length)))}.png`),
    'manifest portrait paths follow portraitResourcePath convention',
  );
  assert(
    Object.values(substitutes.map).every((entry) => entry.초상원 === null || portraitCodes.has(entry.초상원)),
    'every 초상원 has a portrait',
  );
  assert(
    Array.from(portraitCodes).every((code) => linkedCodes.has(code)),
    'portraits only exist for linked generals',
  );

  const catalog = await loadGeneralBioCatalog();
  const sizes = catalog.size();
  assert(sizes.actual === linkedCodes.size && sizes.substitutes === substituteCodes.length, 'catalog sizes match files');

  const strings = { substituteTag: '대체', yearsSeparator: '~', substituteLegend: 'x', substituteCardNote: 'y' };
  const caoCao = catalog.resolve(1);
  assert(
    caoCao?.kind === 'actual' && caoCao.hanjaName === '曹操' && caoCao.portraitCode === 1,
    'resolve(조조) is actual with portrait',
  );
  assert(caoCao !== null && formatGeneralBioInline(caoCao, strings) === '曹操 155~220', 'actual inline format');

  const firstSubstituteCode = substituteCodes[0];
  const substituted = catalog.resolve(firstSubstituteCode);
  assert(substituted?.kind === 'substitute', 'resolve(unlinked) is substitute');
  assert(
    substituted !== null && formatGeneralBioInline(substituted, strings).startsWith('[대체] '),
    'substitute inline format is tagged',
  );
  assert(catalog.resolve(-1) === null, 'unknown code resolves to null');

  if (failed > 0) {
    console.error(`\n${failed} test(s) failed`);
    process.exit(1);
  }
  console.log('\nAll bio substitute tests passed');
}

void main();
