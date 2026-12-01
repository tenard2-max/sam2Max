import { Label, Node, UITransform } from 'cc';
import { General } from '../../data/types';
import { OfficerPick, OfficerSortKey } from '../../engine/OfficerPick';
import { ensureLabel, ensurePanelButton } from '../SceneUiUtil';
import { paintDomesticChrome, styleMenuSlatButton } from '../style/Rtk14HudBuilder';
import { RTK14, ensureWatermarkTitle, rtkColor } from '../style/Rtk14UiTheme';
import {
  clearScrollContent,
  createDomesticScroll,
  layoutScrollColumn,
} from './DomesticScroll';

export interface OfficerPickOverlay {
  root: Node;
  refresh: (opts: {
    candidates: General[];
    selected: Set<number>;
    lockedLord: number | null;
    maxSelect: number;
    sortKey: OfficerSortKey;
    ascending: boolean;
  }) => void;
  show: () => void;
  hide: () => void;
  getSelected: () => number[];
}

const W = 720;
const H = 520;

/**
 * Fullscreen-ish pick UI: sort by stat, toggle up to maxSelect, confirm.
 * Caller wires confirm/cancel/sort buttons via returned node names.
 */
export function buildOfficerPickOverlay(
  parent: Node,
  nodeName = 'OfficerPickOverlay',
): OfficerPickOverlay {
  let root = parent.getChildByName(nodeName);
  if (root) {
    root.destroy();
  }
  root = new Node(nodeName);
  parent.addChild(root);
  paintDomesticChrome(root, W, H);
  ensureWatermarkTitle(root, 'PickWm', '인재', 100);
  root.setPosition(0, 0, 0);
  root.active = false;

  const title = ensureLabel(root, 'PickTitle', '초기 인재 선택', 0, 20);
  title.node.setPosition(0, H / 2 - 36, 0);
  title.horizontalAlign = Label.HorizontalAlign.CENTER;
  title.color = rtkColor(RTK14.goldLight, 255);

  const countLabel = ensureLabel(root, 'PickCount', '0 / 20', 0, 14);
  countLabel.node.setPosition(0, H / 2 - 64, 0);
  countLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
  countLabel.color = rtkColor(RTK14.ink, 255);

  const hint = ensureLabel(
    root,
    'PickHint',
    '능력치 정렬 후 최대 인원을 고르고 확정하십시오. 군주는 고정됩니다.',
    0,
    12,
  );
  hint.node.setPosition(0, H / 2 - 88, 0);
  hint.horizontalAlign = Label.HorizontalAlign.CENTER;
  hint.color = rtkColor(RTK14.ink, 220);
  const hintUt = hint.node.getComponent(UITransform);
  if (hintUt) {
    hintUt.setContentSize(W - 40, 24);
  }

  // Sort buttons row
  const sortKeys: Array<{ key: OfficerSortKey; label: string }> = [
    { key: 'force', label: '무력' },
    { key: 'intel', label: '지력' },
    { key: 'politics', label: '정치' },
    { key: 'charm', label: '매력' },
    { key: 'name', label: '이름' },
  ];
  sortKeys.forEach((s, i) => {
    const btn = ensurePanelButton(root, `Sort_${s.key}`, s.label, 0, 72, 26);
    styleMenuSlatButton(btn, s.label, 72, 26, false);
    btn.setPosition(-240 + i * 80, H / 2 - 120, 0);
  });

  const scroll = createDomesticScroll(root, 'PickScroll', W - 80, H - 220);
  scroll.root.setPosition(0, -20, 0);

  const confirmBtn = ensurePanelButton(root, 'PickConfirm', '확정', 0, 160, 36);
  styleMenuSlatButton(confirmBtn, '확정', 160, 36, true);
  confirmBtn.setPosition(-100, -H / 2 + 40, 0);

  const skipBtn = ensurePanelButton(root, 'PickSkip', '기본만', 0, 160, 36);
  styleMenuSlatButton(skipBtn, '기본만', 160, 36, false);
  skipBtn.setPosition(100, -H / 2 + 40, 0);

  let selected = new Set<number>();
  let lockedLord: number | null = null;
  let maxSelect = 20;
  let onToggle: ((code: number) => void) | null = null;

  const api: OfficerPickOverlay = {
    root,
    getSelected: () => [...selected],
    show: () => {
      root!.active = true;
    },
    hide: () => {
      root!.active = false;
    },
    refresh(opts) {
      selected = new Set(opts.selected);
      lockedLord = opts.lockedLord;
      maxSelect = opts.maxSelect;
      countLabel.string = `${selected.size} / ${maxSelect}`;

      clearScrollContent(scroll.content);
      const sorted = OfficerPick.sort(opts.candidates, opts.sortKey, opts.ascending);
      for (const g of sorted) {
        const locked = lockedLord === g.code;
        const on = selected.has(g.code);
        const label = `${on || locked ? '●' : '○'} ${g.name}  무${g.stats.force} 지${g.stats.intel} 정${g.stats.politics} 매${g.stats.charm}`;
        const btn = ensurePanelButton(
          scroll.content,
          `Pick_${g.code}`,
          label,
          0,
          scroll.viewWidth - 8,
          28,
          rtkColor(RTK14.boxFillDark, locked || on ? 245 : 200),
        );
        styleMenuSlatButton(btn, label, scroll.viewWidth - 8, 28, on || locked);
        if (!locked) {
          const code = g.code;
          // Binding left to MapScene via name lookup; store handler
          btn.name = `Pick_${code}`;
          (btn as Node & { __pickCode?: number }).__pickCode = code;
        }
      }
      layoutScrollColumn(scroll.content, scroll.viewWidth, 4);
      onToggle = (code: number) => {
        if (lockedLord === code) {
          return;
        }
        if (selected.has(code)) {
          selected.delete(code);
        } else if (selected.size < maxSelect) {
          selected.add(code);
        }
        countLabel.string = `${selected.size} / ${maxSelect}`;
      };
      void onToggle;
    },
  };

  return api;
}

export function bindOfficerPickRowClicks(
  overlay: OfficerPickOverlay,
  bind: (node: Node, handler: () => void) => void,
  onToggle: (code: number) => void,
): void {
  const content = overlay.root.getChildByName('PickScroll')?.getChildByName('view')
    ?.getChildByName('content');
  if (!content) {
    // DomesticScroll structure: PickScroll/view/content
    const scrollRoot = overlay.root.getChildByName('PickScroll');
    const view = scrollRoot?.children.find((c: Node) => c.name === 'view')
      ?? scrollRoot?.children[0];
    const cont = view?.getChildByName('content') ?? view?.children[0];
    if (!cont) {
      return;
    }
    for (const child of cont.children) {
      const code = Number(child.name.replace('Pick_', ''));
      if (!Number.isFinite(code)) {
        continue;
      }
      bind(child, () => onToggle(code));
    }
    return;
  }
  for (const child of content.children) {
    const code = Number(child.name.replace('Pick_', ''));
    if (!Number.isFinite(code)) {
      continue;
    }
    bind(child, () => onToggle(code));
  }
}
