import {
  _decorator,
  Color,
  Component,
  Director,
  Graphics,
  Label,
  Layers,
  Node,
  UITransform,
  Vec3,
  director,
} from 'cc';

/** Minimal touch payload — avoid importing EventTouch (may be cut in web-desktop). */
interface TouchPointLike {
  getUILocation: () => { x: number; y: number };
}

interface TouchLike {
  getUILocation: () => { x: number; y: number };
  /** Changed touches in this event (Cocos EventTouch). */
  getTouches?: () => TouchPointLike[];
  /** All active touches — preferred for pinch. */
  getAllTouches?: () => TouchPointLike[];
}
import { GameBootstrap } from '../core/GameBootstrap';
import { WorldId } from '../core/WorldId';
import {
  formatGeneralBioInline,
  GeneralBioCatalog,
  loadGeneralBioCatalog,
} from '../data/GeneralBio';
import { OfficerDetailCard } from './map/OfficerDetailCard';
import { buildOfficerDetailView } from './map/OfficerDetailModel';
import { loadUiStrings, UiStrings } from '../data/UiStrings';
import { CommandType } from '../engine/Command';
import {
  generateWorldHexMap,
  HOME_MIN_HEXES,
  WorldHexMapData,
} from '../engine/worldmap/WorldHexMap';
import { hexKey } from '../engine/hex/HexGrid';
import { CityPanel } from './CityPanel';
import { CommandPanel } from './CommandPanel';
import { GeneralList } from './GeneralList';
import { GameSession } from './map/GameSession';
import {
  buildDomesticConfirmPanel,
  DomesticConfirmPanel,
} from './map/DomesticConfirmPanel';
import {
  clearScrollContent,
  createDomesticScroll,
  layoutScrollColumn,
} from './map/DomesticScroll';
import {
  bindSetupScrollClicks,
  buildStartSetupOverlay,
  StartSetupOverlay,
} from './map/StartSetupOverlay';
import { formatShownRateLine } from '../engine/AdvisorPreview';
import { OfficerSortKey } from '../engine/OfficerPick';
import { shouldApplyMapPan } from './map/MapPanPolicy';
import {
  applyZoomFactor,
  pinchZoomFactor,
  touchDistance,
  touchMidpoint,
  wheelZoomFactorFromDomDeltaY,
  wheelZoomFactorFromScrollY,
  zoomRootPosition,
} from './map/MapZoomPolicy';
import {
  applyCityLabelLayout,
  buildCityRenderList,
  CityRenderInfo,
  coastalSeaHexes,
  ensureCityLabel,
  lookupCityAtPixel,
  paintCityNamePlates,
  paintCityCornerOrnaments,
  paintCityTerritory,
  clusterOutlineFromTokens,
  CLUSTER_OUTLINE_SELECTED,
  paintClusterOutlineTriple,
  paintDesertLand,
  paintMountainLand,
  paintRoadTiles,
  paintSeaBackdrop,
  paintSeaHexes,
  paintUnownedLand,
  SEA_FILL,
  WORLD_HEX_SIZE,
} from './map/WorldHexRenderer';
import {
  CITY_LABEL_FONT_BASE,
  CITY_LABEL_FONT_MIN,
} from './map/CityNamePlate';
import {
  ensureCanvasCamera,
  ensureLabel,
  ensurePanelButton,
} from './SceneUiUtil';
import {
  RTK_HUD,
  ensureLeftMenuSpine,
  paintDomesticChrome,
  refreshPlayerCardLabels,
  styleCircularProceedButton,
  styleMenuSlatButton,
} from './style/Rtk14HudBuilder';
import { RTK14, ensureWatermarkTitle, rtkColor } from './style/Rtk14UiTheme';
import {
  countAppliedUiSprites,
  preloadRtk14UiTextures,
} from './style/Rtk14UiTextures';
import {
  COMMAND_RAIL_SLOTS,
  STRATEGY_HUD,
  buildAdviceLogTabBar,
  buildCityContextCard,
  buildMinimapHud,
  buildStrategyFactionCard,
  buildStubOverlayPanel,
  ensurePanelCloseButton,
  pointHitsNested,
  refreshCityContextActions,
  refreshCityContextCard,
  styleCommandRailSlot,
  type AdviceLogTabBar,
  type CityContextCard,
  type CommandRailId,
  type MinimapHud,
  type StubOverlayPanel,
} from './style/StrategyHud';
import {
  UI_TEXT_INSET,
  UI_TEXT_INSET_MIN,
  resolveUiTextInset,
} from './style/InfoBoxText';
import { UiExclusivePresenter } from './style/UiExclusivePresenter';

const { ccclass, property } = _decorator;

type UiMode = 'map' | 'domestic';

/** Left HUD control stack — all slots share the same X (no arc offset). */
/** Keep button fully inside 1280×720 canvas (−640..640) for reliable hit-tests. */
const LEFT_STACK_X = RTK_HUD.menuX;
const LEFT_STACK_TOP_Y = RTK_HUD.menuTopY;
const LEFT_STACK_GAP = RTK_HUD.menuGap;
const LEFT_BTN_W = RTK_HUD.menuW;
const LEFT_BTN_H = RTK_HUD.menuH;
/**
 * Domestic panel geometry (panel-local, origin = panel center).
 * Three independent zones: frame inset | leftRail | bodyText (no overlap).
 */
const DOM_PANEL_W = 680;
const DOM_PANEL_H = 520;
const DOM_BORDER_INSET = Math.max(10, UI_TEXT_INSET_MIN);
const DOM_RAIL_W = 110;
const DOM_RAIL_GAP = 14;
const DOM_BTN_H = 26;
const DOM_LEFT_TOP_Y = 220;
const DOM_LEFT_GAP = 30;
/** leftRail center X: inside frame, button fully clear of silver border. */
const DOM_LEFT_X = -DOM_PANEL_W / 2 + DOM_BORDER_INSET + DOM_RAIL_W / 2;
/** bodyText left edge: rail right + gap. */
const DOM_BODY_LEFT =
  DOM_LEFT_X + DOM_RAIL_W / 2 + DOM_RAIL_GAP;

/**
 * Main map scene: world hex territories, pan, city select → domestic UI.
 */
@ccclass('MapScene')
export class MapScene extends Component {
  @property(Label)
  turnLabel: Label | null = null;

  @property(Node)
  mapRoot: Node | null = null;

  /**
   * Legacy editor panel hooks — scenes are empty shells; runtime HUD owns UI.
   * Kept optional for Creator Inspector compatibility; always null in shipped builds.
   */
  @property(CityPanel)
  cityPanel: CityPanel | null = null;

  @property(GeneralList)
  generalList: GeneralList | null = null;

  @property(CommandPanel)
  commandPanel: CommandPanel | null = null;

  private saveButton: Node | null = null;
  private newGameButton: Node | null = null;
  private endingActive = false;

  private session: GameSession | null = null;
  private strings: UiStrings | null = null;
  /** 한자명·생몰년 조회 (선택 데이터, 로드 실패 시 null) */
  private bioCatalog: GeneralBioCatalog | null = null;
  private turnPrefix = '턴 ';
  private endTurnLabel = '진행';
  private statusLabel: Label | null = null;
  private selectSummaryLabel: Label | null = null;
  private playerCardTurnLabel: Label | null = null;
  private playerCardLordLabel: Label | null = null;
  private playerCardOrdersLabel: Label | null = null;
  private playerCardRankLabel: Label | null = null;
  private playerCardGoldLabel: Label | null = null;
  private playerCardFoodLabel: Label | null = null;
  private playerCardRoot: Node | null = null;
  private adviceBarRoot: Node | null = null;
  private adviceLogTabs: AdviceLogTabBar | null = null;
  private cityContextCard: CityContextCard | null = null;
  private minimapHud: MinimapHud | null = null;
  private logRailButton: Node | null = null;
  private stubOverlay: StubOverlayPanel | null = null;
  private domesticConfirm: DomesticConfirmPanel | null = null;
  private startSetupOverlay: StartSetupOverlay | null = null;
  private setupCityHighlight: string | null = null;
  private officerPickSortKey: OfficerSortKey = 'force';
  private officerPickAscending = false;
  private pendingConfirmType: CommandType | null = null;
  private adviceExpandButton: Node | null = null;
  private domesticCloseButton: Node | null = null;
  private adviceText = '';
  private logLines: string[] = [];
  private menuSpine: Node | null = null;
  /** Context / Domestic / Stub — at most one active. */
  private exclusiveUi: UiExclusivePresenter | null = null;

  private mode: UiMode = 'map';
  private worldMap: WorldHexMapData | null = null;
  private cityRenders: CityRenderInfo[] = [];
  private hexLayer: Node | null = null;
  private labelLayer: Node | null = null;
  private highlightLayer: Node | null = null;
  private mapHud: Node | null = null;
  private domesticRoot: Node | null = null;
  private domesticBody: Label | null = null;
  private domesticTitle: Label | null = null;
  private domesticQueueLabel: Label | null = null;
  private domesticHintLabel: Label | null = null;
  /** 무장 상세 카드 (선택된 장수를 다시 누르면 본문 대신 표시). */
  private officerDetailCard: OfficerDetailCard | null = null;
  private officerDetailOpen = false;
  private endTurnButton: Node | null = null;
  private enterCityButton: Node | null = null;
  /** Non-owned city action stack (전행/외교/인재영입/정보). */
  private foreignActionRoot: Node | null = null;
  private foreignActionButtons: Node[] = [];
  /** Highlighted officer for next domestic enqueue (null → first garrison). */
  private selectedOfficerCode: number | null = null;
  /** Local pending queue before 확정 (duplicates allowed). */
  private pendingDomestic: Array<{ type: CommandType; generalCode?: number }> = [];
  private enterCityEnabled = false;

  private static readonly FOREIGN_ACTIONS = [
    'march',
    'diplomacy',
    'recruit',
    'info',
  ] as const;

  private dragMoved = false;
  /** True only between TOUCH/MOUSE down and up — hover must not pan. */
  private mapPointerDown = false;
  private lastTouch = new Vec3();
  private mapScale = 1;
  /** Two-finger pinch active — suppress single-finger pan. */
  private mapPinching = false;
  private pinchLastDist = 0;
  private pinchLastMid = { x: 0, y: 0 };
  /** Detach DOM pointer bridge (web-desktop mouse path). */
  private domHudCleanup: (() => void) | null = null;
  private domPointerDown = false;
  private domDragMoved = false;
  private domLastClient = { x: 0, y: 0 };

  async onLoad(): Promise<void> {
    this.node.layer = Layers.Enum.UI_2D;
    ensureCanvasCamera(this.node, new Color(12, 28, 36, 255));

    // Load self-made UI SpriteFrames before HUD paint (Graphics fallback if missing).
    const texStatus = await preloadRtk14UiTextures();
    console.log('[MapScene] Rtk14 UI textures', texStatus);

    // Strategy faction card (thick frame / portrait ring / resource icons — OSS-inspired, no KOEI).
    const card = buildStrategyFactionCard(this.node);
    this.playerCardRoot = card.root;
    this.playerCardTurnLabel = card.turnLabel;
    this.playerCardLordLabel = card.lordLabel;
    this.playerCardOrdersLabel = card.ordersLabel;
    this.playerCardRankLabel = card.rankLabel;
    this.playerCardGoldLabel = card.goldLabel;
    this.playerCardFoodLabel = card.foodLabel;
    // Keep TurnLabel name for pc_runtime_verify probes.
    if (!this.turnLabel) {
      this.turnLabel = ensureLabel(this.node, 'TurnLabel', '턴 -', 300, 22);
    }
    this.turnLabel.node.setPosition(RTK_HUD.cardX + 40, RTK_HUD.cardY + 55, 0);
    this.turnLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    this.turnLabel.node.active = false; // mirrored into player card date line

    const advice = buildAdviceLogTabBar(this.node, '맵 로딩…');
    this.adviceLogTabs = advice;
    this.adviceBarRoot = advice.root;
    this.statusLabel = advice.bodyLabel;
    this.adviceText = '맵 로딩…';
    this.statusLabel.node.name = 'AdviceText';
    this.bindControlButton(advice.adviceTab, () => this.setAdviceLogTab('advice'));
    this.bindControlButton(advice.logTab, () => this.setAdviceLogTab('log'));

    this.cityContextCard = buildCityContextCard(this.node);
    this.bindControlButton(this.cityContextCard.closeButton, () => {
      this.session?.selectCity(null);
      this.exclusiveUi?.closeAll();
      refreshCityContextActions(this.cityContextCard, 'none');
      refreshCityContextCard(this.cityContextCard, null);
      this.refreshSelectSummary();
      this.paintSelectionHighlight();
    });
    // In-panel action row (visible near selection) — same handlers as left rail.
    for (const btn of this.cityContextCard.ownedActionButtons) {
      this.bindControlButton(btn, () => this.onEnterCityClicked());
    }
    MapScene.FOREIGN_ACTIONS.forEach((action, i) => {
      const btn = this.cityContextCard?.foreignActionButtons[i];
      if (btn) {
        this.bindControlButton(btn, () => this.onForeignCityAction(action));
      }
    });
    this.minimapHud = buildMinimapHud(this.node);
    if (this.minimapHud) {
      const miniTitle = this.minimapHud.root.getChildByName('MiniTitle')?.getComponent(Label);
      // Title refreshed after strings load; placeholder until then.
      if (miniTitle) {
        miniTitle.string = '전황';
      }
    }
    this.stubOverlay = buildStubOverlayPanel(this.node, 'StubOverlay');
    this.bindControlButton(this.stubOverlay.closeButton, () => this.hideStubOverlay());
    this.domesticConfirm = buildDomesticConfirmPanel(this.node, 'DomesticConfirm');
    this.bindControlButton(this.domesticConfirm.proceedButton, () => {
      void this.onDomesticConfirmProceed();
    });
    this.bindControlButton(this.domesticConfirm.cancelButton, () => {
      this.domesticConfirm?.hide();
      this.pendingConfirmType = null;
    });
    this.startSetupOverlay = buildStartSetupOverlay(this.node, 'StartSetupOverlay');
    this.bindStartSetupChrome();
    this.exclusiveUi = new UiExclusivePresenter({
      showContext: (visible) => {
        if (!this.cityContextCard) {
          return;
        }
        if (!visible) {
          this.cityContextCard.root.active = false;
          // Do not clear action children — refreshSelectSummary restores mode on re-open.
          return;
        }
        // Visibility alone — content + action row filled by refreshSelectSummary.
        this.cityContextCard.root.active = true;
        this.cityContextCard.actionRoot.setSiblingIndex(
          this.cityContextCard.root.children.length - 1,
        );
        this.cityContextCard.closeButton.setSiblingIndex(
          this.cityContextCard.root.children.length - 1,
        );
      },
      showDomestic: (visible) => {
        if (this.domesticRoot) {
          this.domesticRoot.active = visible;
        }
      },
      showStub: (visible) => {
        if (!this.stubOverlay) {
          return;
        }
        if (visible) {
          this.stubOverlay.root.active = true;
          this.stubOverlay.root.setSiblingIndex(this.node.children.length - 1);
        } else {
          this.stubOverlay.root.active = false;
        }
      },
    });
    this.adviceExpandButton = ensurePanelButton(
      this.adviceBarRoot ?? this.node,
      'AdviceExpandButton',
      '…',
      0,
      22,
      18,
    );
    if (this.adviceBarRoot) {
      this.adviceExpandButton.setPosition(STRATEGY_HUD.tabBarW / 2 - 40, 0, 0);
    }
    this.bindControlButton(this.adviceExpandButton, () => this.openAdviceExpand());

    // Legacy SelectSummary kept for probes; visuals live on CityContextCard.
    this.selectSummaryLabel = ensureLabel(this.node, 'SelectSummary', '', -220, 14);
    this.selectSummaryLabel.node.setPosition(RTK_HUD.cardX + 20, RTK_HUD.cardY - 70, 0);
    this.selectSummaryLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    const sumUt = this.selectSummaryLabel.node.getComponent(UITransform);
    if (sumUt) {
      sumUt.setContentSize(360, 22);
      sumUt.setAnchorPoint(0, 0.5);
    }
    this.selectSummaryLabel.color = rtkColor(RTK14.ink, 0);
    this.selectSummaryLabel.node.active = false;

    // Map body first — HUD must be created AFTER so it wins hit-tests.
    if (!this.mapRoot) {
      this.mapRoot = this.ensureChild('MapRoot');
      this.mapRoot.setPosition(80, 0, 0);
    }
    this.mapRoot.layer = Layers.Enum.UI_2D;
    let mapUt = this.mapRoot.getComponent(UITransform);
    if (!mapUt) {
      mapUt = this.mapRoot.addComponent(UITransform);
    }
    mapUt.setContentSize(9000, 9000);

    this.hexLayer = this.ensureMapChild('HexLayer');
    this.labelLayer = this.ensureMapChild('LabelLayer');
    this.highlightLayer = this.ensureMapChild('HighlightLayer');

    this.mapHud = this.ensureChild('MapHud');
    this.mapHud.layer = Layers.Enum.UI_2D;
    let hudUt = this.mapHud.getComponent(UITransform);
    if (!hudUt) {
      hudUt = this.mapHud.addComponent(UITransform);
    }
    // Hud itself should not steal hits; children buttons keep their own hit boxes.
    hudUt.setContentSize(1, 1);

    this.menuSpine = ensureLeftMenuSpine(this.node);

    this.bindMapPan();
    this.buildMapHudButtons();
    this.buildDomesticPanel();
    this.raiseOverlayNodes();

    // Re-apply after buttons exist so TexBg sprites sit under labels.
    styleCircularProceedButton(this.endTurnButton!, this.endTurnLabel);
    this.layoutLeftControlStack();
    console.log(
      '[MapScene] Strategy HUD sprite count',
      countAppliedUiSprites(this.node),
    );

    if (GameBootstrap.session) {
      await this.bindSession(GameBootstrap.session);
    } else if (this.statusLabel) {
      this.statusLabel.string = '세션 없음 — 세계 선택부터 다시 시작하세요';
    }
  }

