/**
 * Origin affinity 0–100 from stable hash of origin strings (no DB 상성 field).
 * Same origin → 100.
 */
export function originHash00to99(origin: string): number {
  const s = origin || '';
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 100;
}

export function affinity01(originA: string, originB: string): number {
  if (originA === originB && originA.length > 0) {
    return 100;
  }
  return 100 - Math.abs(originHash00to99(originA) - originHash00to99(originB));
}

/** Resolve display origin: 국적 → 출처 → 대륙 style fields already normalized to `origin`. */
export function resolveOriginLabel(
  general: { origin?: string; nationality?: string; source?: string; continent?: string },
  unknown = '미분류',
): string {
  return (
    general.origin
    || general.nationality
    || general.source
    || general.continent
    || unknown
  );
}
