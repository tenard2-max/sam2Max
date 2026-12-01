import { Label, Node, UITransform } from 'cc';
import { ensureLabel, ensurePanelButton } from '../SceneUiUtil';
import { paintDomesticChrome, styleMenuSlatButton } from '../style/Rtk14HudBuilder';
import { RTK14, rtkColor, ensureWatermarkTitle } from '../style/Rtk14UiTheme';

export interface DomesticConfirmPanel {
  root: Node;
  titleLabel: Label;
  bodyLabel: Label;
  proceedButton: Node;
  cancelButton: Node;
  setContent: (title: string, body: string) => void;
  show: () => void;
  hide: () => void;
}

const W = 420;
const H = 280;

/** Proceed / Cancel confirm dialog for domestic commands (모사 성공률 포함). */
export function buildDomesticConfirmPanel(
  parent: Node,
  nodeName = 'DomesticConfirm',
): DomesticConfirmPanel {
  let root = parent.getChildByName(nodeName);
  if (root) {
    root.destroy();
  }
  root = new Node(nodeName);
  parent.addChild(root);
  paintDomesticChrome(root, W, H);
  ensureWatermarkTitle(root, 'ConfirmWm', '확인', 72);
  root.setPosition(0, 40, 0);
  root.active = false;

  const titleLabel = ensureLabel(root, 'ConfirmTitle', '내정 확인', 0, 18);
  titleLabel.node.setPosition(0, H / 2 - 36, 0);
  titleLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
  titleLabel.color = rtkColor(RTK14.goldLight, 255);
  const titleUt = titleLabel.node.getComponent(UITransform);
  if (titleUt) {
    titleUt.setContentSize(W - 40, 28);
  }

  const bodyLabel = ensureLabel(root, 'ConfirmBody', '', 0, 14);
  bodyLabel.node.setPosition(0, 20, 0);
  bodyLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
  bodyLabel.verticalAlign = Label.VerticalAlign.CENTER;
  bodyLabel.overflow = Label.Overflow.CLAMP;
  bodyLabel.color = rtkColor(RTK14.ink, 255);
  const bodyUt = bodyLabel.node.getComponent(UITransform);
  if (bodyUt) {
    bodyUt.setContentSize(W - 48, 140);
    bodyUt.setAnchorPoint(0.5, 0.5);
  }

  const proceedButton = ensurePanelButton(
    root,
    'ProceedBtn',
    '진행',
    0,
    140,
    36,
    rtkColor(RTK14.boxFillDark, 240),
  );
  styleMenuSlatButton(proceedButton, '진행', 140, 36, true);
  proceedButton.setPosition(-80, -H / 2 + 48, 0);

  const cancelButton = ensurePanelButton(
    root,
    'CancelBtn',
    '취소',
    0,
    140,
    36,
    rtkColor(RTK14.boxFillDark, 220),
  );
  styleMenuSlatButton(cancelButton, '취소', 140, 36, false);
  cancelButton.setPosition(80, -H / 2 + 48, 0);

  return {
    root,
    titleLabel,
    bodyLabel,
    proceedButton,
    cancelButton,
    setContent(title: string, body: string) {
      titleLabel.string = title;
      bodyLabel.string = body;
    },
    show() {
      root!.active = true;
    },
    hide() {
      root!.active = false;
    },
  };
}
