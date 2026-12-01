import { cityNamePlateSize } from './CityNamePlate';

export interface LabelLayoutCity {
  code: string;
  name: string;
  center: { x: number; y: number };
  /** Higher placed first and prefers staying near territory center. */
  priority: number;
}

export interface LabelPlacement {
  code: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Optional soft bounds — plates prefer staying inside (right-edge bias). */
export interface LabelLayoutBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface Box {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

function toBox(x: number, y: number, w: number, h: number, pad: number): Box {
  return {
    left: x - w / 2 - pad,
    right: x + w / 2 + pad,
    bottom: y - h / 2 - pad,
    top: y + h / 2 + pad,
  };
}

function overlaps(a: Box, b: Box): boolean {
  return !(a.right <= b.left || a.left >= b.right || a.top <= b.bottom || a.bottom >= b.top);
}

function fitsBounds(box: Box, bounds: LabelLayoutBounds | null | undefined): boolean {
  if (!bounds) {
    return true;
  }
  return (
    box.left >= bounds.minX
    && box.right <= bounds.maxX
    && box.bottom >= bounds.minY
    && box.top <= bounds.maxY
  );
}

function clampCenter(
  x: number,
  y: number,
  w: number,
  h: number,
  pad: number,
  bounds: LabelLayoutBounds | null | undefined,
): { x: number; y: number } {
  if (!bounds) {
    return { x, y };
  }
  const halfW = w / 2 + pad;
  const halfH = h / 2 + pad;
  return {
    x: Math.min(bounds.maxX - halfW, Math.max(bounds.minX + halfW, x)),
    y: Math.min(bounds.maxY - halfH, Math.max(bounds.minY + halfH, y)),
  };
}

/**
 * Angle bias for cities near the right edge: prefer left / vertical first
 * so plates do not stack past the map's eastern silhouette.
 */
function candidateAngles(ring: number, rightEdgeBias: number): number[] {
  if (ring === 0) {
    return [0];
  }
  const count = Math.max(12, ring * 12);
  const raw: number[] = [];
  for (let i = 0; i < count; i += 1) {
    raw.push((i / count) * Math.PI * 2);
  }
  if (rightEdgeBias <= 0.05) {
    return raw;
  }
  // Prefer π (left), then ±vertical, then others — scored by leftward component.
  return raw.sort((a, b) => {
    const score = (ang: number) =>
      -Math.cos(ang) * (1 + rightEdgeBias * 2) + Math.abs(Math.sin(ang)) * 0.15;
    return score(a) - score(b);
  });
}

function tryPlace(
  x: number,
  y: number,
  w: number,
  h: number,
  pad: number,
  boxes: Box[],
  bounds: LabelLayoutBounds | null,
  enforceBounds: boolean,
): { x: number; y: number } | null {
  const clamped = enforceBounds ? clampCenter(x, y, w, h, pad, bounds) : { x, y };
  const box = toBox(clamped.x, clamped.y, w, h, pad);
  if (enforceBounds && !fitsBounds(box, bounds)) {
    return null;
  }
  if (boxes.some((b) => overlaps(box, b))) {
    return null;
  }
  return clamped;
}

/**
 * Place city name plates without AABB overlap.
 * Priority cities keep closer to territory centers; others spiral outward.
 * Near the right bound, candidates prefer left/vertical offsets and soft clamp.
 * Tuned for WORLD_HEX_SIZE×2 (wider centers + larger search radius).
 */
export function resolveCityLabelPlacements(
  cities: LabelLayoutCity[],
  fontSize: number,
  pad = 8,
  bounds: LabelLayoutBounds | null = null,
): LabelPlacement[] {
  const ordered = cities
    .map((c) => ({
      ...c,
      ...cityNamePlateSize(c.name, fontSize),
    }))
    .sort((a, b) => {
      if (b.priority !== a.priority) {
        return b.priority - a.priority;
      }
      // Longer names first (harder).
      if (b.width !== a.width) {
        return b.width - a.width;
      }
      // Rightmost cities earlier so they claim inward slots first.
      if (a.center.x !== b.center.x) {
        return b.center.x - a.center.x;
      }
      return a.code.localeCompare(b.code);
    });

  const placed: LabelPlacement[] = [];
  const boxes: Box[] = [];
  // Hex×2 world: larger step keeps plates clear even when centers cluster.
  const step = Math.max(28, Math.round(fontSize * 1.75 + 12));
  const spanX = bounds ? Math.max(1, bounds.maxX - bounds.minX) : 1;
  const maxRing = 96;

  for (const city of ordered) {
    let chosen: { x: number; y: number } | null = null;
    const rightEdgeBias = bounds
      ? Math.max(0, (city.center.x - bounds.minX) / spanX - 0.5) / 0.5
      : 0;

    for (let ring = 0; ring <= maxRing && !chosen; ring += 1) {
      const angles = candidateAngles(ring, rightEdgeBias);
      for (const angle of angles) {
        const dist = ring * step;
        let x = city.center.x + Math.cos(angle) * dist;
        let y = city.center.y + Math.sin(angle) * dist;
        if (rightEdgeBias > 0.15 && ring > 0) {
          x -= rightEdgeBias * step * 0.45;
        }
        chosen = tryPlace(x, y, city.width, city.height, pad, boxes, bounds, true);
        if (chosen) {
          boxes.push(toBox(chosen.x, chosen.y, city.width, city.height, pad));
          break;
        }
      }
    }
    if (!chosen) {
      // Column / row sweep with bounds.
      for (let k = 1; k <= 160 && !chosen; k += 1) {
        const tryPts = [
          { x: city.center.x - k * step, y: city.center.y },
          { x: city.center.x - k * step, y: city.center.y + step },
          { x: city.center.x - k * step, y: city.center.y - step },
          { x: city.center.x + k * step * 0.35, y: city.center.y + k * step },
          { x: city.center.x + k * step * 0.35, y: city.center.y - k * step },
          { x: city.center.x, y: city.center.y + k * step },
          { x: city.center.x, y: city.center.y - k * step },
        ];
        for (const pt of tryPts) {
          chosen = tryPlace(pt.x, pt.y, city.width, city.height, pad, boxes, bounds, true);
          if (chosen) {
            boxes.push(toBox(chosen.x, chosen.y, city.width, city.height, pad));
            break;
          }
        }
      }
    }
    if (!chosen) {
      // Soft bounds were too tight — search again without clamp (overlap=0 first).
      for (let ring = 0; ring <= maxRing && !chosen; ring += 1) {
        const angles = candidateAngles(ring, Math.max(rightEdgeBias, 0.4));
        for (const angle of angles) {
          const dist = ring * step;
          const x = city.center.x + Math.cos(angle) * dist - step * 0.5;
          const y = city.center.y + Math.sin(angle) * dist;
          chosen = tryPlace(x, y, city.width, city.height, pad, boxes, null, false);
          if (chosen) {
            boxes.push(toBox(chosen.x, chosen.y, city.width, city.height, pad));
            break;
          }
        }
      }
    }
    if (!chosen) {
      // Guaranteed unique slot left of center — never clamp into an occupied cell.
      for (let k = 1; k <= 400 && !chosen; k += 1) {
        const x = city.center.x - k * step;
        const y = city.center.y + ((placed.length + k) % 5 - 2) * step * 0.55;
        chosen = tryPlace(x, y, city.width, city.height, pad, boxes, null, false);
        if (chosen) {
          boxes.push(toBox(chosen.x, chosen.y, city.width, city.height, pad));
        }
      }
    }
    if (!chosen) {
      // Absolute last resort (should be unreachable for normal city counts).
      const x = city.center.x - (maxRing + 2 + placed.length) * step;
      const y = city.center.y + placed.length * step;
      chosen = { x, y };
      boxes.push(toBox(chosen.x, chosen.y, city.width, city.height, pad));
    }
    placed.push({
      code: city.code,
      x: chosen.x,
      y: chosen.y,
      width: city.width,
      height: city.height,
    });
  }
  return placed;
}

/** True when every pair of placements is non-overlapping (with pad). */
export function labelPlacementsOverlapFree(
  placements: LabelPlacement[],
  pad = 3,
): boolean {
  const boxes = placements.map((p) => toBox(p.x, p.y, p.width, p.height, pad));
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      if (overlaps(boxes[i], boxes[j])) {
        return false;
      }
    }
  }
  return true;
}

