#!/usr/bin/env python3
"""Download preview images for 5 open-license UI kits (for user review)."""
from __future__ import annotations

import os
import re
import urllib.request

OUT = os.path.join(os.path.dirname(__file__), "..", "build", "logs", "ui_kit_previews")
UA = {"User-Agent": "Mozilla/5.0 (compatible; Sam2ExPreviewBot/1.0)"}

KITS = [
    (
        "01_kenney_ui_pack",
        [
            "https://kenney.nl/assets/ui-pack",
            "https://opengameart.org/content/ui-pack",
        ],
    ),
    (
        "02_kenney_fantasy_borders",
        [
            "https://kenney.nl/assets/fantasy-ui-borders",
            "https://opengameart.org/content/fantasy-ui-borders",
        ],
    ),
    (
        "03_kenney_rpg_ui",
        [
            "https://opengameart.org/content/ui-pack-rpg-extension",
            "https://kenney.nl/assets/ui-pack-rpg-expansion",
        ],
    ),
    (
        "04_pzuh_fantasy_gui",
        [
            "https://opengameart.org/content/free-fantasy-game-gui",
            "https://pzuh.itch.io/free-fantasy-game-gui",
        ],
    ),
    (
        "05_kestrelwick_pixel_ui",
        [
            "https://kestrelwick.itch.io/kestrelwick-pixel-ui-kit",
        ],
    ),
]


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=45) as resp:
        return resp.read()


def find_image(html: str) -> str | None:
    patterns = [
        r'property="og:image"\s+content="([^"]+)"',
        r'content="([^"]+)"\s+property="og:image"',
        r'property=\'og:image\'\s+content=\'([^\']+)\'',
        r'<meta[^>]+content="(https://[^"]+\.(?:png|jpg|jpeg|webp)[^"]*)"[^>]+property="og:image"',
        r'(https://img\.itch\.zone/[^"\s]+)',
        r'(https://kenney\.nl/media/[^"\s]+\.(?:png|jpg|webp))',
        r'(https://opengameart\.org/sites/default/files/[^"\s]+\.(?:png|jpg|jpeg|webp))',
    ]
    for pat in patterns:
        m = re.search(pat, html, re.I)
        if m:
            cand = m.group(1)
            if cand.startswith("//"):
                cand = "https:" + cand
            return cand
    return None


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    for name, urls in KITS:
        saved = False
        for url in urls:
            try:
                html = fetch(url).decode("utf-8", "ignore")
                cand = find_image(html)
                if not cand:
                    print(f"{name}: no image in {url}")
                    continue
                print(f"{name}: {cand}")
                data = fetch(cand)
                ext = ".png"
                if data[:3] == b"\xff\xd8\xff" or cand.lower().endswith((".jpg", ".jpeg")):
                    ext = ".jpg"
                elif cand.lower().endswith(".webp") or data[:4] == b"RIFF":
                    ext = ".webp"
                path = os.path.join(OUT, name + ext)
                with open(path, "wb") as f:
                    f.write(data)
                print(f"saved {path} ({len(data)} bytes)")
                saved = True
                break
            except Exception as exc:
                print(f"{name}: ERR {url} -> {exc}")
        if not saved:
            print(f"FAIL {name}")
    print("done")


if __name__ == "__main__":
    main()
