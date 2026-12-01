import {
  Color,
  Graphics,
  Label,
  Layers,
  Node,
  UITransform,
} from 'cc';
import { HexCoord } from '../../engine/hex/HexGrid';
import { hexToPixel } from '../../engine/worldmap/WorldHexGeom';
import { WorldHexMapData } from '../../engine/worldmap/WorldHexMap';
import { ensureLabel, ensurePanelButton, forwardButtonLabelHits } from '../SceneUiUtil';
import {
  RTK14,
  applyGoldLabel,
  applyInkLabel,
  applyParchmentLabel,
  paintParchmentPanel,
  paintPortraitRing,
  rtkColor,
} from './Rtk14UiTheme';
import {
  applyFantasyBox,
  applyUiSprite,
  clearNodeGraphics,
  type Rtk14UiTextureKey,
} from './Rtk14UiTextures';
import { styleMenuSlatButton } from './Rtk14HudBuilder';
import {
  UI_FONT_BODY,
  UI_FONT_MIN,
  UI_FONT_TITLE,
  UI_TEXT_INSET,
  UI_TEXT_INSET_MIN,
  infoBoxLabelLayout,
  resolveUiFontSize,
  resolveUiTextInset,
  selectInfoBoxTier,
} from './InfoBoxText';

/** Apply guide-box text rules: LEFT + CENTER, inset ≥ UI_TEXT_INSET_MIN. */
function applyGuideBoxLabel(
  label: Label,
  boxW: number,
  boxH: number,
  opts?: {
    padding?: number;
    fontSize?: number;
    centerY?: number;
    extraLeft?: number;
  },
): void {
  const padding = opts?.padding ?? resolveUiTextInset(boxW, boxH);
  const layout = infoBoxLabelLayout(boxW, boxH, { ...opts, padding });
  if (opts?.fontSize != null) {
    label.fontSize = resolveUiFontSize(opts.fontSize);
  } else if (label.fontSize < UI_FONT_MIN) {
    label.fontSize = UI_FONT_MIN;
  }
  label.horizontalAlign = Label.HorizontalAlign.LEFT;
  label.verticalAlign = Label.VerticalAlign.CENTER;
  label.overflow = Label.Overflow.CLAMP;
  const ut = label.node.getComponent(UITransform);
  if (ut) {
    ut.setContentSize(layout.w, layout.h);
    ut.setAnchorPoint(0, 0.5);
  }
  label.node.setPosition(layout.x, layout.y, 0);
}

/**
 * Strategy HUD geometry (canvas-local 1280×720).
 * Layout principles from OSS strategy UIs (Freeciv density, BosWars resource row,
 * VibeWars toolbar+minimap, OpenHexEmpire dark tabs, 0 A.D. edge chrome).
 * Original PIL textures only — no KOEI assets.
 */
/**
 * Menu/HUD chrome ≈ 60% prior size; WORLD_HEX_SIZE stays 72.
 *
 * Safe zones (canvas 1280×720, origin center):
 * - Left (x ≲ −300): faction card + proceed + command rail only
 * - Right/center: at most one detail panel (context | domestic | stub)
 * - Bottom: advice|log bar only
 * - Bottom-right: minimap only
 */
export const STRATEGY_HUD = {
  cardX: -400,
  cardY: 300,
  cardW: 250,
  cardH: 96,
  portraitR: 28,
  /** Portrait sits left of parchment content (not under resource text). */
  portraitLocalX: -118,
  resourceRowY: -30,
  railX: -560,
  railTopY: 140,
  railGap: 36,
  /** Wide enough for icon + 2-char Korean label at UI_FONT_MIN. */
  railW: 128,
  railH: 36,
  tabBarX: -20,
  tabBarY: -322,
  tabBarW: 620,
  tabBarH: 44,
  /** Right-side city context — never overlaps left HUD. */
  cityCardX: 380,
  cityCardY: 20,
  cityCardW: 340,
  /** Extra height for larger body fonts + action row. */
  cityCardH: 300,
  cityActionH: 34,
  cityActionGap: 6,
  minimapX: 530,
  minimapY: -255,
  minimapW: 150,
  minimapH: 120,
  /** Stub centered with margin; X stays inside frame. */
  stubX: 120,
  stubY: 20,
  stubW: 480,
  stubH: 340,
  closeSize: 22,
} as const;

export type CommandRailId =
  | 'appoint'
  | 'march'
  | 'diplomacy'
  | 'recruit'
  | 'info'
  | 'log';

export const COMMAND_RAIL_SLOTS: ReadonlyArray<{
  id: CommandRailId;
  label: string;
  icon: Rtk14UiTextureKey;
}> = [
  { id: 'appoint', label: '임면', icon: 'icon_cmd_appoint' },
  { id: 'march', label: '계략', icon: 'icon_cmd_march' },
  { id: 'diplomacy', label: '외교', icon: 'icon_cmd_diplo' },
  { id: 'recruit', label: '인재', icon: 'icon_cmd_recruit' },
  { id: 'info', label: '정보', icon: 'icon_cmd_info' },
  { id: 'log', label: '로그', icon: 'icon_cmd_log' },
];

export interface FactionCardLabels {
  root: Node;
  turnLabel: Label;
  lordLabel: Label;
  ordersLabel: Label;
  rankLabel: Label;
  goldLabel: Label;
  foodLabel: Label;
}

export type CityContextActionMode = 'none' | 'owned' | 'foreign';

export interface CityContextActionLabels {
  enter?: string;
  march?: string;
  diplomacy?: string;
  recruit?: string;
  info?: string;
}

