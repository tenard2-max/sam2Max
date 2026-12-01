/**
 * Guide / info box text layout rules (cc-free so unit tests can import).
 * Text must clear panel chrome; LEFT + CENTER; 10 size tiers by content length.
 *
 * B3 fantasy box: side silver sits ~10–13px from the outer edge (fill starts ~13).
 * The 9-slice corner inset (28) is NOT added on top — that over-pads.
 * Outer padding = chrome (~10) + air (≥10) → 20 so the fill-edge gap is ≥10.
 */

/**
 * Global text inset from the outer edge of a window/box (px).
 * Minimum requirement is 10; 20 clears fantasy side silver with ≥10 air inside the fill.
 */
export const UI_TEXT_INSET = 20;

/** @deprecated Use UI_TEXT_INSET — kept as alias for existing call sites / tests. */
export const INFO_BOX_TEXT_PADDING = UI_TEXT_INSET;

/**
 * Absolute floor for any text↔edge gap (px). Compact controls (rail/tabs)
 * may use this when UI_TEXT_INSET would collapse the content area.
 */
export const UI_TEXT_INSET_MIN = 10;

/**
 * Global minimum font size (px). Body labels (e.g. CityPop "인구") and all
 * HUD/rail/button text must be ≥ this. Never shrink below — grow the box instead.
 * Value = prior floor 14 + 1pt (user bump).
 */
export const UI_FONT_MIN = 15;

/** Panel / section titles (city name, stub title, WorldSelect title plate). */
export const UI_FONT_TITLE = 18;

/** Default body copy size (≥ UI_FONT_MIN). */
export const UI_FONT_BODY = 15;

/** Clamp a requested font size up to the global floor (never shrink). */
export function resolveUiFontSize(requested: number, floor = UI_FONT_MIN): number {
  const n = Number.isFinite(requested) ? Math.floor(requested) : floor;
  return Math.max(floor, n);
}

/**
 * Pick usable padding for a box of the given size.
 * Always ≥ UI_TEXT_INSET_MIN; prefers UI_TEXT_INSET when the box is large enough.
 */
export function resolveUiTextInset(
  boxW: number,
  boxH: number,
  preferred = UI_TEXT_INSET,
): number {
  const room = Math.min(boxW, boxH);
  // Leave at least ~font-sized content strip after 2× padding.
  const maxPad = Math.max(UI_TEXT_INSET_MIN, Math.floor(room / 2) - 6);
  return Math.max(UI_TEXT_INSET_MIN, Math.min(preferred, maxPad));
}

export type InfoBoxTierId =
  | 'XS'
  | 'S'
  | 'M'
  | 'L'
  | 'XL'
  | '2XL'
  | '3XL'
  | '4XL'
  | '5XL'
  | 'XXL';

export interface InfoBoxSizeTier {
  id: InfoBoxTierId;
  /** Outer box width (px). */
  w: number;
  /** Outer box height (px). */
  h: number;
}

/**
 * Ten fixed size tiers for guide/info boxes (short text → smaller tier).
 * Content area = (w|h) − 2×UI_TEXT_INSET.
 */
export const INFO_BOX_SIZE_TIERS: readonly InfoBoxSizeTier[] = [
  { id: 'XS', w: 220, h: 100 },
  { id: 'S', w: 280, h: 130 },
  { id: 'M', w: 340, h: 170 },
  { id: 'L', w: 400, h: 210 },
  { id: 'XL', w: 460, h: 250 },
  { id: '2XL', w: 500, h: 290 },
  { id: '3XL', w: 540, h: 330 },
  { id: '4XL', w: 580, h: 370 },
  { id: '5XL', w: 620, h: 420 },
  { id: 'XXL', w: 660, h: 480 },
] as const;

export interface TextContentMetrics {
  chars: number;
  lines: number;
  /** Estimated pixel width of the widest line. */
  maxLineWidth: number;
  /** Estimated pixel height of the block. */
  blockHeight: number;
}

