/**
 * generals_history_bio.json 무결성 테스트.
 * 별도 인물 사실 정보 파일이 원본 무장 데이터와 어긋나지 않는지 확인한다.
 */
import * as fs from 'fs';
import * as path from 'path';

interface GeneralRow {
  이름: string;
  무장코드: number;
  국적?: string;
  소속?: string;
  출처?: string;
  대륙?: string;
}

interface BioEntry {
  이름: string;
  한자명: string;
  생년: number;
  몰년: number;
  출처: string;
  출처ID: number;
  매칭: 'auto' | 'manual';
}

interface BioFile {
  meta: { sources: Array<{ id: string; license: string; url: string }>; counts: { matched: number } };
  bio: Record<string, BioEntry>;
}

const DATA_DIR = path.join(__dirname, '..', 'assets', 'resources', 'data');
const BIO_PATH = path.join(DATA_DIR, 'generals_history_bio.json');
const FORBIDDEN_STAT_KEYS = ['stats', 'hidden', '무력', '지력', '정치', '매력', '법술', '과학', '내공'];

let failed = 0;

function assert(condition: boolean, message: string): void {
  if (!condition) {
    failed += 1;
    console.error(`FAIL: ${message}`);
  } else {
    console.log(`PASS: ${message}`);
  }
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function isHistoryWorld(general: GeneralRow): boolean {
  return !general.소속 && !general.출처 && !general.대륙;
}

function main(): void {
  assert(fs.existsSync(BIO_PATH), 'generals_history_bio.json exists in assets');
  if (!fs.existsSync(BIO_PATH)) {
    process.exit(1);
  }

  const bio = readJson<BioFile>(BIO_PATH);
  const generals = readJson<{ generals: GeneralRow[] }>(path.join(DATA_DIR, 'generals_all_3000.json')).generals;
  const byCode = new Map(generals.map((g) => [String(g.무장코드), g]));
  const sourceIds = new Set(bio.meta.sources.map((s) => s.id));
  const entries = Object.entries(bio.bio);

  assert(entries.length > 0, `bio has entries (${entries.length})`);
  assert(entries.length === bio.meta.counts.matched, 'meta.counts.matched equals entry count');
  assert(
    bio.meta.sources.every((s) => s.license.length > 0 && s.url.startsWith('https://')),
    'every source has license and url',
  );

  let nameMismatch = 0;
  let notHistory = 0;
  let notChinese = 0;
  let badYears = 0;
  let unknownSource = 0;
  let missingGeneral = 0;
  let forbiddenKeys = 0;
  for (const [code, entry] of entries) {
    const general = byCode.get(code);
    if (!general) {
      missingGeneral += 1;
      continue;
    }
    if (general.이름 !== entry.이름) nameMismatch += 1;
    if (!isHistoryWorld(general)) notHistory += 1;
    if (general.국적 !== '중국') notChinese += 1;
    if (!(entry.생년 > 0 && entry.생년 < entry.몰년)) badYears += 1;
    if (!sourceIds.has(entry.출처)) unknownSource += 1;
    if (FORBIDDEN_STAT_KEYS.some((key) => key in entry)) forbiddenKeys += 1;
  }

  assert(missingGeneral === 0, 'every bio code exists in generals_all_3000');
  assert(nameMismatch === 0, 'bio names match generals names');
  assert(notHistory === 0, 'bio only covers world 1 (history) generals');
  assert(notChinese === 0, 'bio only covers 국적=중국 generals');
  assert(badYears === 0, 'birth/death years are valid (0 < birth < death)');
  assert(unknownSource === 0, 'every entry references a declared source');
  assert(forbiddenKeys === 0, 'no external stat fields are imported');

  // 알려진 동음이인 오매칭이 다시 들어오지 않았는지 확인
  const excludedNames = ['유방', '장량', '왕릉'];
  const leaked = entries.filter(([, e]) => excludedNames.includes(e.이름));
  assert(leaked.length === 0, 'known homophone mismatches (유방/장량/왕릉) are excluded');

  const caoCao = bio.bio['1'];
  assert(caoCao?.한자명 === '曹操' && caoCao.생년 === 155 && caoCao.몰년 === 220, 'spot check: 조조 曹操 155-220');

  if (failed > 0) {
    console.error(`\n${failed} test(s) failed`);
    process.exit(1);
  }
  console.log('\nAll history bio tests passed');
}

main();
