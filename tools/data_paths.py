#!/usr/bin/env python3
"""Resolve Sam2Ex data JSON locations across root / 개발요건서 / assets.

Search order (per file):
  1) Explicit CLI override (if provided)
  2) Repository root (if the file exists there)
  3) 개발요건서/ (authoritative originals when present)
  4) assets/resources/data/ (runtime; scenarios under scenarios/)

Used by validate_data.py and copy_data_to_assets.py.
"""

from __future__ import annotations

import argparse
import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REQ_DIR = ROOT / "개발요건서"
ASSETS_DATA = ROOT / "assets" / "resources" / "data"
ASSETS_SCENARIOS = ASSETS_DATA / "scenarios"

GENERALS_NAME = "generals_all_3000.json"
CITIES_NAME = "cities_all.json"
# 선택 데이터: 원본(개발요건서)에 있을 때만 assets로 복사한다 (tools/build_history_bio.py 산출물)
HISTORY_BIO_NAME = "generals_history_bio.json"
SUBSTITUTE_BIO_NAME = "generals_bio_substitutes.json"
SCENARIO_NAMES = (
    "scenario_world1_default.json",
    "scenario_world2_default.json",
    "scenario_world3_default.json",
)


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _first_existing(candidates: list[Path]) -> Path | None:
    for path in candidates:
        if path is not None and path.exists() and path.is_file():
            return path
    return None


def resolve_generals(cli: Path | None = None) -> Path | None:
    return _first_existing(
        [
            cli,
            ROOT / GENERALS_NAME,
            REQ_DIR / GENERALS_NAME,
            ASSETS_DATA / GENERALS_NAME,
        ]
    )


def resolve_cities(cli: Path | None = None) -> Path | None:
    return _first_existing(
        [
            cli,
            ROOT / CITIES_NAME,
            REQ_DIR / CITIES_NAME,
            ASSETS_DATA / CITIES_NAME,
        ]
    )


def resolve_scenario(name: str, cli: Path | None = None) -> Path | None:
    return _first_existing(
        [
            cli,
            ROOT / name,
            REQ_DIR / name,
            ASSETS_SCENARIOS / name,
        ]
    )


def resolve_copy_source(name: str, *, is_scenario: bool) -> Path | None:
    """Prefer authoring originals (root → 개발요건서). Never treat assets as copy source."""
    candidates = [ROOT / name, REQ_DIR / name]
    return _first_existing(candidates)


def copy_dest(name: str, *, is_scenario: bool) -> Path:
    if is_scenario:
        return ASSETS_SCENARIOS / name
    return ASSETS_DATA / name


def hash_mismatch_warnings(
    chosen: Path,
    siblings: list[Path],
) -> list[str]:
    """Warn when multiple copies of the same logical file disagree."""
    if not chosen.exists():
        return []
    chosen_hash = file_sha256(chosen)
    warnings: list[str] = []
    for other in siblings:
        if other is None or not other.exists() or other.resolve() == chosen.resolve():
            continue
        other_hash = file_sha256(other)
        if other_hash != chosen_hash:
            warnings.append(
                f"hash mismatch: {chosen.relative_to(ROOT)} "
                f"!= {other.relative_to(ROOT)} "
                f"({chosen_hash[:12]}… vs {other_hash[:12]}…)"
            )
    return warnings


def generals_siblings(chosen: Path) -> list[Path]:
    return [ROOT / GENERALS_NAME, REQ_DIR / GENERALS_NAME, ASSETS_DATA / GENERALS_NAME]


def cities_siblings(chosen: Path) -> list[Path]:
    return [ROOT / CITIES_NAME, REQ_DIR / CITIES_NAME, ASSETS_DATA / CITIES_NAME]


def scenario_siblings(name: str, chosen: Path) -> list[Path]:
    return [ROOT / name, REQ_DIR / name, ASSETS_SCENARIOS / name]


def add_path_cli_args(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--generals",
        type=Path,
        default=None,
        help="Override path to generals_all_3000.json",
    )
    parser.add_argument(
        "--cities",
        type=Path,
        default=None,
        help="Override path to cities_all.json",
    )
    parser.add_argument(
        "--scenario-dir",
        type=Path,
        default=None,
        help="Directory containing scenario_world*_default.json (optional)",
    )
    parser.add_argument(
        "--data-root",
        type=Path,
        default=None,
        help="Directory that contains generals/cities JSON (and optionally scenarios/)",
    )


def resolve_all_from_args(args: argparse.Namespace) -> dict[str, Path | None]:
    """Resolve generals, cities, and three scenarios from CLI + fallbacks."""
    data_root: Path | None = args.data_root
    scenario_dir: Path | None = args.scenario_dir
    if data_root is not None and scenario_dir is None:
        nested = data_root / "scenarios"
        scenario_dir = nested if nested.is_dir() else data_root

    generals_cli = args.generals
    cities_cli = args.cities
    if data_root is not None:
        if generals_cli is None:
            generals_cli = data_root / GENERALS_NAME
        if cities_cli is None:
            cities_cli = data_root / CITIES_NAME

    generals = resolve_generals(generals_cli)
    cities = resolve_cities(cities_cli)

    scenarios: dict[str, Path | None] = {}
    for name in SCENARIO_NAMES:
        cli = (scenario_dir / name) if scenario_dir is not None else None
        scenarios[name] = resolve_scenario(name, cli)

    return {
        "generals": generals,
        "cities": cities,
        **scenarios,
    }
