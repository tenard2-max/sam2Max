/**
 * 무장 상세 카드(OSS 레이아웃) 순수 로직 테스트: 좌표, 게이지, 색, 표시 모델.
 */
import { GeneralBioView } from '../assets/scripts/data/GeneralBio';
import { General } from '../assets/scripts/data/types';
import {
  buildOfficerDetailLayout,
  darkenHexColor,
  gaugeColorForRatio,
  gaugeRatio,
  lerpHexColor,
  OFFICER_DETAIL_SCALE,
  OSS_COLORS,
  ossPointToLocal,
  ossRectCenterToLocal,
  verticalGradientBands,
} from '../assets/scripts/ui/map/OfficerDetailLayout';
import { buildOfficerDetailView, OFFICER_STAT_KEYS } from '../assets/scripts/ui/map/OfficerDetailModel';

let failed = 0;

function assert(condition: boolean, message: string): void {
  if (!condition) {
    failed += 1;
    console.error(`FAIL: ${message}`);
  } else {
    console.log(`PASS: ${message}`);
  }
}

/** 본문 최소 글자(UI_FONT_MIN)와 같은 값. 줄 간격이 이보다 좁으면 글자가 겹친다. */
const MIN_FONT_SIZE = 15;

function testLayout(): void {
  const layout = buildOfficerDetailLayout(OFFICER_STAT_KEYS.length);
  assert(
    layout.portrait.x === 8 && layout.portrait.y === 8 && layout.portrait.w === 96 && layout.portrait.h === 120,
    'portrait card follows the original 96x120 at (8,8)',
  );
  assert(layout.portrait.w / layout.portrait.h === 192 / 240, 'portrait card ratio equals the PNG ratio (192x240)');
  assert(layout.statRows.length === 7, 'one row per stat');
  assert(
    layout.statRows.every((row, i) => i === 0 || row.label.y - layout.statRows[i - 1].label.y === 14),
    'stat rows keep the original 14-unit step',
  );
  assert(
    layout.statRows.every((row) => row.gauge.h === 5 && row.gauge.w === 150 - 56),
    'gauges are 5 high and inset 28 on both sides',
  );
  assert(
    layout.statRows.every((row) => row.gauge.x >= 108 && row.gauge.x + row.gauge.w <= 108 + 150),
    'gauges stay inside the info column',
  );
  const lineGap = 14 * OFFICER_DETAIL_SCALE;
  assert(lineGap >= MIN_FONT_SIZE + 2, `scaled row gap ${lineGap.toFixed(1)} fits a ${MIN_FONT_SIZE}px label`);
  assert(layout.windowSize.w === 266, `window width ${layout.windowSize.w}`);
  const content = {
    w: layout.windowSize.w * OFFICER_DETAIL_SCALE,
    h: layout.windowSize.h * OFFICER_DETAIL_SCALE,
  };
  assert(content.w <= 480 && content.h <= 280, `scaled card ${content.w.toFixed(0)}x${content.h.toFixed(0)} fits the domestic body zone`);
  assert(
    layout.statRows[6].label.y + 14 <= layout.windowSize.h - 8,
    'last stat row stays inside the window',
  );
}

function testCoordinateConversion(): void {
  const size = { w: 100, h: 60 };
  const topLeft = ossRectCenterToLocal({ x: 0, y: 0, w: 10, h: 10 }, size, 2);
  assert(topLeft.x === (5 - 50) * 2 && topLeft.y === (30 - 5) * 2, 'top-left rect maps to upper-left in local space');
  const centered = ossRectCenterToLocal({ x: 45, y: 25, w: 10, h: 10 }, size, 1);
  assert(centered.x === 0 && centered.y === 0, 'centered rect maps to the origin');
  const point = ossPointToLocal({ x: 0, y: 0 }, 14, size, 1);
  assert(point.x === -50 && point.y === 30 - 7, 'text line is centered vertically within its line height');
}

function testGauge(): void {
  assert(gaugeRatio(500, 1000) === 0.5, 'ratio midpoint');
  assert(gaugeRatio(2000, 1000) === 1 && gaugeRatio(-5, 1000) === 0, 'ratio clamps to 0..1');
  assert(gaugeRatio(10, 0) === 0 && gaugeRatio(Number.NaN, 10) === 0, 'ratio is 0 for invalid input');
  assert(gaugeColorForRatio(0.9) === OSS_COLORS.gaugeHigh, 'high ratio is green');
  assert(gaugeColorForRatio(0.4) === OSS_COLORS.gaugeMid, 'mid ratio is yellow');
  assert(gaugeColorForRatio(0.1) === OSS_COLORS.gaugeLow, 'low ratio is red');
}

