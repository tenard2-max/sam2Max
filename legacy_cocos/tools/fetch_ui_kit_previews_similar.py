#!/usr/bin/env python3
"""Fetch 5 more UI kit previews similar to Kenney Fantasy UI Borders."""
from __future__ import annotations

import os
import re
import urllib.request

OUT = os.path.join(os.path.dirname(__file__), "..", "build", "logs", "ui_kit_previews_borders")
UA = {"User-Agent": "Mozilla/5.0 (compatible; Sam2ExPreviewBot/1.0)"}

KITS = [
    (
        "B1_flare_windows",
        ["https://opengameart.org/content/flare-windows"],
    ),
    (
        "B2_flare_buttons",
        ["https://opengameart.org/content/flare-buttons"],
    ),
    (
        "B3_fantasy_ui_box",
        ["https://opengameart.org/content/fantasy-ui-box"],
    ),
    (
        "B4_pixelkiln_oakheart",
        ["https://z3er1n.itch.io/ui-pack-free-sample"],
    ),
    (
        "B5_chotto_ui_borders",
        ["https://chottoinc.itch.io/ui-borders-pixel-art"],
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
        r'(https://img\.itch\.zone/[^"\s]+)',
        r'(https://opengameart\.org/sites/default/files/styles/medium/public/[^"\s]+\.(?:png|jpg|jpeg|webp))',
        r'(https://opengameart\.org/sites/default/files/[^"\s]+\.(?:png|jpg|jpeg|webp))',
    ]
    for pat in patterns:
        m = re.search(pat, html, re.I)
        if m:
            cand = m.group(1)
            if cand.startswith("//"):
                cand = "https:" + cand
            # prefer larger previews over tiny icons
            return cand
    return None


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    for name, urls in KITS:
        ok = False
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
                path = os.path.join(OUT, name + ext)
                with open(path, "wb") as f:
                    f.write(data)
                print(f"saved {path} ({len(data)})")
                ok = True
                break
            except Exception as exc:
                print(f"{name}: ERR {url} -> {exc}")
        if not ok:
            print(f"FAIL {name}")
    print("done")


if __name__ == "__main__":
    main()
