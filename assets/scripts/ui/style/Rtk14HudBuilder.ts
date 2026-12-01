import {
  Color,
  Graphics,
  Label,
  Layers,
  Node,
  UITransform,
} from 'cc';
import {
  ensureLabel,
  ensurePanelButton,
  forwardButtonLabelHits,
  paintPanelButton,
} from '../SceneUiUtil';
import {
  RTK14,
  applyGoldLabel,
  applyInkLabel,
  applyParchmentLabel,
  formatRtkDate,
  paintAdviceBar,
  paintGoldDisc,
  paintMenuSlat,
  paintParchmentPanel,
  paintPortraitRing,
  rtkColor,
} from './Rtk14UiTheme';
import { applyFantasyBox, applyUiSprite, clearNodeGraphics } from './Rtk14UiTextures';
import {
  UI_FONT_MIN,
  UI_TEXT_INSET,
  UI_TEXT_INSET_MIN,
  infoBoxLabelLayout,
  resolveUiTextInset,
} from './InfoBoxText';

/**
 * Left HUD geometry (canvas-local, 1280×720).
 * Keep portrait / proceed fully inside −640..640 for reliable hit-tests.
 */
/**
 * HUD chrome ≈ 60% of prior size (WORLD_HEX_SIZE stays 72).
 * Keep in sync with STRATEGY_HUD safe zones — left column only.
 * Proceed sits clearly below the faction card (no z-overlap).
 */
export const RTK_HUD = {
  cardX: -400,
  cardY: 300,
  portraitR: 28,
  portraitLocalX: -118,
  proceedR: 28,
  proceedX: -560,
  /** Card bottom ≈ 300−48=252 → proceed top ≈ 214+28=242 — clear gap. */
  proceedY: 214,
  /** Left command rail — all slots share menuX (no arc offset). */
  menuX: -560,
  menuTopY: 140,
  menuGap: 36,
  /** Keep in sync with STRATEGY_HUD.railW / railH. */
  menuW: 128,
  menuH: 36,
  adviceY: -322,
  adviceW: 620,
  adviceH: 44,
  infoBarW: 168,
  infoBarH: 30,
} as const;

export interface Rtk14PlayerCardInfo {
  turn: number;
  lordName: string;
  orders: number;
  rankLabel?: string;
}

export interface Rtk14HudBuildResult {
  playerCard: Node;
  turnLabel: Label;
  lordLabel: Label;
  ordersLabel: Label;
  rankLabel: Label;
  endTurnButton: Node;
  adviceRoot: Node;
  adviceLabel: Label;
  menuSpine: Node;
}

/**
 * Build original RTK14-look HUD chrome (Graphics only — no KOEI assets).
 * Callers keep wiring EnterCity / foreign buttons / hit-tests.
 */
