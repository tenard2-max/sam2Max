import {
  Mask,
  Node,
  ScrollView,
  UITransform,
  Vec2,
  Layers,
} from 'cc';

export interface DomesticScrollView {
  root: Node;
  content: Node;
  scroll: ScrollView;
  viewHeight: number;
  viewWidth: number;
}

/**
 * Cocos 3.8 ScrollView + Mask helper for domestic left rail / officer lists.
 * Content grows downward (negative Y); ScrollView vertical.
 */
export function createDomesticScroll(
  parent: Node,
  name: string,
  viewWidth: number,
  viewHeight: number,
): DomesticScrollView {
  let root = parent.getChildByName(name);
  if (root) {
    root.destroy();
  }
  root = new Node(name);
  root.layer = Layers.Enum.UI_2D;
  parent.addChild(root);
  const rootUt = root.addComponent(UITransform);
  rootUt.setContentSize(viewWidth, viewHeight);
  rootUt.setAnchorPoint(0.5, 0.5);

  const view = new Node('view');
  view.layer = Layers.Enum.UI_2D;
  root.addChild(view);
  const viewUt = view.addComponent(UITransform);
  viewUt.setContentSize(viewWidth, viewHeight);
  viewUt.setAnchorPoint(0.5, 0.5);
  view.addComponent(Mask);

  const content = new Node('content');
  content.layer = Layers.Enum.UI_2D;
  view.addChild(content);
  const contentUt = content.addComponent(UITransform);
  contentUt.setContentSize(viewWidth, viewHeight);
  contentUt.setAnchorPoint(0.5, 1);

  const scroll = root.addComponent(ScrollView);
  scroll.vertical = true;
  scroll.horizontal = false;
  scroll.inertia = true;
  scroll.brake = 0.75;
  scroll.elastic = true;
  scroll.content = content;
  scroll.view = viewUt;
  scroll.scrollToOffset(new Vec2(0, 0), 0);

  return { root, content, scroll, viewHeight, viewWidth };
}

/** Layout children top→bottom inside scroll content; returns total content height. */
export function layoutScrollColumn(
  content: Node,
  viewWidth: number,
  itemGap: number,
  topPad = 4,
  bottomPad = 8,
): number {
  const children = content.children.slice();
  let y = -topPad;
  for (const child of children) {
    const ut = child.getComponent(UITransform);
    const h = ut?.contentSize.height ?? 28;
    child.setPosition(0, y - h / 2, 0);
    y -= h + itemGap;
  }
  const total = Math.max(1, -y + bottomPad);
  const cut = content.getComponent(UITransform);
  if (cut) {
    cut.setContentSize(viewWidth, total);
    cut.setAnchorPoint(0.5, 1);
  }
  content.setPosition(0, total / 2 > 0 ? 0 : 0, 0);
  // Pin content top to view top
  content.setPosition(0, 0, 0);
  return total;
}

export function clearScrollContent(content: Node): void {
  content.removeAllChildren();
}
