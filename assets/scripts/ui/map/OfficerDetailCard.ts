import {
  Color,
  Graphics,
  Label,
  LabelShadow,
  Layers,
  Node,
  Sprite,
  SpriteFrame,
  UITransform,
  Vec2,
} from 'cc';
import { ensurePanelButton } from '../SceneUiUtil';
import { loadGeneralPortrait } from './GeneralPortraitLoader';
import {
  buildOfficerDetailLayout,
  darkenHexColor,
  gaugeColorForRatio,
  gaugeRatio,
  OFFICER_DETAIL_SCALE,
  OfficerDetailLayout,
  OSS_COLORS,
  OSS_PORTRAIT_SHADOW_OFFSET,
  OSS_SHADOW_ALPHA,
  OSS_WINDOW_SHADOW_OFFSET,
  ossPointToLocal,
  ossRectCenterToLocal,
  OssRect,
  STAT_GAUGE_MAX,
  verticalGradientBands,
} from './OfficerDetailLayout';
import { OfficerDetailView, OFFICER_STAT_KEYS } from './OfficerDetailModel';

/**
 * 무장 상세 카드 — eiketsuden-reloaded 장수 상세 화면의 배치·색·초상 카드 모양을 따른다.
 * (수치/색은 OfficerDetailLayout.ts 참고. 이미지는 공개 도메인 초상 PNG.)
 */

const GRADIENT_BANDS = 32;
const NAME_FONT_SIZE = 20;
/** UI_FONT_MIN(15) 이상 — StrategyHud 와 같은 본문 최소 글자 */
const TEXT_FONT_SIZE = 15;
/** 원본 좌표 단위의 줄 높이 (텍스트를 세로 중앙에 맞출 때 사용) */
const NAME_LINE_HEIGHT = 18;
const TEXT_LINE_HEIGHT = 14;
const CLOSE_BUTTON_SIZE = 26;
/** bars.rs: 채움 아래쪽 색은 위쪽의 60%, 위 1px 하이라이트는 흰색 35% */
const GAUGE_FILL_DARKEN = 0.6;
const GAUGE_HIGHLIGHT_ALPHA = 0.35;

type HorizontalAnchor = 'left' | 'right';

