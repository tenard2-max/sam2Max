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

export type SetupUiPhase = 'city' | 'officers';

export interface CityCandidateRow {
  code: string;
  name: string;
  population: number;
  garrisonCount: number;
}

export interface StartSetupOverlay {
  root: Node;
  show: () => void;
  hide: () => void;
  setPhase: (phase: SetupUiPhase) => void;
  refreshCities: (opts: {
    candidates: CityCandidateRow[];
    selected: string | null;
  }) => void;
  refreshOfficers: (opts: {
    candidates: General[];
    selected: Set<number>;
    lockedLord: number | null;
    maxSelect: number;
    sortKey: OfficerSortKey;
    ascending: boolean;
  }) => void;
}

const W = 720;
const H = 520;

/**
 * New-game setup: (1) home city pick (2) officer pick ≤20.
 */
export function buildStartSetupOverlay(
  parent: Node,
  nodeName = 'StartSetupOverlay',
): StartSetupOverlay {
  let root = parent.getChildByName(nodeName);
  if (root) {
    root.destroy();
  }
  root = new Node(nodeName);
  parent.addChild(root);
  paintDomesticChrome(root, W, H);
  ensureWatermarkTitle(root, 'SetupWm', '시작', 100);
  root.setPosition(0, 0, 0);
  root.active = false;

  const title = ensureLabel(root, 'SetupTitle', '본거지 선택', 0, 20);
  title.node.setPosition(0, H / 2 - 36, 0);
  title.horizontalAlign = Label.HorizontalAlign.CENTER;
  title.color = rtkColor(RTK14.goldLight, 255);

  const countLabel = ensureLabel(root, 'SetupCount', '', 0, 14);
  countLabel.node.setPosition(0, H / 2 - 64, 0);
  countLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
  countLabel.color = rtkColor(RTK14.ink, 255);

  const hint = ensureLabel(root, 'SetupHint', '', 0, 12);
  hint.node.setPosition(0, H / 2 - 88, 0);
  hint.horizontalAlign = Label.HorizontalAlign.CENTER;
  hint.color = rtkColor(RTK14.ink, 220);
  const hintUt = hint.node.getComponent(UITransform);
  if (hintUt) {
    hintUt.setContentSize(W - 40, 24);
  }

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

  const scroll = createDomesticScroll(root, 'SetupScroll', W - 80, H - 220);
  scroll.root.setPosition(0, -20, 0);

  const nextBtn = ensurePanelButton(root, 'SetupNext', '다음', 0, 160, 36);
  styleMenuSlatButton(nextBtn, '다음', 160, 36, true);
  nextBtn.setPosition(-100, -H / 2 + 40, 0);

  const skipBtn = ensurePanelButton(root, 'SetupSkip', '기본만', 0, 160, 36);
  styleMenuSlatButton(skipBtn, '기본만', 160, 36, false);
  skipBtn.setPosition(100, -H / 2 + 40, 0);

  let phase: SetupUiPhase = 'city';

  const setSortVisible = (visible: boolean): void => {
    for (const s of sortKeys) {
      const btn = root!.getChildByName(`Sort_${s.key}`);
      if (btn) {
        btn.active = visible;
      }
    }
  };

  return {
    root,
    show: () => {
      root!.active = true;
    },
    hide: () => {
      root!.active = false;
    },
    setPhase(p: SetupUiPhase) {
      phase = p;
      if (p === 'city') {
        title.string = '본거지 도시 선택';
        hint.string = '시나리오 아군 도시 중 하나를 본거지로 고르고 [다음]을 누르십시오.';
        countLabel.string = '1 / 1 도시';
        nextBtn.getComponentInChildren?.(Label);
        styleMenuSlatButton(nextBtn, '다음 (무장 선택)', 160, 36, true);
        const nl = nextBtn.getChildByName('Label')?.getComponent(Label)
          ?? nextBtn.getComponentInChildren(Label);
        if (nl) {
          nl.string = '다음';
        }
        setSortVisible(false);
      } else {
        title.string = '초기 인재 선택';
        hint.string = '능력치 정렬 후 최대 20명(군주 포함). 12명까지 본거지, 나머지는 예비.';
        styleMenuSlatButton(nextBtn, '확정', 160, 36, true);
        const nl = nextBtn.getChildByName('Label')?.getComponent(Label)
          ?? nextBtn.getComponentInChildren(Label);
        if (nl) {
          nl.string = '확정';
        }
        setSortVisible(true);
      }
      void phase;
    },
    refreshCities(opts) {
      clearScrollContent(scroll.content);
      countLabel.string = opts.selected
        ? `선택: ${opts.candidates.find((c) => c.code === opts.selected)?.name ?? opts.selected}`
        : `후보 ${opts.candidates.length}성 — 하나를 고르십시오`;
      for (const c of opts.candidates) {
        const on = opts.selected === c.code;
        const label = `${on ? '●' : '○'} ${c.name} (${c.code})  인구${c.population}  주둔${c.garrisonCount}`;
        const btn = ensurePanelButton(
          scroll.content,
          `City_${c.code}`,
          label,
          0,
          scroll.viewWidth - 8,
          30,
          rtkColor(RTK14.boxFillDark, on ? 245 : 200),
        );
        styleMenuSlatButton(btn, label, scroll.viewWidth - 8, 30, on);
        btn.name = `City_${c.code}`;
      }
      layoutScrollColumn(scroll.content, scroll.viewWidth, 4);
    },
    refreshOfficers(opts) {
      clearScrollContent(scroll.content);
      const reserve = Math.max(0, opts.selected.size - 12);
      countLabel.string = reserve > 0
        ? `${opts.selected.size} / ${opts.maxSelect} (예비 ${reserve})`
        : `${opts.selected.size} / ${opts.maxSelect}`;
      const sorted = OfficerPick.sort(opts.candidates, opts.sortKey, opts.ascending);
      for (const g of sorted) {
        const locked = opts.lockedLord === g.code;
        const on = opts.selected.has(g.code);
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
        btn.name = `Pick_${g.code}`;
      }
      layoutScrollColumn(scroll.content, scroll.viewWidth, 4);
    },
  };
}

export function bindSetupScrollClicks(
  overlay: StartSetupOverlay,
  bind: (node: Node, handler: () => void) => void,
  onCity: (code: string) => void,
  onOfficer: (code: number) => void,
): void {
  const scrollRoot = overlay.root.getChildByName('SetupScroll');
  const view = scrollRoot?.children.find((c: Node) => c.name === 'view')
    ?? scrollRoot?.children[0];
  const content = view?.getChildByName('content') ?? view?.children[0];
  if (!content) {
    return;
  }
  for (const child of content.children) {
    if (child.name.startsWith('City_')) {
      const code = child.name.slice('City_'.length);
      bind(child, () => onCity(code));
    } else if (child.name.startsWith('Pick_')) {
      const code = Number(child.name.slice('Pick_'.length));
      if (Number.isFinite(code)) {
        bind(child, () => onOfficer(code));
      }
    }
  }
}
