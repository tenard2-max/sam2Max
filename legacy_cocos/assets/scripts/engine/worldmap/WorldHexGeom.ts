import { HexCoord } from '../hex/HexGrid';

const SQRT3 = Math.sqrt(3);

/** Pointy-top axial → pixel (origin at hex 0,0 center). */
export function hexToPixel(h: HexCoord, size: number): { x: number; y: number } {
  const x = size * (SQRT3 * h.q + (SQRT3 / 2) * h.r);
  const y = size * ((3 / 2) * h.r);
  return { x, y };
}

/** Pixel → fractional axial, then cube-round to nearest hex. */
export function pixelToHex(x: number, y: number, size: number): HexCoord {
  const q = ((SQRT3 / 3) * x - (1 / 3) * y) / size;
  const r = ((2 / 3) * y) / size;
  return axialRound(q, r);
}

export function axialRound(q: number, r: number): HexCoord {
  const x = q;
  const z = r;
  const y = -x - z;
  let rx = Math.round(x);
  let ry = Math.round(y);
  let rz = Math.round(z);
  const xDiff = Math.abs(rx - x);
  const yDiff = Math.abs(ry - y);
  const zDiff = Math.abs(rz - z);
  if (xDiff > yDiff && xDiff > zDiff) {
    rx = -ry - rz;
  } else if (yDiff > zDiff) {
    ry = -rx - rz;
  } else {
    rz = -rx - ry;
  }
  return { q: rx, r: rz };
}

/** Six corner offsets for a pointy-top hex polygon (local space). */
export function hexCornerOffsets(size: number): Array<{ x: number; y: number }> {
  const corners: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    corners.push({ x: size * Math.cos(angle), y: size * Math.sin(angle) });
  }
  return corners;
}

export function averagePixel(
  hexes: HexCoord[],
  size: number,
): { x: number; y: number } {
  if (hexes.length === 0) {
    return { x: 0, y: 0 };
  }
  let sx = 0;
  let sy = 0;
  for (const h of hexes) {
    const p = hexToPixel(h, size);
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / hexes.length, y: sy / hexes.length };
}
