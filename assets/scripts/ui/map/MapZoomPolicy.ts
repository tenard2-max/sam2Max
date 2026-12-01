/**
 * Pure zoom helpers for MapScene (wheel + pinch).
 * Shared by web-desktop and Android APK paths.
 */

export const MAP_SCALE_MIN = 0.35;
export const MAP_SCALE_MAX = 2.5;
/** Multiplicative step per wheel notch (Cocos scrollY > 0 → zoom in). */
export const MAP_WHEEL_ZOOM_FACTOR = 1.08;

export function clampMapScale(scale: number): number {
  if (!Number.isFinite(scale)) {
    return 1;
  }
  return Math.min(MAP_SCALE_MAX, Math.max(MAP_SCALE_MIN, scale));
}

/** Cocos MOUSE_WHEEL: positive scrollY zooms in. */
export function wheelZoomFactorFromScrollY(scrollY: number): number {
  if (!scrollY) {
    return 1;
  }
  return scrollY > 0 ? MAP_WHEEL_ZOOM_FACTOR : 1 / MAP_WHEEL_ZOOM_FACTOR;
}

/**
 * DOM / Playwright wheel: positive deltaY = scroll down → zoom out
 * (opposite sign convention from Cocos getScrollY).
 */
export function wheelZoomFactorFromDomDeltaY(deltaY: number): number {
  if (!deltaY) {
    return 1;
  }
  return deltaY < 0 ? MAP_WHEEL_ZOOM_FACTOR : 1 / MAP_WHEEL_ZOOM_FACTOR;
}

export function applyZoomFactor(currentScale: number, factor: number): number {
  if (!Number.isFinite(factor) || factor <= 0) {
    return clampMapScale(currentScale);
  }
  return clampMapScale(currentScale * factor);
}

/** Pinch distance ratio; 1 when inputs are invalid. */
export function pinchZoomFactor(prevDistance: number, nextDistance: number): number {
  if (!(prevDistance > 0) || !(nextDistance > 0) || !Number.isFinite(prevDistance) || !Number.isFinite(nextDistance)) {
    return 1;
  }
  return nextDistance / prevDistance;
}

/**
 * Keep the world point under `pivot` fixed when scale changes
 * (cursor- / pinch-midpoint-centered zoom).
 */
export function zoomRootPosition(
  rootX: number,
  rootY: number,
  oldScale: number,
  newScale: number,
  pivotX: number,
  pivotY: number,
): { x: number; y: number } {
  if (!(oldScale > 0) || oldScale === newScale) {
    return { x: rootX, y: rootY };
  }
  const ratio = newScale / oldScale;
  return {
    x: pivotX - (pivotX - rootX) * ratio,
    y: pivotY - (pivotY - rootY) * ratio,
  };
}

export function touchDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function touchMidpoint(
  a: { x: number; y: number },
  b: { x: number; y: number },
): { x: number; y: number } {
  return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
}
