/**
 * WorldSelect intro click-through + phase tests (no Cocos runtime).
 *
 * Copy to the project as tests/run_worldselect_clickthrough_tests.ts
 * and add it to the npm "test" script:
 *   npx --yes tsx tests/run_worldselect_clickthrough_tests.ts
 *
 * From this docs folder (read-only source import):
 *   npx --yes tsx --tsconfig <project>/tests/tsconfig.json \
 *     tests/run_worldselect_clickthrough_tests.ts
 */
import { EventBus, GameEvents } from '../../../../sam2ex_1512/assets/scripts/core/EventBus';
import { WorldId } from '../../../../sam2ex_1512/assets/scripts/core/WorldId';
import {
  loadWorldCatalog,
  resetWorldCatalogCache,
} from '../../../../sam2ex_1512/assets/scripts/data/WorldCatalog';
import { WorldSelectLogic } from '../../../../sam2ex_1512/assets/scripts/ui/WorldSelectLogic';
import { installNodeJsonReader } from '../../../../sam2ex_1512/tests/nodeJsonReader';

let failed = 0;

function assert(condition: boolean, message: string): void {
  if (!condition) {
    failed += 1;
    console.error(`FAIL: ${message}`);
  } else {
    console.log(`PASS: ${message}`);
  }
}

const BTN_H = 48;
const BUTTON_ROOT_Y = 20;

/** Current 15:10 positions (local to ButtonRoot). */
const CURRENT = {
  history: 110,
  myth: 54,
  fantasy: -2,
  next: -90,
  confirm: 60,
  continue: 0,
  back: -60,
};

/** Recommended positions after the fix. */
const FIXED = {
  // World buttons in the upper band; mode buttons below, still inside the 480px panel.
  // 80px world pitch => 32px gap. Fantasy bottom vs Confirm top => 22px gap.
  history: 150,
  myth: 70,
  fantasy: -10,
  confirm: -80,
  continue: -160,
  back: -230,
};

function span(y: number): [number, number] {
  return [y - BTN_H / 2, y + BTN_H / 2];
}

function overlaps(a: [number, number], b: [number, number]): boolean {
  return a[0] < b[1] && b[0] < a[1];
}

function overlapPx(a: [number, number], b: [number, number]): number {
  const lo = Math.max(a[0], b[0]);
  const hi = Math.min(a[1], b[1]);
  return Math.max(0, hi - lo);
}

function testGeometryCurrent(): void {
  assert(overlapPx(span(CURRENT.history), span(CURRENT.myth)) === 0, 'current History/Myth do not overlap');
  const gapHM = span(CURRENT.history)[0] - span(CURRENT.myth)[1];
  assert(gapHM === 8, `current History/Myth gap is 8px (got ${gapHM})`);
  assert(
    overlapPx(span(CURRENT.myth), span(CURRENT.confirm)) === 42,
    'current Myth vs Confirm overlap is 42px (click-through zone)',
  );
  assert(
    overlapPx(span(CURRENT.next), span(CURRENT.back)) === 18,
    'current Next vs Back overlap is 18px',
  );
  assert(
    overlapPx(span(CURRENT.history), span(CURRENT.confirm)) === 0,
    'current History vs Confirm do not overlap (2px gap at canvas space after +20)',
  );
  // canvas-local (= ButtonRoot y + local y) History bottom 106, Confirm top 104
  const histCanvas = CURRENT.history + BUTTON_ROOT_Y;
  const confirmCanvas = CURRENT.confirm + BUTTON_ROOT_Y;
  const gapHC = span(histCanvas)[0] - span(confirmCanvas)[1];
  assert(gapHC === 2, `canvas-local History/Confirm gap is 2px (got ${gapHC})`);
}

function testGeometryFixed(): void {
  const world = [FIXED.history, FIXED.myth, FIXED.fantasy].map(span);
  const mode = [FIXED.confirm, FIXED.continue, FIXED.back].map(span);
  for (let i = 0; i < world.length; i++) {
    for (let j = i + 1; j < world.length; j++) {
      assert(!overlaps(world[i], world[j]), `fixed world buttons ${i}/${j} do not overlap`);
    }
  }
  for (let i = 0; i < mode.length; i++) {
    for (let j = i + 1; j < mode.length; j++) {
      assert(!overlaps(mode[i], mode[j]), `fixed mode buttons ${i}/${j} do not overlap`);
    }
  }
  for (let i = 0; i < world.length; i++) {
    for (let j = 0; j < mode.length; j++) {
      assert(
        !overlaps(world[i], mode[j]),
        `fixed world[${i}] vs mode[${j}] do not overlap (leftover-click safe)`,
      );
    }
  }
  const gapHM = span(FIXED.history)[0] - span(FIXED.myth)[1];
  assert(gapHM >= 22, `fixed History/Myth gap >= 22px (got ${gapHM})`);
}

