#!/usr/bin/env python3
"""Generate original strategy-HUD UI textures (not copied from game assets).

Palette/layout inspired by open-source strategy UIs (Freeciv HUD density,
BosWars resource row, VibeWars toolbar+minimap, OpenHexEmpire dark tabs,
0 A.D. edge chrome) — no KOEI / 삼국지14 sprites.
"""
from __future__ import annotations

import json
import math
import uuid
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "resources" / "textures" / "ui"

GOLD = (201, 162, 39, 255)
GOLD_LT = (232, 205, 120, 255)
GOLD_DK = (140, 105, 28, 255)
PARCHMENT = (232, 217, 181, 255)
PARCHMENT_DK = (196, 172, 128, 255)
WOOD = (58, 42, 26, 255)
WOOD_DK = (26, 18, 8, 255)
INK = (26, 18, 8, 255)
BRONZE = (120, 72, 40, 255)
TEAL = (40, 110, 120, 255)
GREEN = (46, 180, 100, 255)
DARK_PANEL = (18, 22, 28, 230)


def _uuid() -> str:
    return str(uuid.uuid4())


def existing_uuid(png: Path) -> str | None:
    meta_path = png.with_suffix(".png.meta")
    if not meta_path.exists():
        return None
    try:
        data = json.loads(meta_path.read_text(encoding="utf-8"))
        uid = data.get("uuid")
        return str(uid) if uid else None
    except Exception:
        return None


