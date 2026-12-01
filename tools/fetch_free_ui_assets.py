#!/usr/bin/env python3
"""Fetch license-cleared free UI icons/textures and composite into Sam2Ex HUD slots.

Sources (no KOEI / 삼국지14 assets):
  - Twemoji 14.0.2 PNGs (CC-BY 4.0) via jsDelivr
  - Unsplash photo (Unsplash License) for parchment wash
  - PIL originals for frames / close button / rail chrome

Writes into assets/resources/textures/ui/ preserving existing .meta UUIDs.
Attribution: docs/ui_asset_attribution.md
"""
from __future__ import annotations

import json
import ssl
import urllib.request
import uuid
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "resources" / "textures" / "ui"
TMP = ROOT / "tools" / "tmp_assets"
DOCS = ROOT / "docs" / "ui_asset_attribution.md"

GOLD = (201, 162, 39, 255)
GOLD_LT = (232, 205, 120, 255)
GOLD_DK = (140, 105, 28, 255)
PARCHMENT = (232, 217, 181, 255)
WOOD = (58, 42, 26, 255)
INK = (26, 18, 8, 255)
DARK = (18, 22, 28, 230)

TWEMOJI = {
    "coin": "1fa99",
    "rice": "1f33e",
    "scroll": "1f4dc",
    "house": "1f3e0",
    "swords": "2694",
    "handshake": "1f91d",
    "bust": "1f464",
    "info": "2139",
    "memo": "1f4dd",
    "crown": "1f451",
    "castle": "1f3f0",
    "books": "1f4da",
    "x": "274c",
}
TWEMOJI_BASE = "https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/"
UNSPLASH_PAPER = (
    "https://images.unsplash.com/photo-1516541196182-6bdb0516ed27?w=640&h=640&fit=crop"
)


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
            },
            sf_id: {
                "importer": "sprite-frame",
                "uuid": f"{image_uuid}@{sf_id}",
                "displayName": png.stem,
                "id": sf_id,
                "name": "spriteFrame",
                "userData": {
                    "trimType": "auto",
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
                    "vertices": {
                        "rawPosition": [],
                        "indexes": [],
                        "uv": [],
                        "nuv": [],
                        "minPos": {"x": 0, "y": 0, "z": 0},
                        "maxPos": {"x": 0, "y": 0, "z": 0},
                    },
                    "isUuid": True,
                    "imageUuidOrDatabaseUri": f"{image_uuid}@{tex_id}",
                    "atlasUuid": "",
                },
                "ver": "1.0.12",
                "imported": True,
                "files": [".json"],
            },
        },
        "userData": {
            "type": "sprite-frame",
            "hasAlpha": True,
            "fix": False,
        },
    }
    meta_path = png.with_suffix(".png.meta")
    meta_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")


def save_asset(name: str, img: Image.Image) -> Path:
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    img.save(path, "PNG")
    uid = existing_uuid(path) or _uuid()
    write_image_meta(path, uid)
    print(f"wrote {path.name} {img.size} uuid={uid}")
    return path


