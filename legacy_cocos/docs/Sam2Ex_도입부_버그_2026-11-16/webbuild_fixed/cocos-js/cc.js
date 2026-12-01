System.register(['./_virtual_cc-DznF4pbj.js'], (function (exports) {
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