def write_image_meta(png: Path, image_uuid: str) -> None:
    tex_id = "6c48a"
    sf_id = "f9941"
    w, h = Image.open(png).size
    meta = {
        "ver": "1.0.27",
        "importer": "image",
        "imported": True,
        "uuid": image_uuid,
        "files": [".json", ".png"],
        "subMetas": {
            tex_id: {
                "importer": "texture",
                "uuid": f"{image_uuid}@{tex_id}",
                "displayName": png.stem,
                "id": tex_id,
                "name": "texture",
                "userData": {
                    "wrapModeS": "clamp-to-edge",
                    "wrapModeT": "clamp-to-edge",
                    "imageUuidOrDatabaseUri": image_uuid,
                    "isUuid": True,
                    "visible": False,
                    "minfilter": "linear",
                    "magfilter": "linear",
                    "mipfilter": "none",
                    "anisotropy": 0,
                },
                "ver": "1.0.22",
                "imported": True,
                "files": [".json"],
                "subMetas": {},
            },
            sf_id: {
                "importer": "sprite-frame",
                "uuid": f"{image_uuid}@{sf_id}",
                "displayName": png.stem,
                "id": sf_id,
                "name": "spriteFrame",
                "userData": {
                    "trimThreshold": 1,
                    "rotated": False,
                    "offsetX": 0,
                    "offsetY": 0,
                    "trimX": 0,
                    "trimY": 0,
                    "width": w,
                    "height": h,
                    "rawWidth": w,
                    "rawHeight": h,
                    "borderTop": 0,
                    "borderBottom": 0,
                    "borderLeft": 0,
                    "borderRight": 0,
                    "packable": True,
                    "pixelsToUnit": 100,
                    "pivotX": 0.5,
                    "pivotY": 0.5,
                    "meshType": 0,
                    "isUuid": True,
                    "imageUuidOrDatabaseUri": f"{image_uuid}@{tex_id}",
                    "atlasUuid": "",
                    "trimType": "none",
                },
                "ver": "1.0.12",
                "imported": True,
                "files": [".json"],
                "subMetas": {},
            },
        },
        "userData": {
            "type": "sprite-frame",
            "wrapMode": "clamp-to-edge",
            "hasAlpha": True,
            "fixAlphaTransparencyArtifacts": False,
            "redirect": f"{image_uuid}@{tex_id}",
        },
    }
    png.with_suffix(".png.meta").write_text(
        json.dumps(meta, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


def make_parchment(size: int = 256) -> Image.Image:
    img = Image.new("RGBA", (size, size), PARCHMENT)
    draw = ImageDraw.Draw(img)
    for i in range(size):
        shade = 8 if (i * 37) % 11 < 3 else (-6 if (i * 19) % 7 == 0 else 0)
        col = (
            max(0, min(255, PARCHMENT[0] + shade)),
            max(0, min(255, PARCHMENT[1] + shade - 2)),
            max(0, min(255, PARCHMENT[2] + shade - 4)),
            255,
        )
        draw.line((0, i, size - 1, i), fill=col)
    for i in range(40):
        x0 = (i * 53) % size
        y0 = (i * 97) % size
        x1 = (x0 + 40 + (i % 20)) % size
        y1 = y0 + ((i % 5) - 2)
        draw.line(
            (x0, y0, x1, y1),
            fill=(PARCHMENT_DK[0], PARCHMENT_DK[1], PARCHMENT_DK[2], 55),
            width=1,
        )
    for edge in range(14):
        a = int(36 * (1 - edge / 14))
        draw.rectangle(
            (edge, edge, size - 1 - edge, size - 1 - edge),
            outline=(BRONZE[0], BRONZE[1], BRONZE[2], a),
        )
    img = img.filter(ImageFilter.GaussianBlur(radius=0.45))
    return ImageEnhance.Contrast(img).enhance(1.05)


def make_gold_frame(size: int = 256, thickness: int = 18) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    for i in range(thickness):
        t = i / max(1, thickness - 1)
        col = (
            int(GOLD_DK[0] * (1 - t) + GOLD_LT[0] * t),
            int(GOLD_DK[1] * (1 - t) + GOLD_LT[1] * t),
            int(GOLD_DK[2] * (1 - t) + GOLD_LT[2] * t),
            255,
        )
        inset = i
        draw.rounded_rectangle(
            (inset, inset, size - 1 - inset, size - 1 - inset),
            radius=max(4, 16 - i // 2),
            outline=col,
            width=1,
        )
    for cx, cy in ((28, 28), (size - 28, 28), (28, size - 28), (size - 28, size - 28)):
        draw.ellipse((cx - 5, cy - 5, cx + 5, cy + 5), fill=GOLD_LT)
        draw.ellipse((cx - 2, cy - 2, cx + 2, cy + 2), fill=GOLD_DK)
    return img


def make_thick_frame(size: int = 256) -> Image.Image:
    """Thick dual gold rim + soft drop shadow (faction card chrome)."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((14, 18, size - 6, size - 4), radius=18, fill=(0, 0, 0, 90))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=6))
    img = Image.alpha_composite(img, shadow)
    draw = ImageDraw.Draw(img)
    # Outer wood plate edge
    draw.rounded_rectangle((6, 4, size - 14, size - 16), radius=16, outline=WOOD, width=10)
    for i in range(22):
        t = i / 21
        col = (
            int(GOLD_DK[0] * (1 - t) + GOLD_LT[0] * t),
            int(GOLD_DK[1] * (1 - t) + GOLD_LT[1] * t),
            int(GOLD_DK[2] * (1 - t) + GOLD_LT[2] * t),
            255,
        )
        inset = 8 + i
        draw.rounded_rectangle(
            (inset, inset - 2, size - 10 - inset, size - 12 - inset),
            radius=max(4, 14 - i // 2),
            outline=col,
            width=1,
        )
    # Inner hairline
    draw.rounded_rectangle((32, 28, size - 36, size - 38), radius=8, outline=GOLD_LT, width=2)
    for cx, cy in ((36, 32), (size - 40, 32), (36, size - 42), (size - 40, size - 42)):
        draw.ellipse((cx - 6, cy - 6, cx + 6, cy + 6), fill=GOLD)
        draw.ellipse((cx - 2, cy - 2, cx + 2, cy + 2), fill=WOOD_DK)
    return img


def make_portrait_ring(size: int = 256) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cx = cy = size // 2
    outer = size // 2 - 2
    inner = outer - 22
    for r in range(outer, inner, -1):
        t = (outer - r) / max(1, outer - inner)
        col = (
            int(GOLD_DK[0] * (1 - t) + GOLD_LT[0] * t),
            int(GOLD_DK[1] * (1 - t) + GOLD_LT[1] * t),
            int(GOLD_DK[2] * (1 - t) + GOLD_LT[2] * t),
            255,
        )
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=col)
    draw.ellipse(
        (cx - inner + 2, cy - inner + 2, cx + inner - 2, cy + inner - 2),
        fill=(210, 190, 155, 255),
    )
    draw.ellipse((cx - 36, cy - 52, cx + 36, cy + 20), fill=INK)
    draw.ellipse((cx - 48, cy + 8, cx + 48, cy + 70), fill=WOOD)
    for a in range(0, 360, 30):
        rad = math.radians(a)
        x0 = cx + math.cos(rad) * (inner + 4)
        y0 = cy + math.sin(rad) * (inner + 4)
        x1 = cx + math.cos(rad) * (outer - 2)
        y1 = cy + math.sin(rad) * (outer - 2)
        draw.line((x0, y0, x1, y1), fill=GOLD_LT, width=2)
    return img


def make_menu_slat(w: int = 220, h: int = 52) -> Image.Image:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((0, 0, w - 1, h - 1), radius=6, fill=PARCHMENT)
    draw.rounded_rectangle((0, 0, w - 1, h - 1), radius=6, outline=GOLD, width=2)
    draw.rectangle((0, 0, 10, h - 1), fill=WOOD)
    draw.line((10, 2, 10, h - 3), fill=GOLD_LT, width=2)
    for i in range(12):
        y = 4 + i * 4
        draw.line(
            (16, y, w - 8, y),
            fill=(PARCHMENT_DK[0], PARCHMENT_DK[1], PARCHMENT_DK[2], 50),
            width=1,
        )
    return img


def make_proceed_disc(size: int = 160) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cx = cy = size // 2
    for r in range(size // 2 - 1, size // 2 - 16, -1):
        t = (size // 2 - 1 - r) / 15
        col = (
            int(GOLD_DK[0] * (1 - t) + GOLD_LT[0] * t),
            int(GOLD_DK[1] * (1 - t) + GOLD_LT[1] * t),
            int(GOLD_DK[2] * (1 - t) + GOLD_LT[2] * t),
            255,
        )
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=col, width=2)
    inner = size // 2 - 18
    draw.ellipse((cx - inner, cy - inner, cx + inner, cy + inner), fill=PARCHMENT)
    draw.ellipse((cx - inner, cy - inner, cx + inner, cy + inner), outline=GOLD_DK, width=2)
    return img


def make_dark_panel(size: int = 256) -> Image.Image:
    """OpenHexEmpire-like dark chrome for advice/log tabs."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((2, 2, size - 3, size - 3), radius=10, fill=DARK_PANEL)
    draw.rounded_rectangle((2, 2, size - 3, size - 3), radius=10, outline=(70, 90, 100, 220), width=2)
    draw.rounded_rectangle((6, 6, size - 7, size - 7), radius=8, outline=(120, 150, 140, 90), width=1)
    for i in range(0, size, 8):
        draw.line((8, i, size - 8, i), fill=(255, 255, 255, 8), width=1)
    return img


def make_rail_slot(w: int = 180, h: int = 56, selected: bool = False) -> Image.Image:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    fill = (GOLD_LT[0], GOLD_LT[1], GOLD_LT[2], 235) if selected else PARCHMENT
    draw.rounded_rectangle((0, 0, w - 1, h - 1), radius=7, fill=fill)
    draw.rectangle((0, 0, 14, h - 1), fill=WOOD if not selected else GOLD_DK)
    draw.line((14, 2, 14, h - 3), fill=GOLD_LT, width=2)
    outline = GOLD_LT if selected else GOLD
    draw.rounded_rectangle((0, 0, w - 1, h - 1), radius=7, outline=outline, width=3 if selected else 2)
    if selected:
        tip = w - 10
        mid = h // 2
        draw.polygon([(tip, mid), (tip + 10, mid - 8), (tip + 10, mid + 8)], fill=GOLD)
    # Icon well
    draw.ellipse((22, 10, 46, h - 10), fill=(40, 32, 22, 180), outline=GOLD_DK)
    return img


def make_minimap_frame(w: int = 220, h: int = 180) -> Image.Image:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((4, 4, w - 5, h - 5), radius=8, fill=(12, 18, 22, 210))
    for i in range(10):
        t = i / 9
        col = (
            int(GOLD_DK[0] * (1 - t) + GOLD_LT[0] * t),
            int(GOLD_DK[1] * (1 - t) + GOLD_LT[1] * t),
            int(GOLD_DK[2] * (1 - t) + GOLD_LT[2] * t),
            255,
        )
        draw.rounded_rectangle((i, i, w - 1 - i, h - 1 - i), radius=max(2, 8 - i // 2), outline=col, width=1)
    # Corner ticks (BosWars / VibeWars minimap chrome feel)
    for cx, cy in ((14, 14), (w - 14, 14), (14, h - 14), (w - 14, h - 14)):
        draw.rectangle((cx - 4, cy - 1, cx + 4, cy + 1), fill=GOLD_LT)
        draw.rectangle((cx - 1, cy - 4, cx + 1, cy + 4), fill=GOLD_LT)
    return img


def _icon_base(size: int = 64) -> tuple[Image.Image, ImageDraw.ImageDraw, int]:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cx = cy = size // 2
    draw.ellipse((4, 4, size - 5, size - 5), fill=(48, 36, 24, 230), outline=GOLD, width=2)
    return img, draw, cx


def make_icon_gold(size: int = 64) -> Image.Image:
    img, draw, cx = _icon_base(size)
    draw.ellipse((cx - 14, cx - 14, cx + 14, cx + 14), fill=GOLD_LT, outline=GOLD_DK, width=2)
    draw.ellipse((cx - 6, cx - 6, cx + 6, cx + 6), fill=GOLD)
    return img


def make_icon_food(size: int = 64) -> Image.Image:
    img, draw, cx = _icon_base(size)
    # Stylized grain sheaf (original)
    for dx in (-8, 0, 8):
        draw.ellipse((cx + dx - 5, cx - 16, cx + dx + 5, cx - 2), fill=GREEN)
    draw.rectangle((cx - 3, cx - 2, cx + 3, cx + 16), fill=BRONZE)
    return img


def make_icon_orders(size: int = 64) -> Image.Image:
    img, draw, cx = _icon_base(size)
    draw.rounded_rectangle((cx - 12, cx - 16, cx + 12, cx + 14), radius=3, fill=PARCHMENT, outline=GOLD_DK)
    for y in (cx - 8, cx - 1, cx + 6):
        draw.line((cx - 8, y, cx + 8, y), fill=INK, width=2)
    return img


def make_icon_cmd(kind: str, size: int = 64) -> Image.Image:
    img, draw, cx = _icon_base(size)
    if kind == "appoint":
        # Gate / home mark
        draw.polygon(
            [(cx, cx - 16), (cx + 16, cx - 2), (cx + 10, cx - 2), (cx + 10, cx + 14),
             (cx - 10, cx + 14), (cx - 10, cx - 2), (cx - 16, cx - 2)],
            fill=GOLD_LT,
            outline=GOLD_DK,
        )
    elif kind == "march":
        draw.polygon([(cx - 4, cx - 16), (cx + 14, cx), (cx - 4, cx + 16), (cx - 4, cx + 6),
                      (cx - 14, cx + 6), (cx - 14, cx - 6), (cx - 4, cx - 6)], fill=GOLD)
    elif kind == "diplo":
        draw.ellipse((cx - 16, cx - 8, cx - 2, cx + 8), outline=GOLD_LT, width=3)
        draw.ellipse((cx + 2, cx - 8, cx + 16, cx + 8), outline=TEAL, width=3)
        draw.line((cx - 4, cx, cx + 4, cx), fill=GOLD, width=2)
    elif kind == "recruit":
        draw.ellipse((cx - 8, cx - 16, cx + 8, cx - 2), fill=PARCHMENT, outline=INK)
        draw.ellipse((cx - 14, cx - 2, cx + 14, cx + 16), fill=WOOD, outline=GOLD_DK)
    elif kind == "info":
        draw.ellipse((cx - 12, cx - 14, cx + 12, cx + 14), outline=GOLD_LT, width=3)
        draw.rectangle((cx - 2, cx - 4, cx + 2, cx + 10), fill=GOLD_LT)
        draw.ellipse((cx - 3, cx - 10, cx + 3, cx - 5), fill=GOLD_LT)
    else:  # log
        draw.rounded_rectangle((cx - 12, cx - 14, cx + 12, cx + 14), radius=2, fill=PARCHMENT_DK, outline=GOLD)
        for y in (cx - 8, cx - 2, cx + 4, cx + 10):
            draw.line((cx - 8, y, cx + 8, y), fill=INK, width=1)
    return img


def save_asset(name: str, img: Image.Image) -> None:
    path = OUT / name
    img.save(path, "PNG")
    uid = existing_uuid(path) or _uuid()
    write_image_meta(path, uid)
    print(f"wrote {path} {img.size} uuid={uid}")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    ui_dir_meta = ROOT / "assets" / "resources" / "textures" / "ui.meta"
    if not ui_dir_meta.exists():
        ui_dir_meta.write_text(
            json.dumps(
                {
                    "ver": "1.2.0",
                    "importer": "directory",
                    "imported": True,
                    "uuid": _uuid(),
                    "files": [],
                    "subMetas": {},
                    "userData": {},
                },
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )

    assets: dict[str, Image.Image] = {
        "parchment_panel.png": make_parchment(256),
        "gold_frame.png": make_gold_frame(256),
        "thick_frame.png": make_thick_frame(256),
        "portrait_ring.png": make_portrait_ring(256),
        "menu_slat.png": make_menu_slat(220, 52),
        "proceed_disc.png": make_proceed_disc(160),
        "dark_panel.png": make_dark_panel(256),
        "rail_slot.png": make_rail_slot(180, 56, False),
        "rail_slot_sel.png": make_rail_slot(180, 56, True),
        "minimap_frame.png": make_minimap_frame(220, 180),
        "icon_gold.png": make_icon_gold(64),
        "icon_food.png": make_icon_food(64),
        "icon_orders.png": make_icon_orders(64),
        "icon_cmd_appoint.png": make_icon_cmd("appoint"),
        "icon_cmd_march.png": make_icon_cmd("march"),
        "icon_cmd_diplo.png": make_icon_cmd("diplo"),
        "icon_cmd_recruit.png": make_icon_cmd("recruit"),
        "icon_cmd_info.png": make_icon_cmd("info"),
        "icon_cmd_log.png": make_icon_cmd("log"),
    }
    for name, img in assets.items():
        save_asset(name, img)


if __name__ == "__main__":
    main()
