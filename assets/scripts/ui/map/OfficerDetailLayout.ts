/**
 * 무장 상세 카드의 레이아웃·색상 (Cocos 의존 없음 → Node 테스트 가능).
 *
 * 원본 오픈소스 jeiel85/eiketsuden-reloaded (GPL-3.0 코드 / 미디어 CC0·CC-BY·OFL·PD) 의
 * 장수 상세 화면(officers.rs), 창·초상 카드(window.rs, art.rs), 색상표(theme.rs), 게이지(bars.rs)의
 * **수치와 색만** 참고했다(코드는 복사하지 않음). 좌표는 원본과 같이 "창 좌상단 기준, y 아래로 증가"하는
 * 가상 픽셀이며, 화면에 그릴 때 `scale` 만큼 확대한다.
 */

export interface OssRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** theme.rs 의 색상표 (0xRRGGBB). 알파가 필요한 값은 별도 상수로 둔다. */
export const OSS_COLORS = {
  panelTop: 0x131c4a,
  panelBottom: 0x0a1033,
  borderOuter: 0x03061a,
  borderLight: 0xe6ecff,
  borderMid: 0x8d9bd8,
  borderInner: 0x0a1140,
  text: 0xf4f1e4,
  textDim: 0xa9b0d4,
  textAccent: 0xf5d06a,
  textName: 0xffe39a,
  textBad: 0xff8a7a,
  gaugeBg: 0x0b0f24,
  gaugeFrame: 0x02040f,
  gaugeHigh: 0x52d86a,
  gaugeMid: 0xf0c940,
  gaugeLow: 0xf0563e,
  /** art.rs 초상 카드 안쪽 배경 그라데이션 */
  portraitInnerTop: 0x2a3668,
  portraitInnerBottom: 0x10163a,
} as const;

/** 그림자 투명도 (WINDOW_SHADOW 0.45) 와 오프셋 (창 2px, 초상 카드 3px) */
export const OSS_SHADOW_ALPHA = 0.45;
export const OSS_WINDOW_SHADOW_OFFSET = 2;
export const OSS_PORTRAIT_SHADOW_OFFSET = 3;

/** officers.rs 의 상세 화면 수치 */
const PADDING = 8;
const PORTRAIT_W = 96;
const PORTRAIT_H = 120;
const NAME_Y = 124;
const HANJA_Y = 158;
const SUBSTITUTE_TAG_Y = 174;
const INFO_COLUMN_X = 108;
const INFO_COLUMN_W = 150;
const HEADER_Y = 8;
const HEADER_LINE_STEP = 14;
const STAT_BLOCK_Y = 40;
const STAT_ROW_STEP = 14;
/** 능력치 막대: 라벨/값 자리를 비운 좌우 폭과 세로 오프셋, 높이 */
const GAUGE_SIDE_INSET = 28;
const GAUGE_Y_OFFSET = 4;
const GAUGE_HEIGHT = 5;
/** 능력치 값의 막대 최대치 (generals_all_3000.json 의 최댓값 999) */
export const STAT_GAUGE_MAX = 999;
/** 원본 가상 해상도 → 이 프로젝트 화면 확대율. 본문 최소 글자(15px)가 겹치지 않는 값. */
export const OFFICER_DETAIL_SCALE = 1.3;

export interface OfficerDetailLayout {
  windowSize: { w: number; h: number };
  portrait: OssRect;
  nameAt: { x: number; y: number };
  hanjaAt: { x: number; y: number };
  substituteTagAt: { x: number; y: number };
  /** 오른쪽 정보 열의 머리 줄들 (직업, 출신) */
  headerLines: Array<{ x: number; y: number; w: number }>;
  statRows: Array<{ label: { x: number; y: number }; valueRight: number; gauge: OssRect }>;
}

