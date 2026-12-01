import { Color, Graphics, Label, Layers, Node, UITransform } from 'cc';
import { colorFromHex } from '../SceneUiUtil';
import { UI_FONT_MIN } from './InfoBoxText';

/**
 * B3 Fantasy UI Box visual tokens (silver filigree + dark reddish fill).
 * Source: OpenGameArt Fantasy UI Box (CC0, StumpyStrust) — not KOEI assets.
 */
export const RTK14 = {
  /** Bright silver highlight on filigree */
  silver: '#d8d8d8',
  silverLight: '#f0f0f0',
  silverDark: '#6e6e6e',
  /** Alias kept for existing call sites — maps to silver accents */
  gold: '#c9c9c9',
  goldLight: '#e8e8e8',
  goldDark: '#5a5a5a',
  wood: '#3a1810',
  woodDark: '#1a0c08',
  /** Dark mahogany / burnt sienna fill (box center ≈ rgb 171,66,35) */
  boxFill: '#ab4223',
  boxFillDark: '#5a2818',
  parchment: '#ab4223',
  parchmentDark: '#6e3018',
  /** Light text on dark red panels */
  ink: '#f2e6d4',
  bronze: '#8a4a28',
  panelFill: '#2a140e',
  adviceFill: '#2a140e',
  darkPanel: '#2a140e',
  seaMini: '#204858',
  landMini: '#6e5c3a',
  ownMini: '#2ec86e',
  ownGlow: '#2ecc71',
  enemyGlow: '#e74c3c',
  neutralGlow: '#d4af37',
  namePlateBg: '#3a1810',
} as const;

export function rtkColor(hex: string, alpha = 255): Color {
  return colorFromHex(hex, alpha);
}

/** Semi-transparent dark red panel with silver trim (Graphics fallback for B3). */
export function paintParchmentPanel(
  g: Graphics,
  width: number,
  height: number,
  opts?: { fillAlpha?: number; radius?: number; lineWidth?: number },
): void {
  const fillA = opts?.fillAlpha ?? 235;
  const radius = opts?.radius ?? 10;
  const lineWidth = opts?.lineWidth ?? 3;
  const hw = width / 2;
  const hh = height / 2;
  g.clear();
  g.fillColor = rtkColor(RTK14.boxFillDark, fillA);
  g.roundRect(-hw, -hh, width, height, radius);
  g.fill();
  g.fillColor = rtkColor(RTK14.boxFill, Math.min(200, fillA));
  g.roundRect(-hw + 5, -hh + 5, width - 10, height - 10, Math.max(4, radius - 2));
  g.fill();
  g.strokeColor = rtkColor(RTK14.silver, 255);
  g.lineWidth = lineWidth;
  g.roundRect(-hw, -hh, width, height, radius);
  g.stroke();
  g.strokeColor = rtkColor(RTK14.silverLight, 140);
  g.lineWidth = 1;
  g.roundRect(-hw + 3, -hh + 3, width - 6, height - 6, Math.max(3, radius - 2));
  g.stroke();
}

/** Dark translucent advice / log bar with silver rim. */
export function paintAdviceBar(g: Graphics, width: number, height: number): void {
  const hw = width / 2;
  const hh = height / 2;
  g.clear();
  g.fillColor = rtkColor(RTK14.boxFillDark, 220);
  g.roundRect(-hw, -hh, width, height, Math.min(10, height / 2));
  g.fill();
  g.strokeColor = rtkColor(RTK14.silver, 200);
  g.lineWidth = 1.5;
  g.roundRect(-hw, -hh, width, height, Math.min(10, height / 2));
  g.stroke();
}

/** Circular silver-rimmed proceed / back disc with dark red face. */
export function paintGoldDisc(
  g: Graphics,
  radius: number,
  fillHex: string = RTK14.boxFill,
): void {
  g.clear();
  g.fillColor = rtkColor(RTK14.silverDark, 255);
  g.circle(0, 0, radius);
  g.fill();
  g.fillColor = rtkColor(RTK14.silver, 255);
  g.circle(0, 0, radius - 3);
  g.fill();
  g.fillColor = rtkColor(RTK14.silverLight, 255);
  g.circle(0, 0, radius - 7);
  g.fill();
  g.fillColor = rtkColor(fillHex, 255);
  g.circle(0, 0, radius - 12);
  g.fill();
  g.strokeColor = rtkColor(RTK14.woodDark, 180);
  g.lineWidth = 1.5;
  g.circle(0, 0, radius - 12);
  g.stroke();
}

