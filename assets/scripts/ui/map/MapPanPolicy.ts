/**
 * Pure pan gate for MapScene pointer paths (DOM bridge + MapRoot mouse/touch).
 * Hover / cursor move without an active press must never translate the map.
 */
export function shouldApplyMapPan(pointerDown: boolean, mouseButtons?: number): boolean {
  if (!pointerDown) {
    return false;
  }
  // When MouseEvent.buttons is known, primary must still be held (lost mouseup).
  if (typeof mouseButtons === 'number' && (mouseButtons & 1) === 0) {
    return false;
  }
  return true;
}