def fetch(url: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 100:
        return dest
    ctx = ssl.create_default_context()
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 Sam2ExAssetFetch/1.0"})
    with urllib.request.urlopen(req, context=ctx, timeout=45) as resp:
        dest.write_bytes(resp.read())
    return dest


def load_twemoji(name: str) -> Image.Image:
    code = TWEMOJI[name]
    path = fetch(TWEMOJI_BASE + code + ".png", TMP / "twemoji" / f"{name}.png")
    return Image.open(path).convert("RGBA")


def disc_base(size: int = 64) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.ellipse((2, 2, size - 3, size - 3), fill=(48, 36, 24, 235), outline=GOLD, width=2)
    draw.ellipse((6, 6, size - 7, size - 7), outline=GOLD_DK, width=1)
    return img


def composite_icon(emoji: Image.Image, size: int = 64) -> Image.Image:
    base = disc_base(size)
    icon = emoji.copy()
    icon.thumbnail((int(size * 0.62), int(size * 0.62)), Image.Resampling.LANCZOS)
    ox = (size - icon.width) // 2
    oy = (size - icon.height) // 2
    base.alpha_composite(icon, (ox, oy))
    return base


def make_parchment(size: int = 256) -> Image.Image:
    paper_path = TMP / "unsplash_paper.jpg"
    if not paper_path.exists():
        # may have been saved as .bin earlier
        alt = TMP / "unsplash_paper.bin"
        if alt.exists():
            paper_path = alt
        else:
            fetch(UNSPLASH_PAPER, paper_path)
    paper = Image.open(paper_path).convert("RGB")
    paper = ImageOps.fit(paper, (size, size), Image.Resampling.LANCZOS)
    paper = ImageEnhance.Color(paper).enhance(0.55)
    paper = ImageEnhance.Brightness(paper).enhance(1.15)
    paper = ImageEnhance.Contrast(paper).enhance(0.9)
    rgba = paper.convert("RGBA")
    wash = Image.new("RGBA", (size, size), (*PARCHMENT[:3], 120))
    rgba = Image.alpha_composite(rgba, wash)
    draw = ImageDraw.Draw(rgba)
    draw.rounded_rectangle((2, 2, size - 3, size - 3), radius=14, outline=GOLD, width=3)
    draw.rounded_rectangle((8, 8, size - 9, size - 9), radius=10, outline=(GOLD_LT[0], GOLD_LT[1], GOLD_LT[2], 140), width=1)
    return rgba


def make_gold_frame(size: int = 256) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    for i, col in enumerate([GOLD_DK, GOLD, GOLD_LT, GOLD]):
        inset = 2 + i
        draw.rounded_rectangle(
            (inset, inset, size - 1 - inset, size - 1 - inset),
            radius=12 - i,
            outline=col,
            width=2,
        )
    return img


def make_thick_frame(size: int = 256) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((2, 2, size - 3, size - 3), radius=12, outline=WOOD, width=10)
    draw.rounded_rectangle((8, 8, size - 9, size - 9), radius=10, outline=GOLD_DK, width=3)
    draw.rounded_rectangle((12, 12, size - 13, size - 13), radius=8, outline=GOLD_LT, width=2)
    return img


def make_dark_panel(size: int = 256) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((2, 2, size - 3, size - 3), radius=10, fill=DARK)
    draw.rounded_rectangle((2, 2, size - 3, size - 3), radius=10, outline=(70, 90, 100, 220), width=2)
    return img


def make_rail_slot(w: int = 180, h: int = 56, selected: bool = False) -> Image.Image:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    fill = (GOLD_LT[0], GOLD_LT[1], GOLD_LT[2], 235) if selected else PARCHMENT
    draw.rounded_rectangle((0, 0, w - 1, h - 1), radius=7, fill=fill)
    draw.rectangle((0, 0, 14, h - 1), fill=WOOD if not selected else GOLD_DK)
    draw.line((14, 2, 14, h - 3), fill=GOLD_LT, width=2)
    draw.rounded_rectangle((0, 0, w - 1, h - 1), radius=7, outline=GOLD_LT if selected else GOLD, width=3 if selected else 2)
    draw.ellipse((20, 8, 48, h - 8), fill=(40, 32, 22, 180), outline=GOLD_DK)
    return img


def make_minimap_frame(w: int = 220, h: int = 180) -> Image.Image:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((4, 4, w - 5, h - 5), radius=8, fill=(12, 18, 22, 210))
    for i in range(8):
        draw.rounded_rectangle((i, i, w - 1 - i, h - 1 - i), radius=max(2, 8 - i // 2), outline=GOLD if i % 2 == 0 else GOLD_DK, width=1)
    return img


def make_close_btn(size: int = 48) -> Image.Image:
    base = disc_base(size)
    try:
        x_icon = load_twemoji("x")
        x_icon.thumbnail((int(size * 0.55), int(size * 0.55)), Image.Resampling.LANCZOS)
        ox = (size - x_icon.width) // 2
        oy = (size - x_icon.height) // 2
        base.alpha_composite(x_icon, (ox, oy))
    except Exception:
        draw = ImageDraw.Draw(base)
        m = size // 3
        draw.line((m, m, size - m, size - m), fill=GOLD_LT, width=4)
        draw.line((size - m, m, m, size - m), fill=GOLD_LT, width=4)
    return base


def make_panel_header(w: int = 320, h: int = 40) -> Image.Image:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((0, 0, w - 1, h - 1), radius=8, fill=(40, 30, 18, 230))
    draw.rounded_rectangle((0, 0, w - 1, h - 1), radius=8, outline=GOLD, width=2)
    draw.line((10, h // 2, w - 10, h // 2), fill=(GOLD_DK[0], GOLD_DK[1], GOLD_DK[2], 80), width=1)
    try:
        crown = load_twemoji("crown")
        crown.thumbnail((24, 24), Image.Resampling.LANCZOS)
        img.alpha_composite(crown, (8, (h - crown.height) // 2))
    except Exception:
        pass
    return img


def make_menu_slat(w: int = 220, h: int = 52) -> Image.Image:
    return make_rail_slot(w, h, False)


def make_proceed_disc(size: int = 160) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cx = cy = size // 2
    for r, col in ((size // 2 - 2, GOLD_DK), (size // 2 - 8, GOLD), (size // 2 - 14, GOLD_LT)):
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col)
    inner = size // 2 - 22
    draw.ellipse((cx - inner, cy - inner, cx + inner, cy + inner), fill=PARCHMENT, outline=GOLD_DK, width=2)
    return img


def make_portrait_ring(size: int = 256) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cx = cy = size // 2
    draw.ellipse((8, 8, size - 9, size - 9), fill=GOLD_DK)
    draw.ellipse((18, 18, size - 19, size - 19), fill=GOLD)
    draw.ellipse((32, 32, size - 33, size - 33), fill=GOLD_LT)
    draw.ellipse((48, 48, size - 49, size - 49), fill=(196, 172, 128, 255))
    try:
        bust = load_twemoji("bust")
        bust.thumbnail((size // 2, size // 2), Image.Resampling.LANCZOS)
        img.alpha_composite(bust, ((size - bust.width) // 2, (size - bust.height) // 2 + 8))
    except Exception:
        draw.ellipse((cx - 28, cy - 40, cx + 28, cy + 10), fill=INK)
    return img


def write_attribution() -> None:
    DOCS.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "# UI 에셋 출처 (Sam2Ex)",
        "",
        "삼국지14 / KOEI 등 상용 게임 에셋은 사용하지 않습니다.",
        "",
        "| 파일 | 출처 | URL | 라이선스 | 비고 |",
        "|------|------|-----|----------|------|",
        "| `icon_gold.png` | Twemoji coin `1fa99` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 합성 |",
        "| `icon_food.png` | Twemoji rice `1f33e` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 합성 |",
        "| `icon_orders.png` | Twemoji scroll `1f4dc` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 합성 |",
        "| `icon_cmd_appoint.png` | Twemoji house `1f3e0` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 합성 |",
        "| `icon_cmd_march.png` | Twemoji swords `2694` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 합성 |",
        "| `icon_cmd_diplo.png` | Twemoji handshake `1f91d` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 합성 |",
        "| `icon_cmd_recruit.png` | Twemoji bust `1f464` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 합성 |",
        "| `icon_cmd_info.png` | Twemoji info `2139` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 합성 |",
        "| `icon_cmd_log.png` | Twemoji memo `1f4dd` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 합성 |",
        "| `icon_close.png` | Twemoji x `274c` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 패널 X 버튼 |",
        "| `panel_header.png` | Twemoji crown `1f451` + PIL bar | https://github.com/twitter/twemoji | CC-BY 4.0 | 패널 헤더 |",
        "| `icon_header_castle.png` | Twemoji castle `1f3f0` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 컨텍스트 헤더 |",
        "| `icon_header_books.png` | Twemoji books `1f4da` + PIL disc | https://github.com/twitter/twemoji | CC-BY 4.0 | 조언/정보 헤더 |",
        "| `parchment_panel.png` | Unsplash paper photo + PIL wash/frame | https://unsplash.com/photos/old-paper-1516541196182-6bdb0516ed27 | Unsplash License | 양피지 패널 |",
        "| `gold_frame.png` | PIL 자체 생성 | (local) | CC0 (프로젝트 원작) | 프레임 |",
        "| `thick_frame.png` | PIL 자체 생성 | (local) | CC0 (프로젝트 원작) | 세력 카드 |",
        "| `portrait_ring.png` | Twemoji bust + PIL ring | https://github.com/twitter/twemoji | CC-BY 4.0 | 초상 링 |",
        "| `menu_slat.png` / `rail_slot*.png` | PIL 자체 생성 | (local) | CC0 (프로젝트 원작) | 커맨드 레일 |",
        "| `proceed_disc.png` | PIL 자체 생성 | (local) | CC0 (프로젝트 원작) | 진행 버튼 |",
        "| `dark_panel.png` | PIL 자체 생성 | (local) | CC0 (프로젝트 원작) | 조언/컨텍스트 |",
        "| `minimap_frame.png` | PIL 자체 생성 | (local) | CC0 (프로젝트 원작) | 미니맵 |",
        "",
        "## Twemoji 고지",
        "",
        "Copyright 2020 Twitter, Inc and other contributors. Graphics licensed under CC-BY 4.0:",
        "https://creativecommons.org/licenses/by/4.0/",
        "",
        "## Unsplash",
        "",
        "Photo used under the Unsplash License: https://unsplash.com/license",
        "",
        "## 금지 사항 준수",
        "",
        "- 삼국지14 / KOEI 상용 에셋 미사용",
        "- 라이선스 불명 이미지 대량 덤프 없음",
        "",
    ]
    DOCS.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"wrote {DOCS}")


def main() -> None:
    TMP.mkdir(parents=True, exist_ok=True)
    # Ensure twemoji + paper available
    for name in TWEMOJI:
        load_twemoji(name)
    if not (TMP / "unsplash_paper.jpg").exists() and not (TMP / "unsplash_paper.bin").exists():
        fetch(UNSPLASH_PAPER, TMP / "unsplash_paper.jpg")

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
        "icon_gold.png": composite_icon(load_twemoji("coin")),
        "icon_food.png": composite_icon(load_twemoji("rice")),
        "icon_orders.png": composite_icon(load_twemoji("scroll")),
        "icon_cmd_appoint.png": composite_icon(load_twemoji("house")),
        "icon_cmd_march.png": composite_icon(load_twemoji("swords")),
        "icon_cmd_diplo.png": composite_icon(load_twemoji("handshake")),
        "icon_cmd_recruit.png": composite_icon(load_twemoji("bust")),
        "icon_cmd_info.png": composite_icon(load_twemoji("info")),
        "icon_cmd_log.png": composite_icon(load_twemoji("memo")),
        "icon_close.png": make_close_btn(48),
        "panel_header.png": make_panel_header(320, 40),
        "icon_header_castle.png": composite_icon(load_twemoji("castle")),
        "icon_header_books.png": composite_icon(load_twemoji("books")),
    }
    for name, img in assets.items():
        save_asset(name, img)
    write_attribution()


if __name__ == "__main__":
    main()