export interface CityContextCard {
  root: Node;
  nameLabel: Label;
  ownerLabel: Label;
  popLabel: Label;
  troopsLabel: Label;
  goldLabel: Label;
  foodLabel: Label;
  garrisonLabel: Label;
  helpLabel: Label;
  closeButton: Node;
  /** In-panel action row (not the left rail). */
  actionRoot: Node;
  ownedActionButtons: Node[];
  foreignActionButtons: Node[];
}

export interface StubOverlayPanel {
  root: Node;
  titleLabel: Label;
  bodyLabel: Label;
  closeButton: Node;
  setContent: (title: string, body: string) => void;
  show: () => void;
  hide: () => void;
}

export interface AdviceLogTabBar {
  root: Node;
  adviceTab: Node;
  logTab: Node;
  bodyLabel: Label;
  setTab: (tab: 'advice' | 'log') => void;
  getTab: () => 'advice' | 'log';
}

export interface MinimapHud {
  root: Node;
  paint: Graphics;
  refresh: (
    map: WorldHexMapData,
    ownHexes: HexCoord[],
    viewCenter?: { x: number; y: number } | null,
  ) => void;
}

function ensureUiNode(parent: Node, name: string): Node {
  let n = parent.getChildByName(name);
  if (!n) {
    n = new Node(name);
    parent.addChild(n);
  }
  n.layer = Layers.Enum.UI_2D;
  return n;
}

function ensureSized(node: Node, w: number, h: number): UITransform {
  let ut = node.getComponent(UITransform);
  if (!ut) {
    ut = node.addComponent(UITransform);
  }
  ut.setContentSize(w, h);
  return ut;
}

/** Drop shadow plate under faction card (Graphics — soft). */
function paintCardShadow(g: Graphics, w: number, h: number): void {
  g.clear();
  g.fillColor = new Color(0, 0, 0, 90);
  g.roundRect(-w / 2 + 6, -h / 2 - 8, w, h, 12);
  g.fill();
}

/**
 * Thick-framed faction card: vertical stack
 * date → lord → resource row (icon+number, spaced) ; rank badge outside right.
 */
export function buildStrategyFactionCard(parent: Node): FactionCardLabels {
  const root = ensureUiNode(parent, 'RtkPlayerCard');
  root.setPosition(STRATEGY_HUD.cardX, STRATEGY_HUD.cardY, 0);
  ensureSized(root, STRATEGY_HUD.cardW, STRATEGY_HUD.cardH);

  const shadow = ensureUiNode(root, 'CardShadow');
  shadow.setPosition(0, 0, 0);
  ensureSized(shadow, 2, 2);
  const sg = shadow.getComponent(Graphics) ?? shadow.addComponent(Graphics);
  paintCardShadow(sg, STRATEGY_HUD.cardW, STRATEGY_HUD.cardH);
  shadow.setSiblingIndex(0);

  // B3 Fantasy UI Box — single silver-filigree plate (9-slice).
  const boxOk = applyFantasyBox(
    root,
    STRATEGY_HUD.cardW,
    STRATEGY_HUD.cardH,
    'normal',
    'CardFantasyBox',
    1,
  );
  if (!boxOk) {
    applyUiSprite(root, 'thick_frame', STRATEGY_HUD.cardW, STRATEGY_HUD.cardH, 'CardThickFrame', 1);
  }

  const portrait = ensureUiNode(root, 'Portrait');
  portrait.setPosition(STRATEGY_HUD.portraitLocalX, 4, 0);
  const pr = STRATEGY_HUD.portraitR;
  ensureSized(portrait, pr * 2 + 8, pr * 2 + 8);
  const pg = portrait.getComponent(Graphics) ?? portrait.addComponent(Graphics);
  if (!applyUiSprite(portrait, 'portrait_ring', pr * 2 + 8, pr * 2 + 8)) {
    paintPortraitRing(pg, pr);
  }
  portrait.setSiblingIndex(root.children.length - 1);

  // Text column to the right of portrait (LEFT + CENTER, chrome-aware inset).
  const pad = resolveUiTextInset(STRATEGY_HUD.cardW, STRATEGY_HUD.cardH);
  const colX = -STRATEGY_HUD.cardW / 2 + pad + STRATEGY_HUD.portraitR * 2 + 16;
  const turnLabel = ensureLabel(root, 'TurnText', '190년 1월 상순', 0, 10);
  turnLabel.node.setPosition(colX, STRATEGY_HUD.cardH / 2 - pad - 7, 0);
  turnLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  turnLabel.verticalAlign = Label.VerticalAlign.CENTER;
  turnLabel.overflow = Label.Overflow.CLAMP;
  applyInkLabel(turnLabel, UI_FONT_BODY);
  const turnUt = turnLabel.node.getComponent(UITransform);
  if (turnUt) {
    turnUt.setContentSize(Math.max(1, STRATEGY_HUD.cardW / 2 - pad), 14);
    turnUt.setAnchorPoint(0, 0.5);
  }

  const lordLabel = ensureLabel(root, 'LordText', '군주', 0, 12);
  lordLabel.node.setPosition(colX, 10, 0);
  lordLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  lordLabel.verticalAlign = Label.VerticalAlign.CENTER;
  lordLabel.overflow = Label.Overflow.CLAMP;
  applyGoldLabel(lordLabel, 12);
  const lordUt = lordLabel.node.getComponent(UITransform);
  if (lordUt) {
    lordUt.setContentSize(Math.max(1, STRATEGY_HUD.cardW / 2 - pad), 16);
    lordUt.setAnchorPoint(0, 0.5);
  }

  // Resource row: [icon][value] × 3 with fixed column pitch (no label/icon overlap).
  const resRow = ensureUiNode(root, 'ResourceRow');
  resRow.setPosition(colX + 70, -STRATEGY_HUD.cardH / 2 + pad + 12, 0);
  ensureSized(resRow, 210, 20);

  const colPitch = 70;
  const placeResource = (
    iconName: string,
    iconKey: Rtk14UiTextureKey,
    labelName: string,
    defaultText: string,
    col: number,
  ): Label => {
    const x0 = -colPitch + col * colPitch;
    const icon = ensureUiNode(resRow, iconName);
    icon.setPosition(x0 - 28, 0, 0);
    ensureSized(icon, 14, 14);
    applyUiSprite(icon, iconKey, 14, 14);
    const label = ensureLabel(resRow, labelName, defaultText, 0, 9);
    label.node.setPosition(x0 - 18, 0, 0);
    label.horizontalAlign = Label.HorizontalAlign.LEFT;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    label.overflow = Label.Overflow.CLAMP;
    applyInkLabel(label, UI_FONT_BODY);
    const ut = label.node.getComponent(UITransform);
    if (ut) {
      ut.setContentSize(52, 14);
      ut.setAnchorPoint(0, 0.5);
    }
    return label;
  };

  const goldLabel = placeResource('IconGold', 'icon_gold', 'GoldText', '0', 0);
  const foodLabel = placeResource('IconFood', 'icon_food', 'FoodText', '0', 1);
  const ordersLabel = placeResource('IconOrders', 'icon_orders', 'OrdersText', '0', 2);

  // Rank badge outside card (right margin) — does not cover resource icons.
  const badge = ensureUiNode(root, 'RankBadge');
  badge.setPosition(STRATEGY_HUD.cardW / 2 + 22, 8, 0);
  ensureSized(badge, 30, 30);
  const bg = badge.getComponent(Graphics) ?? badge.addComponent(Graphics);
  bg.clear();
  bg.fillColor = rtkColor(RTK14.bronze, 255);
  bg.circle(0, 0, 13);
  bg.fill();
  bg.strokeColor = rtkColor(RTK14.silver, 255);
  bg.lineWidth = 1.5;
  bg.circle(0, 0, 13);
  bg.stroke();
  const rankLabel = ensureLabel(badge, 'RankText', '왕도\nLv.1', 0, 7);
  rankLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
  applyInkLabel(rankLabel, UI_FONT_MIN);
  const rUt = rankLabel.node.getComponent(UITransform);
  if (rUt) {
    rUt.setContentSize(28, 26);
  }

  // Hide legacy InfoBar if a previous build left one (prevents double parchment).
  const legacyInfo = root.getChildByName('InfoBar');
  if (legacyInfo) {
    legacyInfo.active = false;
  }

  return { root, turnLabel, lordLabel, ordersLabel, rankLabel, goldLabel, foodLabel };
}