  private ensureChild(name: string): Node {
    let child = this.node.getChildByName(name);
    if (!child) {
      child = new Node(name);
      this.node.addChild(child);
    }
    return child;
  }

  private ensureMapChild(name: string): Node {
    const root = this.mapRoot!;
    let child = root.getChildByName(name);
    if (!child) {
      child = new Node(name);
      root.addChild(child);
    }
    child.layer = Layers.Enum.UI_2D;
    if (!child.getComponent(UITransform)) {
      child.addComponent(UITransform).setContentSize(9000, 9000);
    }
    return child;
  }

  /**
   * All control buttons live on Canvas (not under MapRoot) in a left vertical stack.
   * EnterCity used to sit under MapHud created *before* MapRoot, so the 4000² map
   * swallowed TOUCH_END — that made 도시 진입 appear dead.
   */
  private buildMapHudButtons(): void {
    this.endTurnButton = ensurePanelButton(
      this.node,
      'EndTurnButton',
      this.endTurnLabel,
      0,
      RTK_HUD.proceedR * 2,
      RTK_HUD.proceedR * 2,
    );
    styleCircularProceedButton(this.endTurnButton, this.endTurnLabel);
    this.endTurnButton.setPosition(RTK_HUD.proceedX, RTK_HUD.proceedY, 0);

    this.enterCityButton = ensurePanelButton(
      this.node,
      'EnterCityButton',
      '임면',
      0,
      LEFT_BTN_W,
      LEFT_BTN_H,
    );
    styleCommandRailSlot(
      this.enterCityButton,
      '임면',
      COMMAND_RAIL_SLOTS[0].icon,
      true,
      true,
    );

    // Remove legacy button under MapHud if a previous build left it there.
    const legacy = this.mapHud?.getChildByName('EnterCityButton');
    if (legacy) {
      legacy.removeFromParent();
      legacy.destroy();
    }

    this.bindControlButton(this.enterCityButton, () => this.onEnterCityClicked());
    this.bindControlButton(this.endTurnButton, () => void this.onEndTurnClicked());

    // Hide legacy top-right bar — 저장/새로시작은 좌측 레일(로그 아래)에 둔다.
    const topBar = this.node.getChildByName('TopActionBar');
    if (topBar) {
      topBar.active = false;
    }

    this.saveButton = ensurePanelButton(
      this.node,
      'SaveButton',
      '저장하기',
      0,
      LEFT_BTN_W,
      LEFT_BTN_H,
    );
    styleMenuSlatButton(this.saveButton, '저장하기', LEFT_BTN_W, LEFT_BTN_H, false);
    this.bindControlButton(this.saveButton, () => this.onSaveClicked());

    this.newGameButton = ensurePanelButton(
      this.node,
      'NewGameButton',
      '새로 시작하기',
      0,
      LEFT_BTN_W,
      LEFT_BTN_H,
    );
    styleMenuSlatButton(this.newGameButton, '새로 시작하기', LEFT_BTN_W, LEFT_BTN_H, true);
    this.bindControlButton(this.newGameButton, () => this.onNewGameClicked());

    this.buildForeignCityMenu();
    this.layoutLeftControlStack();
    this.bindCanvasHudBridge();
    this.bindDomPointerBridge();
  }

  /** Place 저장하기 / 새로 시작하기 on the left rail under 로그. */
  private layoutSessionActionButtons(): void {
    const place = (btn: Node | null, index: number, label: string, selected: boolean): void => {
      if (!btn) {
        return;
      }
      const y = LEFT_STACK_TOP_Y - index * LEFT_STACK_GAP;
      btn.setPosition(LEFT_STACK_X, y, 0);
      btn.active = this.mode === 'map' || this.mode === 'domestic';
      const ut = btn.getComponent(UITransform);
      if (ut) {
        ut.setContentSize(LEFT_BTN_W, LEFT_BTN_H);
        ut.setAnchorPoint(0.5, 0.5);
      }
      styleMenuSlatButton(btn, label, LEFT_BTN_W, LEFT_BTN_H, selected);
      btn.setSiblingIndex(this.node.children.length - 1);
    };
    place(this.saveButton, 6, this.strings?.map.save ?? '저장하기', false);
    place(this.newGameButton, 7, this.strings?.map.newGame ?? '새로 시작하기', true);
  }

  /**
   * Left command rail: appoint + 4 foreign actions + log (6 slots).
   * Always visible in map mode; disabled slots are dimmed (VibeWars toolbar feel).
   */
  private buildForeignCityMenu(): void {
    this.foreignActionRoot = this.ensureChild('ForeignCityMenu');
    this.foreignActionRoot.layer = Layers.Enum.UI_2D;
    this.foreignActionRoot.active = true;
    let ut = this.foreignActionRoot.getComponent(UITransform);
    if (!ut) {
      ut = this.foreignActionRoot.addComponent(UITransform);
    }
    ut.setContentSize(1, 1);
    this.foreignActionButtons = [];
    MapScene.FOREIGN_ACTIONS.forEach((action, i) => {
      const slot = COMMAND_RAIL_SLOTS[i + 1];
      const btn = ensurePanelButton(
        this.foreignActionRoot!,
        `ForeignAction_${action}`,
        slot.label,
        0,
        LEFT_BTN_W,
        LEFT_BTN_H,
      );
      styleCommandRailSlot(btn, slot.label, slot.icon, false, false);
      this.bindControlButton(btn, () => this.onForeignCityAction(action));
      this.foreignActionButtons.push(btn);
    });

    this.logRailButton = ensurePanelButton(
      this.node,
      'LogRailButton',
      '로그',
      0,
      LEFT_BTN_W,
      LEFT_BTN_H,
    );
    const logSlot = COMMAND_RAIL_SLOTS[5];
    styleCommandRailSlot(this.logRailButton, logSlot.label, logSlot.icon, false, true);
    this.bindControlButton(this.logRailButton, () => this.setAdviceLogTab('log'));
  }

  onDestroy(): void {
    this.unbindDomPointerBridge();
  }

  /**
   * Canvas-level mouse/touch up — last-resort HUD routing when the engine
   * hit-tests MapRoot instead of the left-stack buttons.
   */
  private bindCanvasHudBridge(): void {
    const onUp = (e: TouchLike): void => {
      this.tryHandleHudPointer(e);
    };
    this.node.off(Node.EventType.TOUCH_END);
    this.node.on(Node.EventType.TOUCH_END, onUp, this);
    const mouseUp = (Node.EventType as { MOUSE_UP?: string }).MOUSE_UP ?? 'mouse-up';
    this.node.off(mouseUp);
    this.node.on(mouseUp, onUp, this);
  }