/** Count overlapping pairs (for diagnostics / right-edge reports). */
export function countLabelPlacementOverlaps(
  placements: LabelPlacement[],
  pad = 3,
): number {
  const boxes = placements.map((p) => toBox(p.x, p.y, p.width, p.height, pad));
  let n = 0;
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      if (overlaps(boxes[i], boxes[j])) {
        n += 1;
      }
    }
  }
  return n;
}

export function labelPriorityForBorder(
  kind: 'own' | 'neutral' | 'enemy',
): number {
  if (kind === 'own') {
    return 3;
  }
  if (kind === 'enemy') {
    return 2;
  }
  return 1;
}

/**
 * Soft layout bounds from city centers.
 * Hex×2 → wider margin so eastern plates can slide inland without stacking.
 */
export function boundsFromCityCenters(
  centers: { x: number; y: number }[],
  fontSize: number,
): LabelLayoutBounds | null {
  if (centers.length === 0) {
    return null;
  }
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const c of centers) {
    minX = Math.min(minX, c.x);
    maxX = Math.max(maxX, c.x);
    minY = Math.min(minY, c.y);
    maxY = Math.max(maxY, c.y);
  }
  const margin = Math.max(180, fontSize * 14);
  const rightPad = Math.max(260, fontSize * 20);
  return {
    minX: minX - margin,
    maxX: maxX + rightPad,
    minY: minY - margin,
    maxY: maxY + margin,
  };
}