/** Style a command-rail slot: icon + label + selected chrome. */
export function styleCommandRailSlot(
  btn: Node,
  labelText: string,
  iconKey: Rtk14UiTextureKey,
  selected: boolean,
  enabled = true,
): void {
  const w = STRATEGY_HUD.railW;
  const h = STRATEGY_HUD.railH;
  ensureSized(btn, w, h);

  const texOk = applyFantasyBox(btn, w, h, selected ? 'select' : 'normal', 'TexBg', 0);
  if (!texOk) {
    styleMenuSlatButton(btn, labelText, w, h, selected);
  } else {
    clearNodeGraphics(btn);
  }

  const railPad = UI_TEXT_INSET_MIN;
  const iconSize = 16;
  const icon = ensureUiNode(btn, 'CmdIcon');
  icon.setPosition(-w / 2 + railPad + iconSize / 2, 0, 0);
  ensureSized(icon, iconSize, iconSize);
  applyUiSprite(icon, iconKey, iconSize, iconSize);
  icon.setSiblingIndex(btn.children.length - 1);

  let labelNode = btn.getChildByName('Label');
  if (!labelNode) {
    labelNode = new Node('Label');
    btn.addChild(labelNode);
  }
  labelNode.layer = Layers.Enum.UI_2D;
  // Text starts after icon; keep ≥ UI_TEXT_INSET_MIN from outer edges.
  const labelX = -w / 2 + railPad + iconSize + 6;
  const labelW = Math.max(24, w / 2 - labelX - railPad);
  const labelH = Math.max(16, h - 4);
  labelNode.setPosition(labelX, 0, 0);
  let lut = labelNode.getComponent(UITransform);
  if (!lut) {
    lut = labelNode.addComponent(UITransform);
  }
  lut.setContentSize(labelW, labelH);
  lut.setAnchorPoint(0, 0.5);
  let label = labelNode.getComponent(Label);
  if (!label) {
    label = labelNode.addComponent(Label);
  }
  label.string = labelText;
  label.fontSize = UI_FONT_MIN;
  label.lineHeight = UI_FONT_MIN + 2;
  label.horizontalAlign = Label.HorizontalAlign.LEFT;
  label.verticalAlign = Label.VerticalAlign.CENTER;
  // NONE: never SHRINK; fixed ≥ UI_FONT_MIN (grow box instead).
  label.overflow = Label.Overflow.NONE;
  applyGoldLabel(label, UI_FONT_MIN);
  // Dim disabled slots via label alpha (UIOpacity may be cut in web-desktop).
  label.color = enabled
    ? rtkColor(RTK14.silverLight, 255)
    : rtkColor(RTK14.silverLight, 110);
  forwardButtonLabelHits(labelNode);
  labelNode.setSiblingIndex(btn.children.length - 1);
}

/**
 * Bottom advice | log tab bar (OpenHexEmpire dark turn/log feel).
 */
