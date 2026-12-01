import { loadJson } from '../../data/JsonRepository';

/** B3 Fantasy UI Box tokens for city-territory hex clusters (color + silver outline). */
export interface FantasyBoxTokens {
  /** Mahogany / burnt-sienna center fill. */
  fill: string;
  /** Darker mahogany for base mix. */
  fillDark: string;
  /** Bright silver outer rim. */
  borderOuter: string;
  /** Recessed steel mid rim. */
  borderMid: string;
  /** Bright silver inner rim. */
  borderInner: string;
  /** Selected-city outer silver (brighter). */
  selectedOuter: string;
  selectedMid: string;
  selectedInner: string;
  /** 0..1 blend of faction color onto mahogany. */
  factionTint: number;
  /** 0..1 extra blend of ownership border onto fill. */
  ownershipTint: number;
}

export interface MapUiConfig {
  /** Unowned / vacant city hex fill (orange). */
  neutralColor: string;
  /** Explicit alias for vacant fill; kept in sync with neutralColor. */
  neutralFill: string;
  factionColors: Record<string, string>;
  fallbackFactionColors: string[];
  /** Player-owned city perimeter / name color. */
  ownBorder: string;
  /** Unowned / vacant city perimeter / name color (yellow). */
  neutralBorder: string;
  /** Other faction city perimeter / name color. */
  enemyBorder: string;
  /** Shared city name plate fill (white). */
  namePlateBg: string;
  /** B3 Fantasy UI Box fill/border tokens for city hex clusters. */
  fantasyBox: FantasyBoxTokens;
  statGaugeMax: number;
  commandTypes: string[];
  /** Exactly 5 domestic menu commands for city UI. */
  domesticCommands: string[];
  /** Optional face colors keyed by domestic command type. */
  domesticColors: Record<string, string>;
}

const DEFAULT_DOMESTIC_COMMANDS = [
  '농업개발',
  '상업개발',
  '방어강화',
  '징병',
  '등용',
];

const DEFAULT_OWN_BORDER = '#2ecc71';
/** Yellow-gold: readable on white plates, distinct from orange fill. */
const DEFAULT_NEUTRAL_BORDER = '#d4af37';
const DEFAULT_NEUTRAL_FILL = '#e67e22';
const DEFAULT_ENEMY_BORDER = '#e74c3c';
const DEFAULT_NAME_PLATE_BG = '#f3e6c8';

/** Defaults match Rtk14UiTheme B3 Fantasy UI Box (CC0) palette. */
export const DEFAULT_FANTASY_BOX: FantasyBoxTokens = {
  fill: '#ab4223',
  fillDark: '#5a2818',
  borderOuter: '#f0f0f0',
  borderMid: '#6e6e6e',
  borderInner: '#d8d8d8',
  selectedOuter: '#ffffff',
  selectedMid: '#8a8a8a',
  selectedInner: '#f5f5f5',
  factionTint: 0.22,
  ownershipTint: 0.12,
};

export type CityBorderKind = 'own' | 'neutral' | 'enemy';

let cached: MapUiConfig | null = null;

function clamp01(n: number): number {
  if (Number.isNaN(n)) {
    return 0;
  }
  return Math.max(0, Math.min(1, n));
}

function mergeFantasyBox(raw?: Partial<FantasyBoxTokens> | null): FantasyBoxTokens {
  const src = raw ?? {};
  return {
    fill: src.fill ?? DEFAULT_FANTASY_BOX.fill,
    fillDark: src.fillDark ?? DEFAULT_FANTASY_BOX.fillDark,
    borderOuter: src.borderOuter ?? DEFAULT_FANTASY_BOX.borderOuter,
    borderMid: src.borderMid ?? DEFAULT_FANTASY_BOX.borderMid,
    borderInner: src.borderInner ?? DEFAULT_FANTASY_BOX.borderInner,
    selectedOuter: src.selectedOuter ?? DEFAULT_FANTASY_BOX.selectedOuter,
    selectedMid: src.selectedMid ?? DEFAULT_FANTASY_BOX.selectedMid,
    selectedInner: src.selectedInner ?? DEFAULT_FANTASY_BOX.selectedInner,
    factionTint: clamp01(src.factionTint ?? DEFAULT_FANTASY_BOX.factionTint),
    ownershipTint: clamp01(src.ownershipTint ?? DEFAULT_FANTASY_BOX.ownershipTint),
  };
}