/** 능력치 줄 수(statCount)에 맞춘 원본 좌표계 레이아웃. */
export function buildOfficerDetailLayout(statCount: number): OfficerDetailLayout {
  const infoRight = INFO_COLUMN_X + INFO_COLUMN_W;
  const statRows = Array.from({ length: statCount }, (_, index) => {
    const rowY = STAT_BLOCK_Y + index * STAT_ROW_STEP;
    return {
      label: { x: INFO_COLUMN_X, y: rowY },
      valueRight: infoRight,
      gauge: {
        x: INFO_COLUMN_X + GAUGE_SIDE_INSET,
        y: rowY + GAUGE_Y_OFFSET,
        w: INFO_COLUMN_W - GAUGE_SIDE_INSET * 2,
        h: GAUGE_HEIGHT,
      },
    };
  });
  const lowestContentY = Math.max(
    SUBSTITUTE_TAG_Y + STAT_ROW_STEP,
    STAT_BLOCK_Y + statCount * STAT_ROW_STEP,
  );
  return {
    windowSize: { w: infoRight + PADDING, h: lowestContentY + PADDING },
    portrait: { x: PADDING, y: PADDING, w: PORTRAIT_W, h: PORTRAIT_H },
    nameAt: { x: PADDING, y: NAME_Y },
    hanjaAt: { x: PADDING, y: HANJA_Y },
    substituteTagAt: { x: PADDING, y: SUBSTITUTE_TAG_Y },
    headerLines: [0, 1].map((line) => ({
      x: INFO_COLUMN_X,
      y: HEADER_Y + line * HEADER_LINE_STEP,
      w: INFO_COLUMN_W,
    })),
    statRows,
  };
}

/** 원본 좌표(좌상단, y 아래) → Cocos 로컬 좌표(창 중심, y 위). rect 는 중심점을 돌려준다. */
export function ossRectCenterToLocal(
  rect: OssRect,
  windowSize: { w: number; h: number },
  scale: number,
): { x: number; y: number } {
  return {
    x: (rect.x + rect.w / 2 - windowSize.w / 2) * scale,
    y: (windowSize.h / 2 - (rect.y + rect.h / 2)) * scale,
  };
}

/** 점(좌측 정렬 텍스트의 좌측·세로 중앙) 변환. lineHeight 는 원본 좌표 단위. */
export function ossPointToLocal(
  point: { x: number; y: number },
  lineHeight: number,
  windowSize: { w: number; h: number },
  scale: number,
): { x: number; y: number } {
  return {
    x: (point.x - windowSize.w / 2) * scale,
    y: (windowSize.h / 2 - (point.y + lineHeight / 2)) * scale,
  };
}

/** value/max 를 0..1 로 제한 (max<=0 이거나 NaN 이면 0). bars.rs::ratio 와 같다. */
export function gaugeRatio(value: number, max: number): number {
  if (!(max > 0) || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value / max));
}

/** bars.rs 의 Hp 막대 색: 50% 초과 초록, 25% 초과 노랑, 그 이하 빨강. */
export function gaugeColorForRatio(ratio: number): number {
  if (ratio > 0.5) {
    return OSS_COLORS.gaugeHigh;
  }
  return ratio > 0.25 ? OSS_COLORS.gaugeMid : OSS_COLORS.gaugeLow;
}

/** 0xRRGGBB 두 색을 t(0..1) 로 보간. */
export function lerpHexColor(from: number, to: number, t: number): number {
  const channel = (shift: number): number => {
    const a = (from >> shift) & 0xff;
    const b = (to >> shift) & 0xff;
    return Math.round(a + (b - a) * t);
  };
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/** 각 채널에 factor(0..1)를 곱해 어둡게 만든다. */
export function darkenHexColor(hex: number, factor: number): number {
  const channel = (shift: number): number => Math.round(((hex >> shift) & 0xff) * factor);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/** 세로 그라데이션을 `bands` 개의 단색 띠로 근사한다(Graphics 는 그라데이션이 없다). */
export function verticalGradientBands(topHex: number, bottomHex: number, bands: number): number[] {
  const count = Math.max(1, Math.floor(bands));
  if (count === 1) {
    return [topHex];
  }
  return Array.from({ length: count }, (_, i) => lerpHexColor(topHex, bottomHex, i / (count - 1)));
}