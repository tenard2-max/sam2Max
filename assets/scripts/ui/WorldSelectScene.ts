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
  director,
} from 'cc';
import { EventBus, GameEvents } from '../core/EventBus';
import { GameBootstrap } from '../core/GameBootstrap';
import { WorldId } from '../core/WorldId';
import { loadUiStrings } from '../data/UiStrings';
import { loadWorldCatalog } from '../data/WorldCatalog';
import { SaveManager } from '../save/SaveManager';
import { ensureCanvasCamera, ensureLabel, ensurePanelButton } from './SceneUiUtil';
import {
  UI_TEXT_INSET,
  infoBoxLabelLayout,
  resolveUiTextInset,
} from './style/InfoBoxText';
import { styleMenuSlatButton } from './style/Rtk14HudBuilder';
import {
  RTK14,
  applyGoldLabel,
  applyInkLabel,
  paintParchmentPanel,
  rtkColor,
} from './style/Rtk14UiTheme';
import {
  applyFantasyBox,
  clearNodeGraphics,
  preloadRtk14UiTextures,
} from './style/Rtk14UiTextures';
import { WorldSelectLogic } from './WorldSelectLogic';

const { ccclass, property } = _decorator;

const TITLE_PLATE_W = 420;
const TITLE_PLATE_H = 72;
const PANEL_W = 520;
const PANEL_H = 480;
const BTN_W = 360;
const BTN_H = 48;

/** Fixed world → button name (no index/closure confusion). */
const WORLD_BUTTONS: ReadonlyArray<{ world: WorldId; name: string }> = [
  { world: WorldId.History, name: 'WorldButton_History' },
  { world: WorldId.Myth, name: 'WorldButton_Myth' },
  { world: WorldId.Fantasy, name: 'WorldButton_Fantasy' },
];

/**
 * 2-step start screen:
 * 1) world — pick History/Myth/Fantasy (never loads Map)
 * 2) mode — 새로 시작하기 / 로드 / 뒤로
 */
@ccclass('WorldSelectScene')
export class WorldSelectScene extends Component {
  @property(Node)
  buttonRoot: Node | null = null;

  @property(Label)
  titleLabel: Label | null = null;

  @property(Label)
  statusLabel: Label | null = null;

  private logic = new WorldSelectLogic();
  private selectedPrefix = '선택: ';
  private helpLabel: Label | null = null;
  private selectPanel: Node | null = null;
  private confirmLabel = '새로 시작하기';
  private confirmNeedSelect = '세계를 먼저 선택하십시오.';
  private continueLabel = '불러오기';
  private continueMissing = '불러올 저장 데이터가 없습니다.';
  private backLabel = '뒤로';
  private hasAutosave = false;
  /** Pressed node must match release target. */
  private pressedNode: Node | null = null;
  /** Per-node last fire time to collapse duplicate TOUCH_END. */
  private lastFireAt = new Map<string, number>();
  /** Swallow pointer input after a phase rebuild (ms epoch). */
  private inputLockUntil = 0;
  private mapFailHandler: ((payload?: unknown) => void) | null = null;

  private lockInput(ms = 250): void {
    this.inputLockUntil = Date.now() + ms;
    this.pressedNode = null;
  }

  private unlockInput(): void {
    this.inputLockUntil = 0;
    this.pressedNode = null;
  }