export function buildAdviceLogTabBar(
  parent: Node,
  initialAdvice: string,
): AdviceLogTabBar {
  const root = ensureUiNode(parent, 'RtkAdviceBar');
  root.setPosition(STRATEGY_HUD.tabBarX, STRATEGY_HUD.tabBarY, 0);
  ensureSized(root, STRATEGY_HUD.tabBarW, STRATEGY_HUD.tabBarH);

  const darkOk = applyFantasyBox(
    root,
    STRATEGY_HUD.tabBarW,
    STRATEGY_HUD.tabBarH,
    'normal',
    'TexBg',
    0,
  );
  if (!darkOk) {
    const g = root.getComponent(Graphics) ?? root.addComponent(Graphics);
    g.clear();
    g.fillColor = rtkColor(RTK14.boxFillDark, 220);
    g.roundRect(
      -STRATEGY_HUD.tabBarW / 2,
      -STRATEGY_HUD.tabBarH / 2,
      STRATEGY_HUD.tabBarW,
      STRATEGY_HUD.tabBarH,
      10,
    );
    g.fill();
    g.strokeColor = rtkColor(RTK14.silver, 220);
    g.lineWidth = 2;
    g.roundRect(
      -STRATEGY_HUD.tabBarW / 2,
      -STRATEGY_HUD.tabBarH / 2,
      STRATEGY_HUD.tabBarW,
      STRATEGY_HUD.tabBarH,
      10,
    );
    g.stroke();
  } else {
    clearNodeGraphics(root);
  }

  const barPad = resolveUiTextInset(STRATEGY_HUD.tabBarW, STRATEGY_HUD.tabBarH);
  const headerIcon = ensureUiNode(root, 'AdviceHeaderIcon');
  headerIcon.setPosition(-STRATEGY_HUD.tabBarW / 2 + barPad, 0, 0);
  ensureSized(headerIcon, 16, 16);
  applyUiSprite(headerIcon, 'icon_header_books', 16, 16);

  const adviceTab = ensureUiNode(root, 'TabAdvice');
  adviceTab.setPosition(-STRATEGY_HUD.tabBarW / 2 + barPad + 34, STRATEGY_HUD.tabBarH / 2 - 2, 0);
  ensureSized(adviceTab, 54, 16);
  applyFantasyBox(adviceTab, 54, 16, 'select', 'TexBg', 0);
  const adviceTabLabel = ensureLabel(adviceTab, 'Label', '조언', 0, 9);
  applyInkLabel(adviceTabLabel, UI_FONT_MIN);
  applyGuideBoxLabel(adviceTabLabel, 54, 16, {
    padding: resolveUiTextInset(54, 16),
    fontSize: UI_FONT_MIN,
  });

  const logTab = ensureUiNode(root, 'TabLog');
  logTab.setPosition(-STRATEGY_HUD.tabBarW / 2 + barPad + 94, STRATEGY_HUD.tabBarH / 2 - 2, 0);
  ensureSized(logTab, 54, 16);
  applyFantasyBox(logTab, 54, 16, 'normal', 'TexBg', 0);
  const logTabLabel = ensureLabel(logTab, 'Label', '로그', 0, 9);
  applyInkLabel(logTabLabel, UI_FONT_MIN);
  applyGuideBoxLabel(logTabLabel, 54, 16, {
    padding: resolveUiTextInset(54, 16),
    fontSize: UI_FONT_MIN,
  });

  const bodyLabel = ensureLabel(root, 'AdviceText', initialAdvice, 0, 11);
  applyParchmentLabel(bodyLabel, UI_FONT_BODY);
  // Tabs occupy the left; keep chrome-aware inset from bar edges (LEFT + CENTER).
  applyGuideBoxLabel(bodyLabel, STRATEGY_HUD.tabBarW, STRATEGY_HUD.tabBarH, {
    padding: barPad,
    fontSize: UI_FONT_BODY,
    extraLeft: 120,
  });
  bodyLabel.node.setSiblingIndex(root.children.length - 1);

  let current: 'advice' | 'log' = 'advice';
  const setTab = (tab: 'advice' | 'log'): void => {
    current = tab;
    applyFantasyBox(adviceTab, 54, 16, tab === 'advice' ? 'select' : 'normal', 'TexBg', 0);
    applyFantasyBox(logTab, 54, 16, tab === 'log' ? 'select' : 'normal', 'TexBg', 0);
  };

  return {
    root,
    adviceTab,
    logTab,
    bodyLabel,
    setTab,
    getTab: () => current,
  };
}

/** Top-right X close — always inside the panel frame (inset from edges). */
export function ensurePanelCloseButton(
  parent: Node,
  panelW: number,
  panelH: number,
  name = 'CloseButton',
): Node {
  const btn = ensureUiNode(parent, name);
  const s = STRATEGY_HUD.closeSize;
  const inset = Math.max(UI_TEXT_INSET_MIN, resolveUiTextInset(panelW, panelH) - 6);
  btn.setPosition(panelW / 2 - s / 2 - inset, panelH / 2 - s / 2 - inset, 0);
  ensureSized(btn, s, s);
  applyFantasyBox(btn, s + 6, s + 6, 'hover', 'CloseFrame', 0);
  if (!applyUiSprite(btn, 'icon_close', s, s, 'CloseIcon', 1)) {
    const g = btn.getComponent(Graphics) ?? btn.addComponent(Graphics);
    g.clear();
    g.fillColor = rtkColor(RTK14.boxFillDark, 230);
    g.circle(0, 0, s / 2);
    g.fill();
    g.strokeColor = rtkColor(RTK14.silver, 255);
    g.lineWidth = 1.5;
    g.circle(0, 0, s / 2);
    g.stroke();
    const xLabel = ensureLabel(btn, 'X', 'X', 0, 12);
    applyGoldLabel(xLabel, 12);
  }
  btn.setSiblingIndex(parent.children.length - 1);
  return btn;
}

