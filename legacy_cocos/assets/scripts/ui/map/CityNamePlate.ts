/** Shared plate sizing (no Cocos deps — safe for Node tests). */

/**
 * Base label size before mapScale compensation (previous base 10 → ×1.5).
 * Runtime: Math.max(CITY_LABEL_FONT_MIN, round(CITY_LABEL_FONT_BASE / max(scale, 0.45))).
 */
export const CITY_LABEL_FONT_BASE = 15;
export const CITY_LABEL_FONT_MIN = 12;
export const CITY_LABEL_FONT_DEFAULT = 17;

export function cityNamePlateSize(
  name: string,
  fontSize: number,
): { width: number; height: number } {
  return {
    width: Math.max(48, Math.round(name.length * fontSize * 0.95 + 16)),
    height: fontSize + 10,
  };
}