export function buildRtk14PlayerCard(parent: Node): {
  root: Node;
  turnLabel: Label;
  lordLabel: Label;
  ordersLabel: Label;
  rankLabel: Label;
} {
  let root = parent.getChildByName('RtkPlayerCard');
  if (!root) {
    root = new Node('RtkPlayerCard');
    parent.addChild(root);
  }
  root.layer = Layers.Enum.UI_2D;
  root.setPosition(RTK_HUD.cardX, RTK_HUD.cardY, 0);
  let ut = root.getComponent(UITransform);
  if (!ut) {
    ut = root.addComponent(UITransform);
  }
  // Prefer StrategyHud geometry; legacy builder kept for probes / fallbacks.
  ut.setContentSize(250, 96);

  // Portrait
  let portrait = root.getChildByName('Portrait');
  if (!portrait) {
    portrait = new Node('Portrait');
    root.addChild(portrait);
  }
  portrait.layer = Layers.Enum.UI_2D;
  portrait.setPosition(RTK_HUD.portraitLocalX, 0, 0);
  let put = portrait.getComponent(UITransform);
  if (!put) {
    put = portrait.addComponent(UITransform);
  }
  put.setContentSize(RTK_HUD.portraitR * 2 + 8, RTK_HUD.portraitR * 2 + 8);
  const pg = portrait.getComponent(Graphics) ?? portrait.addComponent(Graphics);
  const portraitApplied = applyUiSprite(
    portrait,
    'portrait_ring',
    RTK_HUD.portraitR * 2 + 8,
    RTK_HUD.portraitR * 2 + 8,
  );
  if (!portraitApplied) {
    paintPortraitRing(pg, RTK_HUD.portraitR);
  }

  // B3 Fantasy UI Box plate (behind portrait / info).
  applyFantasyBox(root, 250, 96, 'normal', 'CardFantasyBox', 0);

  // Info bar
  let info = root.getChildByName('InfoBar');
  if (!info) {
    info = new Node('InfoBar');
    root.addChild(info);
  }
  info.layer = Layers.Enum.UI_2D;
  info.setPosition(70, 8, 0);
  let iut = info.getComponent(UITransform);
  if (!iut) {
    iut = info.addComponent(UITransform);
  }
  iut.setContentSize(RTK_HUD.infoBarW, RTK_HUD.infoBarH);
  const ig = info.getComponent(Graphics) ?? info.addComponent(Graphics);
  const infoTex = applyFantasyBox(
    info,
    RTK_HUD.infoBarW,
    RTK_HUD.infoBarH,
    'normal',
    'TexBg',
    0,
  );
  if (!infoTex) {
    ig.clear();
    ig.fillColor = rtkColor(RTK14.boxFillDark, 230);
    ig.roundRect(
      -RTK_HUD.infoBarW / 2,
      -RTK_HUD.infoBarH / 2,
      RTK_HUD.infoBarW,
      RTK_HUD.infoBarH,
      RTK_HUD.infoBarH / 2,
    );
    ig.fill();
    ig.strokeColor = rtkColor(RTK14.silver, 220);
    ig.lineWidth = 1.5;
    ig.roundRect(
      -RTK_HUD.infoBarW / 2,
      -RTK_HUD.infoBarH / 2,
      RTK_HUD.infoBarW,
      RTK_HUD.infoBarH,
      RTK_HUD.infoBarH / 2,
    );
    ig.stroke();
  }

  const infoPad = resolveUiTextInset(RTK_HUD.infoBarW, RTK_HUD.infoBarH);
  const turnLabel = ensureLabel(info, 'TurnText', '190년 1월 상순', 8, 14);
  turnLabel.node.setPosition(-RTK_HUD.infoBarW / 2 + infoPad, 8, 0);
  turnLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  turnLabel.verticalAlign = Label.VerticalAlign.CENTER;
  turnLabel.overflow = Label.Overflow.CLAMP;
  // Ink on parchment face (was parchment-on-wood before textures).
  applyInkLabel(turnLabel, 13);
  const turnUt = turnLabel.node.getComponent(UITransform);
  if (turnUt) {
    turnUt.setContentSize(Math.max(1, RTK_HUD.infoBarW - infoPad * 2), 20);
    turnUt.setAnchorPoint(0, 0.5);
  }

  const lordLabel = ensureLabel(info, 'LordText', '군주', -8, 15);
  lordLabel.node.setPosition(-RTK_HUD.infoBarW / 2 + infoPad, -8, 0);
  lordLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  lordLabel.verticalAlign = Label.VerticalAlign.CENTER;
  lordLabel.overflow = Label.Overflow.CLAMP;
  applyGoldLabel(lordLabel, 14);
  const lordUt = lordLabel.node.getComponent(UITransform);
  if (lordUt) {
    lordUt.setContentSize(Math.max(1, RTK_HUD.infoBarW / 2 - infoPad), 22);
    lordUt.setAnchorPoint(0, 0.5);
  }

  const ordersLabel = ensureLabel(info, 'OrdersText', '명령서 6', -8, 13);
  ordersLabel.node.setPosition(infoPad, -8, 0);
  ordersLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  ordersLabel.verticalAlign = Label.VerticalAlign.CENTER;
  ordersLabel.overflow = Label.Overflow.CLAMP;
  applyInkLabel(ordersLabel, 12);
  const ordUt = ordersLabel.node.getComponent(UITransform);
  if (ordUt) {
    ordUt.setContentSize(Math.max(1, RTK_HUD.infoBarW / 2 - infoPad), 20);
    ordUt.setAnchorPoint(0, 0.5);
  }

  // Rank badge
  let badge = root.getChildByName('RankBadge');
  if (!badge) {
    badge = new Node('RankBadge');
    root.addChild(badge);
  }
  badge.layer = Layers.Enum.UI_2D;
  badge.setPosition(210, 4, 0);
  let but = badge.getComponent(UITransform);
  if (!but) {
    but = badge.addComponent(UITransform);
  }
  but.setContentSize(56, 56);
  const bg = badge.getComponent(Graphics) ?? badge.addComponent(Graphics);
  bg.clear();
  bg.fillColor = rtkColor(RTK14.bronze, 255);
  bg.circle(0, 0, 26);
  bg.fill();
  bg.strokeColor = rtkColor(RTK14.silver, 255);
  bg.lineWidth = 2.5;
  bg.circle(0, 0, 26);
  bg.stroke();
  const rankLabel = ensureLabel(badge, 'RankText', '왕도\nLv.1', 0, 11);
  rankLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
  applyInkLabel(rankLabel, 10);
  const rUt = rankLabel.node.getComponent(UITransform);
  if (rUt) {
    rUt.setContentSize(50, 40);
  }

  return { root, turnLabel, lordLabel, ordersLabel, rankLabel };
}

