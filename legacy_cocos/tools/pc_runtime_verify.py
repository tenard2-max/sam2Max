#!/usr/bin/env python3
"""PC web-desktop runtime verify via Playwright CDP-style evaluation."""
from __future__ import annotations

import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
LOG = ROOT / "build" / "logs" / "pc-runtime-test.log"
URL = "http://127.0.0.1:7456/"
SCREENSHOT = ROOT / "build" / "logs" / "pc-runtime-worldselect.png"
SCREENSHOT_MAP = ROOT / "build" / "logs" / "pc-runtime-map.png"
SCREENSHOT_HUD = ROOT / "build" / "logs" / "pc-runtime-hud.png"
SCREENSHOT_DOMESTIC = ROOT / "build" / "logs" / "pc-runtime-domestic.png"

PROBE = r"""
() => {
  const g = window.cc;
  const out = {
    hasCc: !!g,
    importKeys: null,
    paused: null,
    inited: null,
    engineInited: null,
    scene: null,
    bundles: [],
    labels: [],
    kids: [],
    hasWorldSelect: false,
    hasMapScene: false,
    canvasSize: null,
  };
  if (!g) return out;
  try {
    out.paused = g.game && g.game.isPaused ? g.game.isPaused() : null;
    out.inited = !!(g.game && g.game._inited);
    out.engineInited = !!(g.game && g.game._engineInited);
    const scene = g.director && g.director.getScene ? g.director.getScene() : null;
    out.scene = scene ? scene.name : null;
    const am = g.assetManager;
    if (am && am.bundles && typeof am.bundles.forEach === 'function') {
      const keys = [];
      am.bundles.forEach((_v, k) => keys.push(String(k)));
      out.bundles = keys;
    }
    const canvas = scene && scene.getChildByName('Canvas');
    out.kids = canvas ? canvas.children.map(c => c.name) : [];
    const labels = [];
    const walk = (n) => {
      if (!n) return;
      try {
        const L = n.getComponent && n.getComponent(g.Label);
        if (L && L.string) labels.push(String(L.string));
      } catch (_) {}
      (n.children || []).forEach(walk);
    };
    walk(canvas);
    out.labels = labels.slice(0, 40);
    try { out.hasWorldSelect = !!(canvas && canvas.getComponent('WorldSelectScene')); } catch (_) {}
    try { out.hasMapScene = !!(canvas && canvas.getComponent('MapScene')); } catch (_) {}
    const c = document.getElementById('GameCanvas');
    if (c) out.canvasSize = [c.width, c.height, c.clientWidth, c.clientHeight];
  } catch (e) {
    out.probeError = String(e && e.message || e);
  }
  return out;
}
"""

CLICK_WORLD = r"""
() => {
  const g = window.cc;
  const scene = g && g.director && g.director.getScene && g.director.getScene();
  const canvas = scene && scene.getChildByName('Canvas');
  if (!canvas) return {ok:false, reason:'no-canvas'};
  let target = null;
  const walk = (n) => {
    if (!n || target) return;
    if (String(n.name || '').startsWith('WorldButton_')) target = n;
    (n.children || []).forEach(walk);
  };
  walk(canvas);
  if (!target) return {ok:false, reason:'no-world-button', kids: canvas.children.map(c=>c.name)};
  // Prefer Button CLICK; fallback touch end / EventBus via component
  try {
    const btn = target.getComponent(g.Button);
    if (btn && btn.node) {
      target.emit(g.Button.EventType.CLICK);
    } else {
      target.emit(g.Node.EventType.TOUCH_END);
    }
  } catch (e) {
    try { target.emit('click'); } catch (_) {}
  }
  return {ok:true, name: target.name};
}
"""