function testColors(): void {
  assert(lerpHexColor(0x000000, 0xffffff, 0) === 0x000000, 'lerp t=0 returns the first color');
  assert(lerpHexColor(0x000000, 0xffffff, 1) === 0xffffff, 'lerp t=1 returns the second color');
  assert(lerpHexColor(0x000000, 0xfefefe, 0.5) === 0x7f7f7f, 'lerp midpoint rounds per channel');
  assert(darkenHexColor(0xff8040, 0.5) === 0x804020, 'darken multiplies each channel');
  const bands = verticalGradientBands(OSS_COLORS.panelTop, OSS_COLORS.panelBottom, 8);
  assert(
    bands.length === 8 && bands[0] === OSS_COLORS.panelTop && bands[7] === OSS_COLORS.panelBottom,
    'gradient bands include both end colors',
  );
  assert(verticalGradientBands(0x112233, 0x445566, 0).length === 1, 'gradient has at least one band');
}

function makeGeneral(overrides: Partial<General> = {}): General {
  return {
    code: 1,
    name: '조조',
    gender: '남',
    age: 30,
    world: 1,
    origin: '위',
    race: '인간',
    job: '군주',
    stats: { force: 70, intel: 91, politics: 94, charm: 96, magic: 0, science: 10, stamina: 80 },
    ...overrides,
  } as General;
}

const TEXTS = {
  statLabels: {
    force: '무력',
    intel: '지력',
    politics: '정치',
    charm: '매력',
    magic: '법술',
    science: '과학',
    stamina: '내공',
  },
  unknown: '미분류',
  ageSuffix: '세',
  bio: {
    substituteTag: '대체',
    yearsSeparator: '~',
    substituteLegend: 'legend',
    substituteCardNote: '[대체] note',
  },
};

function testModel(): void {
  const actual: GeneralBioView = {
    code: 1,
    kind: 'actual',
    hanjaName: '曹操',
    birthYear: 155,
    deathYear: 220,
    sourceCode: 1,
    portraitCode: 1,
  };
  const view = buildOfficerDetailView(makeGeneral(), actual, TEXTS);
  assert(view.hanjaLine === '曹操 155~220', 'hanja line shows name and years');
  assert(view.substituteNote === null, 'actual person has no substitute note');
  assert(view.portraitCode === 1, 'portrait code comes from the bio view');
  assert(view.stats.length === 7 && view.stats[0].label === '무력' && view.stats[0].value === 70, 'stats are ordered with labels');
  assert(view.headerLines[0] === '군주' && view.headerLines[1] === '위 · 30세', 'header lines show job and origin/age');

  const substitute: GeneralBioView = { ...actual, code: 9, kind: 'substitute', portraitCode: null };
  const substituteView = buildOfficerDetailView(makeGeneral({ code: 9, job: '', origin: '' }), substitute, TEXTS);
  assert(substituteView.substituteNote === '[대체] note', 'substitute shows the note');
  assert(substituteView.portraitCode === null, 'substitute without portrait falls back');
  assert(
    substituteView.headerLines[0] === '미분류' && substituteView.headerLines[1] === '미분류 · 30세',
    'empty job/origin use the unknown label',
  );

  const noBio = buildOfficerDetailView(makeGeneral(), null, TEXTS);
  assert(noBio.hanjaLine === null && noBio.substituteNote === null && noBio.portraitCode === null, 'no bio hides bio lines');
  const noStrings = buildOfficerDetailView(makeGeneral(), actual, { ...TEXTS, bio: null });
  assert(noStrings.hanjaLine === null, 'missing bio strings hides the hanja line');
  const missingLabel = buildOfficerDetailView(makeGeneral(), null, { ...TEXTS, statLabels: {} });
  assert(missingLabel.stats[0].label === 'force', 'missing stat label falls back to the key');
}

testLayout();
testCoordinateConversion();
testGauge();
testColors();
testModel();

if (failed > 0) {
  console.error(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log('\nAll officer detail tests passed');