/** Large circular 진행 (end-turn) button — silver rim, B3 dark-red face. */
export function styleCircularProceedButton(btn: Node, labelText: string): void {
  const r = RTK_HUD.proceedR;
  const size = r * 2 + 8;
  let ut = btn.getComponent(UITransform);
  if (!ut) {
    ut = btn.addComponent(UITransform);
  }
  ut.setContentSize(size, size);
  ut.setAnchorPoint(0.5, 0.5);

  let g = btn.getComponent(Graphics);
  if (!g) {
    g = btn.addComponent(Graphics);
  }
  // Square B3 box behind a silver disc face (avoids cream proceed_disc).
  const texOk = applyFantasyBox(btn, size, size, 'hover', 'TexBg', 0);
  if (!texOk) {
    paintGoldDisc(g, r, RTK14.boxFill);
  } else {
    clearNodeGraphics(btn);
    // Inner silver ring hint on top of sliced box.
    g.fillColor = rtkColor(RTK14.silver, 0);
    g.clear();
  }

  let labelNode = btn.getChildByName('Label');
  if (!labelNode) {
    labelNode = new Node('Label');
    btn.addChild(labelNode);
  }
  labelNode.layer = Layers.Enum.UI_2D;
  let lut = labelNode.getComponent(UITransform);
  if (!lut) {
    lut = labelNode.addComponent(UITransform);
  }
  const labelBox = Math.max(16, size - 16);
  lut.setContentSize(labelBox, labelBox);
  lut.setAnchorPoint(0.5, 0.5);
  labelNode.setPosition(0, 0, 0);
  let label = labelNode.getComponent(Label);
  if (!label) {
    label = labelNode.addComponent(Label);
  }
  label.string = labelText;
  label.horizontalAlign = Label.HorizontalAlign.CENTER;
  label.verticalAlign = Label.VerticalAlign.CENTER;
  label.overflow = Label.Overflow.NONE;
  applyInkLabel(label, UI_FONT_MIN);
  forwardButtonLabelHits(labelNode);
  labelNode.setSiblingIndex(btn.children.length - 1);
}

