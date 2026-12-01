import {
  Camera,
  Canvas,
  Color,
  Graphics,
  Label,
  Layers,
  Node,
  UITransform,
} from 'cc';

/** Ensure Canvas has an ortho Camera so UI is not a black empty screen. */
export function ensureCanvasCamera(canvasNode: Node, clearColor: Color): Camera {
  let camNode = canvasNode.getChildByName('UICamera');
  if (!camNode) {
    camNode = new Node('UICamera');
    canvasNode.insertChild(camNode, 0);
  }
  camNode.layer = Layers.Enum.UI_2D;
  let camera = camNode.getComponent(Camera);
  if (!camera) {
    camera = camNode.addComponent(Camera);
  }
  camera.projection = Camera.ProjectionType.ORTHO;
  camera.orthoHeight = 360;
  camera.near = 0;
  camera.far = 2000;
  camera.clearFlags = Camera.ClearFlag.SOLID_COLOR;
  camera.clearColor = clearColor;
  camera.visibility = Layers.Enum.UI_2D;
  camera.priority = 0;

  let canvas = canvasNode.getComponent(Canvas);
  if (!canvas) {
    canvas = canvasNode.addComponent(Canvas);
  }
  canvas.cameraComponent = camera;
  canvas.alignCanvasWithScreen = true;

  let ut = canvasNode.getComponent(UITransform);
  if (!ut) {
    ut = canvasNode.addComponent(UITransform);
  }
  ut.setContentSize(1280, 720);

  // Widget is optional — some web-desktop engine cuts omit the ui Widget class.
  tryAttachWidget(canvasNode);

  canvasNode.layer = Layers.Enum.UI_2D;
  return camera;
}