/** Rough CJK-aware width estimate (no canvas measure). */
export function estimateCharWidth(ch: string, fontSize: number): number {
  if (!ch) {
    return 0;
  }
  const code = ch.codePointAt(0) ?? 0;
  if (
    (code >= 0x1100 && code <= 0x11ff)
    || (code >= 0x3130 && code <= 0x318f)
    || (code >= 0xac00 && code <= 0xd7a3)
    || (code >= 0x3000 && code <= 0x9fff)
    || (code >= 0xff00 && code <= 0xffef)
  ) {
    return fontSize;
  }
  if (code <= 0x7f) {
    return fontSize * 0.55;
  }
  return fontSize * 0.75;
}

export function measureInfoBoxText(
  text: string,
  fontSize: number,
  lineHeight = fontSize * 1.35,
): TextContentMetrics {
  const raw = text ?? '';
  const lines = raw.length === 0 ? [''] : raw.split('\n');
  let maxLineWidth = 0;
  let chars = 0;
  for (const line of lines) {
    chars += line.length;
    let w = 0;
    for (const ch of line) {
      w += estimateCharWidth(ch, fontSize);
    }
    if (w > maxLineWidth) {
      maxLineWidth = w;
    }
  }
  return {
    chars,
    lines: lines.length,
    maxLineWidth,
    blockHeight: Math.max(lineHeight, lines.length * lineHeight),
  };
}

export function contentFitsTier(
  tier: InfoBoxSizeTier,
  metrics: TextContentMetrics,
  padding = UI_TEXT_INSET,
): boolean {
  const innerW = tier.w - padding * 2;
  const innerH = tier.h - padding * 2;
  return metrics.maxLineWidth <= innerW + 0.5 && metrics.blockHeight <= innerH + 0.5;
}

/** Pick the smallest tier that fits the text; falls back to XXL. */
export function selectInfoBoxTier(
  text: string,
  fontSize = UI_FONT_MIN,
  padding = UI_TEXT_INSET,
): InfoBoxSizeTier {
  const metrics = measureInfoBoxText(text, fontSize);
  for (const tier of INFO_BOX_SIZE_TIERS) {
    if (contentFitsTier(tier, metrics, padding)) {
      return tier;
    }
  }
  return INFO_BOX_SIZE_TIERS[INFO_BOX_SIZE_TIERS.length - 1];
}

export function infoBoxInnerSize(
  tier: InfoBoxSizeTier,
  padding = UI_TEXT_INSET,
): { w: number; h: number } {
  return {
    w: Math.max(1, tier.w - padding * 2),
    h: Math.max(1, tier.h - padding * 2),
  };
}

/** Layout numbers for LEFT+CENTER inset text inside a box. */
export function infoBoxLabelLayout(
  boxW: number,
  boxH: number,
  opts?: {
    padding?: number;
    extraLeft?: number;
    centerY?: number;
  },
): { x: number; y: number; w: number; h: number } {
  const padding = opts?.padding ?? resolveUiTextInset(boxW, boxH);
  const extraLeft = opts?.extraLeft ?? 0;
  const centerY = opts?.centerY ?? 0;
  return {
    x: -boxW / 2 + padding + extraLeft,
    y: centerY,
    w: Math.max(1, boxW - padding * 2 - extraLeft),
    h: Math.max(1, boxH - padding * 2),
  };
}

/** Assert helpers for unit tests (no Cocos). */
export function assertInfoBoxPadding(
  boxW: number,
  boxH: number,
  labelLocalX: number,
  labelW: number,
  labelH: number,
  padding = UI_TEXT_INSET,
): boolean {
  const left = labelLocalX;
  const right = labelLocalX + labelW;
  const top = labelH / 2;
  const bottom = -labelH / 2;
  return (
    left >= -boxW / 2 + padding - 0.01
    && right <= boxW / 2 - padding + 0.01
    && top <= boxH / 2 - padding + 0.01
    && bottom >= -boxH / 2 + padding - 0.01
  );
}