function parseRgb(hex: string): { r: number; g: number; b: number } {
  const raw = hex.replace('#', '');
  const n = parseInt(raw, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    `#${clamp(r).toString(16).padStart(2, '0')}`
    + `${clamp(g).toString(16).padStart(2, '0')}`
    + `${clamp(b).toString(16).padStart(2, '0')}`
  );
}

function lerpHex(a: string, b: string, t: number): string {
  const pa = parseRgb(a);
  const pb = parseRgb(b);
  const u = clamp01(t);
  return toHex(
    pa.r + (pb.r - pa.r) * u,
    pa.g + (pb.g - pa.g) * u,
    pa.b + (pb.b - pa.b) * u,
  );
}

/**
 * Legacy helper kept for tests / experiments — city territory fill uses raw
 * faction / neutral colors again; only the exterior outline stays B3 silver.
 */
export function fantasyTerritoryFill(
  factionColorHex: string,
  ownershipBorderHex: string,
  tokens: FantasyBoxTokens = DEFAULT_FANTASY_BOX,
): string {
  const mahogany = lerpHex(tokens.fillDark, tokens.fill, 0.62);
  const withFaction = lerpHex(mahogany, factionColorHex, tokens.factionTint);
  return lerpHex(withFaction, ownershipBorderHex, tokens.ownershipTint);
}

export async function loadMapUiConfig(): Promise<MapUiConfig> {
  if (cached) {
    return cached;
  }
  const raw = await loadJson<Partial<MapUiConfig> & {
    neutralColor?: string;
    neutralFill?: string;
    factionColors: Record<string, string>;
    fallbackFactionColors: string[];
    fantasyBox?: Partial<FantasyBoxTokens>;
    statGaugeMax: number;
    commandTypes: string[];
    domesticCommands?: string[];
    domesticColors?: Record<string, string>;
  }>('ui_map.json');
  const domesticCommands = (
    raw.domesticCommands && raw.domesticCommands.length > 0
      ? raw.domesticCommands
      : DEFAULT_DOMESTIC_COMMANDS
  ).slice();
  const neutralFill =
    raw.neutralFill ?? raw.neutralColor ?? DEFAULT_NEUTRAL_FILL;
  cached = {
    ...raw,
    neutralColor: neutralFill,
    neutralFill,
    ownBorder: raw.ownBorder ?? DEFAULT_OWN_BORDER,
    neutralBorder: raw.neutralBorder ?? DEFAULT_NEUTRAL_BORDER,
    enemyBorder: raw.enemyBorder ?? DEFAULT_ENEMY_BORDER,
    namePlateBg: raw.namePlateBg ?? DEFAULT_NAME_PLATE_BG,
    fantasyBox: mergeFantasyBox(raw.fantasyBox),
    domesticCommands,
    domesticColors: raw.domesticColors ?? {},
  };
  return cached;
}

export function resetMapUiConfigCache(): void {
  cached = null;
}

export function factionColor(config: MapUiConfig, factionId: string | null): string {
  if (!factionId) {
    return config.neutralFill ?? config.neutralColor;
  }
  if (config.factionColors[factionId]) {
    return config.factionColors[factionId];
  }
  const idx = Math.abs(hashString(factionId)) % config.fallbackFactionColors.length;
  return config.fallbackFactionColors[idx];
}

/** Relation of a city owner to the human player faction. */
export function cityBorderKind(
  cityFactionId: string | null,
  playerFactionId: string,
): CityBorderKind {
  if (!cityFactionId) {
    return 'neutral';
  }
  if (cityFactionId === playerFactionId) {
    return 'own';
  }
  return 'enemy';
}

export function cityBorderColor(config: MapUiConfig, kind: CityBorderKind): string {
  if (kind === 'own') {
    return config.ownBorder;
  }
  if (kind === 'neutral') {
    return config.neutralBorder;
  }
  return config.enemyBorder;
}

function hashString(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) {
    h = (h * 31 + value.charCodeAt(i)) | 0;
  }
  return h;
}