  async onLoad(): Promise<void> {
    this.node.layer = Layers.Enum.UI_2D;
    ensureCanvasCamera(this.node, new Color(28, 34, 48, 255));
    GameBootstrap.resetOpenGuard();

    await preloadRtk14UiTextures();
    this.buildDecoratedChrome();

    const [worlds, strings] = await Promise.all([loadWorldCatalog(), loadUiStrings()]);
    this.logic.setWorldDefs(worlds);
    this.selectedPrefix = strings.worldSelect.selectedPrefix;
    this.confirmLabel =
      strings.worldSelect.newGame
      ?? strings.worldSelect.confirm
      ?? '새로 시작하기';
    this.confirmNeedSelect =
      strings.worldSelect.confirmNeedSelect ?? '세계를 먼저 선택하십시오.';
    this.continueLabel =
      strings.worldSelect.load
      ?? strings.worldSelect.continue
      ?? '불러오기';
    this.continueMissing =
      strings.worldSelect.continueMissing
      ?? '불러올 저장 데이터가 없습니다.';
    if (this.titleLabel) {
      this.titleLabel.string = strings.worldSelect.title ?? '세계 선택';
    }
    if (this.helpLabel) {
      this.helpLabel.string =
        strings.worldSelect.help
        ?? '1) 세계를 고르면 [새로 시작하기] / [불러오기]로 이동합니다. 2) [뒤로]로 세계 선택으로 돌아갑니다.';
    }
    try {
      const saves = GameBootstrap.saveManager ?? (await SaveManager.createPersistent());
      await saves.ensureConfig();
      this.hasAutosave = saves.hasAutosave();
      GameBootstrap.saveManager = saves;
    } catch {
      this.hasAutosave = false;
    }

    if (this.mapFailHandler) {
      EventBus.off(GameEvents.MapOpenFailed, this.mapFailHandler);
    }
    this.mapFailHandler = (payload?: unknown) => {
      this.unlockInput();
      if (this.statusLabel) {
        this.statusLabel.string =
          typeof payload === 'string' && payload.length > 0
            ? payload
            : '맵을 열지 못했습니다.';
      }
    };
    EventBus.on(GameEvents.MapOpenFailed, this.mapFailHandler);

    this.logic.backToWorldPhase();
    this.renderPhase();
  }