type Phase = 'world' | 'mode';

interface SimPolicy {
  /** Rebuild buttons inside the click handler (the naive fix). */
  syncRebuild: boolean;
  /** Ignore input for this many ms after a phase change. */
  lockMs: number;
  /** pressedNode must match — leftover UP on a new button is ignored. */
  pressedNodeGuard: boolean;
}

interface SimResult {
  phase: Phase;
  selected: number | null;
  emitted: number | null;
  confirmClicks: number;
  events: string[];
}

/**
 * Faithful model of bindReliableClick + renderPhase during a desktop click.
 * Event order proven in Chromium/Cocos 3.8: touch-start, mouse-down, touch-end, mouse-up.
 * After a sync rebuild, leftover mouse-up retargets the new button at the same Y.
 */
function simulateClicks(
  policy: SimPolicy,
  clicks: Array<{ y: number; t: number; worldIfWorldBtn?: number }>,
  layout: { worldY: Record<number, number>; confirmY: number },
): SimResult {
  let phase: Phase = 'world';
  let selected: number | null = null;
  let emitted: number | null = null;
  let confirmClicks = 0;
  let lockUntil = 0;
  let pressed: 'world' | 'confirm' | null = null;
  const events: string[] = [];

  const hit = (y: number, atPhase: Phase): 'world' | 'confirm' | null => {
    if (atPhase === 'world') {
      for (const [id, by] of Object.entries(layout.worldY)) {
        const s = span(Number(by));
        if (y >= s[0] && y <= s[1]) {
          return 'world';
        }
      }
      return null;
    }
    const s = span(layout.confirmY);
    return y >= s[0] && y <= s[1] ? 'confirm' : null;
  };

  const worldAt = (y: number): number | null => {
    for (const [id, by] of Object.entries(layout.worldY)) {
      const s = span(Number(by));
      if (y >= s[0] && y <= s[1]) {
        return Number(id);
      }
    }
    return null;
  };

  const fireUp = (target: 'world' | 'confirm', y: number, t: number, ev: string): void => {
    events.push(`${ev}@${target}`);
    if (t < lockUntil) {
      events.push('swallowed-lock');
      return;
    }
    if (policy.pressedNodeGuard && pressed !== target) {
      events.push('swallowed-pressed');
      pressed = null;
      return;
    }
    pressed = null;
    if (target === 'world') {
      const w = worldAt(y);
      if (w == null) {
        return;
      }
      selected = w;
      phase = 'mode';
      if (policy.lockMs > 0) {
        lockUntil = t + policy.lockMs;
      }
      events.push(`select-goMode:${w}`);
    } else {
      confirmClicks += 1;
      emitted = selected;
      events.push(`confirm:${selected}`);
    }
  };

  for (const click of clicks) {
    const y = click.y;
    const t = click.t;
    // touch-start + mouse-down on whatever is under the cursor now
    const downTarget = hit(y, phase);
    if (downTarget) {
      if (t >= lockUntil) {
        pressed = downTarget;
      }
      events.push(`down@${downTarget}`);
    }
    // touch-end: handler runs here
    const upTarget = hit(y, phase);
    if (upTarget) {
      fireUp(upTarget, y, t, 'touch-end');
    }
    // leftover mouse-up: if syncRebuild already flipped to mode, retarget
    const afterPhase: Phase = policy.syncRebuild ? phase : 'world';
    // phase already updated inside fireUp when syncRebuild (immediate).
    const mouseTarget = hit(y, policy.syncRebuild ? phase : afterPhase);
    if (mouseTarget) {
      // leftover UP on a possibly NEW button (no new down if it is leftover of same click)
      // We model leftover as a second up without a matching down on the new node.
      fireUp(mouseTarget, y, t, 'mouse-up');
    }
  }

  return { phase, selected, emitted, confirmClicks, events };
}