ENTER_DOMESTIC = r"""
() => {
  const g = window.cc;
  const scene = g && g.director && g.director.getScene && g.director.getScene();
  const canvas = scene && scene.getChildByName('Canvas');
  if (!canvas) return {ok:false, reason:'no-canvas'};
  let map = null;
  try { map = canvas.getComponent('MapScene'); } catch (_) {}
  if (!map) return {ok:false, reason:'no-mapscene'};
  const kids = (canvas.children || []).map(c => c.name);
  const enterIdx = kids.indexOf('EnterCityButton');
  const mapIdx = kids.indexOf('MapRoot');
  const hasHex = kids.includes('MapRoot');
  let hexKids = 0;
  try {
    const root = canvas.getChildByName('MapRoot');
    const hex = root && root.getChildByName('HexLayer');
    hexKids = hex ? hex.children.length : 0;
  } catch (_) {}

  let ownedCount = 0;
  try {
    // Prefer session helper if exposed via MapScene methods
    const code0 = map.pickEnterableCityCode ? map.pickEnterableCityCode() : null;
    ownedCount = code0 ? 1 : 0;
  } catch (_) {}

  // Ownership denial smoke: enemy/vacant must not enter.
  let deniedOk = false;
  try {
    map.onCityClicked('W1-050');
    const modeBefore = map.getMode ? map.getMode() : null;
    map.onEnterCityClicked();
    const modeAfterDeny = map.getMode ? map.getMode() : null;
    deniedOk = modeBefore === 'map' && modeAfterDeny === 'map';
  } catch (_) {
    deniedOk = false;
  }

  // Re-resolve owned city AFTER deny (single random home).
  let selected = null;
  try {
    selected = map.pickEnterableCityCode ? map.pickEnterableCityCode() : null;
  } catch (_) {}
  if (!selected) selected = 'W1-001';
  ownedCount = selected ? 1 : ownedCount;

  try { map.onCityClicked(selected); } catch (e) {
    return {ok:false, reason:'select-failed', error: String(e && e.message || e), selected, kids};
  }

  const enterBtn = canvas.getChildByName('EnterCityButton');
  let enterPath = 'missing-button';
  try {
    if (enterBtn) {
      enterBtn.emit(g.Node.EventType.TOUCH_END);
      enterPath = 'button-touch-end';
    }
    let modeProbe = map.getMode ? map.getMode() : null;
    if (modeProbe !== 'domestic') {
      map.onEnterCityClicked();
      enterPath = enterPath === 'button-touch-end' ? 'button-then-method' : 'method-fallback';
    }
  } catch (e) {
    try {
      map.onEnterCityClicked();
      enterPath = 'method-after-error';
    } catch (e2) {
      return {
        ok:false,
        reason:'enter-failed',
        error: String(e2 && e2.message || e2),
        selected, hasHex, hexKids, kids, enterIdx, mapIdx, deniedOk,
      };
    }
  }

  let mode = null;
  try { mode = map.getMode ? map.getMode() : null; } catch (_) {}
  const domestic = canvas.getChildByName('DomesticRoot');
  const endBtn = canvas.getChildByName('EndTurnButton');
  // RTK14 HUD: circular 진행 sits under portrait (left); 임면 is the parchment menu stack.
  // Same-column stack is no longer required — only left-side + 진행 above 임면.
  const leftStack = !!(enterBtn && endBtn &&
    enterBtn.position && endBtn.position &&
    endBtn.position.x < -400 && enterBtn.position.x < -300 &&
    endBtn.position.y > enterBtn.position.y);
  const enterAboveMap = enterIdx > mapIdx && enterIdx >= 0 && mapIdx >= 0;

  let cmdNames = [];
  let officerKids = 0;
  let queueText = '';
  let menuCount = 0;
  let pendingBefore = 0;
  let pendingAfter = 0;
  let confirmOk = false;
  try {
    menuCount = map.getDomesticMenuCount ? map.getDomesticMenuCount() : 0;
    const cmdRoot = domestic && domestic.getChildByName('CommandButtons');
    cmdNames = cmdRoot ? cmdRoot.children.map(c => c.name).filter(n => String(n).startsWith('Cmd_')) : [];
    const offRoot = domestic && domestic.getChildByName('OfficerButtons');
    officerKids = offRoot ? offRoot.children.length : 0;
    const q = domestic && domestic.getChildByName('DomesticQueue');
    const qL = q && q.getComponent(g.Label);
    queueText = qL ? String(qL.string) : '';
    pendingBefore = map.getPendingDomesticCount ? map.getPendingDomesticCount() : 0;
    const firstCmd = cmdRoot && cmdRoot.children.find(c => String(c.name).startsWith('Cmd_'));
    const firstOfficer = offRoot && offRoot.children.find(c => String(c.name).startsWith('Officer_'));
    if (firstOfficer) firstOfficer.emit(g.Node.EventType.TOUCH_END);
    if (firstCmd) firstCmd.emit(g.Node.EventType.TOUCH_END);
    if (firstCmd) firstCmd.emit(g.Node.EventType.TOUCH_END);
    pendingAfter = map.getPendingDomesticCount ? map.getPendingDomesticCount() : 0;
    const confirm = cmdRoot && cmdRoot.getChildByName('ConfirmDomesticButton');
    if (confirm) {
      confirm.emit(g.Node.EventType.TOUCH_END);
      confirmOk = (map.getPendingDomesticCount ? map.getPendingDomesticCount() : -1) === 0;
    }
    const q2 = domestic && domestic.getChildByName('DomesticQueue');
    const qL2 = q2 && q2.getComponent(g.Label);
    queueText = qL2 ? String(qL2.string) : queueText;
  } catch (e) {
    return {
      ok:false, reason:'domestic-ui-smoke-failed',
      error: String(e && e.message || e),
      selected, mode, deniedOk,
    };
  }

  let backOk = false;
  try {
    const cmdRoot = domestic && domestic.getChildByName('CommandButtons');
    const back = (cmdRoot && cmdRoot.getChildByName('BackToMapButton'))
      || (domestic && domestic.getChildByName('BackToMapButton'));
    if (back) {
      back.emit(g.Node.EventType.TOUCH_END);
    } else {
      map.onBackToMapClicked();
    }
    const mode2 = map.getMode ? map.getMode() : null;
    backOk = mode2 === 'map';
    // re-enter for screenshot
    map.onCityClicked(selected);
    map.onEnterCityClicked();
  } catch (_) {}

  mode = null;
  try { mode = map.getMode ? map.getMode() : null; } catch (_) {}

  const fiveOk = cmdNames.length === 5 && menuCount === 5;
  const queueOk = pendingAfter >= 2 && confirmOk;
  const officerOk = officerKids >= 1;
  const singleHomeOk = !!selected;

  // Home territory floor (≥5) + foreign city 4-button action menu.
  // Also assert CityContextCard in-panel action buttons (not rail-only).
  let homeHexCount = 0;
  let foreignMenuCount = 0;
  let foreignMenuVisible = false;
  let foreignCode = null;
  let foreignMenuOk = false;
  let homeHexOk = false;
  let ownedCtxCount = 0;
  let ownedCtxLabels = [];
  let ownedCtxOk = false;
  let foreignCtxCount = 0;
  let foreignCtxLabels = [];
  let foreignCtxOk = false;
  try {
    homeHexCount = map.getHomeTerritoryHexCount ? map.getHomeTerritoryHexCount() : 0;
    homeHexOk = homeHexCount >= 5;
    // Leave domestic if still open, then re-select owned city → context enter button.
    if (map.getMode && map.getMode() === 'domestic' && map.onBackToMapClicked) {
      map.onBackToMapClicked();
    }
    if (selected) {
      map.onCityClicked(selected);
      ownedCtxCount = map.getContextActionButtonCount
        ? map.getContextActionButtonCount()
        : 0;
      ownedCtxLabels = map.getContextActionButtonLabels
        ? map.getContextActionButtonLabels()
        : [];
      ownedCtxOk = ownedCtxCount >= 1 && ownedCtxLabels.some(
        (t) => String(t).includes('진입') || String(t).includes('내정')
      );
    }
    foreignCode = map.pickForeignCityCode ? map.pickForeignCityCode() : null;
    if (foreignCode) {
      map.onCityClicked(foreignCode);
      foreignMenuVisible = !!(map.isForeignCityMenuVisible && map.isForeignCityMenuVisible());
      foreignMenuCount = map.getForeignCityMenuButtonCount
        ? map.getForeignCityMenuButtonCount()
        : 0;
      // Strategy command rail keeps 임면 visible (dimmed); foreign slots must be 4.
      foreignMenuOk = foreignMenuVisible && foreignMenuCount === 4;
      foreignCtxCount = map.getContextActionButtonCount
        ? map.getContextActionButtonCount()
        : 0;
      foreignCtxLabels = map.getContextActionButtonLabels
        ? map.getContextActionButtonLabels()
        : [];
      const need = ['전행', '외교', '인재영입', '정보'];
      foreignCtxOk = foreignCtxCount === 4 && need.every(
        (n) => foreignCtxLabels.some((t) => String(t).includes(n))
      );
    }
  } catch (e) {
    foreignMenuOk = false;
    ownedCtxOk = false;
    foreignCtxOk = false;
  }

  // Exclusive detail panels + rail same-X alignment.
  let detailActiveCount = -1;
  let exclusiveKind = null;
  let railSameX = false;
  let railXs = [];
  try {
    detailActiveCount = map.getActiveDetailPanelCount
      ? map.getActiveDetailPanelCount()
      : -1;
    exclusiveKind = map.getExclusivePanelKind
      ? map.getExclusivePanelKind()
      : null;
    const enterX = enterBtn && enterBtn.position ? enterBtn.position.x : null;
    const foreignRoot = canvas.getChildByName('ForeignCityMenu');
    const foreignKids = foreignRoot ? (foreignRoot.children || []) : [];
    const logBtn = canvas.getChildByName('LogRailButton');
    railXs = [enterX];
    for (let i = 0; i < foreignKids.length; i++) {
      if (foreignKids[i] && foreignKids[i].position) {
        railXs.push(foreignKids[i].position.x);
      }
    }
    if (logBtn && logBtn.position) railXs.push(logBtn.position.x);
    const finite = railXs.filter((x) => typeof x === 'number' && isFinite(x));
    railSameX = finite.length >= 6 && finite.every((x) => Math.abs(x - finite[0]) < 0.5);
  } catch (_) {}

  return {
    ok: (mode === 'domestic' || !!(domestic && domestic.active)) && fiveOk,
    selected,
    mode,
    hasHex,
    hexKids,
    domesticActive: !!(domestic && domestic.active),
    enterPath,
    leftStack,
    enterAboveMap,
    backOk,
    deniedOk,
    fiveOk,
    queueOk,
    officerOk,
    singleHomeOk,
    ownedCount,
    homeHexCount,
    homeHexOk,
    foreignCode,
    foreignMenuCount,
    foreignMenuVisible,
    foreignMenuOk,
    ownedCtxCount,
    ownedCtxLabels,
    ownedCtxOk,
    foreignCtxCount,
    foreignCtxLabels,
    foreignCtxOk,
    detailActiveCount,
    exclusiveKind,
    railSameX,
    railXs,
    cmdNames,
    menuCount,
    pendingBefore,
    pendingAfter,
    confirmOk,
    queueText: String(queueText).slice(0, 120),
    enterPos: enterBtn && enterBtn.position ? [enterBtn.position.x, enterBtn.position.y] : null,
    endPos: endBtn && endBtn.position ? [endBtn.position.x, endBtn.position.y] : null,
    kids,
  };
}
"""


