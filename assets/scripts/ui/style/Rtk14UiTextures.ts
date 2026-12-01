import { Graphics, Layers, Node, Sprite, SpriteFrame, UITransform, resources } from 'cc';

/**
 * Strategy HUD textures under resources/textures/ui
 * B3 Fantasy UI Box (CC0, StumpyStrust / OpenGameArt) + Twemoji icons.
 *
 * Creator paths: textures/ui/<name>/spriteFrame
 * Fantasy box: textures/ui/fantasy_box/box_normal (and hover/select)
 */
export const RTK14_UI_TEXTURE_KEYS = [
  'parchment_panel',
  'gold_frame',
  'thick_frame',
  'portrait_ring',
  'menu_slat',
  'proceed_disc',
  'dark_panel',
  'rail_slot',
  'rail_slot_sel',
  'minimap_frame',
  'icon_gold',
  'icon_food',
  'icon_orders',
  'icon_cmd_appoint',
  'icon_cmd_march',
  'icon_cmd_diplo',
  'icon_cmd_recruit',
  'icon_cmd_info',
  'icon_cmd_log',
  'icon_close',
  'panel_header',
  'icon_header_castle',
  'icon_header_books',
  /** B3 Fantasy UI Box (CC0) — silver filigree + dark red fill */
  'fantasy_box_normal',
  'fantasy_box_hover',
  'fantasy_box_select',
] as const;

export type Rtk14UiTextureKey = (typeof RTK14_UI_TEXTURE_KEYS)[number];

export type FantasyBoxVariant = 'normal' | 'hover' | 'select';

const FANTASY_BOX_KEY: Record<FantasyBoxVariant, Rtk14UiTextureKey> = {
  normal: 'fantasy_box_normal',
  hover: 'fantasy_box_hover',
  select: 'fantasy_box_select',
};

/** Cocos resources path override for nested fantasy_box assets. */
const TEXTURE_RESOURCE_PATH: Partial<Record<Rtk14UiTextureKey, string>> = {
  fantasy_box_normal: 'textures/ui/fantasy_box/box_normal',
  fantasy_box_hover: 'textures/ui/fantasy_box/box_hover',
  fantasy_box_select: 'textures/ui/fantasy_box/box_select',
};

/** 9-slice insets matching ornate silver corners on 128×128 source. */
export const FANTASY_BOX_SLICE_INSET = 28;

const cache: Partial<Record<Rtk14UiTextureKey, SpriteFrame>> = {};
let loadPromise: Promise<Record<Rtk14UiTextureKey, boolean>> | null = null;

export function getRtk14UiTexture(key: Rtk14UiTextureKey): SpriteFrame | null {
  return cache[key] ?? null;
}

export function rtk14UiTexturesReady(): boolean {
  return RTK14_UI_TEXTURE_KEYS.every((k) => !!cache[k]);
}

function resourceBasePath(key: Rtk14UiTextureKey): string {
  return TEXTURE_RESOURCE_PATH[key] ?? `textures/ui/${key}`;
}

function applySliceInsets(sf: SpriteFrame): void {
  try {
    const inset = FANTASY_BOX_SLICE_INSET;
    const anySf = sf as unknown as {
      insetTop?: number;
      insetBottom?: number;
      insetLeft?: number;
      insetRight?: number;
    };
    if (typeof anySf.insetTop === 'number') {
      anySf.insetTop = inset;
      anySf.insetBottom = inset;
      anySf.insetLeft = inset;
      anySf.insetRight = inset;
    }
  } catch {
    /* ignore — meta borders still apply after import */
  }
}

function loadOne(key: Rtk14UiTextureKey): Promise<boolean> {
  return new Promise((resolve) => {
    const base = resourceBasePath(key);
    const path = `${base}/spriteFrame`;
    resources.load(path, SpriteFrame, (err, asset) => {
      if (err || !asset) {
        resources.load(base, SpriteFrame, (err2, asset2) => {
          if (err2 || !asset2) {
            console.warn(`[Rtk14UiTextures] load failed ${path}`, err ?? err2);
            resolve(false);
            return;
          }
          if (key.startsWith('fantasy_box_')) {
            applySliceInsets(asset2);
          }
          cache[key] = asset2;
          resolve(true);
        });
        return;
      }
      if (key.startsWith('fantasy_box_')) {
        applySliceInsets(asset);
      }
      cache[key] = asset;
      resolve(true);
    });
  });
}