/** Selected-city context card — one-column flow + X inside top-right. */
export function buildCityContextCard(parent: Node): CityContextCard {
  const root = ensureUiNode(parent, 'CityContextCard');
  root.setPosition(STRATEGY_HUD.cityCardX, STRATEGY_HUD.cityCardY, 0);
  ensureSized(root, STRATEGY_HUD.cityCardW, STRATEGY_HUD.cityCardH);
  root.active = false;

  const boxOk = applyFantasyBox(
    root,
    STRATEGY_HUD.cityCardW,
    STRATEGY_HUD.cityCardH,
    'normal',
    'TexBg',
    0,
  );
  if (!boxOk) {
    const g = root.getComponent(Graphics) ?? root.addComponent(Graphics);
    paintParchmentPanel(g, STRATEGY_HUD.cityCardW, STRATEGY_HUD.cityCardH, {
      fillAlpha: 235,
      radius: 12,
      lineWidth: 3,
    });
  } else {
    clearNodeGraphics(root);
  }

  const pad = resolveUiTextInset(STRATEGY_HUD.cityCardW, STRATEGY_HUD.cityCardH);
  const innerW = STRATEGY_HUD.cityCardW - pad * 2;
  const colW = Math.floor((innerW - 8) / 2);
  const left = -STRATEGY_HUD.cityCardW / 2 + pad;
  // Header plate: CityName + castle icon share vertical CENTER of CtxHeader.
  const headerH = 36;
  const headerY = STRATEGY_HUD.cityCardH / 2 - 12 - headerH / 2;
  applyFantasyBox(
    root,
    STRATEGY_HUD.cityCardW - 16,
    headerH,
    'select',
    'CtxHeader',
    1,
  );
  const headerNode = root.getChildByName('CtxHeader');
  if (headerNode) {
    headerNode.setPosition(0, headerY, 0);
  }

  const top = headerY - headerH / 2 - 14;
  const lineH = UI_FONT_BODY + 8;

  const headerIcon = ensureUiNode(root, 'CtxHeaderIcon');
  headerIcon.setPosition(left + 2, headerY, 0);
  ensureSized(headerIcon, 20, 20);
  applyUiSprite(headerIcon, 'icon_header_castle', 20, 20);

  const nameLabel = ensureLabel(root, 'CityName', '도시', 0, UI_FONT_TITLE);
  nameLabel.node.setPosition(left + 28, headerY, 0);
  nameLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  nameLabel.verticalAlign = Label.VerticalAlign.CENTER;
  nameLabel.overflow = Label.Overflow.CLAMP;
  applyGoldLabel(nameLabel, UI_FONT_TITLE);
  const nUt = nameLabel.node.getComponent(UITransform);
  if (nUt) {
    nUt.setContentSize(Math.max(1, innerW - 28 - pad), headerH - 8);
    nUt.setAnchorPoint(0, 0.5);
  }
  nameLabel.node.setSiblingIndex(root.children.length - 1);
  headerIcon.setSiblingIndex(root.children.length - 1);

  const ownerLabel = ensureLabel(root, 'CityOwner', '소유 —', 0, UI_FONT_BODY);
  ownerLabel.node.setPosition(left, top, 0);
  ownerLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  ownerLabel.verticalAlign = Label.VerticalAlign.CENTER;
  ownerLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(ownerLabel, UI_FONT_BODY);
  const oUt = ownerLabel.node.getComponent(UITransform);
  if (oUt) {
    oUt.setContentSize(innerW, lineH);
    oUt.setAnchorPoint(0, 0.5);
  }

  const popLabel = ensureLabel(root, 'CityPop', '인구 0', 0, UI_FONT_BODY);
  popLabel.node.setPosition(left, top - lineH, 0);
  popLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  popLabel.verticalAlign = Label.VerticalAlign.CENTER;
  popLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(popLabel, UI_FONT_BODY);
  const pUt = popLabel.node.getComponent(UITransform);
  if (pUt) {
    pUt.setContentSize(colW, lineH);
    pUt.setAnchorPoint(0, 0.5);
  }

  const troopsLabel = ensureLabel(root, 'CityTroops', '병력 0', 0, UI_FONT_BODY);
  troopsLabel.node.setPosition(left + colW + 8, top - lineH, 0);
  troopsLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  troopsLabel.verticalAlign = Label.VerticalAlign.CENTER;
  troopsLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(troopsLabel, UI_FONT_BODY);
  const tUt = troopsLabel.node.getComponent(UITransform);
  if (tUt) {
    tUt.setContentSize(colW, lineH);
    tUt.setAnchorPoint(0, 0.5);
  }

  const goldLabel = ensureLabel(root, 'CityGold', '금고 금 0', 0, UI_FONT_BODY);
  goldLabel.node.setPosition(left, top - lineH * 2, 0);
  goldLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  goldLabel.verticalAlign = Label.VerticalAlign.CENTER;
  goldLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(goldLabel, UI_FONT_BODY);
  const gUt = goldLabel.node.getComponent(UITransform);
  if (gUt) {
    gUt.setContentSize(colW, lineH);
    gUt.setAnchorPoint(0, 0.5);
  }

  const foodLabel = ensureLabel(root, 'CityFood', '식량 0', 0, UI_FONT_BODY);
  foodLabel.node.setPosition(left + colW + 8, top - lineH * 2, 0);
  foodLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  foodLabel.verticalAlign = Label.VerticalAlign.CENTER;
  foodLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(foodLabel, UI_FONT_BODY);
  const fUt = foodLabel.node.getComponent(UITransform);
  if (fUt) {
    fUt.setContentSize(colW, lineH);
    fUt.setAnchorPoint(0, 0.5);
  }

  const garrisonLabel = ensureLabel(root, 'CityGarrison', '주둔: —', 0, UI_FONT_BODY);
  garrisonLabel.node.setPosition(left, top - lineH * 3.2, 0);
  garrisonLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  garrisonLabel.verticalAlign = Label.VerticalAlign.CENTER;
  garrisonLabel.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(garrisonLabel, UI_FONT_BODY);
  const gaUt = garrisonLabel.node.getComponent(UITransform);
  if (gaUt) {
    gaUt.setContentSize(innerW, lineH + 6);
    gaUt.setAnchorPoint(0, 0.5);
  }

  const helpLabel = ensureLabel(root, 'CityHelp', '', 0, UI_FONT_BODY);
  helpLabel.node.setPosition(
    left,
    -STRATEGY_HUD.cityCardH / 2 + pad + STRATEGY_HUD.cityActionH + 36,
    0,
  );
  helpLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  helpLabel.verticalAlign = Label.VerticalAlign.CENTER;
  helpLabel.overflow = Label.Overflow.CLAMP;
  applyGoldLabel(helpLabel, UI_FONT_BODY);
  const hUt = helpLabel.node.getComponent(UITransform);
  if (hUt) {
    hUt.setContentSize(innerW, lineH + 4);
    hUt.setAnchorPoint(0, 0.5);
  }

  const actionRoot = ensureUiNode(root, 'CtxActionRow');
  actionRoot.setPosition(0, -STRATEGY_HUD.cityCardH / 2 + pad + 14, 0);
  ensureSized(actionRoot, innerW, STRATEGY_HUD.cityActionH + 4);
  actionRoot.setSiblingIndex(root.children.length - 1);

  const ownedActionButtons: Node[] = [];
  const enterW = Math.max(1, STRATEGY_HUD.cityCardW - pad * 2);
  const enterBtn = ensurePanelButton(
    actionRoot,
    'CtxAct_enter',
    '도시 진입(내정)',
    0,
    enterW,
    STRATEGY_HUD.cityActionH,
  );
  styleMenuSlatButton(
    enterBtn,
    '도시 진입(내정)',
    enterW,
    STRATEGY_HUD.cityActionH,
    true,
  );
  enterBtn.active = false;
  ownedActionButtons.push(enterBtn);

  const foreignDefs: Array<{ id: string; label: string }> = [
    { id: 'march', label: '전행' },
    { id: 'diplomacy', label: '외교' },
    { id: 'recruit', label: '인재영입' },
    { id: 'info', label: '정보' },
  ];
  const foreignActionButtons: Node[] = [];
  const foreignW = Math.floor(
    (STRATEGY_HUD.cityCardW - pad * 2 - STRATEGY_HUD.cityActionGap * 3) / 4,
  );
  foreignDefs.forEach((def, i) => {
    const btn = ensurePanelButton(
      actionRoot,
      `CtxAct_${def.id}`,
      def.label,
      0,
      foreignW,
      STRATEGY_HUD.cityActionH,
    );
    styleMenuSlatButton(btn, def.label, foreignW, STRATEGY_HUD.cityActionH, false);
    const x =
      -STRATEGY_HUD.cityCardW / 2
      + pad
      + foreignW / 2
      + i * (foreignW + STRATEGY_HUD.cityActionGap);
    btn.setPosition(x, 0, 0);
    btn.active = false;
    foreignActionButtons.push(btn);
  });

  const closeButton = ensurePanelCloseButton(
    root,
    STRATEGY_HUD.cityCardW,
    STRATEGY_HUD.cityCardH,
  );
  // Keep actions + close above parchment / frame sprites for reliable HIT.
  actionRoot.setSiblingIndex(root.children.length - 1);
  closeButton.setSiblingIndex(root.children.length - 1);

  return {
    root,
    nameLabel,
    ownerLabel,
    popLabel,
    troopsLabel,
    goldLabel,
    foodLabel,
    garrisonLabel,
    helpLabel,
    closeButton,
    actionRoot,
    ownedActionButtons,
    foreignActionButtons,
  };
}