function hexToColor(hex: number, alpha = 1): Color {
  return new Color((hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff, Math.round(alpha * 255));
}

function ensureChildNode(parent: Node, name: string): Node {
  let child = parent.getChildByName(name);
  if (!child) {
    child = new Node(name);
    parent.addChild(child);
  }
  child.layer = Layers.Enum.UI_2D;
  if (!child.getComponent(UITransform)) {
    child.addComponent(UITransform);
  }
  return child;
}

function ensureGraphics(parent: Node, name: string): Graphics {
  const node = ensureChildNode(parent, name);
  return node.getComponent(Graphics) ?? node.addComponent(Graphics);
}

export class OfficerDetailCard {
  readonly root: Node;
  readonly closeButton: Node;

  private readonly layout: OfficerDetailLayout;
  private readonly scale = OFFICER_DETAIL_SCALE;
  private readonly chrome: Graphics;
  private readonly portraitBack: Graphics;
  private readonly portraitSprite: Sprite;
  private readonly portraitFrame: Graphics;
  private readonly gauges: Graphics;
  private readonly nameLabel: Label;
  private readonly hanjaLabel: Label;
  private readonly noteLabel: Label;
  private readonly headerLabels: Label[];
  private readonly statTitleLabels: Label[];
  private readonly statValueLabels: Label[];
  /** 비동기 초상 로딩이 늦게 끝났을 때 이미 다른 무장으로 바뀐 경우를 걸러낸다. */
  private showToken = 0;

  constructor(parent: Node, name: string) {
    this.layout = buildOfficerDetailLayout(OFFICER_STAT_KEYS.length);
    const { w, h } = this.layout.windowSize;

    this.root = ensureChildNode(parent, name);
    this.root.getComponent(UITransform)!.setContentSize(w * this.scale, h * this.scale);
    this.root.active = false;

    this.chrome = ensureGraphics(this.root, 'Chrome');
    this.portraitBack = ensureGraphics(this.root, 'PortraitBack');
    const spriteNode = ensureChildNode(this.root, 'PortraitSprite');
    this.portraitSprite = spriteNode.getComponent(Sprite) ?? spriteNode.addComponent(Sprite);
    this.portraitSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    this.portraitSprite.type = Sprite.Type.SIMPLE;
    this.portraitFrame = ensureGraphics(this.root, 'PortraitFrame');
    this.gauges = ensureGraphics(this.root, 'Gauges');

    this.nameLabel = this.createLabel('Name', this.layout.nameAt, NAME_LINE_HEIGHT, w - 16, 'left', NAME_FONT_SIZE, OSS_COLORS.textName);
    this.hanjaLabel = this.createLabel('Hanja', this.layout.hanjaAt, TEXT_LINE_HEIGHT, w - 16, 'left', TEXT_FONT_SIZE, OSS_COLORS.text);
    this.noteLabel = this.createLabel('SubstituteNote', this.layout.substituteTagAt, TEXT_LINE_HEIGHT, w - 16, 'left', TEXT_FONT_SIZE, OSS_COLORS.textBad);
    this.headerLabels = this.layout.headerLines.map((line, index) =>
      this.createLabel(
        `Header${index}`,
        line,
        TEXT_LINE_HEIGHT,
        line.w,
        'left',
        TEXT_FONT_SIZE,
        index === 0 ? OSS_COLORS.textAccent : OSS_COLORS.textDim,
      ),
    );
    this.statTitleLabels = this.layout.statRows.map((row, index) =>
      this.createLabel(`StatLabel${index}`, row.label, TEXT_LINE_HEIGHT, 28, 'left', TEXT_FONT_SIZE, OSS_COLORS.textDim),
    );
    this.statValueLabels = this.layout.statRows.map((row, index) =>
      this.createLabel(
        `StatValue${index}`,
        { x: row.valueRight - 28, y: row.label.y },
        TEXT_LINE_HEIGHT,
        28,
        'right',
        TEXT_FONT_SIZE,
        OSS_COLORS.text,
      ),
    );

    this.closeButton = ensurePanelButton(
      this.root,
      'OfficerDetailClose',
      '',
      0,
      CLOSE_BUTTON_SIZE,
      CLOSE_BUTTON_SIZE,
    );
    this.closeButton.setPosition(
      (w / 2) * this.scale - CLOSE_BUTTON_SIZE / 2 - 2,
      (h / 2) * this.scale - CLOSE_BUTTON_SIZE / 2 - 2,
      0,
    );

    this.paintStaticChrome();
  }

  get contentSize(): { width: number; height: number } {
    return {
      width: this.layout.windowSize.w * this.scale,
      height: this.layout.windowSize.h * this.scale,
    };
  }

  get isVisible(): boolean {
    return this.root.active;
  }

  setCloseLabel(text: string): void {
    const label = this.closeButton.getChildByName('Label')?.getComponent(Label);
    if (label) {
      label.string = text;
    }
  }

  hide(): void {
    this.root.active = false;
    this.showToken += 1;
  }

  /** 카드를 채워 보여 준다. 초상은 비동기로 로드되며, 로드 전/실패 시에는 실루엣을 보여 준다. */
  show(view: OfficerDetailView): void {
    this.root.active = true;
    this.showToken += 1;
    const token = this.showToken;

    this.nameLabel.string = view.name;
    this.hanjaLabel.string = view.hanjaLine ?? '';
    this.noteLabel.string = view.substituteNote ?? '';
    view.headerLines.forEach((text, index) => {
      this.headerLabels[index].string = text;
    });
    view.stats.forEach((stat, index) => {
      this.statTitleLabels[index].string = stat.label;
      this.statValueLabels[index].string = String(stat.value);
    });
    this.paintGauges(view);

    this.setPortraitSprite(null);
    void loadGeneralPortrait(view.portraitCode).then((frame) => {
      if (token === this.showToken) {
        this.setPortraitSprite(frame);
      }
    });
  }

  // ---- 그리기 ----

  /** OSS 좌상단 기준 사각형 → Graphics 로컬 사각형(좌하단 x,y + 폭,높이). */
  private toLocalRect(rect: OssRect): { x: number; y: number; w: number; h: number } {
    const { w, h } = this.layout.windowSize;
    return {
      x: (rect.x - w / 2) * this.scale,
      y: (h / 2 - rect.y - rect.h) * this.scale,
      w: rect.w * this.scale,
      h: rect.h * this.scale,
    };
  }

  private fillRect(g: Graphics, rect: OssRect, hex: number, alpha = 1): void {
    if (rect.w <= 0 || rect.h <= 0) {
      return;
    }
    const local = this.toLocalRect(rect);
    g.fillColor = hexToColor(hex, alpha);
    g.rect(local.x, local.y, local.w, local.h);
    g.fill();
  }

  /** 두께 1(원본 단위) 테두리. */
  private strokeRect(g: Graphics, rect: OssRect, hex: number): void {
    this.fillRect(g, { x: rect.x, y: rect.y, w: rect.w, h: 1 }, hex);
    this.fillRect(g, { x: rect.x, y: rect.y + rect.h - 1, w: rect.w, h: 1 }, hex);
    this.fillRect(g, { x: rect.x, y: rect.y + 1, w: 1, h: rect.h - 2 }, hex);
    this.fillRect(g, { x: rect.x + rect.w - 1, y: rect.y + 1, w: 1, h: rect.h - 2 }, hex);
  }

  private fillGradientV(g: Graphics, rect: OssRect, topHex: number, bottomHex: number): void {
    const bands = verticalGradientBands(topHex, bottomHex, GRADIENT_BANDS);
    const bandHeight = rect.h / bands.length;
    bands.forEach((hex, index) => {
      this.fillRect(g, { x: rect.x, y: rect.y + index * bandHeight, w: rect.w, h: bandHeight + 0.5 }, hex);
    });
  }

  private static inset(rect: OssRect, amount: number): OssRect {
    return {
      x: rect.x + amount,
      y: rect.y + amount,
      w: Math.max(0, rect.w - amount * 2),
      h: Math.max(0, rect.h - amount * 2),
    };
  }

  /** window.rs::draw_window_ex(Panel): 그림자, 짙은 파랑 그라데이션, 3중 테두리. */
  private paintWindow(g: Graphics, window: OssRect): void {
    this.fillRect(
      g,
      { x: window.x + OSS_WINDOW_SHADOW_OFFSET, y: window.y + OSS_WINDOW_SHADOW_OFFSET, w: window.w, h: window.h },
      0x000000,
      OSS_SHADOW_ALPHA,
    );
    this.fillGradientV(g, window, OSS_COLORS.panelTop, OSS_COLORS.panelBottom);
    this.strokeRect(g, window, OSS_COLORS.borderOuter);
    const bevel = OfficerDetailCard.inset(window, 1);
    this.fillRect(g, { x: bevel.x, y: bevel.y, w: bevel.w, h: 1 }, OSS_COLORS.borderLight);
    this.fillRect(g, { x: bevel.x, y: bevel.y, w: 1, h: bevel.h }, OSS_COLORS.borderLight);
    this.fillRect(g, { x: bevel.x, y: bevel.y + bevel.h - 1, w: bevel.w, h: 1 }, OSS_COLORS.borderMid);
    this.fillRect(g, { x: bevel.x + bevel.w - 1, y: bevel.y + 1, w: 1, h: bevel.h - 1 }, OSS_COLORS.borderMid);
    this.strokeRect(g, OfficerDetailCard.inset(window, 2), OSS_COLORS.borderInner);
  }

  /** art.rs::draw_portrait_card 의 그림자·배경 그라데이션(이미지 아래층). */
  private paintPortraitBack(withSilhouette: boolean): void {
    const g = this.portraitBack;
    g.clear();
    const card = this.layout.portrait;
    this.fillRect(
      g,
      {
        x: card.x + OSS_PORTRAIT_SHADOW_OFFSET,
        y: card.y + OSS_PORTRAIT_SHADOW_OFFSET,
        w: card.w,
        h: card.h,
      },
      0x000000,
      OSS_SHADOW_ALPHA,
    );
    const inner = OfficerDetailCard.inset(card, 2);
    this.fillGradientV(g, inner, OSS_COLORS.portraitInnerTop, OSS_COLORS.portraitInnerBottom);
    if (withSilhouette) {
      this.paintSilhouette(g, inner);
    }
  }

  /** 초상이 없을 때의 실루엣(머리 + 어깨). */
  private paintSilhouette(g: Graphics, inner: OssRect): void {
    const color = hexToColor(OSS_COLORS.borderMid, 0.45);
    const local = this.toLocalRect(inner);
    g.fillColor = color;
    const headRadius = local.h * 0.17;
    g.circle(local.x + local.w / 2, local.y + local.h * 0.58, headRadius);
    g.fill();
    g.ellipse(local.x + local.w / 2, local.y + local.h * 0.08, local.w * 0.36, local.h * 0.3);
    g.fill();
  }

  /** art.rs 프레임: 바깥 외곽선, 중간 베벨, 좌상단 하이라이트. */
  private paintPortraitFrame(): void {
    const g = this.portraitFrame;
    g.clear();
    const card = this.layout.portrait;
    this.strokeRect(g, card, OSS_COLORS.borderOuter);
    const bevel = OfficerDetailCard.inset(card, 1);
    this.strokeRect(g, bevel, OSS_COLORS.borderMid);
    this.fillRect(g, { x: bevel.x, y: bevel.y, w: bevel.w, h: 1 }, OSS_COLORS.borderLight);
    this.fillRect(g, { x: bevel.x, y: bevel.y, w: 1, h: bevel.h }, OSS_COLORS.borderLight);
  }

  private paintStaticChrome(): void {
    this.chrome.clear();
    const { w, h } = this.layout.windowSize;
    this.paintWindow(this.chrome, { x: 0, y: 0, w, h });
    this.paintPortraitBack(true);
    this.paintPortraitFrame();

    const spriteNode = this.portraitSprite.node;
    const innerLocal = this.toLocalRect(OfficerDetailCard.inset(this.layout.portrait, 2));
    spriteNode.getComponent(UITransform)!.setContentSize(innerLocal.w, innerLocal.h);
    const center = ossRectCenterToLocal(this.layout.portrait, this.layout.windowSize, this.scale);
    spriteNode.setPosition(center.x, center.y, 0);
  }

  /** bars.rs::draw_gauge: 배경 + 테두리 + 채움(위쪽 밝은 선). */
  private paintGauges(view: OfficerDetailView): void {
    const g = this.gauges;
    g.clear();
    view.stats.forEach((stat, index) => {
      const rect = this.layout.statRows[index].gauge;
      this.fillRect(g, rect, OSS_COLORS.gaugeBg);
      this.strokeRect(g, rect, OSS_COLORS.gaugeFrame);
      const inner = OfficerDetailCard.inset(rect, 1);
      const ratio = gaugeRatio(stat.value, STAT_GAUGE_MAX);
      const fillWidth = Math.round(inner.w * ratio);
      if (fillWidth > 0 && inner.h > 0) {
        const fill: OssRect = { x: inner.x, y: inner.y, w: fillWidth, h: inner.h };
        const base = gaugeColorForRatio(ratio);
        this.fillGradientV(g, fill, base, darkenHexColor(base, GAUGE_FILL_DARKEN));
        this.fillRect(g, { x: fill.x, y: fill.y, w: fill.w, h: 1 }, 0xffffff, GAUGE_HIGHLIGHT_ALPHA);
      }
    });
  }

  private setPortraitSprite(frame: SpriteFrame | null): void {
    this.portraitSprite.spriteFrame = frame;
    this.portraitSprite.node.active = frame !== null;
    this.paintPortraitBack(frame === null);
  }

  // ---- 라벨 ----

  private createLabel(
    name: string,
    at: { x: number; y: number },
    lineHeight: number,
    ossWidth: number,
    anchor: HorizontalAnchor,
    fontSize: number,
    colorHex: number,
  ): Label {
    const node = ensureChildNode(this.root, name);
    const label = node.getComponent(Label) ?? node.addComponent(Label);
    label.fontSize = fontSize;
    label.lineHeight = fontSize + 2;
    label.color = hexToColor(colorHex);
    label.horizontalAlign = anchor === 'left' ? Label.HorizontalAlign.LEFT : Label.HorizontalAlign.RIGHT;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    label.overflow = Label.Overflow.CLAMP;
    label.enableWrapText = false;
    const ut = node.getComponent(UITransform)!;
    ut.setContentSize(ossWidth * this.scale, lineHeight * this.scale);
    ut.setAnchorPoint(new Vec2(anchor === 'left' ? 0 : 1, 0.5));
    const textLeftOrRight = anchor === 'left' ? at.x : at.x + ossWidth;
    const local = ossPointToLocal(
      { x: textLeftOrRight, y: at.y },
      lineHeight,
      this.layout.windowSize,
      this.scale,
    );
    node.setPosition(local.x, local.y, 0);
    const shadow = node.getComponent(LabelShadow) ?? node.addComponent(LabelShadow);
    shadow.color = new Color(0, 0, 0, 178);
    shadow.offset = new Vec2(1, -1);
    shadow.blur = 0;
    return label;
  }
}