function testClickThroughModel(): void {
  const currentLayout = {
    worldY: { 1: CURRENT.history, 2: CURRENT.myth, 3: CURRENT.fantasy },
    confirmY: CURRENT.confirm,
  };
  const fixedLayout = {
    worldY: { 1: FIXED.history, 2: FIXED.myth, 3: FIXED.fantasy },
    confirmY: FIXED.confirm,
  };

  // 1) Naive sync rebuild + NO pressedNode guard: leftover mouse-up on Myth starts campaign.
  const naiveNoGuard = simulateClicks(
    { syncRebuild: true, lockMs: 0, pressedNodeGuard: false },
    [{ y: CURRENT.myth, t: 0 }],
    currentLayout,
  );
  assert(naiveNoGuard.emitted === 2, 'naive+no-guard leftover UP on Myth emits WorldSelected(2)');
  assert(naiveNoGuard.confirmClicks === 1, 'naive+no-guard fires Confirm once');

  // 2) Naive sync rebuild + pressedNode guard: leftover UP is swallowed (matches 15:10 bindReliableClick).
  const naiveGuard = simulateClicks(
    { syncRebuild: true, lockMs: 0, pressedNodeGuard: true },
    [{ y: CURRENT.myth, t: 0 }],
    currentLayout,
  );
  assert(naiveGuard.emitted === null, 'naive+pressedNode leftover UP does not emit');
  assert(naiveGuard.phase === 'mode' && naiveGuard.selected === 2, 'naive+pressedNode still enters mode for Myth');

  // 3) Double-click / second click on Myth after sync rebuild starts Myth campaign.
  const naiveDbl = simulateClicks(
    { syncRebuild: true, lockMs: 0, pressedNodeGuard: true },
    [
      { y: CURRENT.myth, t: 0 },
      { y: CURRENT.myth, t: 80 },
    ],
    currentLayout,
  );
  assert(naiveDbl.emitted === 2, 'naive+pressedNode + 2nd click on Myth emits 2 (proven in browser)');

  // 4) Slightly-low History click (y=95 canvas-local → use local 75 = 95-20) hits Myth (top 78).
  // Use ButtonRoot-local 75, which is inside Myth [30,78] and outside History [86,134].
  const miss = simulateClicks(
    { syncRebuild: true, lockMs: 0, pressedNodeGuard: true },
    [
      { y: 75, t: 0 },
      { y: 75, t: 80 },
    ],
    currentLayout,
  );
  assert(miss.selected === 2 && miss.emitted === 2, 'click at History-bottom/Myth-top (local 75) starts Myth');

  // 5) Fixed policy: defer (modelled as syncRebuild false for leftover UP) + 250ms lock + new layout.
  // Two clicks 80ms apart must not confirm. A later click after lock may confirm only if it hits Confirm.
  const fixedFast = simulateClicks(
    { syncRebuild: false, lockMs: 250, pressedNodeGuard: true },
    [
      { y: FIXED.myth, t: 0 },
      { y: FIXED.myth, t: 80 },
    ],
    fixedLayout,
  );
  assert(fixedFast.emitted === null, 'fixed policy + 80ms second click does not emit');
  assert(fixedFast.phase === 'mode' && fixedFast.selected === 2, 'fixed policy still opens Myth mode screen');

  const fixedHistory = simulateClicks(
    { syncRebuild: false, lockMs: 250, pressedNodeGuard: true },
    [{ y: FIXED.history, t: 0 }],
    fixedLayout,
  );
  assert(fixedHistory.selected === 1 && fixedHistory.emitted === null, 'History click opens History mode, no emit');
}

async function testLogic(): Promise<void> {
  installNodeJsonReader();
  resetWorldCatalogCache();
  EventBus.clear();
  const worlds = await loadWorldCatalog();
  const logic = new WorldSelectLogic();
  logic.setWorldDefs(worlds);

  let emitted: WorldId | null = null;
  EventBus.on(GameEvents.WorldSelected, (payload) => {
    emitted = payload as WorldId;
  });

  assert(logic.getPhase() === 'world', 'starts in world phase');
  logic.selectWorld(WorldId.History);
  assert(emitted === null, 'selectWorld does not emit');
  assert(logic.confirmSelection() === false, 'confirm blocked in world phase');
  assert(emitted === null, 'no emit before goModePhase');

  assert(logic.goModePhase() === true, 'goModePhase after History');
  assert(logic.getPhase() === 'mode', 'phase is mode');
  assert(logic.getSelectedWorld() === WorldId.History, 'selection stays History');
  assert(logic.confirmSelection() === true, 'confirm in mode emits');
  assert(emitted === WorldId.History, 'emitted world is History (1), not Myth (2)');

  emitted = null;
  logic.backToWorldPhase();
  logic.selectWorld(WorldId.Myth);
  assert(logic.goModePhase() === true, 'mode for Myth');
  assert(logic.confirmSelection() === true, 'confirm Myth');
  assert(emitted === WorldId.Myth, 'emitted world is Myth only when Myth was selected');
}

async function main(): Promise<void> {
  testGeometryCurrent();
  testGeometryFixed();
  testClickThroughModel();
  await testLogic();
  if (failed > 0) {
    console.error(`\n${failed} FAILED`);
    process.exit(1);
  }
  console.log('\nAll world-select click-through tests passed.');
}

void main();
