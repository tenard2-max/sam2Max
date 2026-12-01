#!/usr/bin/env python3
"""Patch web-desktop cocos-js/cc.js so System.import('cc') exposes the core API.

Creator 3.8 web builds put core engine API on global `cc` and only System-export
feature modules. application.js and compiled scripts expect named exports
(cclegacy/game/Node/...). Without this patch the game never leaves paused state
(empty bundles, null scene).
"""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CC_JS = ROOT / "build" / "web-desktop" / "cocos-js" / "cc.js"
SETTINGS = ROOT / "build" / "web-desktop" / "src" / "settings.json"

CC_JS_CONTENT = """System.register(['./_virtual_cc-DznF4pbj.js'], (function (exports) {
	'use strict';
	return {
		setters: [function (module) {
			exports({
				AffineTransform: module.A,
				Graphics: module.G,
				Mask: module.a,
				MaskType: module.M,
				RichText: module.R,
				TiledLayer: module.e,
				TiledMap: module.T,
				TiledMapAsset: module.c,
				TiledObjectGroup: module.f,
				TiledTile: module.h,
				TiledUserNodeData: module.d,
				UISkew: module.U,
				WebGL2Device: module.W,
				dragonBones: module.i,
				graphicsAssembler: module.g,
				loadWasmModuleSpine: module.l,
				rendering: module.r,
				sp: module.b,
				tiledLayerAssembler: module.t
			});
		}],
		execute: (function () {
			var g = (typeof globalThis !== 'undefined' ? globalThis : window).cc;
			if (!g) {
				throw new Error('[Sam2Ex] global cc missing after engine load');
			}
			var bulk = {};
			for (var key in g) {
				if (Object.prototype.hasOwnProperty.call(g, key)) {
					bulk[key] = g[key];
				}
			}
			function fromClass(exportName, className) {
				if (bulk[exportName] || !g.js || !g.js.getClassByName) return;
				var cls = g.js.getClassByName(className);
				if (cls) bulk[exportName] = cls;
			}
			// Nested / aliased names expected by application.js + compiled bundles.
			if (!bulk.DebugMode && g.debug && g.debug.DebugMode) {
				bulk.DebugMode = g.debug.DebugMode;
			}
			if (!bulk.DebugMode) {
				bulk.DebugMode = {
					NONE: 0, VERBOSE: 1, INFO: 2, WARN: 3, ERROR: 4,
					INFO_FOR_WEB_PAGE: 5, WARN_FOR_WEB_PAGE: 6, ERROR_FOR_WEB_PAGE: 7
				};
			}
			if (!bulk.ccenum) {
				bulk.ccenum = function (enumType) {
					if (enumType && !('__enums__' in enumType)) {
						try {
							Object.defineProperty(enumType, '__enums__', {
								value: null,
								writable: true,
								configurable: true,
								enumerable: false
							});
						} catch (e) {
							enumType.__enums__ = null;
						}
					}
					return enumType;
				};
			}
			if (!bulk.clamp && g.math && g.math.clamp) bulk.clamp = g.math.clamp;
			if (!bulk.assert && g.debug && g.debug.assert) bulk.assert = g.debug.assert;
			if (!bulk.warn && g.debug && g.debug.warn) bulk.warn = g.debug.warn;
			// custom-pipeline builds omit legacy `pipeline` namespace; internal builtin
			// pipeline still calls pipeline.supportsR32FloatTexture(device).
			if (!bulk.pipeline) {
				bulk.pipeline = {
					supportsR32FloatTexture: function (device) {
						try {
							return (device.getFormatFeatures(11) & (1 | 2)) === (1 | 2) && device.gfxAPI !== 6;
						} catch (e) {
							return false;
						}
					},
					supportsRGBA16HalfFloatTexture: function (device) {
						try {
							return (device.getFormatFeatures(41) & (1 | 2)) === (1 | 2);
						} catch (e) {
							return false;
						}
					}
				};
			}
			// Tree-shaken with custom-pipeline-only builds; builtin pipeline still emits these.
			if (!bulk.PipelineEventType) {
				bulk.PipelineEventType = {
					RENDER_FRAME_BEGIN: 'render-frame-begin',
					RENDER_FRAME_END: 'render-frame-end',
					RENDER_CAMERA_BEGIN: 'render-camera-begin',
					RENDER_CAMERA_END: 'render-camera-end',
					ATTACHMENT_SCALE_CAHNGED: 'attachment-scale-changed'
				};
			}
			fromClass('UITransform', 'cc.UITransform');
			fromClass('Button', 'cc.Button');
			fromClass('Widget', 'cc.Widget');
			fromClass('Canvas', 'cc.Canvas');
			fromClass('Camera', 'cc.Camera');
			fromClass('Graphics', 'cc.Graphics');
			fromClass('Label', 'cc.Label');
			fromClass('Node', 'cc.Node');
			fromClass('Component', 'cc.Component');
			fromClass('EventTouch', 'cc.EventTouch');
			bulk.cclegacy = g;
			bulk.default = g;
			exports(bulk);
		})
	};
}));
"""


def _discover_virtual_name(cocos_js_dir: Path) -> str:
    matches = sorted(cocos_js_dir.glob("_virtual_cc-*.js"))
    if not matches:
        raise FileNotFoundError(f"no _virtual_cc-*.js under {cocos_js_dir}")
    return matches[0].name


def patch_cc_js() -> None:
    if not CC_JS.parent.is_dir():
        raise FileNotFoundError(f"missing {CC_JS.parent}")
    virtual = _discover_virtual_name(CC_JS.parent)
    content = CC_JS_CONTENT.replace("_virtual_cc-DznF4pbj.js", virtual)
    CC_JS.write_text(content, encoding="utf-8", newline="\n")
    print(f"patched {CC_JS} -> {virtual}")


def patch_settings() -> None:
    import json

    if not SETTINGS.is_file():
        print(f"skip settings (missing): {SETTINGS}")
        return
    text = SETTINGS.read_bytes().decode("utf-8-sig")
    data = json.loads(text)
    data.setdefault("rendering", {})["customPipeline"] = True
    data.setdefault("splashScreen", {})["totalTime"] = 0
    SETTINGS.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("patched settings customPipeline=true totalTime=0 (utf-8 no BOM)")


def patch_application_debug_mode() -> None:
    """Hardening: application.js uses cc.DebugMode which may be missing pre-patch."""
    app = ROOT / "build" / "web-desktop" / "application.js"
    if not app.is_file():
        print(f"skip application.js (missing): {app}")
        return
    text = app.read_text(encoding="utf-8")
    old = "debugMode: true ? cc.DebugMode.INFO : cc.DebugMode.ERROR,"
    new = "debugMode: (cc.DebugMode ? cc.DebugMode.INFO : 2),"
    if old not in text:
        if "cc.DebugMode ? cc.DebugMode.INFO" in text:
            print("application.js DebugMode already hardened")
            return
        print("application.js DebugMode pattern not found (skip)")
        return
    app.write_text(text.replace(old, new, 1), encoding="utf-8", newline="\n")
    print(f"patched {app} DebugMode fallback")


def main() -> None:
    patch_cc_js()
    patch_settings()
    patch_application_debug_mode()


if __name__ == "__main__":
    main()