/** Style a rectangular control as a parchment menu slat. */
export function styleMenuSlatButton(
  btn: Node,
  labelText: string,
  width: number,
  height: number,
  selected = false,
): void {
  let ut = btn.getComponent(UITransform);
  if (!ut) {
    ut = btn.addComponent(UITransform);
  }
  ut.setContentSize(width, height);

  let labelNode = btn.getChildByName('Label');
  if (!labelNode) {
    labelNode = new Node('Label');
    btn.addChild(labelNode);
  }
  labelNode.layer = Layers.Enum.UI_2D;
  let lut = labelNode.getComponent(UITransform);
  if (!lut) {
    lut = labelNode.addComponent(UITransform);
  }
  const inset = Math.max(UI_TEXT_INSET_MIN, Math.min(10, Math.floor(Math.min(width, height) / 4)));
  lut.setContentSize(Math.max(8, width - inset * 2), Math.max(8, height - inset * 2));
  lut.setAnchorPoint(0.5, 0.5);
  labelNode.setPosition(0, 0, 0);
  let label = labelNode.getComponent(Label);
  if (!label) {
    label = labelNode.addComponent(Label);
  }
  label.string = labelText;
  label.horizontalAlign = Label.HorizontalAlign.CENTER;
  label.verticalAlign = Label.VerticalAlign.CENTER;
  // Fixed ≥ UI_FONT_MIN — never height-based shrink / Overflow.SHRINK.
  label.overflow = Label.Overflow.NONE;
  applyInkLabel(label, UI_FONT_MIN);

  let g = btn.getComponent(Graphics);
  if (!g) {
    g = btn.addComponent(Graphics);
  }
  const texOk = applyFantasyBox(
    btn,
    width,
    height,
    selected ? 'select' : 'normal',
    'TexBg',
    0,
  );
  if (!texOk) {
    paintMenuSlat(g, width, height, selected);
  } else {
    clearNodeGraphics(btn);
    if (selected) {
      g.fillColor = rtkColor(RTK14.silver, 255);
      const tipX = width / 2 - 8;
      g.moveTo(tipX, 0);
      g.lineTo(tipX + 10, 7);
      g.lineTo(tipX + 10, -7);
      g.close();
      g.fill();
    }
  }
  forwardButtonLabelHits(labelNode);
  labelNode.setSiblingIndex(btn.children.length - 1);
}

/**
 * Decorative edge strip LEFT of the command rail (visual only).
 * Kept clear of 진행 (proceedY) and rail slot faces — no sweeping arc.
 */
export function ensureLeftMenuSpine(parent: Node): Node {
  let spine = parent.getChildByName('RtkMenuSpine');
  if (!spine) {
    spine = new Node('RtkMenuSpine');
    parent.addChild(spine);
  }
  spine.layer = Layers.Enum.UI_2D;
  // Canvas left gutter only (rail left ≈ −616); never reach proceed/rail X.
  const railLeft = RTK_HUD.menuX - RTK_HUD.menuW / 2;
  spine.setPosition(Math.min(-620, railLeft - 48), 20, 0);
  spine.setSiblingIndex(0);
  let ut = spine.getComponent(UITransform);
  if (!ut) {
    ut = spine.addComponent(UITransform);
  }
  ut.setContentSize(2, 2);
  const g = spine.getComponent(Graphics) ?? spine.addComponent(Graphics);
  g.clear();
  // Vertical wood fillet — stays in the left gutter (x local 0..12).
  const topY = RTK_HUD.menuTopY - 20;
  // Include session actions under 로그 (slots 6–7: 저장 / 새로시작).
  const botY = RTK_HUD.menuTopY - RTK_HUD.menuGap * 7 - 20;
  g.strokeColor = rtkColor(RTK14.wood, 180);
  g.lineWidth = 6;
  g.moveTo(0, topY);
  g.lineTo(0, botY);
  g.stroke();
  g.strokeColor = rtkColor(RTK14.silver, 120);
  g.lineWidth = 1.5;
  g.moveTo(5, topY);
  g.lineTo(5, botY);
  g.stroke();
  return spine;
}