/** Show owned or foreign command buttons inside the context card (rail stays separate). */
export function refreshCityContextActions(
  card: CityContextCard | null,
  mode: CityContextActionMode,
  labels?: CityContextActionLabels,
): void {
  if (!card) {
    return;
  }
  const showOwned = mode === 'owned';
  const showForeign = mode === 'foreign';
  card.actionRoot.active = mode !== 'none';

  const ctxPad = resolveUiTextInset(STRATEGY_HUD.cityCardW, STRATEGY_HUD.cityCardH);
  const enterLabel = labels?.enter ?? '도시 진입(내정)';
  const enterW = Math.max(1, STRATEGY_HUD.cityCardW - ctxPad * 2);
  card.ownedActionButtons.forEach((btn) => {
    btn.active = showOwned;
    if (showOwned) {
      styleMenuSlatButton(
        btn,
        enterLabel,
        enterW,
        STRATEGY_HUD.cityActionH,
        true,
      );
      btn.setPosition(0, 0, 0);
    }
  });

  const foreignLabels = [
    labels?.march ?? '전행',
    labels?.diplomacy ?? '외교',
    labels?.recruit ?? '인재영입',
    labels?.info ?? '정보',
  ];
  const foreignW = Math.floor(
    (STRATEGY_HUD.cityCardW - ctxPad * 2 - STRATEGY_HUD.cityActionGap * 3) / 4,
  );
  card.foreignActionButtons.forEach((btn, i) => {
    btn.active = showForeign;
    if (!showForeign) {
      return;
    }
    const text = foreignLabels[i] ?? btn.name;
    styleMenuSlatButton(btn, text, foreignW, STRATEGY_HUD.cityActionH, i === 0);
    const x =
      -STRATEGY_HUD.cityCardW / 2
      + ctxPad
      + foreignW / 2
      + i * (foreignW + STRATEGY_HUD.cityActionGap);
    btn.setPosition(x, 0, 0);
  });

  // Re-raise after style sprites so HIT stays on buttons.
  card.actionRoot.setSiblingIndex(card.root.children.length - 1);
  card.closeButton.setSiblingIndex(card.root.children.length - 1);
}