/** Preload all HUD SpriteFrames once. Safe to call multiple times. */
export function preloadRtk14UiTextures(): Promise<Record<Rtk14UiTextureKey, boolean>> {
  if (!loadPromise) {
    loadPromise = (async () => {
      const status = {} as Record<Rtk14UiTextureKey, boolean>;
      await Promise.all(
        RTK14_UI_TEXTURE_KEYS.map(async (key) => {
          status[key] = await loadOne(key);
        }),
      );
      return status;
    })();
  }
  return loadPromise;
}

function ensureBgChild(parent: Node, name: string): Node {
  let bg = parent.getChildByName(name);
  if (!bg) {
    bg = new Node(name);
    parent.addChild(bg);
  }
  bg.layer = Layers.Enum.UI_2D;
  return bg;
}

/** Clear vector face so blue/default Graphics does not cover the sprite. */
export function clearNodeGraphics(node: Node): void {
  const g = node.getComponent(Graphics);
  if (g) {
    g.clear();
  }
}

function setSpriteCustomSize(sprite: Sprite, ut: UITransform, width: number, height: number): void {
  try {
    const sm = (Sprite as unknown as { SizeMode?: { CUSTOM?: number; RAW?: number } }).SizeMode;
    if (sm && typeof sm.CUSTOM === 'number') {
      sprite.sizeMode = sm.CUSTOM;
    } else {
      (sprite as { sizeMode: number }).sizeMode = 0;
    }
  } catch {
    try {
      (sprite as { sizeMode: number }).sizeMode = 0;
    } catch {
      /* ignore */
    }
  }
  ut.setContentSize(width, height);
}

function setSpriteSliced(sprite: Sprite): void {
  try {
    const st = (Sprite as unknown as { Type?: { SLICED?: number; SIMPLE?: number } }).Type;
    if (st && typeof st.SLICED === 'number') {
      sprite.type = st.SLICED;
      return;
    }
  } catch {
    /* fall through */
  }
  // Cocos Creator 3.x: SIMPLE=0, SLICED=1
  try {
    (sprite as { type: number }).type = 1;
  } catch {
    /* ignore */
  }
}

/**
 * Put a sized Sprite behind labels on `parent` (child TexBg / frame).
 * `z` = sibling index (0 = back). Returns true when the texture was applied.
 */
export function applyUiSprite(
  parent: Node,
  key: Rtk14UiTextureKey,
  width: number,
  height: number,
  childName = 'TexBg',
  z = 0,
  opts?: { sliced?: boolean },
): boolean {
  const sf = getRtk14UiTexture(key);
  if (!sf) {
    return false;
  }
  const bg = ensureBgChild(parent, childName);
  let ut = bg.getComponent(UITransform);
  if (!ut) {
    ut = bg.addComponent(UITransform);
  }
  ut.setContentSize(width, height);
  ut.setAnchorPoint(0.5, 0.5);
  bg.setPosition(0, 0, 0);
  bg.setSiblingIndex(Math.max(0, Math.min(z, parent.children.length - 1)));

  let sprite = bg.getComponent(Sprite);
  if (!sprite) {
    sprite = bg.addComponent(Sprite);
  }
  sprite.spriteFrame = sf;
  if (opts?.sliced || key.startsWith('fantasy_box_')) {
    setSpriteSliced(sprite);
  }
  setSpriteCustomSize(sprite, ut, width, height);
  clearNodeGraphics(parent);
  return true;
}

/**
 * Apply B3 Fantasy UI Box as a single chrome plate (border + fill).
 * Prefer this over parchment + gold_frame pairs.
 */
export function applyFantasyBox(
  parent: Node,
  width: number,
  height: number,
  variant: FantasyBoxVariant = 'normal',
  childName = 'FantasyBox',
  z = 0,
): boolean {
  return applyUiSprite(
    parent,
    FANTASY_BOX_KEY[variant],
    width,
    height,
    childName,
    z,
    { sliced: true },
  );
}

export function fantasyBoxTextureKey(variant: FantasyBoxVariant = 'normal'): Rtk14UiTextureKey {
  return FANTASY_BOX_KEY[variant];
}

/** Probe helper for runtime verify — counts SpriteFrames under a node. */
export function countAppliedUiSprites(root: Node): number {
  let n = 0;
  const walk = (node: Node): void => {
    const sp = node.getComponent(Sprite);
    if (sp?.spriteFrame) {
      n += 1;
    }
    for (const c of node.children) {
      walk(c);
    }
  };
  walk(root);
  return n;
}