function tryAttachWidget(canvasNode: Node): void {
  const g = (globalThis as { cc?: { js?: { getClassByName?: (n: string) => unknown } } }).cc;
  const WidgetCtor = g?.js?.getClassByName?.('cc.Widget') as (new () => ComponentLike) | null;
  if (!WidgetCtor) {
    return;
  }
  let widget = canvasNode.getComponent(WidgetCtor as never);
  if (!widget) {
    widget = canvasNode.addComponent(WidgetCtor as never);
  }
  const w = widget as {
    isAlignTop: boolean;
    isAlignBottom: boolean;
    isAlignLeft: boolean;
    isAlignRight: boolean;
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  w.isAlignTop = w.isAlignBottom = w.isAlignLeft = w.isAlignRight = true;
  w.top = w.bottom = w.left = w.right = 0;
}

interface ComponentLike {
  // marker for optional engine component
}

export function ensureLabel(
  parent: Node,
  name: string,
  text: string,
  y: number,
  fontSize: number,
): Label {
  let node = parent.getChildByName(name);
  if (!node) {
    node = new Node(name);
    parent.addChild(node);
  }
  node.layer = Layers.Enum.UI_2D;
  node.setPosition(0, y, 0);
  let ut = node.getComponent(UITransform);
  if (!ut) {
    ut = node.addComponent(UITransform);
  }
  ut.setContentSize(1000, fontSize + 20);
  let label = node.getComponent(Label);
  if (!label) {
    label = node.addComponent(Label);
  }
  label.string = text;
  label.fontSize = fontSize;
  label.color = new Color(235, 225, 200, 255);
  label.horizontalAlign = Label.HorizontalAlign.CENTER;
  label.verticalAlign = Label.VerticalAlign.CENTER;
  return label;
}

/** B3 Fantasy defaults — dark red fill + silver stroke (no cream flat). */
const DEFAULT_BTN_FILL = new Color(90, 40, 24, 255);
const DEFAULT_BTN_STROKE = new Color(200, 200, 200, 255);
const DEFAULT_BTN_LABEL = new Color(242, 230, 212, 255);

/** Paint / recolor an existing panel button face (no cc.Button required). */
export function paintPanelButton(
  node: Node,
  width: number,
  height: number,
  fill: Color = DEFAULT_BTN_FILL,
  stroke: Color = DEFAULT_BTN_STROKE,
  labelColor: Color = DEFAULT_BTN_LABEL,
): void {
  let ut = node.getComponent(UITransform);
  if (!ut) {
    ut = node.addComponent(UITransform);
  }
  ut.setContentSize(width, height);
  let g = node.getComponent(Graphics);
  if (!g) {
    g = node.addComponent(Graphics);
  }
  g.clear();
  g.fillColor = fill;
  g.roundRect(-width / 2, -height / 2, width, height, 6);
  g.fill();
  g.strokeColor = stroke;
  g.lineWidth = 2;
  g.roundRect(-width / 2, -height / 2, width, height, 6);
  g.stroke();
  const labelNode = node.getChildByName('Label');
  const label = labelNode?.getComponent(Label);
  if (label) {
    label.color = labelColor;
  }
}

export function ensurePanelButton(
  parent: Node,
  name: string,
  labelText: string,
  y: number,
  width = 320,
  height = 56,
  fill: Color = DEFAULT_BTN_FILL,
): Node {
  let node = parent.getChildByName(name);
  if (!node) {
    node = new Node(name);
    parent.addChild(node);
  }
  node.layer = Layers.Enum.UI_2D;
  node.setPosition(0, y, 0);
  let ut = node.getComponent(UITransform);
  if (!ut) {
    ut = node.addComponent(UITransform);
  }
  ut.setContentSize(width, height);

  let labelNode = node.getChildByName('Label');
  if (!labelNode) {
    labelNode = new Node('Label');
    node.addChild(labelNode);
  }
  labelNode.layer = Layers.Enum.UI_2D;
  let lut = labelNode.getComponent(UITransform);
  if (!lut) {
    lut = labelNode.addComponent(UITransform);
  }
  // Readable label box; forward touches so parent still receives TOUCH_END.
  // Fixed ≥ UI_FONT_MIN (15) — never height-based shrink.
  const fontSize = 16;
  const pad = Math.max(4, Math.floor(Math.min(width, height) * 0.12));
  lut.setContentSize(Math.max(8, width - pad * 2), Math.max(8, height - pad * 2));
  lut.setAnchorPoint(0.5, 0.5);
  let label = labelNode.getComponent(Label);
  if (!label) {
    label = labelNode.addComponent(Label);
  }
  label.string = labelText;
  label.fontSize = fontSize;
  label.horizontalAlign = Label.HorizontalAlign.CENTER;
  label.verticalAlign = Label.VerticalAlign.CENTER;
  label.overflow = Label.Overflow.NONE;
  forwardButtonLabelHits(labelNode);
  paintPanelButton(node, width, height, fill);
  labelNode.setSiblingIndex(node.children.length - 1);
  return node;
}

/**
 * Label sits above TexBg for visibility, but must not swallow button clicks.
 * Forward pointer events to the parent button once, then stop bubbling.
 */
export function forwardButtonLabelHits(labelNode: Node): void {
  const mouseUp = (Node.EventType as { MOUSE_UP?: string }).MOUSE_UP ?? 'mouse-up';
  const mouseDown = (Node.EventType as { MOUSE_DOWN?: string }).MOUSE_DOWN ?? 'mouse-down';
  const types = [
    Node.EventType.TOUCH_START,
    Node.EventType.TOUCH_END,
    Node.EventType.TOUCH_CANCEL,
    mouseDown,
    mouseUp,
  ];
  for (const type of types) {
    labelNode.off(type);
    labelNode.on(type, (e: { propagationStopped?: boolean }) => {
      const parent = labelNode.parent;
      if (parent) {
        parent.emit(type, e);
      }
      if (e) {
        e.propagationStopped = true;
      }
    });
  }
}

/** Parse #RRGGBB or #RGB into Cocos Color (alpha optional 0–255). */
export function colorFromHex(hex: string, alpha = 255): Color {
  const raw = hex.replace('#', '').trim();
  let r = 0;
  let g = 0;
  let b = 0;
  if (raw.length === 3) {
    r = parseInt(raw[0] + raw[0], 16);
    g = parseInt(raw[1] + raw[1], 16);
    b = parseInt(raw[2] + raw[2], 16);
  } else if (raw.length >= 6) {
    r = parseInt(raw.slice(0, 2), 16);
    g = parseInt(raw.slice(2, 4), 16);
    b = parseInt(raw.slice(4, 6), 16);
  }
  return new Color(r || 0, g || 0, b || 0, alpha);
}