export function refreshCityContextCard(
  card: CityContextCard | null,
  info: {
    name: string;
    owner: string;
    population: number;
    troops: number;
    gold?: number;
    food?: number;
    garrison?: string;
    help?: string;
  } | null,
  opts?: { activate?: boolean },
): void {
  if (!card) {
    return;
  }
  if (!info) {
    card.root.active = false;
    return;
  }
  card.nameLabel.string = info.name;
  card.ownerLabel.string = `소유 ${info.owner}`;
  card.popLabel.string = `인구 ${info.population.toLocaleString('ko-KR')}`;
  card.troopsLabel.string = `병력 ${info.troops.toLocaleString('ko-KR')}`;
  card.goldLabel.string = `금고 금 ${(info.gold ?? 0).toLocaleString('ko-KR')}`;
  card.foodLabel.string = `식량 ${(info.food ?? 0).toLocaleString('ko-KR')}`;
  card.garrisonLabel.string = `주둔 무장: ${info.garrison ?? '—'}`;
  card.helpLabel.string = info.help ?? '';
  // Visibility owned by UiExclusivePresenter unless caller opts in.
  if (opts?.activate !== false) {
    card.root.active = opts?.activate ?? true;
  }
}

/** Detail stub / advice-expand parchment — right-center safe zone, X inside. */
export function buildStubOverlayPanel(parent: Node, nodeName = 'StubOverlay'): StubOverlayPanel {
  const root = ensureUiNode(parent, nodeName);
  root.setPosition(STRATEGY_HUD.stubX, STRATEGY_HUD.stubY, 0);
  let stubW = STRATEGY_HUD.stubW;
  let stubH = STRATEGY_HUD.stubH;
  ensureSized(root, stubW, stubH);
  root.active = false;

  applyFantasyBox(root, stubW, stubH, 'normal', 'TexBg', 0);
  applyFantasyBox(root, stubW - 24, 32, 'select', 'StubHeader', 1);
  const stubHeader = root.getChildByName('StubHeader');
  if (stubHeader) {
    stubHeader.setPosition(0, stubH / 2 - 20, 0);
  }

  const books = ensureUiNode(root, 'StubHeaderIcon');
  const stubPad0 = resolveUiTextInset(stubW, stubH);
  books.setPosition(-stubW / 2 + stubPad0 + 4, stubH / 2 - 20, 0);
  ensureSized(books, 20, 20);
  applyUiSprite(books, 'icon_header_books', 20, 20);

  const titleLabel = ensureLabel(root, 'StubTitle', '안내', 0, 18);
  applyGoldLabel(titleLabel, 18);
  applyGuideBoxLabel(titleLabel, stubW, 36, {
    padding: stubPad0,
    fontSize: 18,
    centerY: stubH / 2 - 20,
    extraLeft: 36,
  });

  const bodyLabel = ensureLabel(root, 'StubBody', '', 0, 13);
  bodyLabel.overflow = Label.Overflow.CLAMP;
  applyInkLabel(bodyLabel, UI_FONT_BODY);
  applyGuideBoxLabel(bodyLabel, stubW, stubH - 56, {
    padding: stubPad0,
    fontSize: UI_FONT_BODY,
    centerY: -8,
  });

  let closeButton = ensurePanelCloseButton(root, stubW, stubH);

  const applyStubChrome = (w: number, h: number): void => {
    stubW = w;
    stubH = h;
    const stubPad = resolveUiTextInset(w, h);
    ensureSized(root, w, h);
    applyFantasyBox(root, w, h, 'normal', 'TexBg', 0);
    applyFantasyBox(root, w - 24, 32, 'select', 'StubHeader', 1);
    const header = root.getChildByName('StubHeader');
    if (header) {
      header.setPosition(0, h / 2 - 20, 0);
    }
    books.setPosition(-w / 2 + stubPad + 4, h / 2 - 20, 0);
    applyGuideBoxLabel(titleLabel, w, 36, {
      padding: stubPad,
      fontSize: 18,
      centerY: h / 2 - 20,
      extraLeft: 36,
    });
    applyGuideBoxLabel(bodyLabel, w, h - 56, {
      padding: stubPad,
      fontSize: UI_FONT_BODY,
      centerY: -8,
    });
    // Reposition existing close node (same name) so click bindings stay valid.
    closeButton = ensurePanelCloseButton(root, w, h);
  };

  const setContent = (title: string, body: string): void => {
    titleLabel.string = title;
    bodyLabel.string = body;
    // Short text → smaller of the 10 size tiers; long text grows up to XXL.
    const tier = selectInfoBoxTier(`${title}\n${body}`, 13, UI_TEXT_INSET);
    applyStubChrome(tier.w, tier.h);
  };
  const show = (): void => {
    root.active = true;
    root.setSiblingIndex(parent.children.length - 1);
  };
  const hide = (): void => {
    root.active = false;
  };

  return { root, titleLabel, bodyLabel, closeButton, setContent, show, hide };
}