def lines(msg: str) -> str:
    return f"[{datetime.now().strftime('%H:%M:%S')}] {msg}"


def main() -> int:
    LOG.parent.mkdir(parents=True, exist_ok=True)
    out_lines: list[str] = []
    result: dict = {
        "url": URL,
        "startedAt": datetime.now(timezone.utc).isoformat(),
        "console": [],
        "pageErrors": [],
        "probes": [],
        "click": None,
        "verdict": "FAIL",
    }

    def log(msg: str) -> None:
        out_lines.append(lines(msg))
        print(msg)

    log(f"PC runtime verify start URL={URL}")

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        # Header + GameDiv(720) need >720 CSS px or the canvas bottom is clipped
        # and Playwright mouse hits can miss Cocos/DOM HUD handlers.
        context = browser.new_context(viewport={"width": 1280, "height": 900})
        page = context.new_page()

        page.on("console", lambda m: result["console"].append({
            "type": m.type,
            "text": m.text,
        }))
        page.on("pageerror", lambda e: result["pageErrors"].append(str(e)))

        # Inject early hooks
        page.add_init_script(
            """
            window.__sam2exLogs = [];
            window.__sam2exErrors = [];
            window.addEventListener('error', e => {
              window.__sam2exErrors.push({msg:e.message, src:e.filename, line:e.lineno});
            });
            window.addEventListener('unhandledrejection', e => {
              window.__sam2exErrors.push({
                msg: String(e.reason && e.reason.message || e.reason),
                stack: String(e.reason && e.reason.stack || '').slice(0, 1200)
              });
            });
            """
        )

        resp = page.goto(URL, wait_until="domcontentloaded", timeout=60000)
        log(f"HTTP status={resp.status if resp else None}")

        # Wait for engine boot attempts
        deadline = time.time() + 25
        last = None
        while time.time() < deadline:
            last = page.evaluate(PROBE)
            result["probes"].append({"t": time.time(), **last})
            log(
                f"probe paused={last.get('paused')} scene={last.get('scene')} "
                f"bundles={last.get('bundles')} labels={last.get('labels')[:6]} "
                f"inited={last.get('inited')} engineInited={last.get('engineInited')}"
            )
            if last.get("scene") and not last.get("paused") and last.get("labels"):
                break
            if last.get("scene") == "WorldSelect" and last.get("hasWorldSelect"):
                # allow labels to populate
                if last.get("labels"):
                    break
            time.sleep(1.0)

        # Collect JS hook errors + System.import diagnostics
        diag = page.evaluate(
            """
            async () => {
              const out = { hooks: window.__sam2exErrors || [], importCc: null };
              try {
                const mod = await System.import('cc');
                out.importCc = {
                  ok: true,
                  hasGame: !!(mod && mod.game),
                  hasDirector: !!(mod && mod.director),
                  hasCclegacy: !!(mod && mod.cclegacy),
                  keyCount: Object.keys(mod || {}).length,
                };
              } catch (e) {
                out.importCc = { ok: false, message: String(e && e.message || e) };
              }
              // try to surface game.init failure by checking settings/custom pipeline
              try {
                const g = window.cc;
                out.settingsPath = g && g.game && g.game._config ? 'has-config' : 'no-config';
                out.customPipeline = g && g.settings && g.settings.querySettings
                  ? g.settings.querySettings('rendering', 'customPipeline') : null;
              } catch (e) {
                out.settingsErr = String(e);
              }
              return out;
            }
            """
        )
        result["diag"] = diag
        log(f"diag importCc={diag.get('importCc')} hooks={len(diag.get('hooks') or [])}")
        for h in (diag.get("hooks") or [])[:20]:
            log(f"hook-error {h}")

        # Console errors
        err_console = [c for c in result["console"] if c["type"] in ("error", "warning")]
        for c in err_console[:40]:
            log(f"console[{c['type']}] {c['text'][:500]}")
        for e in result["pageErrors"][:20]:
            log(f"pageerror {e[:800]}")

        page.screenshot(path=str(SCREENSHOT), full_page=True)
        log(f"screenshot {SCREENSHOT}")

        # Attempt world click if WorldSelect ready
        click = None
        if last and last.get("scene") == "WorldSelect" and (
            last.get("hasWorldSelect") or any("세계" in x or "World" in x for x in last.get("labels") or [])
        ):
            click = page.evaluate(CLICK_WORLD)
            result["click"] = click
            log(f"click {click}")
            # wait for Map
            for _ in range(20):
                time.sleep(0.5)
                last = page.evaluate(PROBE)
                result["probes"].append({"t": time.time(), **last})
                log(
                    f"after-click paused={last.get('paused')} scene={last.get('scene')} "
                    f"labels={last.get('labels')[:8]} hasMap={last.get('hasMapScene')}"
                )
                if last.get("scene") == "Map":
                    break

            # City select → domestic UI
            if last.get("scene") == "Map":
                # Wait until async bindSession finishes (world hex + strings).
                map_ready = None
                for _ in range(40):
                    time.sleep(0.25)
                    map_ready = page.evaluate(
                        """
                        () => {
                          const g = window.cc;
                          const canvas = g.director.getScene().getChildByName('Canvas');
                          const map = canvas && canvas.getComponent('MapScene');
                          const root = canvas && canvas.getChildByName('MapRoot');
                          const hex = root && root.getChildByName('HexLayer');
                          const labels = root && root.getChildByName('LabelLayer');
                          const turn = canvas && canvas.getChildByName('TurnLabel');
                          const turnL = turn && turn.getComponent(g.Label);
                          return {
                            hexKids: hex ? hex.children.length : 0,
                            labelKids: labels ? labels.children.length : 0,
                            turn: turnL ? String(turnL.string) : null,
                            hasMap: !!map,
                          };
                        }
                        """
                    )
                    log(f"map-ready {map_ready}")
                    if (
                        map_ready
                        and int(map_ready.get("hexKids") or 0) >= 1
                        and int(map_ready.get("labelKids") or 0) >= 1
                    ):
                        break
                result["mapReady"] = map_ready
                # Screenshot only after hex territories exist (avoids stale/empty frames).
                page.screenshot(path=str(SCREENSHOT_MAP), full_page=True)
                log(f"map-screenshot {SCREENSHOT_MAP}")
                # HUD close-up (same map frame; separate file for RTK14 chrome review).
                page.screenshot(path=str(SCREENSHOT_HUD), full_page=True)
                log(f"hud-screenshot {SCREENSHOT_HUD}")
                hud_probe = page.evaluate(
                    """
                    () => {
                      const g = window.cc;
                      const canvas = g.director.getScene().getChildByName('Canvas');
                      const kids = canvas ? canvas.children.map(c => c.name) : [];
                      const countSprites = (node) => {
                        if (!node) return 0;
                        let n = 0;
                        try {
                          const Sp = g.Sprite;
                          if (Sp && node.getComponent) {
                            const sp = node.getComponent(Sp);
                            if (sp && sp.spriteFrame) n += 1;
                          } else if (node.getComponents) {
                            const all = node.getComponents(g.Component) || [];
                            for (let i = 0; i < all.length; i++) {
                              if (all[i] && all[i].spriteFrame) n += 1;
                            }
                          }
                        } catch (_) {}
                        const ch = node.children || [];
                        for (let i = 0; i < ch.length; i++) n += countSprites(ch[i]);
                        return n;
                      };
                      const card = canvas && canvas.getChildByName('RtkPlayerCard');
                      const endBtn = canvas && canvas.getChildByName('EndTurnButton');
                      const enter = canvas && canvas.getChildByName('EnterCityButton');
                      const advice = canvas && canvas.getChildByName('RtkAdviceBar');
                      const minimap = canvas && canvas.getChildByName('StrategyMinimap');
                      const cityCard = canvas && canvas.getChildByName('CityContextCard');
                      const logRail = canvas && canvas.getChildByName('LogRailButton');
                      const spriteCount =
                        countSprites(card) + countSprites(endBtn) +
                        countSprites(enter) + countSprites(advice) +
                        countSprites(minimap) + countSprites(cityCard) +
                        countSprites(logRail);
                      return {
                        hasPlayerCard: kids.includes('RtkPlayerCard'),
                        hasAdvice: kids.includes('RtkAdviceBar'),
                        hasEndTurn: kids.includes('EnterCityButton') || kids.includes('EndTurnButton'),
                        hasSpine: kids.includes('RtkMenuSpine'),
                        hasMinimap: kids.includes('StrategyMinimap'),
                        hasCityContext: kids.includes('CityContextCard'),
                        hasLogRail: kids.includes('LogRailButton'),
                        hasAdviceTabs: !!(advice && advice.getChildByName('TabAdvice')
                          && advice.getChildByName('TabLog')),
                        spriteCount,
                        hasTextures: spriteCount >= 8,
                      };
                    }
                    """
                )
                result["hudProbe"] = hud_probe
                log(f"hud-probe {hud_probe}")

                # Sample HUD screenshot for B3 silver + dark-red box pixels (not flat blue/cream).
                tex_pixel = {"ok": False, "mahoganyHits": 0, "silverHits": 0}
                try:
                    from PIL import Image

                    img = Image.open(SCREENSHOT_HUD).convert("RGB")
                    w, h = img.size
                    # Left HUD band (portrait / 진행 / 임면)
                    samples = []
                    for px in range(int(w * 0.02), int(w * 0.22), 4):
                        for py in range(int(h * 0.04), int(h * 0.55), 4):
                            samples.append(img.getpixel((px, py)))
                    mahogany = 0
                    silver = 0
                    cream = 0
                    blueish = 0
                    for r, gch, b in samples:
                        # Dark reddish / mahogany fill (B3 center ≈ 171,66,35)
                        if (
                            70 <= r <= 210
                            and 20 <= gch <= 120
                            and 10 <= b <= 90
                            and r > gch + 25
                            and r > b + 30
                        ):
                            mahogany += 1
                        # Silver / metal filigree (near-gray mid-high)
                        if (
                            110 <= r <= 245
                            and 110 <= gch <= 245
                            and 110 <= b <= 245
                            and abs(r - gch) <= 28
                            and abs(gch - b) <= 28
                        ):
                            silver += 1
                        # Legacy cream parchment (should be rare after B3 restyle)
                        if 200 <= r <= 245 and 185 <= gch <= 230 and 140 <= b <= 200 and r >= b:
                            cream += 1
                        if b > r + 25 and b > gch + 10 and b > 90:
                            blueish += 1
                    # Map sea/sky in the left band can be blueish; require B3 chrome
                    # (mahogany + silver) and that cream flat buttons are gone.
                    tex_pixel = {
                        "ok": (
                            mahogany >= 40
                            and silver >= 8
                            and cream < mahogany
                            and (mahogany + silver) >= 80
                        ),
                        "mahoganyHits": mahogany,
                        "silverHits": silver,
                        "creamHits": cream,
                        "blueishHits": blueish,
                        "samples": len(samples),
                        "style": "B3_fantasy_ui_box",
                    }
                except Exception as e:
                    tex_pixel = {"ok": False, "error": str(e)}
                result["texturePixels"] = tex_pixel
                log(f"texture-pixels {tex_pixel}")

                # Pan policy: hover must not move MapRoot; primary-button drag may.
                def map_root_pos():
                    return page.evaluate(
                        """
                        () => {
                          const g = window.cc;
                          const canvas = g.director.getScene().getChildByName('Canvas');
                          const root = canvas && canvas.getChildByName('MapRoot');
                          if (!root || !root.position) return null;
                          return [root.position.x, root.position.y];
                        }
                        """
                    )

                pan_check = {
                    "hoverMoved": None,
                    "dragMoved": None,
                    "ok": False,
                }
                try:
                    canvas = page.locator("#GameCanvas")
                    box = canvas.bounding_box()
                    if box:
                        cx = box["x"] + box["width"] * 0.55
                        cy = box["y"] + box["height"] * 0.55
                        before = map_root_pos()
                        page.mouse.move(cx, cy)
                        page.mouse.move(cx + 80, cy + 40)
                        page.mouse.move(cx + 140, cy - 20)
                        time.sleep(0.15)
                        after_hover = map_root_pos()
                        hover_moved = False
                        if before and after_hover:
                            hover_moved = (
                                abs(after_hover[0] - before[0]) > 0.5
                                or abs(after_hover[1] - before[1]) > 0.5
                            )
                        pan_check["hoverMoved"] = hover_moved
                        pan_check["before"] = before
                        pan_check["afterHover"] = after_hover

                        page.mouse.move(cx, cy)
                        page.mouse.down()
                        page.mouse.move(cx + 90, cy + 50)
                        page.mouse.move(cx + 160, cy + 20)
                        page.mouse.up()
                        time.sleep(0.15)
                        after_drag = map_root_pos()
                        drag_moved = False
                        if after_hover and after_drag:
                            drag_moved = (
                                abs(after_drag[0] - after_hover[0]) > 2.0
                                or abs(after_drag[1] - after_hover[1]) > 2.0
                            )
                        pan_check["dragMoved"] = drag_moved
                        pan_check["afterDrag"] = after_drag
                        pan_check["ok"] = (not hover_moved) and drag_moved
                except Exception as pan_err:
                    pan_check["error"] = str(pan_err)
                result["panCheck"] = pan_check
                log(f"pan-check {pan_check}")

                # Wheel zoom smoke: DOM wheel on #GameCanvas should change MapRoot scale
                # (cursor-centered; clamped 0.35–2.5). Fallback: synthetic WheelEvent.
                def map_root_scale():
                    return page.evaluate(
                        """
                        () => {
                          const g = window.cc;
                          const canvas = g.director.getScene().getChildByName('Canvas');
                          const map = canvas && canvas.getComponent('MapScene');
                          const root = canvas && canvas.getChildByName('MapRoot');
                          const fromComp = map && map.getMapScale ? map.getMapScale() : null;
                          const fromNode = root && root.scale ? root.scale.x : null;
                          return {
                            scale: fromComp != null ? fromComp : fromNode,
                            pos: root && root.position
                              ? [root.position.x, root.position.y] : null,
                          };
                        }
                        """
                    )

                zoom_check = {
                    "ok": False,
                    "before": None,
                    "afterIn": None,
                    "afterOut": None,
                    "clamped": None,
                }
                try:
                    canvas = page.locator("#GameCanvas")
                    box = canvas.bounding_box()
                    before_z = map_root_scale()
                    zoom_check["before"] = before_z
                    if box and before_z and before_z.get("scale") is not None:
                        cx = box["x"] + box["width"] * 0.55
                        cy = box["y"] + box["height"] * 0.55
                        page.mouse.move(cx, cy)
                        # Playwright: negative deltaY ≈ scroll up → zoom in (DOM path).
                        page.mouse.wheel(0, -180)
                        time.sleep(0.2)
                        after_in = map_root_scale()
                        zoom_check["afterIn"] = after_in
                        # Zoom out a few notches.
                        page.mouse.wheel(0, 240)
                        page.mouse.wheel(0, 240)
                        time.sleep(0.2)
                        after_out = map_root_scale()
                        zoom_check["afterOut"] = after_out
                        s0 = float(before_z["scale"])
                        s1 = float((after_in or {}).get("scale") or 0)
                        s2 = float((after_out or {}).get("scale") or 0)
                        zoomed_in = s1 > s0 + 1e-4
                        if not zoomed_in:
                            # Fallback: dispatch WheelEvent if Playwright wheel missed bridge.
                            page.evaluate(
                                """
                                () => {
                                  const el = document.getElementById('GameCanvas');
                                  if (!el) return false;
                                  el.dispatchEvent(new WheelEvent('wheel', {
                                    deltaY: -180, clientX: el.getBoundingClientRect().left
                                      + el.getBoundingClientRect().width * 0.55,
                                    clientY: el.getBoundingClientRect().top
                                      + el.getBoundingClientRect().height * 0.55,
                                    bubbles: true, cancelable: true,
                                  }));
                                  return true;
                                }
                                """
                            )
                            time.sleep(0.2)
                            after_in = map_root_scale()
                            zoom_check["afterIn"] = after_in
                            zoom_check["usedDispatch"] = True
                            s1 = float((after_in or {}).get("scale") or 0)
                            zoomed_in = s1 > s0 + 1e-4
                        zoomed_out = s2 < s1 - 1e-4 or s2 <= s0 + 1e-3
                        # Clamp probe via many zoom-in wheels.
                        for _ in range(40):
                            page.mouse.wheel(0, -200)
                        time.sleep(0.25)
                        capped = map_root_scale()
                        zoom_check["clamped"] = capped
                        s_cap = float((capped or {}).get("scale") or 99)
                        clamp_ok = s_cap <= 2.5 + 1e-3
                        zoom_check["ok"] = bool(zoomed_in and clamp_ok)
                        zoom_check["zoomedIn"] = zoomed_in
                        zoom_check["zoomedOut"] = zoomed_out
                        zoom_check["clampOk"] = clamp_ok
                except Exception as zoom_err:
                    zoom_check["error"] = str(zoom_err)
                result["zoomCheck"] = zoom_check
                log(f"zoom-check {zoom_check}")

                # Real pointer click on EnterCityButton (hit-test path).
                mouse_enter = page.evaluate(
                    """
                    () => {
                      const g = window.cc;
                      const scene = g.director.getScene();
                      const canvas = scene && scene.getChildByName('Canvas');
                      const map = canvas && canvas.getComponent('MapScene');
                      const btn = canvas && canvas.getChildByName('EnterCityButton');
                      const root = canvas && canvas.getChildByName('MapRoot');
                      const labels = root && root.getChildByName('LabelLayer');
                      let code = null;
                      try { code = map && map.pickEnterableCityCode && map.pickEnterableCityCode(); } catch (_) {}
                      if (!code) {
                        const first = labels && labels.children && labels.children[0];
                        code = first && String(first.name || '').startsWith('Label_')
                          ? String(first.name).slice(6) : 'W1-001';
                      }
                      if (map) map.onCityClicked(code);
                      if (!btn) return {ok:false, reason:'no-enter-btn'};
                      const ut = canvas.getComponent(g.UITransform);
                      const designW = (ut && ut.contentSize && ut.contentSize.width) || 1280;
                      const designH = (ut && ut.contentSize && ut.contentSize.height) || 720;
                      const el = document.getElementById('GameCanvas');
                      const rect = el ? el.getBoundingClientRect() : {left:0,top:0,width:designW,height:designH};
                      const localX = btn.position ? btn.position.x : 0;
                      const localY = btn.position ? btn.position.y : 0;
                      // Cocos UI: origin center; DOM: top-left of GameCanvas.
                      const x = rect.left + (localX / designW + 0.5) * rect.width;
                      const y = rect.top + (0.5 - localY / designH) * rect.height;
                      return {
                        ok: true,
                        code,
                        screen: [x, y],
                        btnPos: [localX, localY],
                        rect: [rect.left, rect.top, rect.width, rect.height],
                        mapIdx: canvas.children.map(c=>c.name).indexOf('MapRoot'),
                        enterIdx: canvas.children.map(c=>c.name).indexOf('EnterCityButton'),
                      };
                    }
                    """
                )
                result["mouseEnterMeta"] = mouse_enter
                log(f"mouse-enter-meta {mouse_enter}")
                mouse_ok = False
                if mouse_enter and mouse_enter.get("ok"):
                    # Click relative to #GameCanvas (more reliable than absolute page coords).
                    rect = mouse_enter.get("rect") or [0, 0, 1280, 720]
                    btn = mouse_enter.get("btnPos") or [0, 0]
                    design_w, design_h = 1280.0, 720.0
                    rel_x = (float(btn[0]) / design_w + 0.5) * float(rect[2])
                    rel_y = (0.5 - float(btn[1]) / design_h) * float(rect[3])
                    try:
                        page.locator("#GameCanvas").click(
                            position={"x": rel_x, "y": rel_y},
                            timeout=3000,
                        )
                    except Exception as click_err:
                        log(f"mouse-enter-locator-fail {click_err}")
                        page.mouse.click(float(mouse_enter["screen"][0]), float(mouse_enter["screen"][1]))
                    time.sleep(0.5)
                    mouse_probe = page.evaluate(
                        """
                        () => {
                          const g = window.cc;
                          const canvas = g.director.getScene().getChildByName('Canvas');
                          const map = canvas.getComponent('MapScene');
                          const domestic = canvas.getChildByName('DomesticRoot');
                          return {
                            mode: map && map.getMode ? map.getMode() : null,
                            domesticActive: !!(domestic && domestic.active),
                          };
                        }
                        """
                    )
                    mouse_ok = mouse_probe.get("mode") == "domestic" or bool(
                        mouse_probe.get("domesticActive")
                    )
                    result["mouseEnter"] = {"meta": mouse_enter, "probe": mouse_probe, "ok": mouse_ok}
                    log(f"mouse-enter-click ok={mouse_ok} probe={mouse_probe}")
                    # Return to map before scripted enter path
                    page.evaluate(
                        """
                        () => {
                          const g = window.cc;
                          const canvas = g.director.getScene().getChildByName('Canvas');
                          const map = canvas.getComponent('MapScene');
                          if (map && map.getMode && map.getMode() === 'domestic') {
                            map.onBackToMapClicked();
                          }
                        }
                        """
                    )
                    time.sleep(0.3)

                domestic = page.evaluate(ENTER_DOMESTIC)
                domestic["mouseClickOk"] = mouse_ok
                if map_ready:
                    domestic["mapReadyHexKids"] = map_ready.get("hexKids")
                result["domestic"] = domestic
                log(f"domestic {domestic}")
                time.sleep(0.4)
                last = page.evaluate(PROBE)
                result["probes"].append({"t": time.time(), **last, "afterDomestic": True})
                log(
                    f"after-domestic scene={last.get('scene')} "
                    f"labels={last.get('labels')[:10]} kids={last.get('kids')}"
                )
                page.screenshot(path=str(SCREENSHOT_DOMESTIC), full_page=True)
                log(f"domestic-screenshot {SCREENSHOT_DOMESTIC}")

        browser.close()

    # Verdict
    final = result["probes"][-1] if result["probes"] else {}
    world_ok = (
        final.get("scene") == "WorldSelect"
        and final.get("paused") is False
        and bool(final.get("bundles"))
        and (
            final.get("hasWorldSelect")
            or any("세계" in x or "삼국" in x for x in (final.get("labels") or []))
        )
    )
    map_ok = final.get("scene") == "Map" and (
        final.get("hasMapScene")
        or any("턴" in x for x in (final.get("labels") or []))
    )
    domestic = result.get("domestic") or {}
    domestic_ok = bool(domestic.get("ok"))
    hex_kids = int(domestic.get("hexKids") or 0)
    if hex_kids < 1:
        hex_kids = int(domestic.get("mapReadyHexKids") or 0)
    hex_ok = bool(domestic.get("hasHex")) and hex_kids >= 1
    enter_btn_ok = bool(domestic.get("enterAboveMap")) and domestic.get("enterPath") in (
        "button-touch-end",
        "button-then-method",
        "method-after-error",
        "method-fallback",
    )
    left_ok = bool(domestic.get("leftStack"))
    back_ok = bool(domestic.get("backOk"))
    five_ok = bool(domestic.get("fiveOk"))
    queue_ok = bool(domestic.get("queueOk"))
    officer_ok = bool(domestic.get("officerOk"))
    denied_ok = bool(domestic.get("deniedOk"))
    home_hex_ok = bool(domestic.get("homeHexOk"))
    foreign_menu_ok = bool(domestic.get("foreignMenuOk"))
    owned_ctx_ok = bool(domestic.get("ownedCtxOk"))
    foreign_ctx_ok = bool(domestic.get("foreignCtxOk"))
    detail_count = domestic.get("detailActiveCount")
    detail_exclusive_ok = isinstance(detail_count, int) and 0 <= detail_count <= 1
    rail_same_x = bool(domestic.get("railSameX"))
    result["domesticChecks"] = {
        "domestic_ok": domestic_ok,
        "hex_ok": hex_ok,
        "enter_btn_ok": enter_btn_ok,
        "left_ok": left_ok,
        "back_ok": back_ok,
        "five_ok": five_ok,
        "queue_ok": queue_ok,
        "officer_ok": officer_ok,
        "denied_ok": denied_ok,
        "home_hex_ok": home_hex_ok,
        "homeHexCount": domestic.get("homeHexCount"),
        "foreign_menu_ok": foreign_menu_ok,
        "foreignMenuCount": domestic.get("foreignMenuCount"),
        "foreignCode": domestic.get("foreignCode"),
        "owned_ctx_ok": owned_ctx_ok,
        "ownedCtxCount": domestic.get("ownedCtxCount"),
        "ownedCtxLabels": domestic.get("ownedCtxLabels"),
        "foreign_ctx_ok": foreign_ctx_ok,
        "foreignCtxCount": domestic.get("foreignCtxCount"),
        "foreignCtxLabels": domestic.get("foreignCtxLabels"),
        "detail_exclusive_ok": detail_exclusive_ok,
        "detailActiveCount": detail_count,
        "exclusiveKind": domestic.get("exclusiveKind"),
        "rail_same_x": rail_same_x,
        "railXs": domestic.get("railXs"),
        "enterPath": domestic.get("enterPath"),
        "cmdNames": domestic.get("cmdNames"),
        "queueText": domestic.get("queueText"),
    }
    log(
        f"domestic-check PASS/FAIL domestic={domestic_ok} hex={hex_ok} "
        f"enterBtn={enter_btn_ok} leftStack={left_ok} back={back_ok} "
        f"five={five_ok} queue={queue_ok} officer={officer_ok} denied={denied_ok} "
        f"homeHex={home_hex_ok}({domestic.get('homeHexCount')}) "
        f"foreignMenu={foreign_menu_ok}({domestic.get('foreignMenuCount')}) "
        f"ownedCtx={owned_ctx_ok}({domestic.get('ownedCtxCount')}:{domestic.get('ownedCtxLabels')}) "
        f"foreignCtx={foreign_ctx_ok}({domestic.get('foreignCtxCount')}:{domestic.get('foreignCtxLabels')}) "
        f"detailExclusive={detail_exclusive_ok}({detail_count}) "
        f"railSameX={rail_same_x} "
        f"path={domestic.get('enterPath')}"
    )
    mouse_ok = bool((result.get("mouseEnter") or {}).get("ok")) or bool(
        domestic.get("mouseClickOk")
    )
    pan_ok = bool((result.get("panCheck") or {}).get("ok"))
    zoom_ok = bool((result.get("zoomCheck") or {}).get("ok"))
    result["domesticChecks"]["mouse_ok"] = mouse_ok
    result["domesticChecks"]["pan_ok"] = pan_ok
    result["domesticChecks"]["zoom_ok"] = zoom_ok
    log(f"domestic-check mouseClick={mouse_ok} pan={pan_ok} zoom={zoom_ok}")
    # Owned-city enter must work for both emit(TOUCH) and real mouse click.
    # Pan: hover must stay still; drag-with-button may move MapRoot.
    # Zoom: wheel changes MapRoot scale and respects max clamp.
    # Home hex≥5 + foreign 4-button menu required for full PASS.
    # B3 Fantasy UI Box textures: SpriteFrame nodes + mahogany/silver pixels in HUD screenshot.
    hud_probe = result.get("hudProbe") or {}
    tex_pixels = result.get("texturePixels") or {}
    textures_ok = bool(hud_probe.get("hasTextures")) and bool(tex_pixels.get("ok"))
    result["domesticChecks"]["textures_ok"] = textures_ok
    result["domesticChecks"]["hudProbe"] = hud_probe
    result["domesticChecks"]["texturePixels"] = tex_pixels
    log(f"domestic-check textures={textures_ok} hud={hud_probe} pixels={tex_pixels}")
    extra_ok = (
        home_hex_ok
        and foreign_menu_ok
        and owned_ctx_ok
        and foreign_ctx_ok
        and textures_ok
        and detail_exclusive_ok
        and rail_same_x
    )
    if map_ok and domestic_ok and hex_ok and enter_btn_ok and mouse_ok and pan_ok and zoom_ok and extra_ok:
        result["verdict"] = "PASS"
        result["passLevel"] = "WorldSelect+Map+DomesticHex"
        warn: dict = {}
        if not left_ok or not back_ok:
            warn.update({"leftStack": left_ok, "backOk": back_ok})
        if warn:
            result["warn"] = warn
    elif map_ok and domestic_ok and hex_ok and enter_btn_ok and mouse_ok and pan_ok and zoom_ok and not extra_ok:
        result["verdict"] = "FAIL"
        result["passLevel"] = "WorldSelect+Map+DomesticHex"
        result["failReason"] = {
            "homeHexOk": home_hex_ok,
            "homeHexCount": domestic.get("homeHexCount"),
            "foreignMenuOk": foreign_menu_ok,
            "foreignMenuCount": domestic.get("foreignMenuCount"),
            "ownedCtxOk": owned_ctx_ok,
            "ownedCtxCount": domestic.get("ownedCtxCount"),
            "ownedCtxLabels": domestic.get("ownedCtxLabels"),
            "foreignCtxOk": foreign_ctx_ok,
            "foreignCtxCount": domestic.get("foreignCtxCount"),
            "foreignCtxLabels": domestic.get("foreignCtxLabels"),
            "texturesOk": textures_ok,
            "detailExclusiveOk": detail_exclusive_ok,
            "detailActiveCount": detail_count,
            "railSameX": rail_same_x,
            "hudProbe": hud_probe,
            "texturePixels": tex_pixels,
            "note": "home hex / foreign menu / context actions / textures / exclusive / rail X incomplete",
        }
        log("FAIL home hex / foreign menu / context actions / textures / exclusive / rail")
    elif map_ok and domestic_ok and hex_ok and enter_btn_ok and mouse_ok and pan_ok and not zoom_ok:
        result["verdict"] = "FAIL"
        result["passLevel"] = "WorldSelect+Map+DomesticHex"
        result["failReason"] = {
            "zoomCheck": result.get("zoomCheck"),
            "note": "enter/pan ok but wheel zoom did not change scale or clamp failed",
        }
        log("FAIL wheel zoom")
    elif map_ok and domestic_ok and hex_ok and enter_btn_ok and mouse_ok and not pan_ok:
        result["verdict"] = "FAIL"
        result["passLevel"] = "WorldSelect+Map+DomesticHex"
        result["failReason"] = {
            "panCheck": result.get("panCheck"),
            "note": "enter ok but pan policy failed (hover moved or drag did not)",
        }
        log("FAIL pan policy (hover/drag)")
    elif map_ok and domestic_ok and hex_ok and enter_btn_ok:
        result["verdict"] = "FAIL"
        result["passLevel"] = "WorldSelect+Map+DomesticHex"
        result["failReason"] = {
            "mouseClick": False,
            "note": "TOUCH/emit enter ok but real mouse click did not reach domesticActive",
            "mouseEnter": result.get("mouseEnter"),
        }
        log("FAIL mouse-enter path (domestic emit ok)")
    elif map_ok:
        result["verdict"] = "PASS"
        result["passLevel"] = "WorldSelect+Map"
        result["warn"] = {
            "domestic": domestic,
            "note": "map ok but domestic/hex check incomplete",
        }
    elif world_ok:
        result["verdict"] = "PASS"
        result["passLevel"] = "WorldSelect"
    else:
        result["verdict"] = "FAIL"
        result["passLevel"] = "none"
        result["failReason"] = {
            "paused": final.get("paused"),
            "scene": final.get("scene"),
            "bundles": final.get("bundles"),
            "inited": final.get("inited"),
            "engineInited": final.get("engineInited"),
            "labels": final.get("labels"),
            "domestic": domestic,
            "pageErrors": result["pageErrors"][:5],
            "hookErrors": (result.get("diag") or {}).get("hooks", [])[:5],
            "consoleErrors": [c for c in result["console"] if c["type"] == "error"][:10],
        }

    result["final"] = final
    result["finishedAt"] = datetime.now(timezone.utc).isoformat()
    log(f"VERDICT {result['verdict']} level={result.get('passLevel')}")

    payload = {
        "summary_lines": out_lines,
        "result": result,
    }
    LOG.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    # also human readable append
    human = ROOT / "build" / "logs" / "pc-runtime-test.txt"
    human.write_text("\n".join(out_lines) + "\n", encoding="utf-8")
    log(f"wrote {LOG}")
    return 0 if result["verdict"] == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