  /**
   * Direct DOM pointer bridge for PC web-desktop.
   * Creator's cut engine often never delivers node MOUSE_* to HUD/MapRoot;
   * Playwright + real mouse both go through #GameCanvas DOM events.
   * Pan only while primary button is held — hover/mousemove alone must not move MapRoot.
   */
  private bindDomPointerBridge(): void {
    this.unbindDomPointerBridge();
    const doc = (globalThis as { document?: Document }).document;
    if (!doc) {
      return;
    }
    const el = doc.getElementById('GameCanvas');
    if (!el) {
      return;
    }
    const clientToLocal = (clientX: number, clientY: number): { x: number; y: number } | null => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return null;
      }
      const canvasUt = this.node.getComponent(UITransform);
      const designW = canvasUt?.contentSize.width ?? 1280;
      const designH = canvasUt?.contentSize.height ?? 720;
      return {
        x: ((clientX - rect.left) / rect.width - 0.5) * designW,
        y: (0.5 - (clientY - rect.top) / rect.height) * designH,
      };
    };
    const endDomPress = (): void => {
      this.domPointerDown = false;
    };
    const onDown = (ev: MouseEvent): void => {
      // Primary button only (ignore RMB/MMB).
      if (typeof ev.button === 'number' && ev.button !== 0) {
        return;
      }
      if (this.mode !== 'map' && this.mode !== 'domestic') {
        return;
      }
      this.domPointerDown = true;
      this.domDragMoved = false;
      this.domLastClient = { x: ev.clientX, y: ev.clientY };
    };
    const onMove = (ev: MouseEvent): void => {
      if (this.mode !== 'map' || !this.mapRoot) {
        return;
      }
      // Hover must never pan. Also drop stale press if button was released off-canvas.
      if (!shouldApplyMapPan(this.domPointerDown, ev.buttons)) {
        if (this.domPointerDown && (ev.buttons & 1) === 0) {
          endDomPress();
        }
        this.domLastClient = { x: ev.clientX, y: ev.clientY };
        return;
      }
      const dx = ev.clientX - this.domLastClient.x;
      const dy = this.domLastClient.y - ev.clientY; // DOM y down → canvas y up
      if (Math.abs(dx) + Math.abs(dy) > 4) {
        this.domDragMoved = true;
      }
      // Only pan when press did not start on HUD (checked via last local).
      const local = clientToLocal(this.domLastClient.x, this.domLastClient.y);
      if (local && (
        this.pointHitsButton(this.enterCityButton, local)
        || this.pointHitsButton(this.endTurnButton, local)
        || this.pointHitsButton(this.saveButton, local)
        || this.pointHitsButton(this.newGameButton, local)
        || this.pointHitsButton(this.logRailButton, local)
        || this.pointHitsForeignAction(local)
        || this.pointHitsContextAction(local)
        || this.pointHitsAdviceTabs(local)
        || pointHitsNested(this.cityContextCard?.closeButton ?? null, local)
      )) {
        this.domLastClient = { x: ev.clientX, y: ev.clientY };
        return;
      }
      if (this.domDragMoved) {
        const rect = el.getBoundingClientRect();
        const canvasUt = this.node.getComponent(UITransform);
        const designW = canvasUt?.contentSize.width ?? 1280;
        const designH = canvasUt?.contentSize.height ?? 720;
        const worldDx = (dx / rect.width) * designW;
        const worldDy = (dy / rect.height) * designH;
        const pos = this.mapRoot.position;
        this.mapRoot.setPosition(pos.x + worldDx, pos.y + worldDy, pos.z);
      }
      this.domLastClient = { x: ev.clientX, y: ev.clientY };
    };
    const onUp = (ev: MouseEvent): void => {
      const wasDown = this.domPointerDown;
      const dragged = this.domDragMoved;
      endDomPress();
      if (!wasDown) {
        return;
      }
      const local = clientToLocal(ev.clientX, ev.clientY);
      if (!local) {
        return;
      }
      // Reuse canvas HUD routing (stub X, domestic X, rail, advice expand…).
      const fakeEv = {
        getUILocation: () => {
          const ut = this.node.getComponent(UITransform);
          const w = ut?.contentSize.width ?? 1280;
          const h = ut?.contentSize.height ?? 720;
          return { x: local.x + w / 2, y: local.y + h / 2 };
        },
      } as TouchLike;
      if (this.tryHandleHudPointer(fakeEv)) {
        return;
      }
      if (this.mode !== 'map' || dragged) {
        return;
      }
      this.selectCityAtCanvasLocal(local.x, local.y);
    };
    const onLeave = (): void => {
      endDomPress();
    };
    const onWheel = (ev: WheelEvent): void => {
      if (this.mode !== 'map' || !this.mapRoot) {
        return;
      }
      const local = clientToLocal(ev.clientX, ev.clientY);
      if (!local) {
        return;
      }
      // Prefer deltaY; fall back to deltaX for shift-wheel trackpads.
      const delta = ev.deltaY || ev.deltaX;
      const factor = wheelZoomFactorFromDomDeltaY(delta);
      if (factor === 1) {
        return;
      }
      ev.preventDefault();
      this.applyMapZoomAt(factor, local.x, local.y);
    };
    el.addEventListener('mousedown', onDown);
    el.addEventListener('mousemove', onMove);
    el.addEventListener('mouseup', onUp);
    el.addEventListener('pointerup', onUp as EventListener);
    el.addEventListener('mouseleave', onLeave);
    el.addEventListener('wheel', onWheel, { passive: false });
    this.domHudCleanup = () => {
      el.removeEventListener('mousedown', onDown);
      el.removeEventListener('mousemove', onMove);
      el.removeEventListener('mouseup', onUp);
      el.removeEventListener('pointerup', onUp as EventListener);
      el.removeEventListener('mouseleave', onLeave);
      el.removeEventListener('wheel', onWheel);
    };
  }

  private unbindDomPointerBridge(): void {
    if (this.domHudCleanup) {
      this.domHudCleanup();
      this.domHudCleanup = null;
    }
  }

  private selectCityAtCanvasLocal(localX: number, localY: number): void {
    if (!this.worldMap || !this.mapRoot) {
      return;
    }
    // Taps on detail panels / left HUD must not clear selection via map miss.
    if (
      this.startSetupOverlay?.root.active
      || pointHitsNested(this.cityContextCard?.root ?? null, { x: localX, y: localY })
      || pointHitsNested(this.stubOverlay?.root ?? null, { x: localX, y: localY })
      || pointHitsNested(this.node.getChildByName('TopActionBar'), { x: localX, y: localY })
      || this.pointHitsButton(this.enterCityButton, { x: localX, y: localY })
      || this.pointHitsButton(this.endTurnButton, { x: localX, y: localY })
      || this.pointHitsButton(this.saveButton, { x: localX, y: localY })
      || this.pointHitsButton(this.newGameButton, { x: localX, y: localY })
      || this.pointHitsButton(this.logRailButton, { x: localX, y: localY })
      || this.pointHitsForeignAction({ x: localX, y: localY })
      || this.pointHitsContextAction({ x: localX, y: localY })
      || pointHitsNested(this.cityContextCard?.closeButton ?? null, { x: localX, y: localY })
    ) {
      return;
    }
    const rootPos = this.mapRoot.position;
    const scale = this.mapRoot.scale.x || 1;
    const mapX = (localX - rootPos.x) / scale;
    const mapY = (localY - rootPos.y) / scale;
    const cityCode = lookupCityAtPixel(this.worldMap, mapX, mapY, WORLD_HEX_SIZE);
    if (cityCode) {
      this.onCityClicked(cityCode);
      return;
    }
    // Empty map tap: close detail panels + clear selection.
    this.session?.selectCity(null);
    this.exclusiveUi?.closeAll();
    refreshCityContextActions(this.cityContextCard, 'none');
    refreshCityContextCard(this.cityContextCard, null);
    this.refreshSelectSummary();
    this.paintSelectionHighlight();
  }

  /**
   * Touch + mouse on the button node.
   * web-desktop often delivers MOUSE_UP without TOUCH_END; MapRoot's giant
   * hit box can also steal the pointer — see tryHandleHudPointer.
   */
  private bindControlButton(btn: Node, handler: () => void): void {
    const run = (): void => {
      handler();
    };
    btn.off(Node.EventType.TOUCH_END);
    btn.on(Node.EventType.TOUCH_END, run, this);
    const mouseUp = (Node.EventType as { MOUSE_UP?: string }).MOUSE_UP ?? 'mouse-up';
    const mouseDown = (Node.EventType as { MOUSE_DOWN?: string }).MOUSE_DOWN ?? 'mouse-down';
    btn.off(mouseUp);
    btn.on(mouseUp, run, this);
    btn.off(mouseDown);
    btn.on(mouseDown, (e: { propagationStopped?: boolean }) => {
      // Claim the press so MapRoot does not start a pan.
      if (e) {
        e.propagationStopped = true;
      }
    }, this);
  }

  /** Canvas-local point from Cocos UI location (bottom-left origin). */
  private uiToCanvasLocal(uiX: number, uiY: number): { x: number; y: number } {
    const canvasUt = this.node.getComponent(UITransform);
    const width = canvasUt?.contentSize.width ?? 1280;
    const height = canvasUt?.contentSize.height ?? 720;
    return { x: uiX - width / 2, y: uiY - height / 2 };
  }

  private pointHitsButton(
    btn: Node | null,
    local: { x: number; y: number },
  ): boolean {
    // Nested-aware hit (ForeignCityMenu children, etc.) — never use raw local pos only.
    return pointHitsNested(btn, local);
  }

  /** True when UI location sits on a map-mode left-stack control. */
  private isHudControlAt(e: TouchLike): boolean {
    if (this.mode !== 'map') {
      return this.mode === 'domestic' && this.pointHitsDomesticClose(e);
    }
    const loc = e.getUILocation();
    const local = this.uiToCanvasLocal(loc.x, loc.y);
    if (this.stubOverlay?.root.active && pointHitsNested(this.stubOverlay.root, local)) {
      return true;
    }
    if (this.startSetupOverlay?.root.active) {
      return true;
    }
    return (
      this.pointHitsButton(this.enterCityButton, local)
      || this.pointHitsButton(this.endTurnButton, local)
      || this.pointHitsButton(this.saveButton, local)
      || this.pointHitsButton(this.newGameButton, local)
      || this.pointHitsButton(this.logRailButton, local)
      || this.pointHitsForeignAction(local)
      || this.pointHitsContextAction(local)
      || this.pointHitsAdviceTabs(local)
      || pointHitsNested(this.adviceExpandButton, local)
      || pointHitsNested(this.cityContextCard?.closeButton ?? null, local)
      || pointHitsNested(this.node.getChildByName('TopActionBar'), local)
    );
  }

  private pointHitsDomesticClose(e: TouchLike): boolean {
    if (!this.domesticCloseButton || !this.domesticRoot?.active) {
      return false;
    }
    const loc = e.getUILocation();
    const local = this.uiToCanvasLocal(loc.x, loc.y);
    return pointHitsNested(this.domesticCloseButton, local);
  }

  /**
   * When MapRoot steals the pointer over the left HUD, route to the real button.
   * Invoke only on pointer-up (not start) to avoid double-fire.
   */
  private tryHandleHudPointer(e: TouchLike): boolean {
    const loc = e.getUILocation();
    const local = this.uiToCanvasLocal(loc.x, loc.y);

    // StartSetup must win over MapRoot steal — otherwise 도시/다음이 전부 죽은 것처럼 보임.
    if (this.startSetupOverlay?.root.active) {
      return this.tryHandleStartSetupAt(local);
    }

    if (this.stubOverlay?.root.active) {
      if (pointHitsNested(this.stubOverlay.closeButton, local)) {
        this.hideStubOverlay();
        return true;
      }
      if (pointHitsNested(this.stubOverlay.root, local)) {
        return true; // swallow clicks inside stub
      }
    }

    if (this.mode === 'domestic') {
      if (pointHitsNested(this.domesticCloseButton, local)) {
        this.onBackToMapClicked();
        return true;
      }
      return false;
    }

    if (this.mode !== 'map') {
      return false;
    }
    if (pointHitsNested(this.cityContextCard?.closeButton ?? null, local)) {
      this.session?.selectCity(null);
      this.exclusiveUi?.closeAll();
      refreshCityContextActions(this.cityContextCard, 'none');
      refreshCityContextCard(this.cityContextCard, null);
      this.refreshSelectSummary();
      this.paintSelectionHighlight();
      return true;
    }
    const ctxOwned = this.contextOwnedActionAt(local);
    if (ctxOwned) {
      this.onEnterCityClicked();
      return true;
    }
    const ctxForeign = this.contextForeignActionAt(local);
    if (ctxForeign) {
      this.onForeignCityAction(ctxForeign);
      return true;
    }
    if (pointHitsNested(this.adviceExpandButton, local)) {
      this.openAdviceExpand();
      return true;
    }
    if (this.pointHitsButton(this.enterCityButton, local)) {
      this.onEnterCityClicked();
      return true;
    }
    if (this.pointHitsButton(this.endTurnButton, local)) {
      void this.onEndTurnClicked();
      return true;
    }
    if (this.pointHitsButton(this.saveButton, local)) {
      this.onSaveClicked();
      return true;
    }
    if (this.pointHitsButton(this.newGameButton, local)) {
      this.onNewGameClicked();
      return true;
    }
    if (this.pointHitsButton(this.logRailButton, local)) {
      this.setAdviceLogTab('log');
      return true;
    }
    if (this.tryHandleAdviceTabAt(local)) {
      return true;
    }
    const foreignHit = this.foreignActionAt(local);
    if (foreignHit) {
      this.onForeignCityAction(foreignHit);
      return true;
    }
    return false;
  }

  /**
   * Route canvas/DOM/MapRoot pointer-up into StartSetup controls.
   * web-desktop often never delivers node MOUSE_UP to overlay children.
   */
  private tryHandleStartSetupAt(local: { x: number; y: number }): boolean {
    const overlay = this.startSetupOverlay;
    if (!overlay?.root.active) {
      return false;
    }
    const root = overlay.root;
    const next = root.getChildByName('SetupNext');
    if (pointHitsNested(next, local)) {
      void this.onStartSetupNext();
      return true;
    }
    const skip = root.getChildByName('SetupSkip');
    if (pointHitsNested(skip, local)) {
      void this.onStartSetupSkip();
      return true;
    }
    for (const key of ['force', 'intel', 'politics', 'charm', 'name']) {
      const sortBtn = root.getChildByName(`Sort_${key}`);
      if (pointHitsNested(sortBtn, local)) {
        if (this.session?.startSetupPhase() === 'officers') {
          const k = key as OfficerSortKey;
          if (this.officerPickSortKey === k) {
            this.officerPickAscending = !this.officerPickAscending;
          } else {
            this.officerPickSortKey = k;
            this.officerPickAscending = false;
          }
          this.showStartSetupOverlay();
        }
        return true;
      }
    }
    const scrollRoot = root.getChildByName('SetupScroll');
    const view = scrollRoot?.children.find((c) => c.name === 'view')
      ?? scrollRoot?.children[0];
    const content = view?.getChildByName('content') ?? view?.children[0];
    if (content) {
      for (const child of content.children) {
        if (!pointHitsNested(child, local)) {
          continue;
        }
        if (child.name.startsWith('City_')) {
          this.setupCityHighlight = child.name.slice('City_'.length);
          this.showStartSetupOverlay();
          return true;
        }
        if (child.name.startsWith('Pick_')) {
          const code = Number(child.name.slice('Pick_'.length));
          if (Number.isFinite(code)) {
            this.session?.toggleOfficerPick(code);
            this.showStartSetupOverlay();
          }
          return true;
        }
      }
    }
    // Swallow remaining clicks on the overlay plate so MapRoot does not pan/select.
    return pointHitsNested(root, local);
  }

  private pointHitsAdviceTabs(local: { x: number; y: number }): boolean {
    if (!this.adviceLogTabs) {
      return false;
    }
    return (
      pointHitsNested(this.adviceLogTabs.adviceTab, local)
      || pointHitsNested(this.adviceLogTabs.logTab, local)
    );
  }

  private tryHandleAdviceTabAt(local: { x: number; y: number }): boolean {
    if (!this.adviceLogTabs) {
      return false;
    }
    if (pointHitsNested(this.adviceLogTabs.adviceTab, local)) {
      this.setAdviceLogTab('advice');
      return true;
    }
    if (pointHitsNested(this.adviceLogTabs.logTab, local)) {
      this.setAdviceLogTab('log');
      return true;
    }
    return false;
  }

  private pointHitsForeignAction(local: { x: number; y: number }): boolean {
    return this.foreignActionAt(local) !== null;
  }

  private pointHitsContextAction(local: { x: number; y: number }): boolean {
    return (
      this.contextOwnedActionAt(local)
      || this.contextForeignActionAt(local) !== null
    );
  }

  private contextOwnedActionAt(local: { x: number; y: number }): boolean {
    if (!this.cityContextCard?.root.active || !this.cityContextCard.actionRoot.active) {
      return false;
    }
    for (const btn of this.cityContextCard.ownedActionButtons) {
      if (btn.active && this.pointHitsButton(btn, local)) {
        return true;
      }
    }
    return false;
  }

  private contextForeignActionAt(
    local: { x: number; y: number },
  ): (typeof MapScene.FOREIGN_ACTIONS)[number] | null {
    if (!this.cityContextCard?.root.active || !this.cityContextCard.actionRoot.active) {
      return null;
    }
    for (let i = 0; i < this.cityContextCard.foreignActionButtons.length; i += 1) {
      const btn = this.cityContextCard.foreignActionButtons[i];
      if (btn.active && this.pointHitsButton(btn, local)) {
        return MapScene.FOREIGN_ACTIONS[i] ?? null;
      }
    }
    return null;
  }

  private foreignActionAt(
    local: { x: number; y: number },
  ): (typeof MapScene.FOREIGN_ACTIONS)[number] | null {
    if (!this.foreignActionRoot?.active) {
      return null;
    }
    for (let i = 0; i < this.foreignActionButtons.length; i += 1) {
      const btn = this.foreignActionButtons[i];
      if (this.pointHitsButton(btn, local)) {
        return MapScene.FOREIGN_ACTIONS[i] ?? null;
      }
    }
    return null;
  }

  /** Sync CityContextCard in-panel action row with selection ownership. */
  private refreshContextActionRow(owned: boolean): void {
    if (!this.cityContextCard || !this.session) {
      refreshCityContextActions(this.cityContextCard, 'none');
      return;
    }
    const code = this.session.getSelectedCity();
    if (!code || this.mode !== 'map') {
      refreshCityContextActions(this.cityContextCard, 'none');
      return;
    }
    // Only show when context panel is the active exclusive detail.
    if (this.exclusiveUi?.getKind() !== 'context') {
      refreshCityContextActions(this.cityContextCard, 'none');
      return;
    }
    const ctx = this.strings?.map.contextActions;
    refreshCityContextActions(
      this.cityContextCard,
      owned ? 'owned' : 'foreign',
      {
        enter: ctx?.enter ?? '도시 진입(내정)',
        march: ctx?.march ?? '전행',
        diplomacy: ctx?.diplomacy ?? '외교',
        recruit: ctx?.recruit ?? '인재영입',
        info: ctx?.info ?? '정보',
      },
    );
  }

  private layoutLeftControlStack(): void {
    // Circular proceed stays under the portrait — not in the vertical command rail.
    if (this.endTurnButton) {
      this.endTurnButton.setPosition(RTK_HUD.proceedX, RTK_HUD.proceedY, 0);
      styleCircularProceedButton(this.endTurnButton, this.endTurnLabel);
      const eut = this.endTurnButton.getComponent(UITransform);
      if (eut) {
        eut.setAnchorPoint(0.5, 0.5);
      }
    }

    const owned = this.canEnterSelectedCity();
    const hasSelection = !!this.session?.getSelectedCity();
    const foreignActive = hasSelection && !owned;
    const selectedId: CommandRailId | null = owned
      ? 'appoint'
      : foreignActive
        ? 'march'
        : this.adviceLogTabs?.getTab() === 'log'
          ? 'log'
          : null;

    const place = (btn: Node, index: number): void => {
      // Identical X for every slot — selected highlight must not shift X.
      const y = LEFT_STACK_TOP_Y - index * LEFT_STACK_GAP;
      btn.setPosition(LEFT_STACK_X, y, 0);
      const ut = btn.getComponent(UITransform);
      if (ut) {
        ut.setContentSize(LEFT_BTN_W, LEFT_BTN_H);
        ut.setAnchorPoint(0.5, 0.5);
      }
      btn.active = this.mode === 'map';
    };

    if (this.foreignActionRoot) {
      this.foreignActionRoot.setPosition(0, 0, 0);
      this.foreignActionRoot.active = this.mode === 'map';
    }

    // Slot 0 — 임면
    if (this.enterCityButton) {
      place(this.enterCityButton, 0);
      const slot = COMMAND_RAIL_SLOTS[0];
      const enterText = this.strings?.map.enterCity
        ?? this.strings?.map.hudMenu?.appoint
        ?? slot.label;
      styleCommandRailSlot(
        this.enterCityButton,
        enterText,
        slot.icon,
        selectedId === 'appoint',
        owned,
      );
    }

    // Slots 1..4 — foreign actions (always shown; dim when not applicable)
    const fa = this.strings?.map.foreignActions;
    const foreignLabels = fa
      ? [fa.march, fa.diplomacy, fa.recruit, fa.info]
      : null;
    this.foreignActionButtons.forEach((btn, i) => {
      place(btn, i + 1);
      const slot = COMMAND_RAIL_SLOTS[i + 1];
      const text = foreignLabels?.[i] ?? slot.label;
      const id = slot.id;
      styleCommandRailSlot(
        btn,
        text,
        slot.icon,
        selectedId === id,
        foreignActive,
      );
    });

    // Slot 5 — 로그
    if (this.logRailButton) {
      place(this.logRailButton, 5);
      const slot = COMMAND_RAIL_SLOTS[5];
      styleCommandRailSlot(
        this.logRailButton,
        slot.label,
        slot.icon,
        selectedId === 'log',
        true,
      );
    }
    this.layoutSessionActionButtons();
  }

  /** Keep HUD / labels / domestic above MapRoot so map pan never blocks buttons. */
  private raiseOverlayNodes(): void {
    const order = [
      this.menuSpine,
      this.playerCardRoot,
      this.turnLabel?.node,
      this.selectSummaryLabel?.node,
      this.minimapHud?.root,
      this.adviceBarRoot,
      this.mapHud,
      this.endTurnButton,
      this.enterCityButton,
      this.foreignActionRoot,
      this.logRailButton,
      this.saveButton,
      this.newGameButton,
      this.cityContextCard?.root,
      this.domesticRoot,
      this.stubOverlay?.root,
      this.domesticConfirm?.root,
      this.startSetupOverlay?.root,
    ];
    for (const n of order) {
      if (n && n.parent === this.node) {
        n.setSiblingIndex(this.node.children.length - 1);
      }
    }
    this.layoutSessionActionButtons();
  }

  private buildDomesticPanel(): void {
    this.domesticRoot = this.ensureChild('DomesticRoot');
    this.domesticRoot.layer = Layers.Enum.UI_2D;
    this.domesticRoot.active = false;
    paintDomesticChrome(this.domesticRoot, DOM_PANEL_W, DOM_PANEL_H);
    ensureWatermarkTitle(this.domesticRoot, 'DomesticWatermark', '내정', 90);
    this.domesticCloseButton = ensurePanelCloseButton(
      this.domesticRoot,
      DOM_PANEL_W,
      DOM_PANEL_H,
    );
    this.bindControlButton(this.domesticCloseButton, () => this.onBackToMapClicked());

    // Zones: frame (inset) | leftRail (buttons) | bodyText (labels only). Never overlap.
    const domW = DOM_PANEL_W;
    const domH = DOM_PANEL_H;
    const domPad = Math.max(
      DOM_BORDER_INSET,
      resolveUiTextInset(domW, domH, UI_TEXT_INSET),
    );
    const textLeft = DOM_BODY_LEFT;
    const textW = Math.max(1, domW / 2 - domPad - textLeft);
    this.domesticTitle = ensureLabel(this.domesticRoot, 'DomesticTitle', '내정', 230, 22);
    this.domesticTitle.node.setPosition(textLeft, domH / 2 - domPad - 14, 0);
    this.domesticTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
    this.domesticTitle.verticalAlign = Label.VerticalAlign.CENTER;
    this.domesticTitle.overflow = Label.Overflow.CLAMP;
    this.domesticTitle.color = rtkColor(RTK14.goldLight, 255);
    const titleUt = this.domesticTitle.node.getComponent(UITransform);
    if (titleUt) {
      titleUt.setContentSize(textW, 28);
      titleUt.setAnchorPoint(0, 0.5);
    }

    this.domesticBody = ensureLabel(this.domesticRoot, 'DomesticBody', '', 40, 14);
    this.domesticBody.node.setPosition(textLeft, 20, 0);
    const bodyUt = this.domesticBody.node.getComponent(UITransform);
    if (bodyUt) {
      bodyUt.setContentSize(textW, 280);
      bodyUt.setAnchorPoint(0, 0.5);
    }
    this.domesticBody.horizontalAlign = Label.HorizontalAlign.LEFT;
    this.domesticBody.verticalAlign = Label.VerticalAlign.CENTER;
    this.domesticBody.overflow = Label.Overflow.CLAMP;
    this.domesticBody.color = rtkColor(RTK14.ink, 255);

    // 닫기 글자는 bindSession 에서 ui_strings.json 값으로 채운다 (패널은 문구 로드 전에 만들어진다).
    this.officerDetailCard = new OfficerDetailCard(this.domesticRoot, 'OfficerDetailCard');
    const detailSize = this.officerDetailCard.contentSize;
    this.officerDetailCard.root.setPosition(textLeft + detailSize.width / 2, 20, 0);
    this.bindControlButton(this.officerDetailCard.closeButton, () => this.closeOfficerDetail());

    this.domesticHintLabel = ensureLabel(this.domesticRoot, 'DomesticHint', '', -200, 12);
    this.domesticHintLabel.node.setPosition(textLeft, -domH / 2 + domPad + 24, 0);
    this.domesticHintLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    this.domesticHintLabel.verticalAlign = Label.VerticalAlign.CENTER;
    this.domesticHintLabel.overflow = Label.Overflow.CLAMP;
    this.domesticHintLabel.color = rtkColor(RTK14.goldLight, 255);
    const hintUt = this.domesticHintLabel.node.getComponent(UITransform);
    if (hintUt) {
      hintUt.setContentSize(textW, 40);
      hintUt.setAnchorPoint(0, 0.5);
    }

    this.domesticQueueLabel = ensureLabel(this.domesticRoot, 'DomesticQueue', '', -40, 12);
    this.domesticQueueLabel.node.setPosition(textLeft, -domH / 2 + domPad + 90, 0);
    this.domesticQueueLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    this.domesticQueueLabel.verticalAlign = Label.VerticalAlign.CENTER;
    this.domesticQueueLabel.overflow = Label.Overflow.CLAMP;
    const qUt = this.domesticQueueLabel.node.getComponent(UITransform);
    if (qUt) {
      qUt.setContentSize(textW, 80);
      qUt.setAnchorPoint(0, 0.5);
    }

    this.ensureDomesticChild('CommandButtons');
    this.ensureDomesticChild('OfficerButtons');
  }

  private hideStubOverlay(): void {
    if (this.endingActive) {
      this.endingActive = false;
      this.exclusiveUi?.closeAll();
      director.loadScene('WorldSelect');
      return;
    }
    if (this.exclusiveUi?.getKind() === 'stub') {
      // Return to city context if a city remains selected.
      if (this.mode === 'map' && this.session?.getSelectedCity()) {
        this.exclusiveUi.showPanel('context');
        this.refreshSelectSummary();
      } else {
        this.exclusiveUi.closeAll();
      }
    } else {
      this.stubOverlay?.hide();
    }
    this.raiseOverlayNodes();
  }

  private openStubPanel(title: string, body: string): void {
    if (!this.stubOverlay) {
      return;
    }
    this.stubOverlay.setContent(title, body);
    this.exclusiveUi?.showPanel('stub');
    this.raiseOverlayNodes();
  }

  private openAdviceExpand(): void {
    const title = this.strings?.map.adviceExpandTitle ?? '조언·상황 보고';
    const body = [
      this.strings?.map.adviceExpandBody ?? '',
      '',
      '—— 최근 조언 ——',
      this.adviceText || '(없음)',
      '',
      '—— 최근 로그 ——',
      ...(this.logLines.slice(-8).length > 0
        ? this.logLines.slice(-8).map((l, i) => `${i + 1}. ${l}`)
        : ['(로그 없음)']),
    ].join('\n');
    this.openStubPanel(title, body);
  }

  private ensureDomesticChild(name: string): Node {
    let child = this.domesticRoot!.getChildByName(name);
    if (!child) {
      child = new Node(name);
      this.domesticRoot!.addChild(child);
    }
    child.layer = Layers.Enum.UI_2D;
    return child;
  }

  private bindMapPan(): void {
    const root = this.mapRoot!;
    root.off(Node.EventType.TOUCH_START);
    root.off(Node.EventType.TOUCH_MOVE);
    root.off(Node.EventType.TOUCH_END);
    root.off(Node.EventType.TOUCH_CANCEL);

    const beginPinch = (a: { x: number; y: number }, b: { x: number; y: number }): void => {
      this.mapPinching = true;
      this.dragMoved = true; // never treat pinch as city tap
      this.pinchLastDist = touchDistance(a, b);
      this.pinchLastMid = touchMidpoint(a, b);
      this.mapPointerDown = true;
    };
    const endPinch = (remaining?: { x: number; y: number }): void => {
      const wasPinching = this.mapPinching;
      this.mapPinching = false;
      this.pinchLastDist = 0;
      if (wasPinching) {
        this.relayoutCityLabelsAfterZoom();
      }
      if (remaining) {
        this.lastTouch.set(remaining.x, remaining.y, 0);
        this.mapPointerDown = true;
      }
    };

    const onStart = (e: TouchLike): void => {
      if (this.mode !== 'map') {
        return;
      }
      const pts = this.collectTouchPoints(e);
      if (pts.length >= 2) {
        beginPinch(pts[0], pts[1]);
        return;
      }
      this.mapPointerDown = true;
      // HUD sits above MapRoot in sibling order, but giant MapRoot UITransform
      // still steals some mouse paths — claim those for buttons on pointer-up.
      if (this.isHudControlAt(e)) {
        this.dragMoved = true; // suppress tap-select; action runs on end
        const loc = e.getUILocation();
        this.lastTouch.set(loc.x, loc.y, 0);
        return;
      }
      this.dragMoved = false;
      const loc = e.getUILocation();
      this.lastTouch.set(loc.x, loc.y, 0);
    };
    const onMove = (e: TouchLike): void => {
      if (this.mode !== 'map') {
        return;
      }
      const pts = this.collectTouchPoints(e);
      // Two-finger pinch zoom — do not pan while pinching.
      if (pts.length >= 2) {
        if (!this.mapPinching) {
          beginPinch(pts[0], pts[1]);
        }
        const dist = touchDistance(pts[0], pts[1]);
        const mid = touchMidpoint(pts[0], pts[1]);
        const factor = pinchZoomFactor(this.pinchLastDist, dist);
        if (factor !== 1 && this.pinchLastDist > 0) {
          this.applyMapZoomAt(factor, mid.x, mid.y, false);
        }
        this.pinchLastDist = dist;
        this.pinchLastMid = mid;
        return;
      }
      if (this.mapPinching) {
        // Dropped to one finger mid-gesture: stop zoom, allow pan from here.
        endPinch(pts[0]);
      }
      const loc = pts[0] ?? e.getUILocation();
      // Hover / cursor-only move: update last point, never translate.
      if (!shouldApplyMapPan(this.mapPointerDown)) {
        this.lastTouch.set(loc.x, loc.y, 0);
        return;
      }
      // Press over left HUD: keep tap suppressed, do not pan under buttons.
      if (this.isHudControlAt(e)) {
        this.lastTouch.set(loc.x, loc.y, 0);
        return;
      }
      const dx = loc.x - this.lastTouch.x;
      const dy = loc.y - this.lastTouch.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) {
        this.dragMoved = true;
      }
      const pos = root.position;
      root.setPosition(pos.x + dx, pos.y + dy, pos.z);
      this.lastTouch.set(loc.x, loc.y, 0);
    };
    const onEnd = (e: TouchLike): void => {
      const pts = this.collectTouchPoints(e);
      if (this.mapPinching) {
        if (pts.length >= 2) {
          // Still two touches somehow — keep pinching.
          return;
        }
        endPinch(pts[0]);
        if (pts.length >= 1) {
          // One finger remains: wait for its up before treating as tap.
          return;
        }
        this.mapPointerDown = false;
        return;
      }
      this.mapPointerDown = false;
      if (this.mode !== 'map') {
        return;
      }
      // Mouse-up over HUD (press started on map or stolen by MapRoot).
      if (this.tryHandleHudPointer(e)) {
        this.dragMoved = false;
        return;
      }
      if (this.dragMoved) {
        return;
      }
      this.onMapTapped(e);
    };

    root.on(Node.EventType.TOUCH_START, onStart, this);
    root.on(Node.EventType.TOUCH_MOVE, onMove, this);
    root.on(Node.EventType.TOUCH_END, onEnd, this);
    root.on(Node.EventType.TOUCH_CANCEL, () => {
      if (this.mapPinching) {
        this.relayoutCityLabelsAfterZoom();
      }
      this.mapPinching = false;
      this.pinchLastDist = 0;
      this.mapPointerDown = false;
      this.dragMoved = false;
    }, this);

    // Desktop mouse (web-desktop may not synthesize touch for every path).
    // MOUSE_MOVE fires on hover — gated by mapPointerDown above.
    const mouseDown = (Node.EventType as { MOUSE_DOWN?: string }).MOUSE_DOWN ?? 'mouse-down';
    const mouseMove = (Node.EventType as { MOUSE_MOVE?: string }).MOUSE_MOVE ?? 'mouse-move';
    const mouseUp = (Node.EventType as { MOUSE_UP?: string }).MOUSE_UP ?? 'mouse-up';
    root.off(mouseDown);
    root.off(mouseMove);
    root.off(mouseUp);
    root.on(mouseDown, onStart, this);
    root.on(mouseMove, onMove, this);
    root.on(mouseUp, onEnd, this);

    // Wheel zoom (Cocos path) — DOM bridge also listens for web-desktop.
    const wheel = (Node.EventType as { MOUSE_WHEEL?: string }).MOUSE_WHEEL ?? 'mouse-wheel';
    root.off(wheel);
    root.on(
      wheel,
      (e: {
        getScrollY?: () => number;
        _scrollY?: number;
        getLocation?: () => { x: number; y: number };
        getUILocation?: () => { x: number; y: number };
      }) => {
        if (this.mode !== 'map' || !this.mapRoot) {
          return;
        }
        const scroll = typeof e.getScrollY === 'function' ? e.getScrollY() : (e._scrollY ?? 0);
        const factor = wheelZoomFactorFromScrollY(scroll);
        if (factor === 1) {
          return;
        }
        const loc =
          (typeof e.getUILocation === 'function' ? e.getUILocation() : null)
          ?? (typeof e.getLocation === 'function' ? e.getLocation() : null)
          ?? { x: this.lastTouch.x, y: this.lastTouch.y };
        this.applyMapZoomAt(factor, loc.x, loc.y);
      },
      this,
    );
  }

  /** Active touch UI locations for pinch (getAllTouches preferred). */
  private collectTouchPoints(e: TouchLike): Array<{ x: number; y: number }> {
    const raw =
      (typeof e.getAllTouches === 'function' ? e.getAllTouches() : null)
      ?? (typeof e.getTouches === 'function' ? e.getTouches() : null);
    if (raw && raw.length > 0) {
      return raw.map((t) => {
        const loc = t.getUILocation();
        return { x: loc.x, y: loc.y };
      });
    }
    const loc = e.getUILocation();
    return [{ x: loc.x, y: loc.y }];
  }

  /**
   * Scale MapRoot around a canvas-local pivot (cursor / pinch midpoint).
   * @param relayoutLabels when false (pinch move), defer CityLabelLayout to gesture end.
   */
  private applyMapZoomAt(
    factor: number,
    pivotX: number,
    pivotY: number,
    relayoutLabels = true,
  ): void {
    if (!this.mapRoot || this.mode !== 'map') {
      return;
    }
    const oldScale = this.mapScale || 1;
    const newScale = applyZoomFactor(oldScale, factor);
    if (Math.abs(newScale - oldScale) < 1e-6) {
      return;
    }
    const pos = this.mapRoot.position;
    const next = zoomRootPosition(pos.x, pos.y, oldScale, newScale, pivotX, pivotY);
    this.mapScale = newScale;
    this.mapRoot.setScale(newScale, newScale, 1);
    this.mapRoot.setPosition(next.x, next.y, pos.z);
    if (relayoutLabels) {
      this.relayoutCityLabelsAfterZoom();
    }
  }

  /** Re-run CityLabelLayout + plates/labels after scale change (overlap avoidance). */
  private relayoutCityLabelsAfterZoom(): void {
    if (!this.labelLayer || this.cityRenders.length === 0) {
      return;
    }
    const config = this.session?.getMapUiConfig();
    const plateBg = config?.namePlateBg ?? '#ffffff';
    const playerFaction = this.session?.getPlayerFaction() ?? 'f01';
    const fontSize = Math.max(
      CITY_LABEL_FONT_MIN,
      Math.round(CITY_LABEL_FONT_BASE / Math.max(this.mapScale, 0.45)),
    );
    applyCityLabelLayout(this.cityRenders, playerFaction, fontSize);

    let plateNode = this.labelLayer.getChildByName('NamePlates');
    if (!plateNode) {
      plateNode = new Node('NamePlates');
      plateNode.layer = Layers.Enum.UI_2D;
      plateNode.addComponent(UITransform).setContentSize(9000, 9000);
      plateNode.addComponent(Graphics);
      this.labelLayer.addChild(plateNode);
      plateNode.setSiblingIndex(0);
    }
    const plateGfx = plateNode.getComponent(Graphics);
    if (plateGfx) {
      paintCityNamePlates(plateGfx, this.cityRenders, plateBg, fontSize);
    }
    for (const city of this.cityRenders) {
      ensureCityLabel(this.labelLayer, city, {
        fontSize,
        textColor: city.borderColor,
      });
    }
  }

  async bindSession(session: GameSession): Promise<void> {
    this.session = session;
    const strings = await loadUiStrings();
    this.strings = strings;
    try {
      this.bioCatalog = await loadGeneralBioCatalog();
    } catch (err) {
      // 인물 정보는 부가 데이터라 실패해도 게임은 계속한다.
      console.warn('[MapScene] general bio catalog unavailable', err);
      this.bioCatalog = null;
    }
    this.turnPrefix = strings.map.turnPrefix;
    this.endTurnLabel = strings.map.endTurn;
    if (strings.officerDetail) {
      this.officerDetailCard?.setCloseLabel(strings.officerDetail.closeLabel);
    }

    if (this.endTurnButton) {
      styleCircularProceedButton(this.endTurnButton, this.endTurnLabel);
    }
    this.layoutSessionActionButtons();
    if (strings.map.adviceDefault) {
      this.pushAdvice(strings.map.adviceDefault);
    }
    if (this.minimapHud) {
      const miniTitle = this.minimapHud.root.getChildByName('MiniTitle')?.getComponent(Label);
      if (miniTitle && strings.map.minimapTitle) {
        miniTitle.string = strings.map.minimapTitle;
      }
      const miniHelp = this.minimapHud.root.getChildByName('MiniHelp')?.getComponent(Label);
      if (miniHelp && strings.map.minimapHelp) {
        miniHelp.string = strings.map.minimapHelp;
      }
    }
    this.layoutLeftControlStack();
    this.cityPanel?.bindSession(session, strings.cityPanel.empty, {
      owner: strings.cityPanel.owner,
      population: strings.cityPanel.population,
      gold: strings.cityPanel.gold,
      morale: strings.cityPanel.morale,
      defense: strings.cityPanel.defense,
      commerce: strings.cityPanel.commerce,
      troops: strings.cityPanel.troops,
      food: strings.cityPanel.food,
      garrison: strings.cityPanel.garrison,
      neutralOwner: strings.map.neutralOwner,
    });
    this.generalList?.bindSession(session);
    this.commandPanel?.bindSession(session);

    this.buildWorldMap();
    this.renderWorldHexes();
    this.applyInitialScale();
    this.raiseOverlayNodes();
    this.setMode('map');
    this.refreshHud();
    this.layoutSessionActionButtons();

    // Bootstrap already auto-completes start setup; only show overlay if still pending.
    if (session.isStartSetupPending()) {
      this.exclusiveUi?.closeAll();
      if (!this.startSetupOverlay) {
        this.startSetupOverlay = buildStartSetupOverlay(this.node, 'StartSetupOverlay');
        this.bindStartSetupChrome();
      }
      this.showStartSetupOverlay();
      this.raiseOverlayNodes();
      if (this.statusLabel) {
        this.statusLabel.string = '본거지 도시와 초기 인재를 선택한 뒤 확정하십시오.';
      }
      return;
    }
    this.startSetupOverlay?.hide();

    // Continue / after setup: select home city + show CityContext.
    const home = session.firstOwnedCityCode() ?? session.getSelectedCity();
    if (home) {
      this.onCityClicked(home);
      if (this.mode === 'map' && this.session.getSelectedCity()) {
        this.exclusiveUi?.showPanel('context');
        this.refreshSelectSummary();
        this.raiseOverlayNodes();
      }
    } else {
      this.updateEnterCityButtonState();
      if (this.statusLabel) {
        this.statusLabel.string = strings.map.selectHint;
      }
    }
  }

  private buildWorldMap(): void {
    if (!this.session) {
      return;
    }
    const markers = this.session.cityMarkers();
    const seed = this.session.getState().rngSeed || 1;
    const config = this.session.getMapUiConfig();
    if (!config) {
      this.worldMap = null;
      this.cityRenders = [];
      if (this.statusLabel) {
        this.statusLabel.string = '맵 UI 설정 없음';
      }
      return;
    }
    try {
      // World1(역사): full-world silhouette + unowned gray. Myth/fantasy: East Asia.
      const world = this.session.getState().world;
      const scope = world === WorldId.History ? 'world' : 'eastAsia';
      const homeCityCode = this.session.firstOwnedCityCode();
      this.worldMap = generateWorldHexMap(
        markers.map((m) => ({
          code: m.code,
          country: m.country,
          region: m.region,
          population: m.population,
        })),
        {
          seed,
          minHexes: 3,
          maxHexes: 10,
          scope,
          unownedFraction: scope === 'world' ? 0.38 : 0.25,
          homeCityCode,
          homeMinHexes: HOME_MIN_HEXES,
        },
      );
      this.cityRenders = buildCityRenderList(
        this.worldMap,
        markers,
        config,
        this.session.getPlayerFaction(),
        WORLD_HEX_SIZE,
      );
    } catch (err) {
      console.error('[MapScene] generateWorldHexMap failed', err);
      this.worldMap = null;
      this.cityRenders = [];
      if (this.statusLabel) {
        this.statusLabel.string = '맵 생성 실패 — 콘솔 로그 확인';
      }
    }
  }

  private applyInitialScale(): void {
    if (!this.mapRoot || !this.worldMap || this.cityRenders.length === 0) {
      return;
    }
    // WORLD_HEX_SIZE×2: keep ~same mapScale so on-screen hex ≈ 2× prior 100% view.
    const spacingPx = Math.max(40, this.worldMap.seedSpacing * Math.sqrt(3) * WORLD_HEX_SIZE);
    // Was 3.5 at hex=36; half cities-across keeps visual zoom with hex=72.
    const citiesAcross = 1.75;
    const viewWidth = 900;
    this.mapScale = Math.min(1.15, Math.max(0.22, viewWidth / (spacingPx * citiesAcross)));
    this.mapRoot.setScale(this.mapScale, this.mapScale, 1);

    // Prefer the player's home city so Enter is usable without hunting the world map.
    // World1 global silhouette otherwise parks the camera on the land centroid while
    // the single home city (and its green own-ring) sits off-screen.
    const homeCode =
      this.session?.firstOwnedCityCode() ?? this.session?.getSelectedCity() ?? null;
    const home = homeCode
      ? this.cityRenders.find((c) => c.code === homeCode)
      : null;
    if (home) {
      // Left HUD eats ~220px; bias home slightly right of center.
      this.mapRoot.setPosition(
        -home.center.x * this.mapScale + 80,
        -home.center.y * this.mapScale,
        0,
      );
      return;
    }

    // Fallback: land centroid (no home yet / load edge cases).
    let sx = 0;
    let sy = 0;
    let n = 0;
    let maxX = Number.NEGATIVE_INFINITY;
    for (const city of this.cityRenders) {
      sx += city.center.x;
      sy += city.center.y;
      maxX = Math.max(maxX, city.center.x);
      n += 1;
    }
    const cx = n > 0 ? sx / n : this.cityRenders[0].center.x;
    const cy = n > 0 ? sy / n : this.cityRenders[0].center.y;
    // Bias focus slightly east so right-edge plates are not clipped by the viewport.
    const focusX = cx + (maxX - cx) * 0.1;
    this.mapRoot.setPosition(-focusX * this.mapScale + 60, -cy * this.mapScale, 0);
  }

  private renderWorldHexes(): void {
    if (!this.hexLayer || !this.labelLayer || !this.highlightLayer || !this.worldMap) {
      return;
    }
    this.hexLayer.removeAllChildren();
    this.labelLayer.removeAllChildren();
    this.highlightLayer.removeAllChildren();

    const gNode = new Node('Territories');
    gNode.layer = Layers.Enum.UI_2D;
    gNode.addComponent(UITransform).setContentSize(9000, 9000);
    const g = gNode.addComponent(Graphics);
    this.hexLayer.addChild(gNode);

    // Sea: backdrop + coastal hex ring (distinct teal vs land faction colors).
    paintSeaBackdrop(
      g,
      this.worldMap.landHexes.concat(this.worldMap.seaHexes),
      SEA_FILL,
    );
    // Coastal sea: fill only (no per-hex stroke — stroke looked like a grid ring).
    paintSeaHexes(
      g,
      coastalSeaHexes(this.worldMap.seaHexes, this.worldMap.landHexes),
      new Color(14, 58, 74, 240),
      null,
    );

    // Terrain under cities: unowned gray, desert sand, mountain peaks.
    const ownedKeys = new Set(this.worldMap.hexToCity.keys());
    const unownedPlainOrWild = this.worldMap.unownedLandHexes.filter((h) => {
      const k = hexKey(h);
      const t = this.worldMap!.terrain.get(k);
      return t !== 'desert' && t !== 'mountain';
    });
    const unownedDesert = this.worldMap.desertHexes.filter(
      (h) => !ownedKeys.has(hexKey(h)),
    );
    // Owned deserts still show sand tint under city fill? City fill covers — skip owned.
    paintUnownedLand(g, unownedPlainOrWild, WORLD_HEX_SIZE);
    paintDesertLand(g, unownedDesert, WORLD_HEX_SIZE);
    paintMountainLand(
      g,
      this.worldMap.mountainHexes,
      WORLD_HEX_SIZE,
      this.worldMap.mountainRidges,
    );

    // Dirt roads through valleys (textured path + center guide; never through mountains).
    const safeRoads = this.worldMap.roads
      .map((r) => ({
        hexes: r.hexes.filter((h) => this.worldMap!.terrain.get(hexKey(h)) !== 'mountain'),
      }))
      .filter((r) => r.hexes.length >= 2);
    paintRoadTiles(g, this.worldMap.roadHexes, WORLD_HEX_SIZE, safeRoads);

    const config = this.session?.getMapUiConfig();
    const plateBg = config?.namePlateBg ?? '#ffffff';
    const playerFaction = this.session?.getPlayerFaction() ?? 'f01';
    // ×1.5 vs prior base 10 / min 8.
    const fontSize = Math.max(
      CITY_LABEL_FONT_MIN,
      Math.round(CITY_LABEL_FONT_BASE / Math.max(this.mapScale, 0.45)),
    );
    applyCityLabelLayout(this.cityRenders, playerFaction, fontSize);

    for (const city of this.cityRenders) {
      paintCityTerritory(g, city, undefined, WORLD_HEX_SIZE);
    }
    // B3 silver corner ornaments on external vertices only (shared corners deconflicted).
    paintCityCornerOrnaments(g, this.cityRenders, WORLD_HEX_SIZE);

    // Name plates: shared Graphics on LabelLayer (under text labels).
    const plateNode = new Node('NamePlates');
    plateNode.layer = Layers.Enum.UI_2D;
    plateNode.addComponent(UITransform).setContentSize(9000, 9000);
    const plateGfx = plateNode.addComponent(Graphics);
    this.labelLayer.addChild(plateNode);
    paintCityNamePlates(plateGfx, this.cityRenders, plateBg, fontSize);

    for (const city of this.cityRenders) {
      ensureCityLabel(this.labelLayer, city, {
        fontSize,
        textColor: city.borderColor,
      });
    }
    // Plates under labels; LabelLayer above hex Graphics, below selection.
    plateNode.setSiblingIndex(0);
    this.hexLayer.setSiblingIndex(0);
    this.labelLayer.setSiblingIndex(1);
    this.highlightLayer.setSiblingIndex(2);
    this.paintSelectionHighlight();
    this.refreshMinimap();
  }

  private paintSelectionHighlight(): void {
    if (!this.highlightLayer || !this.session) {
      return;
    }
    this.highlightLayer.removeAllChildren();
    const code = this.session.getSelectedCity();
    if (!code) {
      return;
    }
    const city = this.cityRenders.find((c) => c.code === code);
    if (!city) {
      return;
    }
    const node = new Node('Selection');
    node.layer = Layers.Enum.UI_2D;
    node.addComponent(UITransform).setContentSize(9000, 9000);
    const g = node.addComponent(Graphics);
    // Selection: brighter silver filigree only (no fill — avoids internal lattice).
    const tokens = this.session.getMapUiConfig()?.fantasyBox;
    const selectedLayers = tokens
      ? clusterOutlineFromTokens(tokens, true)
      : CLUSTER_OUTLINE_SELECTED;
    paintClusterOutlineTriple(g, city.hexes, WORLD_HEX_SIZE, selectedLayers);
    this.highlightLayer.addChild(node);
  }

  private onMapTapped(e: TouchLike): void {
    const ui = e.getUILocation();
    const localOnCanvas = this.uiToCanvasLocal(ui.x, ui.y);
    this.selectCityAtCanvasLocal(localOnCanvas.x, localOnCanvas.y);
  }

  onCityClicked(cityCode: string): void {
    // Block map city focus while city/officer setup overlay is open.
    if (this.session?.isStartSetupPending()) {
      this.showStartSetupOverlay();
      return;
    }
    this.session?.selectCity(cityCode);
    // New selection replaces stub — one detail panel only.
    if (this.exclusiveUi?.getKind() === 'stub') {
      this.exclusiveUi.closeAll();
    }
    this.cityPanel?.refresh();
    this.paintSelectionHighlight();
    this.refreshSelectSummary();
    this.updateEnterCityButtonState();
    this.updateForeignCityMenu();
    if (this.strings) {
      this.pushAdvice(`${this.strings.map.selectedPrefix}${this.ownerLine(cityCode)}`);
    }
  }

  /**
   * Enter gate: trust session ownership (single source of truth).
   * Render faction is visual-only — a stale marker must not block 임면.
   */
  private canEnterSelectedCity(): boolean {
    if (!this.session) {
      return false;
    }
    const code = this.session.getSelectedCity();
    return !!code && this.session.isCityOwnedByPlayer(code);
  }

  private ownerLine(cityCode: string): string {
    if (!this.session || !this.strings) {
      return cityCode;
    }
    const view = this.session.cityPanelView();
    if (view.code !== cityCode) {
      this.session.selectCity(cityCode);
    }
    const panel = this.session.cityPanelView();
    const owner = panel.ownerName ?? this.strings.map.neutralOwner;
    return `${panel.name} (${owner})`;
  }

  onEnterCityClicked(): void {
    if (!this.session?.getSelectedCity()) {
      if (this.strings) {
        this.pushAdvice(this.strings.map.selectHint);
      }
      return;
    }
    if (!this.canEnterSelectedCity()) {
      if (this.strings) {
        this.pushAdvice(this.strings.map.enterDeniedHint);
      }
      return;
    }
    this.pendingDomestic = [];
    this.selectedOfficerCode = null;
    this.officerDetailOpen = false;
    this.setMode('domestic');
  }

  onBackToMapClicked(): void {
    this.pendingDomestic = [];
    this.officerDetailOpen = false;
    this.setMode('map');
  }

  private setMode(mode: UiMode): void {
    this.mode = mode;
    if (this.mapRoot) {
      this.mapRoot.active = mode === 'map';
    }
    if (this.mapHud) {
      this.mapHud.active = mode === 'map';
    }
    if (this.endTurnButton) {
      this.endTurnButton.active = mode === 'map';
    }
    if (this.enterCityButton) {
      this.enterCityButton.active = mode === 'map';
    }
    if (this.foreignActionRoot && mode !== 'map') {
      this.foreignActionRoot.active = false;
    }
    if (this.playerCardRoot) {
      this.playerCardRoot.active = mode === 'map';
    }
    if (this.adviceBarRoot) {
      this.adviceBarRoot.active = mode === 'map';
    }
    if (this.menuSpine) {
      this.menuSpine.active = mode === 'map';
    }
    if (this.minimapHud) {
      this.minimapHud.root.active = mode === 'map';
    }
    if (this.logRailButton) {
      this.logRailButton.active = mode === 'map';
    }
    if (this.turnLabel) {
      // Hidden mirror label for probes; date lives on player card.
      this.turnLabel.node.active = false;
    }
    if (this.statusLabel) {
      this.statusLabel.node.active = mode === 'map';
    }
    if (this.selectSummaryLabel) {
      this.selectSummaryLabel.node.active = false;
    }
    if (mode === 'domestic') {
      this.exclusiveUi?.showPanel('domestic');
      this.refreshDomesticPanel();
      this.raiseOverlayNodes();
    } else {
      // Map mode: exclusive panel decided by selection / stub.
      if (this.exclusiveUi?.getKind() === 'domestic') {
        this.exclusiveUi.closeAll();
      }
      this.refreshSelectSummary();
      this.updateEnterCityButtonState();
      this.updateForeignCityMenu();
      this.layoutLeftControlStack();
      this.raiseOverlayNodes();
    }
  }

  private refreshDomesticPanel(): void {
    if (!this.session || !this.strings) {
      return;
    }
    const view = this.session.cityPanelView();
    const s = this.strings;
    const owned = this.session.isSelectedCityOwnedByPlayer();
    if (this.domesticTitle) {
      this.domesticTitle.string = view.empty
        ? s.cityPanel.empty
        : `${s.domestic.title}: ${view.name}`;
    }
    if (this.domesticBody) {
      if (view.empty) {
        this.domesticBody.string = s.cityPanel.empty;
      } else {
        const owner = view.ownerName ?? s.map.neutralOwner;
        const bioStrings = s.bio;
        const garrisonRows: string[] = [];
        const shownSubstitute: boolean[] = [];
        view.garrison.forEach((g, i) => {
          const bio = bioStrings ? this.bioCatalog?.resolve(g.code) ?? null : null;
          if (!bio || !bioStrings) {
            garrisonRows.push(`  ${i + 1}. ${g.name} (#${g.code})`);
            return;
          }
          shownSubstitute.push(bio.kind === 'substitute');
          garrisonRows.push(`  ${i + 1}. ${g.name} ${formatGeneralBioInline(bio, bioStrings)}`);
        });
        if (bioStrings && shownSubstitute.some((isSubstitute) => isSubstitute)) {
          garrisonRows.push(`  ${bioStrings.substituteLegend}`);
        }
        const garrisonLines = view.garrison.length > 0
          ? garrisonRows.join('\n')
          : '  (주둔 무장 없음)';
        this.domesticBody.string = [
          s.domestic.subtitle ?? '',
          '',
          `【${s.domestic.statsIntro ?? '도시 현황'}】`,
          this.session.governorLabel(view.code),
          this.session.advisorLabel(),
          `${s.cityPanel.owner}: ${owner}`,
          `${s.cityPanel.population}: ${view.population.toLocaleString('ko-KR')}`,
          `${s.cityPanel.gold}: ${view.gold.toLocaleString('ko-KR')}`,
          `${s.cityPanel.troops}: ${view.troops.toLocaleString('ko-KR')}`,
          `${s.cityPanel.morale}: ${view.morale}`,
          `${s.cityPanel.defense}: ${view.defense}`,
          `${s.cityPanel.commerce}: ${view.commerce}`,
          `${s.cityPanel.food}: ${view.food.toLocaleString('ko-KR')}`,
          '',
          `【${s.domestic.generalsIntro ?? '주둔 장수'}】`,
          garrisonLines,
          s.domestic.officerDetailHint ?? '',
          '',
          s.domestic.closeHint ?? '',
        ].filter((line) => line !== undefined).join('\n');
      }
    }
    if (this.domesticHintLabel) {
      this.domesticHintLabel.string = owned ? s.domestic.needOfficer : s.domestic.notOwned;
    }
    if (!this.selectedOfficerCode && view.garrison.length > 0) {
      this.selectedOfficerCode = view.garrison[0].code;
    }
    this.syncOfficerDetail();
    this.buildDomesticLeftStack(owned);
    this.refreshDomesticQueueLabel();
    this.cityPanel?.refresh();
  }

  /**
   * 무장 상세 카드를 현재 선택/열림 상태에 맞춘다.
   * 카드가 보이는 동안에는 같은 자리의 도시 현황 본문을 숨긴다.
   */
  private syncOfficerDetail(): void {
    const card = this.officerDetailCard;
    if (!card) {
      return;
    }
    const general =
      this.officerDetailOpen && this.selectedOfficerCode !== null && this.session
        ? this.session.generalData(this.selectedOfficerCode)
        : null;
    if (general && this.strings) {
      const s = this.strings;
      const bio = this.bioCatalog?.resolve(general.code) ?? null;
      card.show(
        buildOfficerDetailView(general, bio, {
          statLabels: s.generalList.stats,
          unknown: s.generalList.unknown,
          ageSuffix: s.officerDetail?.ageSuffix ?? '',
          bio: s.bio ?? null,
        }),
      );
    } else {
      this.officerDetailOpen = false;
      card.hide();
    }
    if (this.domesticBody) {
      this.domesticBody.node.active = !card.isVisible;
    }
  }

  private closeOfficerDetail(): void {
    this.officerDetailOpen = false;
    this.syncOfficerDetail();
  }

  /**
   * Left rail: ScrollView commands + officer scroll + fixed N/max + 맵으로.
   */
  private buildDomesticLeftStack(owned: boolean): void {
    if (!this.domesticRoot || !this.session || !this.strings) {
      return;
    }
    const cmdRoot = this.ensureDomesticChild('CommandButtons');
    const offRoot = this.ensureDomesticChild('OfficerButtons');
    cmdRoot.removeAllChildren();
    offRoot.removeAllChildren();

    const railBtnW = Math.min(LEFT_BTN_W, DOM_RAIL_W - 4);
    const budget = this.session.cityActionBudget(this.session.getSelectedCity());
    const canAct = owned && budget.left > 0;
    const types = this.session.domesticCommandTypes() as CommandType[];

    const cmdScroll = createDomesticScroll(cmdRoot, 'CmdScroll', railBtnW + 8, 260);
    cmdScroll.root.setPosition(DOM_LEFT_X, 70, 0);
    clearScrollContent(cmdScroll.content);
    for (const type of types) {
      const btn = ensurePanelButton(
        cmdScroll.content,
        `Cmd_${type}`,
        type,
        0,
        railBtnW,
        DOM_BTN_H,
        rtkColor(RTK14.boxFillDark, canAct ? 235 : 110),
      );
      styleMenuSlatButton(btn, type, railBtnW, DOM_BTN_H, false);
      this.bindControlButton(btn, () => this.onDomesticTypeClicked(type));
    }
    layoutScrollColumn(cmdScroll.content, cmdScroll.viewWidth, 4);

    const officers = this.session.cityOfficers(this.session.getSelectedCity());
    const offScroll = createDomesticScroll(offRoot, 'OffScroll', railBtnW + 8, 140);
    offScroll.root.setPosition(DOM_LEFT_X, -120, 0);
    clearScrollContent(offScroll.content);

    const pickTitle = ensureLabel(
      offScroll.content,
      'OfficerPickTitle',
      this.strings.domestic.officerPick,
      0,
      12,
    );
    const pickUt = pickTitle.node.getComponent(UITransform);
    if (pickUt) {
      pickUt.setContentSize(railBtnW, 22);
    }
    pickTitle.horizontalAlign = Label.HorizontalAlign.CENTER;

    if (officers.length === 0) {
      const empty = ensureLabel(
        offScroll.content,
        'OfficerEmpty',
        this.strings.domestic.officerEmpty,
        0,
        11,
      );
      const emptyUt = empty.node.getComponent(UITransform);
      if (emptyUt) {
        emptyUt.setContentSize(railBtnW, 36);
      }
      empty.overflow = Label.Overflow.CLAMP;
    } else {
      for (const officer of officers) {
        const selected = this.selectedOfficerCode === officer.code;
        const btn = ensurePanelButton(
          offScroll.content,
          `Officer_${officer.code}`,
          officer.name,
          0,
          railBtnW,
          24,
          rtkColor(RTK14.boxFillDark, 230),
        );
        styleMenuSlatButton(btn, officer.name, railBtnW, 24, selected);
        const code = officer.code;
        this.bindControlButton(btn, () => this.onOfficerClicked(code));
      }
    }
    layoutScrollColumn(offScroll.content, offScroll.viewWidth, 3);

    const footer = this.ensureDomesticChild('DomesticFooter');
    footer.removeAllChildren();
    const budgetLabel = ensureLabel(
      footer,
      'BudgetLabel',
      `${this.strings.domestic.queueTitle}: ${budget.left}/${budget.max}`,
      0,
      13,
    );
    budgetLabel.node.setPosition(DOM_LEFT_X, -DOM_PANEL_H / 2 + 70, 0);
    budgetLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
    budgetLabel.color = rtkColor(RTK14.goldLight, 255);
    const bUt = budgetLabel.node.getComponent(UITransform);
    if (bUt) {
      bUt.setContentSize(railBtnW, 22);
    }

    const backBtn = ensurePanelButton(
      footer,
      'BackToMapButton',
      this.strings.map.backToMap,
      0,
      railBtnW,
      DOM_BTN_H,
    );
    styleMenuSlatButton(backBtn, this.strings.map.backToMap, railBtnW, DOM_BTN_H, false);
    backBtn.setPosition(DOM_LEFT_X, -DOM_PANEL_H / 2 + 36, 0);
    this.bindControlButton(backBtn, () => this.onBackToMapClicked());
  }

  private onOfficerClicked(code: number): void {
    // 이미 선택된 장수를 다시 누르면 상세 카드를 열고 닫는다. 다른 장수를 누르면 열린 카드가 그 장수로 바뀐다.
    const clickedAgain = this.selectedOfficerCode === code;
    this.selectedOfficerCode = code;
    if (clickedAgain) {
      this.officerDetailOpen = !this.officerDetailOpen;
    }
    this.syncOfficerDetail();
    const owned = this.session?.isSelectedCityOwnedByPlayer() ?? false;
    this.buildDomesticLeftStack(owned);
    this.refreshDomesticQueueLabel();
  }

  private onDomesticTypeClicked(type: CommandType): void {
    if (!this.session || !this.strings) {
      return;
    }
    if (!this.session.isSelectedCityOwnedByPlayer()) {
      if (this.domesticHintLabel) {
        this.domesticHintLabel.string = this.strings.domestic.notOwned;
      }
      return;
    }
    const budget = this.session.cityActionBudget(this.session.getSelectedCity());
    if (budget.left <= 0) {
      if (this.domesticHintLabel) {
        this.domesticHintLabel.string =
          this.strings.domestic.budgetExhausted ?? '이번 턴 내정 횟수를 모두 썼습니다.';
      }
      return;
    }
    const officers = this.session.cityOfficers(this.session.getSelectedCity());
    let generalCode = this.selectedOfficerCode ?? undefined;
    if (generalCode === undefined && officers.length > 0) {
      generalCode = officers[0].code;
      this.selectedOfficerCode = generalCode;
    }
    this.pendingConfirmType = type;
    void this.openDomesticConfirm(type, generalCode);
  }

  private async openDomesticConfirm(
    type: CommandType,
    generalCode?: number,
  ): Promise<void> {
    if (!this.session || !this.strings || !this.domesticConfirm) {
      return;
    }
    const cityCode = this.session.getSelectedCity() ?? undefined;
    const preview = await this.session.previewDomestic({ type, generalCode, cityCode });
    const officers = this.session.cityOfficers(cityCode);
    const name = officers.find((o) => o.code === generalCode)?.name
      ?? this.strings.domestic.officerAuto;
    const rateLine = formatShownRateLine(preview);
    const adviceLine = preview.advice
      ? `${this.strings.domestic.adviceLine ?? '모사 조언'}: ${preview.advice}`
      : '';
    const body = [
      preview.summary,
      `수행무장: ${name}`,
      rateLine,
      adviceLine,
      '',
      this.session.advisorLabel(),
      this.session.governorLabel(cityCode),
    ].filter(Boolean).join('\n');
    this.domesticConfirm.setContent(`${type} 확인`, body);
    this.domesticConfirm.show();
    this.raiseOverlayNodes();
  }

  private async onDomesticConfirmProceed(): Promise<void> {
    if (!this.session || !this.strings || !this.pendingConfirmType) {
      this.domesticConfirm?.hide();
      return;
    }
    const type = this.pendingConfirmType;
    this.pendingConfirmType = null;
    this.domesticConfirm?.hide();
    const officers = this.session.cityOfficers(this.session.getSelectedCity());
    let generalCode = this.selectedOfficerCode ?? undefined;
    if (generalCode === undefined && officers.length > 0) {
      generalCode = officers[0].code;
    }
    const cityCode = this.session.getSelectedCity() ?? undefined;
    const name = officers.find((o) => o.code === generalCode)?.name
      ?? this.strings.domestic.officerAuto;
    const result = await this.session.applyDomesticNow({ type, generalCode, cityCode });
    this.cityPanel?.refresh();
    this.refreshDomesticPanel();
    const budget = this.session.cityActionBudget(cityCode);
    if (this.domesticHintLabel) {
      this.domesticHintLabel.string = `${result.message} (${budget.left}/${budget.max})`;
    }
    this.pushAdvice(`${type}(${name}): ${result.ok ? '성공' : '실패'}`);
  }

  private refreshDomesticQueueLabel(): void {
    if (!this.session || !this.strings) {
      return;
    }
    const cityCode = this.session.getSelectedCity();
    const budget = this.session.cityActionBudget(cityCode);
    const s = this.strings.domestic;
    if (this.domesticQueueLabel) {
      this.domesticQueueLabel.string = `${s.queueTitle}: ${budget.left}/${budget.max}`;
    }
    const footerBudget = this.domesticRoot
      ?.getChildByName('DomesticFooter')
      ?.getChildByName('BudgetLabel')
      ?.getComponent(Label);
    if (footerBudget) {
      footerBudget.string = `${s.queueTitle}: ${budget.left}/${budget.max}`;
    }
  }

  private bindStartSetupChrome(): void {
    if (!this.startSetupOverlay) {
      return;
    }
    const root = this.startSetupOverlay.root;
    for (const key of ['force', 'intel', 'politics', 'charm', 'name'] as OfficerSortKey[]) {
      const btn = root.getChildByName(`Sort_${key}`);
      if (btn) {
        this.bindControlButton(btn, () => {
          if (this.session?.startSetupPhase() !== 'officers') {
            return;
          }
          if (this.officerPickSortKey === key) {
            this.officerPickAscending = !this.officerPickAscending;
          } else {
            this.officerPickSortKey = key;
            this.officerPickAscending = false;
          }
          this.showStartSetupOverlay();
        });
      }
    }
    const next = root.getChildByName('SetupNext');
    if (next) {
      this.bindControlButton(next, () => {
        void this.onStartSetupNext();
      });
    }
    const skip = root.getChildByName('SetupSkip');
    if (skip) {
      this.bindControlButton(skip, () => {
        void this.onStartSetupSkip();
      });
    }
  }

  private showStartSetupOverlay(): void {
    if (!this.session) {
      return;
    }
    if (!this.startSetupOverlay) {
      this.startSetupOverlay = buildStartSetupOverlay(this.node, 'StartSetupOverlay');
      this.bindStartSetupChrome();
    }
    const phase = this.session.startSetupPhase();
    if (phase === 'done') {
      this.startSetupOverlay.hide();
      return;
    }
    this.exclusiveUi?.closeAll();
    this.startSetupOverlay.setPhase(phase);
    if (phase === 'city') {
      const cities = this.session.setupHomeCandidates();
      if (!this.setupCityHighlight && cities.length > 0) {
        this.setupCityHighlight = cities[0].code;
      }
      const selected = this.setupCityHighlight ?? this.session.setupSelectedHome();
      this.startSetupOverlay.refreshCities({
        candidates: cities,
        selected,
      });
      bindSetupScrollClicks(
        this.startSetupOverlay,
        (node, handler) => this.bindControlButton(node, handler),
        (code) => {
          this.setupCityHighlight = code;
          this.showStartSetupOverlay();
        },
        () => undefined,
      );
    } else {
      this.startSetupOverlay.refreshOfficers({
        candidates: this.session.officerPickCandidates(),
        selected: this.session.officerPickSelection(),
        lockedLord: this.session.playerLordCode(),
        maxSelect: 20,
        sortKey: this.officerPickSortKey,
        ascending: this.officerPickAscending,
      });
      bindSetupScrollClicks(
        this.startSetupOverlay,
        (node, handler) => this.bindControlButton(node, handler),
        () => undefined,
        (code) => {
          this.session?.toggleOfficerPick(code);
          this.showStartSetupOverlay();
        },
      );
    }
    this.startSetupOverlay.root.active = true;
    this.startSetupOverlay.show();
    this.startSetupOverlay.root.setSiblingIndex(this.node.children.length - 1);
    this.raiseOverlayNodes();
  }

  private async onStartSetupNext(): Promise<void> {
    if (!this.session) {
      return;
    }
    if (this.session.startSetupPhase() === 'city') {
      const code = this.setupCityHighlight
        ?? this.session.setupHomeCandidates()[0]?.code;
      if (!code) {
        this.pushAdvice('선택할 본거지 도시가 없습니다.');
        return;
      }
      if (!this.session.confirmSetupCity(code)) {
        this.pushAdvice('본거지 선택에 실패했습니다. 다른 도시를 고르십시오.');
        return;
      }
      this.setupCityHighlight = code;
      this.pushAdvice(`본거지: ${code} — 이제 초기 인재를 고르십시오.`);
      this.showStartSetupOverlay();
      this.refreshHud();
      return;
    }
    await this.session.commitStartSetup([...this.session.officerPickSelection()]);
    this.startSetupOverlay?.hide();
    this.cityPanel?.refresh();
    this.refreshHud();
    this.layoutSessionActionButtons();
    this.pushAdvice('도시·인재 선택이 확정되었습니다. 게임을 시작하십시오.');
    const home = this.session.firstOwnedCityCode();
    if (home) {
      this.onCityClicked(home);
      this.exclusiveUi?.showPanel('context');
      this.refreshSelectSummary();
    }
  }

  private async onStartSetupSkip(): Promise<void> {
    if (!this.session) {
      return;
    }
    await this.session.skipStartSetup();
    this.startSetupOverlay?.hide();
    this.cityPanel?.refresh();
    this.refreshHud();
    this.layoutSessionActionButtons();
    this.pushAdvice('기본 본거지·군주만으로 시작합니다.');
    const home = this.session.firstOwnedCityCode();
    if (home) {
      this.onCityClicked(home);
      this.exclusiveUi?.showPanel('context');
      this.refreshSelectSummary();
    }
  }

  private updateEnterCityButtonState(): void {
    if (!this.enterCityButton || !this.session) {
      this.enterCityEnabled = false;
      return;
    }
    const owned = this.canEnterSelectedCity();
    this.enterCityEnabled = owned;
    // Command rail keeps 임면 visible; dim when not owned (layoutLeftControlStack).
    this.enterCityButton.active = this.mode === 'map';
    this.layoutLeftControlStack();
  }

  /**
   * Command rail stays visible; foreign slots enable only for other cities.
   */
  private updateForeignCityMenu(): void {
    if (!this.foreignActionRoot || !this.session) {
      return;
    }
    this.foreignActionRoot.active = this.mode === 'map';
    this.layoutLeftControlStack();
    this.raiseOverlayNodes();
  }

  /** Session hook + UI stub for foreign-city actions (TOUCH/MOUSE_UP). */
  onForeignCityAction(action: (typeof MapScene.FOREIGN_ACTIONS)[number]): void {
    if (!this.session || !this.strings) {
      return;
    }
    const target = this.session.getSelectedCity();
    if (!target || this.canEnterSelectedCity()) {
      return;
    }
    const stub = this.strings.map.foreignStub;
    const view = this.session.cityPanelView();
    const owner = view.ownerName ?? this.strings.map.neutralOwner;
    console.log(`[MapScene] foreignCityAction action=${action} target=${target}`);
    if (action === 'info') {
      this.cityPanel?.refresh();
      const garrison = view.garrison.length > 0
        ? view.garrison.map((g) => `${g.name}(#${g.code})`).join(', ')
        : '(없음)';
      const body = [
        stub.infoBodyPrefix ?? '',
        `도시명: ${view.name} (${view.code})`,
        `${this.strings.cityPanel.owner}: ${owner}`,
        `${this.strings.cityPanel.population}: ${view.population.toLocaleString('ko-KR')}`,
        `${this.strings.cityPanel.troops}: ${view.troops.toLocaleString('ko-KR')}`,
        `${this.strings.cityPanel.gold}: ${view.gold.toLocaleString('ko-KR')}`,
        `${this.strings.cityPanel.food}: ${view.food.toLocaleString('ko-KR')}`,
        `${this.strings.cityPanel.morale}: ${view.morale}`,
        `${this.strings.cityPanel.defense}: ${view.defense}`,
        `${this.strings.cityPanel.commerce}: ${view.commerce}`,
        `${this.strings.cityPanel.garrison}: ${garrison}`,
        stub.infoBodySuffix ?? '',
      ].join('\n');
      this.openStubPanel(stub.infoTitle, body);
      this.pushAdvice(`${stub.infoTitle}: ${view.name} · 소유 ${owner}`);
      return;
    }
    if (action === 'diplomacy') {
      this.openStubPanel(
        stub.diplomacyTitle ?? '외교',
        [
          stub.diplomacyBody ?? stub.diplomacy,
          '',
          `대상: ${view.name} / 소유 ${owner}`,
          `인구 ${view.population} · 병력 ${view.troops} · 민심 ${view.morale}`,
        ].join('\n'),
      );
      this.pushAdvice(stub.diplomacy);
      return;
    }
    if (action === 'recruit') {
      this.openStubPanel(
        stub.recruitTitle ?? '인재',
        [
          stub.recruitBody ?? stub.recruit,
          '',
          `대상 도시: ${view.name}`,
          `현재 주둔: ${view.garrison.map((g) => g.name).join(', ') || '(없음)'}`,
        ].join('\n'),
      );
      this.pushAdvice(stub.recruit);
      return;
    }
    // march / 전행 → queue 출진 from home toward selected city when possible.
    const home = this.session.firstOwnedCityCode();
    if (!home) {
      this.openStubPanel('계략·전행', stub.marchFailed);
      this.pushAdvice(stub.marchFailed);
      return;
    }
    const officers = this.session.cityOfficers(home);
    if (officers.length === 0) {
      this.openStubPanel('계략·전행', stub.marchNeedOfficer);
      this.pushAdvice(stub.marchNeedOfficer);
      return;
    }
    const ok = this.session.addCommand({
      type: '출진',
      cityCode: home,
      generalCode: officers[0].code,
      target,
    });
    const msg = ok ? stub.marchQueued : stub.marchFailed;
    this.openStubPanel(
      '계략·전행',
      [
        msg,
        '',
        `출진지(홈): ${home}`,
        `대상: ${view.name} (${owner})`,
        `선봉: ${officers[0].name}`,
        `병력(대상): ${view.troops.toLocaleString('ko-KR')}`,
      ].join('\n'),
    );
    this.pushAdvice(msg);
    this.commandPanel?.refresh();
  }

  private refreshSelectSummary(): void {
    if (!this.session || !this.strings) {
      return;
    }
    const code = this.session.getSelectedCity();
    if (!code) {
      if (this.selectSummaryLabel) {
        this.selectSummaryLabel.string = '';
      }
      if (this.exclusiveUi?.getKind() === 'context') {
        this.exclusiveUi.closeAll();
      }
      refreshCityContextActions(this.cityContextCard, 'none');
      refreshCityContextCard(this.cityContextCard, null);
      this.updateEnterCityButtonState();
      this.updateForeignCityMenu();
      return;
    }
    const owned = this.canEnterSelectedCity();
    const gate = owned
      ? this.strings.map.enterAllowed
      : this.strings.map.enterDenied;
    if (this.selectSummaryLabel) {
      this.selectSummaryLabel.string = `${this.ownerLine(code)} · ${gate}`;
      this.selectSummaryLabel.node.active = false; // visuals on CityContextCard only
    }
    const view = this.session.cityPanelView();
    if (this.cityContextCard) {
      const garrison = view.garrison.length > 0
        ? view.garrison.map((g) => g.name).join(', ')
        : '없음';
      const showContext =
        this.mode === 'map' && this.exclusiveUi?.getKind() !== 'stub';
      refreshCityContextCard(
        this.cityContextCard,
        {
          name: view.name || code,
          owner: view.ownerName ?? this.strings.map.neutralOwner,
          population: view.population,
          troops: view.troops,
          gold: view.gold,
          food: view.food,
          garrison,
          help: owned
            ? (this.strings.map.contextHelpOwned ?? '')
            : (this.strings.map.contextHelpForeign ?? ''),
        },
        { activate: false },
      );
      // Context only when not in domestic/stub (mutual exclusion).
      if (showContext) {
        this.exclusiveUi?.showPanel('context');
      } else if (this.cityContextCard.root.active && this.exclusiveUi?.getKind() === 'stub') {
        this.cityContextCard.root.active = false;
      }
      this.refreshContextActionRow(owned);
    }
    this.updateEnterCityButtonState();
    this.updateForeignCityMenu();
  }

  /** Runtime verify / smoke: prefer a player-owned city. */
  pickEnterableCityCode(): string | null {
    return this.session?.firstOwnedCityCode() ?? null;
  }

  /** Runtime verify: first non-owned city with territory. */
  pickForeignCityCode(): string | null {
    if (!this.session) {
      return null;
    }
    for (const city of this.cityRenders) {
      if (!this.session.isCityOwnedByPlayer(city.code)) {
        return city.code;
      }
    }
    return null;
  }

  /** Runtime verify: home territory hex count (≥ HOME_MIN_HEXES). */
  getHomeTerritoryHexCount(): number {
    const home = this.session?.firstOwnedCityCode();
    if (!home || !this.worldMap) {
      return 0;
    }
    return this.worldMap.cityToHexes.get(home)?.length ?? 0;
  }

  /** Runtime verify: enabled foreign action button count (expect 4 when other city selected). */
  getForeignCityMenuButtonCount(): number {
    if (!this.isForeignCityMenuVisible()) {
      return 0;
    }
    return this.foreignActionButtons.filter((b) => b.active).length;
  }

  /** True when a non-owned city is selected (rail foreign slots enabled). */
  isForeignCityMenuVisible(): boolean {
    return (
      this.mode === 'map'
      && !!this.session?.getSelectedCity()
      && !this.canEnterSelectedCity()
    );
  }

  /**
   * Runtime verify: visible in-panel CityContext action buttons
   * (owned → 1, foreign → 4). Independent of left rail.
   */
  getContextActionButtonCount(): number {
    if (!this.cityContextCard?.root.active || !this.cityContextCard.actionRoot.active) {
      return 0;
    }
    const owned = this.cityContextCard.ownedActionButtons.filter((b) => b.active).length;
    const foreign = this.cityContextCard.foreignActionButtons.filter((b) => b.active).length;
    return owned + foreign;
  }

  /** Runtime verify: Label strings of active context action buttons. */
  getContextActionButtonLabels(): string[] {
    if (!this.cityContextCard?.root.active || !this.cityContextCard.actionRoot.active) {
      return [];
    }
    const labels: string[] = [];
    const collect = (btn: Node): void => {
      if (!btn.active) {
        return;
      }
      const labelNode = btn.getChildByName('Label');
      const lab = labelNode?.getComponent(Label);
      if (lab?.string) {
        labels.push(String(lab.string));
      }
    };
    this.cityContextCard.ownedActionButtons.forEach(collect);
    this.cityContextCard.foreignActionButtons.forEach(collect);
    return labels;
  }

  /** Runtime assert: Context|Domestic|Stub active count must be 0 or 1. */
  getActiveDetailPanelCount(): number {
    let n = 0;
    if (this.cityContextCard?.root.active) n += 1;
    if (this.domesticRoot?.active) n += 1;
    if (this.stubOverlay?.root.active) n += 1;
    return n;
  }

  getExclusivePanelKind(): string {
    return this.exclusiveUi?.getKind() ?? 'none';
  }

  getDomesticMenuCount(): number {
    return this.session?.domesticCommandTypes().length ?? 0;
  }

  getPendingDomesticCount(): number {
    return this.pendingDomestic.length;
  }

  async onEndTurnClicked(): Promise<void> {
    if (!this.session || this.endingActive) {
      return;
    }
    const log = await this.session.endTurn();
    this.buildWorldMap();
    this.renderWorldHexes();
    this.applyInitialScale();
    this.raiseOverlayNodes();
    this.refreshHud();
    this.cityPanel?.refresh();
    this.generalList?.refresh();
    this.commandPanel?.refresh();
    if (this.mode === 'domestic') {
      this.refreshDomesticPanel();
    } else {
      this.refreshSelectSummary();
    }
    this.pushAdvice(`턴 ${this.session.getTurn()} 완료`);
    this.showBattleResultsFromLog(log);
    if (log.endResult === '승리' || log.endResult === '패배') {
      this.showEndingPanel(log.endResult);
    }
  }

  private onSaveClicked(): void {
    if (!this.session) {
      return;
    }
    try {
      const saves = GameBootstrap.saveManager;
      if (!saves) {
        this.pushAdvice(this.strings?.map.saveFailed ?? '저장에 실패했습니다.');
        return;
      }
      saves.save(this.session.getState(), this.session.getState().scenarioId);
      this.pushAdvice(this.strings?.map.saveDone ?? '오토세이브에 저장했습니다.');
    } catch {
      this.pushAdvice(this.strings?.map.saveFailed ?? '저장에 실패했습니다.');
    }
  }

  /** Leave map → WorldSelect to pick a world and start a fresh campaign. */
  private onNewGameClicked(): void {
    // Autosave current progress first so [이어하기] can restore if needed.
    if (this.session && GameBootstrap.saveManager) {
      try {
        const state = this.session.getState();
        GameBootstrap.saveManager.save(state, state.scenarioId);
      } catch {
        // ignore — still allow leaving
      }
    }
    this.pushAdvice(
      this.strings?.map.newGameHint
        ?? '세계 선택으로 돌아갑니다. 세계를 고른 뒤 [새로 시작]을 누르십시오.',
    );
    this.exclusiveUi?.closeAll();
    director.loadScene('WorldSelect');
  }

  private showBattleResultsFromLog(log: {
    results: Array<{
      command: { type: string; target?: string };
      message: string;
      battle?: {
        outcome: string;
        turns: number;
        remainingAttackerTroops: number;
        remainingDefenderTroops: number;
        remainingWallHp?: number;
      };
    }>;
  }): void {
    const battles = log.results.filter((r) => r.command.type === '출진' && r.battle);
    if (battles.length === 0) {
      return;
    }
    const title = this.strings?.map.battleResultTitle ?? '전투 결과 (자동 해석)';
    const hint = this.strings?.map.battleResultHint
      ?? '전술 조작 화면은 없습니다. AutoBattle이 결과를 산출합니다.';
    const lines = battles.map((r, i) => {
      const b = r.battle!;
      const outcomeKo =
        b.outcome === 'attacker_win'
          ? '공격 승리'
          : b.outcome === 'defender_win'
            ? '수비 승리'
            : '무승부';
      return [
        `[${i + 1}] ${r.command.target ?? '?'} — ${outcomeKo}`,
        `  턴 ${b.turns} · 아군 잔여 ${b.remainingAttackerTroops} · 적 잔여 ${b.remainingDefenderTroops}`,
        `  성벽 HP ${b.remainingWallHp ?? 0}`,
        `  ${r.message}`,
      ].join('\n');
    });
    this.openStubPanel(title, `${hint}\n\n${lines.join('\n\n')}`);
  }

  private showEndingPanel(result: '승리' | '패배'): void {
    this.endingActive = true;
    const title =
      result === '승리'
        ? (this.strings?.map.endingVictoryTitle ?? '승리')
        : (this.strings?.map.endingDefeatTitle ?? '패배');
    const body =
      result === '승리'
        ? (this.strings?.map.endingVictoryBody
          ?? '천하를 통일했습니다. 확인(X)을 누르면 세계 선택으로 돌아갑니다.')
        : (this.strings?.map.endingDefeatBody
          ?? '세력의 도시가 모두 사라졌습니다. 확인(X)을 누르면 세계 선택으로 돌아갑니다.');
    this.openStubPanel(title, body);
  }

  private refreshHud(): void {
    if (!this.session) {
      return;
    }
    const turn = this.session.getTurn();
    if (this.turnLabel) {
      this.turnLabel.string = `${this.turnPrefix}${turn}`;
    }
    if (
      this.playerCardTurnLabel
      && this.playerCardLordLabel
      && this.playerCardOrdersLabel
      && this.playerCardRankLabel
    ) {
      const factionId = this.session.getPlayerFaction();
      const faction = this.session.getState().factions.get(factionId);
      const planned = this.session.plannedCommands().length;
      const orders = Math.max(0, 6 - planned);
      refreshPlayerCardLabels(
        {
          turnLabel: this.playerCardTurnLabel,
          lordLabel: this.playerCardLordLabel,
          ordersLabel: this.playerCardOrdersLabel,
          rankLabel: this.playerCardRankLabel,
        },
        {
          turn,
          lordName: faction?.name ?? '군주',
          orders,
          rankLabel: '왕도\nLv.1',
        },
      );
      if (this.playerCardGoldLabel) {
        this.playerCardGoldLabel.string = `${faction?.gold ?? 0}`;
      }
      if (this.playerCardFoodLabel) {
        this.playerCardFoodLabel.string = `${faction?.food ?? 0}`;
      }
    }
    this.refreshMinimap();
  }

  private setAdviceLogTab(tab: 'advice' | 'log'): void {
    if (!this.adviceLogTabs || !this.statusLabel) {
      return;
    }
    this.adviceLogTabs.setTab(tab);
    if (tab === 'log') {
      this.statusLabel.string = this.logLines.length > 0
        ? this.logLines.slice(-4).join(' · ')
        : '로그 없음';
    } else {
      this.statusLabel.string = this.adviceText;
    }
    this.layoutLeftControlStack();
  }

  private pushAdvice(text: string): void {
    this.adviceText = text;
    this.logLines.push(text);
    if (this.logLines.length > 40) {
      this.logLines.shift();
    }
    if (!this.statusLabel) {
      return;
    }
    if (this.adviceLogTabs?.getTab() === 'log') {
      this.statusLabel.string = this.logLines.slice(-4).join(' · ');
    } else {
      this.statusLabel.string = text;
    }
  }

  private refreshMinimap(): void {
    if (!this.minimapHud || !this.worldMap || !this.session) {
      return;
    }
    const home = this.session.firstOwnedCityCode();
    const ownHexes = home ? (this.worldMap.cityToHexes.get(home) ?? []) : [];
    this.minimapHud.refresh(this.worldMap, ownHexes, null);
  }

  getEndTurnLabel(): string {
    return this.endTurnLabel;
  }

  getMode(): UiMode {
    return this.mode;
  }

  /** Current MapRoot uniform scale (pc_runtime_verify / probes). */
  getMapScale(): number {
    return this.mapScale;
  }
}

/** Scene JSON may drop custom components on CLI build — attach at runtime. */
function attachMapIfNeeded(): void {
  void GameBootstrap.start();
  const scene = director.getScene();
  if (!scene || scene.name !== 'Map') {
    return;
  }
  const canvas = scene.getChildByName('Canvas');
  if (canvas && !canvas.getComponent(MapScene)) {
    canvas.addComponent(MapScene);
  }
}

director.on(Director.EVENT_AFTER_SCENE_LAUNCH, attachMapIfNeeded);
attachMapIfNeeded();