/** Bottom advice / dialogue bar. */
export function buildAdviceBar(parent: Node, initialText: string): {
  root: Node;
  label: Label;
} {
  let root = parent.getChildByName('RtkAdviceBar');
  if (!root) {
    root = new Node('RtkAdviceBar');
    parent.addChild(root);
  }
  root.layer = Layers.Enum.UI_2D;
  root.setPosition(40, RTK_HUD.adviceY, 0);
  let ut = root.getComponent(UITransform);
  if (!ut) {
    ut = root.addComponent(UITransform);
  }
  ut.setContentSize(RTK_HUD.adviceW, RTK_HUD.adviceH);
  // Full size for drawing; MapScene hit-tests only buttons (DOM bridge).
  const g = root.getComponent(Graphics) ?? root.addComponent(Graphics);
  const adviceTex = applyFantasyBox(
    root,
    RTK_HUD.adviceW,
    RTK_HUD.adviceH,
    'normal',
    'TexBg',
    0,
  );
  if (!adviceTex) {
    paintAdviceBar(g, RTK_HUD.adviceW, RTK_HUD.adviceH);
  } else {
    clearNodeGraphics(root);
  }

  const label = ensureLabel(root, 'AdviceText', initialText, 0, 15);
  label.node.setSiblingIndex(root.children.length - 1);
  applyInkLabel(label, 15);
  const advicePad = resolveUiTextInset(RTK_HUD.adviceW, RTK_HUD.adviceH, UI_TEXT_INSET);
  const layout = infoBoxLabelLayout(RTK_HUD.adviceW, RTK_HUD.adviceH, {
    padding: advicePad,
  });
  label.horizontalAlign = Label.HorizontalAlign.LEFT;
  label.verticalAlign = Label.VerticalAlign.CENTER;
  label.overflow = Label.Overflow.CLAMP;
  const lut = label.node.getComponent(UITransform);
  if (lut) {
    lut.setContentSize(layout.w, layout.h);
    lut.setAnchorPoint(0, 0.5);
  }
  label.node.setPosition(layout.x, layout.y, 0);
  return { root, label };
}

export function refreshPlayerCardLabels(
  card: {
    turnLabel: Label;
    lordLabel: Label;
    ordersLabel: Label;
    rankLabel: Label;
  },
  info: Rtk14PlayerCardInfo,
): void {
  card.turnLabel.string = formatRtkDate(info.turn);
  card.lordLabel.string = info.lordName;
  // Orders shown as number beside icon in StrategyHud resource row.
  card.ordersLabel.string = `${Math.max(0, info.orders)}`;
  card.rankLabel.string = info.rankLabel ?? '왕도\nLv.1';
}

/** Domestic / overlay panel background — B3 Fantasy UI Box. */
export function paintDomesticChrome(root: Node, width = 720, height = 560): void {
  let ut = root.getComponent(UITransform);
  if (!ut) {
    ut = root.addComponent(UITransform);
  }
  ut.setContentSize(width, height);
  const g = root.getComponent(Graphics) ?? root.addComponent(Graphics);
  const panelOk = applyFantasyBox(root, width, height, 'normal', 'TexBg', 0);
  if (!panelOk) {
    paintParchmentPanel(g, width, height, { fillAlpha: 235, radius: 12, lineWidth: 3 });
  } else {
    clearNodeGraphics(root);
  }
}

/** Soft B3 fill for legacy rect buttons that are not menu slats. */
export function paintRtkRectButton(
  node: Node,
  width: number,
  height: number,
  fillHex: string = RTK14.boxFillDark,
): void {
  paintPanelButton(
    node,
    width,
    height,
    rtkColor(fillHex, 235),
    rtkColor(RTK14.silver, 255),
    rtkColor(RTK14.ink, 255),
  );
}

export function ensureRtkPanelButton(
  parent: Node,
  name: string,
  labelText: string,
  y: number,
  width: number,
  height: number,
  fillHex: string = RTK14.boxFillDark,
): Node {
  const btn = ensurePanelButton(
    parent,
    name,
    labelText,
    y,
    width,
    height,
    rtkColor(fillHex, 235),
  );
  // Prefer sliced B3 box over flat cream rect.
  if (!applyFantasyBox(btn, width, height, 'normal', 'TexBg', 0)) {
    paintRtkRectButton(btn, width, height, fillHex);
  }
  return btn;
}

/** Hide unused Color import warning by exporting a helper used by MapScene. */
export function rtkInkColor(): Color {
  return rtkColor(RTK14.ink, 255);
}