/**
 * Bottom-right minimap: land / sea / own via Graphics (VibeWars / BosWars layout).
 */
export function buildMinimapHud(parent: Node): MinimapHud {
  const root = ensureUiNode(parent, 'StrategyMinimap');
  root.setPosition(STRATEGY_HUD.minimapX, STRATEGY_HUD.minimapY, 0);
  ensureSized(root, STRATEGY_HUD.minimapW, STRATEGY_HUD.minimapH);

  applyFantasyBox(
    root,
    STRATEGY_HUD.minimapW,
    STRATEGY_HUD.minimapH,
    'normal',
    'Frame',
    0,
  );

  const paintNode = ensureUiNode(root, 'MinimapPaint');
  paintNode.setPosition(0, 0, 0);
  ensureSized(paintNode, STRATEGY_HUD.minimapW - 16, STRATEGY_HUD.minimapH - 16);
  const paint = paintNode.getComponent(Graphics) ?? paintNode.addComponent(Graphics);

  const miniPad = resolveUiTextInset(STRATEGY_HUD.minimapW, STRATEGY_HUD.minimapH);
  const title = ensureLabel(root, 'MiniTitle', '전황', 0, 9);
  title.node.setPosition(0, STRATEGY_HUD.minimapH / 2 - miniPad, 0);
  title.horizontalAlign = Label.HorizontalAlign.CENTER;
  title.verticalAlign = Label.VerticalAlign.CENTER;
  title.overflow = Label.Overflow.CLAMP;
  applyGoldLabel(title, UI_FONT_MIN);
  const titleUt = title.node.getComponent(UITransform);
  if (titleUt) {
    titleUt.setContentSize(STRATEGY_HUD.minimapW - miniPad * 2, 14);
    titleUt.setAnchorPoint(0.5, 0.5);
  }
  const help = ensureLabel(root, 'MiniHelp', '녹=아군', 0, 8);
  help.node.setPosition(0, -STRATEGY_HUD.minimapH / 2 + miniPad, 0);
  help.horizontalAlign = Label.HorizontalAlign.CENTER;
  help.verticalAlign = Label.VerticalAlign.CENTER;
  help.overflow = Label.Overflow.CLAMP;
  applyParchmentLabel(help, UI_FONT_MIN);
  const helpUt = help.node.getComponent(UITransform);
  if (helpUt) {
    helpUt.setContentSize(STRATEGY_HUD.minimapW - miniPad * 2, 12);
    helpUt.setAnchorPoint(0.5, 0.5);
  }

  const refresh = (
    map: WorldHexMapData,
    ownHexes: HexCoord[],
    _viewCenter?: { x: number; y: number } | null,
  ): void => {
    paint.clear();
    const pad = Math.max(UI_TEXT_INSET_MIN, miniPad);
    const iw = STRATEGY_HUD.minimapW - pad * 2;
    const ih = STRATEGY_HUD.minimapH - pad * 2 - 8;
    // Bounds from land+sea
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const sample = (hexes: HexCoord[], step: number): void => {
      for (let i = 0; i < hexes.length; i += step) {
        const p = hexToPixel(hexes[i], 1);
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
    };
    const seaStep = Math.max(1, Math.floor(map.seaHexes.length / 800));
    const landStep = Math.max(1, Math.floor(map.landHexes.length / 900));
    sample(map.seaHexes, seaStep);
    sample(map.landHexes, landStep);
    if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) {
      return;
    }
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;
    const scale = Math.min(iw / spanX, ih / spanY) * 0.92;
    const ox = -((minX + maxX) / 2) * scale;
    const oy = -((minY + maxY) / 2) * scale;
    const dot = Math.max(1.2, Math.min(2.8, scale * 1.1));

    const plot = (hexes: HexCoord[], step: number, color: Color): void => {
      paint.fillColor = color;
      for (let i = 0; i < hexes.length; i += step) {
        const p = hexToPixel(hexes[i], 1);
        const x = p.x * scale + ox;
        const y = p.y * scale + oy;
        paint.rect(x - dot / 2, y - dot / 2, dot, dot);
        paint.fill();
      }
    };

    // Sea → land → own (draw order)
    plot(map.seaHexes, seaStep, new Color(32, 72, 88, 220));
    plot(map.landHexes, landStep, new Color(110, 92, 58, 230));
    const ownStep = Math.max(1, Math.floor(ownHexes.length / 200) || 1);
    plot(ownHexes, ownStep, new Color(46, 200, 110, 255));
  };

  return { root, paint, refresh };
}

/**
 * Hit-test a nested UI node in canvas-local coords by summing positions
 * up to (but not including) Canvas.
 */
export function pointHitsNested(
  node: Node | null,
  local: { x: number; y: number },
): boolean {
  if (!node || !node.active || !node.activeInHierarchy) {
    return false;
  }
  const ut = node.getComponent(UITransform);
  if (!ut) {
    return false;
  }
  let ax = 0;
  let ay = 0;
  let cur: Node | null = node;
  while (cur && cur.name !== 'Canvas') {
    ax += cur.position.x;
    ay += cur.position.y;
    cur = cur.parent;
  }
  const w = ut.contentSize.width;
  const h = ut.contentSize.height;
  const left = ax - w * ut.anchorX;
  const right = left + w;
  const bottom = ay - h * ut.anchorY;
  const top = bottom + h;
  return local.x >= left && local.x <= right && local.y >= bottom && local.y <= top;
}