/** Rectangular B3 menu slat (silver rim + dark red fill). */
export function paintMenuSlat(
  g: Graphics,
  width: number,
  height: number,
  selected = false,
): void {
  const hw = width / 2;
  const hh = height / 2;
  g.clear();
  g.fillColor = rtkColor(selected ? RTK14.boxFill : RTK14.boxFillDark, selected ? 245 : 230);
  g.roundRect(-hw, -hh, width, height, 6);
  g.fill();
  g.strokeColor = rtkColor(selected ? RTK14.silverLight : RTK14.silver, 255);
  g.lineWidth = selected ? 2.5 : 2;
  g.roundRect(-hw, -hh, width, height, 6);
  g.stroke();
  if (selected) {
    g.fillColor = rtkColor(RTK14.silver, 255);
    const tipX = hw - 8;
    g.moveTo(tipX, 0);
    g.lineTo(tipX + 10, 7);
    g.lineTo(tipX + 10, -7);
    g.close();
    g.fill();
  }
}

/** Portrait placeholder: dark disc + silver ring. */
export function paintPortraitRing(g: Graphics, radius: number): void {
  g.clear();
  g.fillColor = rtkColor(RTK14.silverDark, 255);
  g.circle(0, 0, radius);
  g.fill();
  g.fillColor = rtkColor(RTK14.silver, 255);
  g.circle(0, 0, radius - 4);
  g.fill();
  g.fillColor = rtkColor(RTK14.silverLight, 255);
  g.circle(0, 0, radius - 9);
  g.fill();
  g.fillColor = rtkColor(RTK14.boxFillDark, 255);
  g.circle(0, 0, radius - 14);
  g.fill();
  g.fillColor = rtkColor(RTK14.ink, 220);
  g.circle(0, 8, radius * 0.26);
  g.fill();
  g.circle(0, -radius * 0.12, radius * 0.34);
  g.fill();
}

/** Large semi-transparent watermark title (e.g. 외교 / 내정). */
export function ensureWatermarkTitle(
  parent: Node,
  name: string,
  text: string,
  fontSize = 96,
): Label {
  let node = parent.getChildByName(name);
  if (!node) {
    node = new Node(name);
    parent.addChild(node);
  }
  node.layer = Layers.Enum.UI_2D;
  node.setPosition(180, -40, 0);
  let ut = node.getComponent(UITransform);
  if (!ut) {
    ut = node.addComponent(UITransform);
  }
  ut.setContentSize(480, fontSize + 40);
  let label = node.getComponent(Label);
  if (!label) {
    label = node.addComponent(Label);
  }
  label.string = text;
  label.fontSize = fontSize;
  label.color = rtkColor(RTK14.silver, 55);
  label.horizontalAlign = Label.HorizontalAlign.RIGHT;
  label.verticalAlign = Label.VerticalAlign.CENTER;
  return label;
}

/** Format turn number into a Three Kingdoms-style date string. */
export function formatRtkDate(turn: number): string {
  const t = Math.max(1, Math.floor(turn));
  const year = 190 + Math.floor((t - 1) / 36);
  const month = ((t - 1) % 12) + 1;
  const period = ['상순', '중순', '하순'][(t - 1) % 3];
  return `${year}년 ${month}월 ${period}`;
}

/** Enforce UI_FONT_MIN — never shrink body/chrome text below the floor. */
function clampLabelFont(label: Label, size?: number): void {
  const floor = UI_FONT_MIN;
  if (typeof size === 'number') {
    label.fontSize = Math.max(floor, Math.floor(size));
  } else if (label.fontSize < floor) {
    label.fontSize = floor;
  }
}

export function applyInkLabel(label: Label, size?: number): void {
  label.color = rtkColor(RTK14.ink, 255);
  clampLabelFont(label, size);
}

export function applyGoldLabel(label: Label, size?: number): void {
  label.color = rtkColor(RTK14.silverLight, 255);
  clampLabelFont(label, size);
}

export function applyParchmentLabel(label: Label, size?: number): void {
  label.color = rtkColor(RTK14.ink, 230);
  clampLabelFont(label, size);
}