  onDestroy(): void {
    if (this.mapFailHandler) {
      EventBus.off(GameEvents.MapOpenFailed, this.mapFailHandler);
      this.mapFailHandler = null;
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

  private clearButtonRoot(): void {
    const root = this.buttonRoot;
    if (!root || !root.isValid) {
      return;
    }
    const kids = [...root.children];
    for (const c of kids) {
      c.removeFromParent();
      c.destroy();
    }
    this.pressedNode = null;
    this.lastFireAt.clear();
  }

  private buildDecoratedChrome(): void {
    const titlePlate = this.ensureChild('TitlePlate');
    titlePlate.layer = Layers.Enum.UI_2D;
    titlePlate.setPosition(0, 260, 0);
    let titleUt = titlePlate.getComponent(UITransform);
    if (!titleUt) {
      titleUt = titlePlate.addComponent(UITransform);
    }
    titleUt.setContentSize(TITLE_PLATE_W, TITLE_PLATE_H);
    const titleOk = applyFantasyBox(
      titlePlate,
      TITLE_PLATE_W,
      TITLE_PLATE_H,
      'select',
      'TexBg',
      0,
    );
    if (!titleOk) {
      const g = titlePlate.getComponent(Graphics) ?? titlePlate.addComponent(Graphics);
      paintParchmentPanel(g, TITLE_PLATE_W, TITLE_PLATE_H, {
        fillAlpha: 240,
        radius: 10,
        lineWidth: 3,
      });
    } else {
      clearNodeGraphics(titlePlate);
    }

    if (!this.titleLabel) {
      this.titleLabel = ensureLabel(titlePlate, 'Title', '세계 선택', 0, 36);
    } else if (this.titleLabel.node.parent !== titlePlate) {
      titlePlate.addChild(this.titleLabel.node);
    }
    const titlePad = resolveUiTextInset(TITLE_PLATE_W, TITLE_PLATE_H, UI_TEXT_INSET);
    const titleLayout = infoBoxLabelLayout(TITLE_PLATE_W, TITLE_PLATE_H, {
      padding: titlePad,
    });
    this.titleLabel.node.setPosition(0, 0, 0);
    this.titleLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
    this.titleLabel.verticalAlign = Label.VerticalAlign.CENTER;
    this.titleLabel.overflow = Label.Overflow.NONE;
    applyGoldLabel(this.titleLabel, 36);
    const tLut = this.titleLabel.node.getComponent(UITransform);
    if (tLut) {
      tLut.setContentSize(titleLayout.w, Math.max(28, TITLE_PLATE_H - titlePad * 2));
      tLut.setAnchorPoint(0.5, 0.5);
    }
    this.titleLabel.node.setSiblingIndex(titlePlate.children.length - 1);

    this.selectPanel = this.ensureChild('SelectPanel');
    this.selectPanel.layer = Layers.Enum.UI_2D;
    this.selectPanel.setPosition(0, -10, 0);
    let panelUt = this.selectPanel.getComponent(UITransform);
    if (!panelUt) {
      panelUt = this.selectPanel.addComponent(UITransform);
    }
    panelUt.setContentSize(PANEL_W, PANEL_H);
    const panelOk = applyFantasyBox(
      this.selectPanel,
      PANEL_W,
      PANEL_H,
      'normal',
      'TexBg',
      0,
    );
    if (!panelOk) {
      const g = this.selectPanel.getComponent(Graphics) ?? this.selectPanel.addComponent(Graphics);
      paintParchmentPanel(g, PANEL_W, PANEL_H, {
        fillAlpha: 230,
        radius: 12,
        lineWidth: 3,
      });
    } else {
      clearNodeGraphics(this.selectPanel);
    }

    // Strip legacy buttons that lived inside the panel (clipped / wrong hits).
    for (const legacyName of [
      'ConfirmWorldButton',
      'ContinueButton',
      'ButtonRoot',
      'NextButton',
      'BackButton',
    ]) {
      const legacy = this.selectPanel.getChildByName(legacyName);
      if (legacy) {
        if (this.buttonRoot === legacy) {
          this.buttonRoot = null;
        }
        legacy.removeFromParent();
        legacy.destroy();
      }
    }

    if (!this.buttonRoot || !this.buttonRoot.isValid) {
      this.buttonRoot = this.ensureChild('ButtonRoot');
    }
    if (this.buttonRoot.parent !== this.node) {
      this.node.addChild(this.buttonRoot);
    }
    this.buttonRoot.layer = Layers.Enum.UI_2D;
    this.buttonRoot.setPosition(0, 20, 0);
    let btnRootUt = this.buttonRoot.getComponent(UITransform);
    if (!btnRootUt) {
      btnRootUt = this.buttonRoot.addComponent(UITransform);
    }
    // Cover world (y≤150) and mode (y≥-230) bands so Back/Confirm stay hittable.
    btnRootUt.setContentSize(BTN_W + 20, 460);

    const panelPad = resolveUiTextInset(PANEL_W, PANEL_H, UI_TEXT_INSET);
    if (!this.statusLabel) {
      this.statusLabel = ensureLabel(this.node, 'Status', '세계를 선택하세요', 0, 16);
    } else if (this.statusLabel.node.parent !== this.node) {
      this.node.addChild(this.statusLabel.node);
    }
    this.statusLabel.node.setPosition(0, 200, 0);
    this.statusLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
    this.statusLabel.verticalAlign = Label.VerticalAlign.CENTER;
    this.statusLabel.overflow = Label.Overflow.NONE;
    applyInkLabel(this.statusLabel, 16);
    const sUt = this.statusLabel.node.getComponent(UITransform);
    if (sUt) {
      sUt.setContentSize(PANEL_W - panelPad * 2, 28);
      sUt.setAnchorPoint(0.5, 0.5);
    }

    this.helpLabel = ensureLabel(this.node, 'Help', '', 0, 13);
    this.helpLabel.node.setPosition(0, -270, 0);
    this.helpLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
    this.helpLabel.verticalAlign = Label.VerticalAlign.CENTER;
    this.helpLabel.overflow = Label.Overflow.CLAMP;
    applyInkLabel(this.helpLabel, 13);
    this.helpLabel.color = rtkColor(RTK14.ink, 200);
    const hUt = this.helpLabel.node.getComponent(UITransform);
    if (hUt) {
      hUt.setContentSize(PANEL_W - 40, 44);
      hUt.setAnchorPoint(0.5, 0.5);
    }

    this.statusLabel.node.setSiblingIndex(this.node.children.length - 1);
    this.buttonRoot.setSiblingIndex(this.node.children.length - 1);
    this.helpLabel.node.setSiblingIndex(this.node.children.length - 1);
  }

  /** Rebuild buttons for current logic phase. Never call from a click handler. */
  private renderPhase(): void {
    this.clearButtonRoot();
    if (this.logic.getPhase() === 'mode') {
      this.buildModeButtons();
    } else {
      this.buildWorldPhaseButtons();
    }
    this.buttonRoot?.setSiblingIndex(this.node.children.length - 1);
  }

  /** Defer rebuild so leftover mouse-up cannot hit a freshly created Confirm. */
  private scheduleRenderPhase(): void {
    this.lockInput(250);
    this.scheduleOnce(() => {
      if (this.isValid) {
        this.renderPhase();
      }
    }, 0);
  }

  private buildWorldPhaseButtons(): void {
    const root = this.buttonRoot ?? this.node;
    const specs = this.logic.listButtons();
    const selected = this.logic.getSelectedWorld();

    WORLD_BUTTONS.forEach((fixed, index) => {
      const spec = specs.find((s) => s.world === fixed.world);
      if (!spec) {
        return;
      }
      // 80px pitch → 32px gap (History 150 / Myth 70 / Fantasy -10).
      const y = 150 - index * 80;
      const buttonNode = ensurePanelButton(
        root,
        fixed.name,
        spec.label,
        y,
        BTN_W,
        BTN_H,
      );
      styleMenuSlatButton(buttonNode, spec.label, BTN_W, BTN_H, selected === fixed.world);
      buttonNode.setPosition(0, y, 0);
      const worldId = fixed.world;
      this.bindReliableClick(buttonNode, () => this.onWorldPressed(worldId));
    });

    if (this.statusLabel) {
      this.statusLabel.string = selected
        ? `${this.selectedPrefix}${this.logic.getWorldLabel(selected)}`
        : '세계를 선택하십시오.';
    }
  }

  private buildModeButtons(): void {
    const root = this.buttonRoot ?? this.node;
    const selected = this.logic.getSelectedWorld();
    const worldName = selected != null ? this.logic.getWorldLabel(selected) : '';

    if (this.statusLabel) {
      this.statusLabel.string = `${this.selectedPrefix}${worldName}`;
    }

    // World band (150/70/-10) must not overlap these — leftover-click safe.
    const confirm = ensurePanelButton(
      root,
      'ConfirmWorldButton',
      this.confirmLabel,
      -80,
      BTN_W,
      BTN_H,
    );
    styleMenuSlatButton(confirm, this.confirmLabel, BTN_W, BTN_H, true);
    confirm.setPosition(0, -80, 0);
    // Mode band is below world buttons — mouse OK here (leftover UP cannot retarget Confirm).
    this.bindReliableClick(confirm, () => this.onConfirmPressed(), true);

    const cont = ensurePanelButton(
      root,
      'ContinueButton',
      this.continueLabel,
      -160,
      BTN_W,
      BTN_H,
    );
    styleMenuSlatButton(cont, this.continueLabel, BTN_W, BTN_H, this.hasAutosave);
    cont.setPosition(0, -160, 0);
    this.bindReliableClick(cont, () => this.onContinuePressed(), true);

    const back = ensurePanelButton(root, 'BackButton', this.backLabel, -230, BTN_W, BTN_H);
    styleMenuSlatButton(back, this.backLabel, BTN_W, BTN_H, false);
    back.setPosition(0, -230, 0);
    this.bindReliableClick(back, () => this.onBackPressed(), true);
  }

  /**
   * Press-target must equal release target.
   * World buttons: TOUCH only (avoids leftover mouse-up click-through after phase rebuild).
   * Mode buttons: also listen to MOUSE — web-desktop often delivers MOUSE_UP without TOUCH_END.
   */
  private bindReliableClick(
    node: Node,
    handler: () => void,
    allowMouse = false,
  ): void {
    const mouseDown = (Node.EventType as { MOUSE_DOWN?: string }).MOUSE_DOWN ?? 'mouse-down';
    const mouseUp = (Node.EventType as { MOUSE_UP?: string }).MOUSE_UP ?? 'mouse-up';

    const clearPress = (): void => {
      if (this.pressedNode === node) {
        this.pressedNode = null;
      }
    };

    const onDown = (e?: { propagationStopped?: boolean }): void => {
      if (Date.now() < this.inputLockUntil) {
        if (e) e.propagationStopped = true;
        return;
      }
      this.pressedNode = node;
      if (e) e.propagationStopped = true;
    };

    const onUp = (e?: { propagationStopped?: boolean }): void => {
      if (e) e.propagationStopped = true;
      if (Date.now() < this.inputLockUntil) {
        return;
      }
      if (this.pressedNode !== node) {
        clearPress();
        return;
      }
      clearPress();
      const key = node.name;
      const now = Date.now();
      const prev = this.lastFireAt.get(key) ?? 0;
      if (now - prev < 300) {
        return;
      }
      this.lastFireAt.set(key, now);
      handler();
    };

    node.off(Node.EventType.TOUCH_START);
    node.off(Node.EventType.TOUCH_END);
    node.off(Node.EventType.TOUCH_CANCEL);
    node.off(mouseDown);
    node.off(mouseUp);
    node.on(Node.EventType.TOUCH_START, onDown, this);
    node.on(Node.EventType.TOUCH_END, onUp, this);
    node.on(Node.EventType.TOUCH_CANCEL, clearPress, this);
    if (allowMouse) {
      node.on(mouseDown, onDown, this);
      node.on(mouseUp, onUp, this);
    }
  }

  private onWorldPressed(world: WorldId): void {
    // Enter the mode screen for this world immediately. Never emit WorldSelected here.
    this.logic.selectWorld(world);
    if (!this.logic.goModePhase()) {
      return;
    }
    this.scheduleRenderPhase();
  }

  private onBackPressed(): void {
    this.logic.backToWorldPhase();
    this.scheduleRenderPhase();
  }

  private onConfirmPressed(): void {
    if (this.logic.getPhase() !== 'mode') {
      if (this.statusLabel) {
        this.statusLabel.string = '세계를 선택하십시오.';
      }
      return;
    }
    if (!this.logic.getSelectedWorld()) {
      if (this.statusLabel) {
        this.statusLabel.string = this.confirmNeedSelect;
      }
      return;
    }
    const world = this.logic.getSelectedWorld();
    if (!this.logic.confirmSelection()) {
      if (this.statusLabel) {
        this.statusLabel.string = this.confirmNeedSelect;
      }
      return;
    }
    if (this.statusLabel) {
      const label = world != null ? this.logic.getWorldLabel(world) : '';
      this.statusLabel.string = `${label} 새 게임 여는 중…`;
    }
    // Prevent double confirm while Map loads (unlocked on MapOpenFailed).
    this.lockInput(8000);
  }

  private onContinuePressed(): void {
    if (this.logic.getPhase() !== 'mode') {
      return;
    }
    if (!this.hasAutosave) {
      if (this.statusLabel) {
        this.statusLabel.string = this.continueMissing;
      }
      return;
    }
    if (this.statusLabel) {
      this.statusLabel.string = '저장 데이터 불러오는 중…';
    }
    this.lockInput(8000);
    EventBus.emit(GameEvents.ContinueAutosave);
  }

  getLogic(): WorldSelectLogic {
    return this.logic;
  }
}

/** Scene JSON may drop custom components on CLI build — attach at runtime. */
function attachWorldSelectIfNeeded(): void {
  void GameBootstrap.start();
  const scene = director.getScene();
  if (!scene || scene.name !== 'WorldSelect') {
    return;
  }
  GameBootstrap.resetOpenGuard();
  const canvas = scene.getChildByName('Canvas');
  if (canvas && !canvas.getComponent(WorldSelectScene)) {
    canvas.addComponent(WorldSelectScene);
  }
}

director.on(Director.EVENT_AFTER_SCENE_LAUNCH, attachWorldSelectIfNeeded);
attachWorldSelectIfNeeded();
