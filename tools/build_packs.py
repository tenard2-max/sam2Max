#!/usr/bin/env python3
"""삼국지2EX 인물 데이터를 영걸전 Reloaded 데이터 팩(TOML)으로 변환한다.

출력 (packs/)
  sam2ex_core/      기본 팩(engine/data/base)을 잇는 공통 층
  sam2ex_history/   본편: 역사 세계      ┐
  sam2ex_myth/      확장팩: 신화 세계    │ 각각 sam2ex_core 를 잇는다.
  sam2ex_fantasy/   확장팩: 판타지 세계  │ 무장 명단 + 첫 전투 1개 + 대화극 + 캠페인
  sam2ex_modern/    확장팩: 현세         ┘

규칙
  - 무장은 7능력치(0~999)를 `abilities` 로 그대로 싣는다. 전투값은 엔진(hero_core::abilities)이 계산한다.
  - 한자명은 외부 사료로 확인된 인물(generals_history_bio.json)에게만 싣는다. 대체 인물은 빌린 정보를
    bio 에 [대체] 로 밝히고, 초상만 빌려 쓴다(한자명 칸에 남의 이름을 쓰지 않는다).
  - 초상은 기본 팩의 공개 도메인 초상(gfx/portraits)을 키로 가리킨다. 원본이 대역(stand_in)으로 표시한
    초상은 쓰지 않는다.
  - 기본 팩의 사수관 전투·대화극이 기본 팩 무장을 가리키므로, 세계 팩의 무장 명단 뒤에 기본 팩 무장을 붙인다
    (officers.toml 은 가까운 층이 통째로 바꾸기 때문).

실행: python tools/build_packs.py [--config tools/packs_config.json]
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tomllib
from dataclasses import dataclass
from pathlib import Path

import strategy_data

ROOT = Path(__file__).resolve().parents[1]
ABILITY_KEYS = (
    ("force", "무력"),
    ("intel", "지력"),
    ("politics", "정치"),
    ("charm", "매력"),
    ("magic", "법술"),
    ("science", "과학"),
    ("stamina", "내공"),
)
PORTRAIT_BLOCK = re.compile(r"^\[portraits\.(?P<key>[A-Za-z0-9_]+)\]\s*#\s*(?P<ko>\S+)\s+(?P<hanja>\S+)")
HANJA_VARIANTS = {"淩": "凌", "羣": "群", "禕": "祎"}
GENERATED_NOTE = "# 자동 생성 파일: tools/build_packs.py 로 다시 만든다. 직접 고치지 말 것."
# 공통 팩의 전략 밸런스 파일: 손으로 관리하며 변환기는 목록에만 올린다.
CORE_BALANCE_FILE = "strategy/balance.toml"


# ---------------------------------------------------------------------------
# 입력
# ---------------------------------------------------------------------------


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def toml_str(text: str) -> str:
    """TOML 기본 문자열. JSON 문자열 표기는 TOML 기본 문자열로도 유효하다."""
    return json.dumps(text, ensure_ascii=False)


def normalize_hanja(text: str) -> str:
    return "".join(HANJA_VARIANTS.get(ch, ch) for ch in text)


@dataclass(frozen=True)
class PortraitEntry:
    key: str
    korean_name: str
    hanja: str
    stand_in: bool


def parse_portrait_table(path: Path) -> list[PortraitEntry]:
    """portraits.toml 의 `[portraits.<key>]  # 한글 한자` 주석과 `stand_in = true` 를 읽는다."""
    entries: list[PortraitEntry] = []
    current: dict | None = None

    def flush() -> None:
        if current is not None:
            entries.append(PortraitEntry(**current))

    for line in path.read_text(encoding="utf-8").splitlines():
        match = PORTRAIT_BLOCK.match(line)
        if match:
            flush()
            current = {"key": match["key"], "korean_name": match["ko"], "hanja": match["hanja"], "stand_in": False}
        elif line.startswith("["):
            flush()
            current = None
        elif current is not None and re.match(r"^stand_in\s*=\s*true", line):
            current["stand_in"] = True
    flush()
    return entries


def portrait_keys_by_code(table: list[PortraitEntry], history_bio: dict[str, dict]) -> dict[int, str]:
    """확인된 인물(한글 이름 + 한자명 일치)에게 대역이 아닌 초상 키를 붙인다."""
    by_name = {entry["이름"]: (int(code), entry) for code, entry in history_bio.items()}
    keys: dict[int, str] = {}
    for item in table:
        if item.stand_in or item.korean_name not in by_name:
            continue
        code, entry = by_name[item.korean_name]
        if normalize_hanja(item.hanja) == normalize_hanja(entry["한자명"]):
            keys[code] = item.key
    return keys


# ---------------------------------------------------------------------------
# 무장 변환
# ---------------------------------------------------------------------------


def world_of(general: dict, config: dict) -> int:
    for rule in config["world_by_field"]:
        if general.get(rule["field"]):
            return rule["world"]
    return config["default_world"]


def abilities_of(general: dict) -> dict[str, int]:
    return {key: int(general[korean]) for key, korean in ABILITY_KEYS}


def class_of(general: dict, world: int, config: dict) -> str:
    job = general.get("직업", "")
    if job:
        if job not in config["job_classes"]:
            raise ValueError(f"무장 {general['무장코드']} {general['이름']}: 병종 대응이 없는 직업 `{job}`")
        return config["job_classes"][job]
    rules = config["class_without_job"]
    a = abilities_of(general)
    if world == 4 and a["science"] >= a["force"]:
        return rules["modern_science_class"]
    if (a["intel"] + a["magic"]) / 2 >= rules["strategist_ratio"] * a["force"]:
        return rules["strategist_class"]
    if a["force"] >= rules["strong_force"]:
        return rules["strong_class"]
    return rules["default_class"]


def level_of(general: dict, config: dict) -> int:
    values = abilities_of(general).values()
    mean = sum(values) / len(values)
    return config["level"]["min"] + int(mean // config["level"]["ability_mean_step"])


def origin_of(general: dict, world: int, config: dict) -> str:
    field = config["origin_field_by_world"][str(world)]
    return general.get(field) or general.get("국적") or ""


@dataclass
class OfficerOut:
    code: int
    world: int
    general: dict
    officer_id: str
    hanja: str
    portrait: str
    bio: str
    lord: bool = False

    @property
    def name(self) -> str:
        return self.general["이름"]


def officer_id(code: int) -> str:
    return f"g{code:04d}"


def bio_text(
    general: dict,
    world: int,
    config: dict,
    actual: dict | None,
    substitute: dict | None,
    history_bio: dict[str, dict],
) -> str:
    origin = origin_of(general, world, config)
    parts = [p for p in (origin and f"{origin} 출신", general.get("성별", ""), f"{general['나이']}세") if p]
    text = " · ".join(parts) + "."
    if actual:
        text += f" {actual['한자명']} ({actual['생년']}~{actual['몰년']})."
    elif substitute:
        source = history_bio[str(substitute["대체원"])]
        text += (
            f" [대체] 한자명·생몰년·초상은 능력치가 비슷한 {source['이름']}"
            f"({source['한자명']}, {source['생년']}~{source['몰년']})의 정보를 빌린 것으로, 이 인물의 실제 정보가 아니다."
        )
    return text


def build_officers(config: dict) -> list[OfficerOut]:
    generals = load_json(ROOT / config["generals"])["generals"]
    history_bio = load_json(ROOT / config["history_bio"])["bio"]
    substitutes = load_json(ROOT / config["bio_substitutes"])["map"]
    portrait_keys = portrait_keys_by_code(parse_portrait_table(ROOT / config["portrait_table"]), history_bio)

    missing_portraits = {
        entry["초상원"] for entry in substitutes.values() if entry["초상원"] is not None
    } - set(portrait_keys)
    if missing_portraits:
        raise ValueError(f"대체 매핑의 초상원에 초상 키가 없음: {sorted(missing_portraits)}")

    officers: list[OfficerOut] = []
    for general in sorted(generals, key=lambda g: g["무장코드"]):
        code = general["무장코드"]
        world = world_of(general, config)
        actual = history_bio.get(str(code))
        substitute = None if actual else substitutes.get(str(code))
        if actual:
            portrait = portrait_keys.get(code, config["fallback_portrait"])
        elif substitute and substitute["초상원"] is not None:
            portrait = portrait_keys[substitute["초상원"]]
        else:
            portrait = config["fallback_portrait"]
        officers.append(
            OfficerOut(
                code=code,
                world=world,
                general=general,
                officer_id=officer_id(code),
                hanja=actual["한자명"] if actual else "",
                portrait=portrait,
                bio=bio_text(general, world, config, actual, substitute, history_bio),
            )
        )
    return officers


def render_officer(o: OfficerOut, config: dict) -> str:
    a = abilities_of(o.general)
    abilities = ", ".join(f"{key} = {a[key]}" for key, _ in ABILITY_KEYS)
    lines = [
        "[[officer]]",
        f"id = {toml_str(o.officer_id)}",
        f"name = {toml_str(o.name)}",
    ]
    if o.hanja:
        lines.append(f"hanja = {toml_str(o.hanja)}")
    lines += [
        f"class = {toml_str(class_of(o.general, o.world, config))}",
        f"level = {level_of(o.general, config)}",
        f"abilities = {{ {abilities} }}",
    ]
    lines.append(f"portrait = {toml_str(o.portrait)}")
    if o.lord:
        lines.append("lord = true")
    lines.append(f"bio = {toml_str(o.bio)}")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# 팩 파일
# ---------------------------------------------------------------------------


def relative_dir(target: Path, start: Path) -> str:
    """`extends` 용 상대 경로 (`/` 구분)."""
    return Path(os.path.relpath(target, start)).as_posix()


def render_core_manifest(config: dict, core_dir: Path) -> str:
    core = config["core_pack"]
    base = relative_dir(ROOT / config["base_pack_dir"], core_dir)
    return "\n".join(
        [
            GENERATED_NOTE,
            f"id = {toml_str(core['id'])}",
            f"name = {toml_str(core['name'])}",
            'version = "0.1.0"',
            'authors = ["Sam2Ex contributors"]',
            'license = "CC-BY-SA-4.0 (text) / see engine CREDITS.md (media)"',
            f"description = {toml_str(core['description'])}",
            f"extends = {toml_str(base)}",
            "",
            render_extra_files([CORE_BALANCE_FILE]),
            "",
        ]
    )


@dataclass
class FirstBattle:
    battle_id: str
    commander: OfficerOut
    enemies: list[OfficerOut]
    players: list[OfficerOut]


def pick_first_battle(world_key: str, officers: list[OfficerOut], config: dict) -> FirstBattle:
    """무장코드 순 앞의 몇 명은 아군. 첫 전투이므로 적군은 나머지 중 능력치 평균이 가장 낮은 무장들이고,
    그중 가장 센 무장이 적장."""
    battle = config["first_battle"]
    enemy_count = len(battle["enemy_officer_spots"])
    players = officers[: battle["player_count"]]
    rest = officers[battle["player_count"] :]
    if len(players) < battle["player_count"] or len(rest) < enemy_count:
        raise ValueError(f"{world_key}: 첫 전투를 짤 무장이 모자람")

    def strength(o: OfficerOut) -> tuple[int, int]:
        return sum(abilities_of(o.general).values()), -o.code

    enemies = sorted(sorted(rest, key=strength)[:enemy_count], key=strength, reverse=True)
    return FirstBattle(battle_id=f"{world_key}_first", commander=enemies[0], enemies=enemies, players=players)


def load_battle_template(config: dict) -> dict:
    return tomllib.loads((ROOT / config["first_battle"]["template"]).read_text(encoding="utf-8"))


def render_battle(world: dict, fb: FirstBattle, template: dict, config: dict) -> str:
    battle = config["first_battle"]
    enemy_spots = battle["enemy_officer_spots"]
    squad_spots = [
        unit for unit in template["units"] if unit.get("side") == "enemy" and not unit.get("officer")
    ]
    deploy = template["deploy"]
    lines = [
        GENERATED_NOTE,
        "# 지도·배치 칸·보병대는 기본 팩의 사수관 전투(engine/data/base/battles/p1_sishui.toml, CC BY-SA 4.0)를 따른다.",
        "# 적 무장 자리는 tools/packs_config.json 의 enemy_officer_spots (기병도 설 수 있는 칸).",
        "",
        f"id = {toml_str(fb.battle_id)}",
        f"name = {toml_str(world['name'] + ' 첫 전투')}",
        f"location = {toml_str(world['name'])}",
        f"objective = {toml_str('적장 ' + fb.commander.name + ' 격파')}",
        'bgm = "battle"',
        'bgm_enemy = "enemy"',
        f"turn_limit = {battle['turn_limit']}",
        f"reward_gold = {battle['reward_gold']}",
        f"intro = {toml_str(world['key'] + '_intro')}",
        f"outro = {toml_str(world['key'] + '_outro')}",
        f'victory = [{{ type = "defeat_unit", target = {toml_str(fb.commander.officer_id)} }}]',
        "",
        "[map]",
        f"theme = {toml_str(template['map']['theme'])}",
        "rows = '''",
        template["map"]["rows"].rstrip("\n"),
        "'''",
        "",
        "[deploy]",
        f"max = {len(fb.players)}",
        "slots = [" + ", ".join(f"[{x}, {y}]" for x, y in deploy["slots"]) + "]",
        "",
    ]
    for index, (officer, spot) in enumerate(zip(fb.enemies, enemy_spots)):
        lines += [
            "[[units]]",
            'side = "enemy"',
            f"officer = {toml_str(officer.officer_id)}",
            f"level = {spot['level']}",
            f"pos = [{spot['pos'][0]}, {spot['pos'][1]}]",
            f"ai = {toml_str(spot['ai'])}",
        ]
        if index == 0:
            lines.append("commander = true")
        lines.append("")
    for spot in squad_spots:
        lines += [
            "[[units]]",
            'side = "enemy"',
            f"name = {toml_str(spot['name'])}",
            f"class = {toml_str(spot['class'])}",
            f"level = {spot['level']}",
            f"pos = [{spot['pos'][0]}, {spot['pos'][1]}]",
            f"ai = {toml_str(spot['ai'])}",
            "",
        ]
    return "\n".join(lines)


def render_drama(world: dict, fb: FirstBattle) -> str:
    key = world["key"]
    lord, commander = fb.players[0], fb.commander
    return "\n".join(
        [
            GENERATED_NOTE,
            "",
            f"== {key}_opening",
            "@bg black",
            "@bgm title",
            f"@title {world['name']}",
            f"@narr 삼국지2EX {world['role']} — {world['name']}.",
            f"@narr {lord.name}의 군세가 첫 싸움에 나선다.",
            "",
            f"== {key}_intro",
            f"@show {commander.officer_id} right",
            f"{commander.officer_id}: 여기를 지나가려거든 나를 꺾고 가라!",
            f"@show {lord.officer_id} left",
            f"{lord.officer_id}: 길을 막는다면 물리칠 뿐이다. 모두 나아가라!",
            "@hide all",
            f"@narr 【적장 {commander.name} 격파 시 승리 · {lord.name} 퇴각 시 패배】",
            "",
            f"== {key}_outro",
            f"@show {lord.officer_id} left",
            f"{lord.officer_id}: 첫 싸움은 우리가 이겼다. 다음 싸움을 준비하자.",
            "@hide all",
            "",
        ]
    )


def render_campaign(world: dict, fb: FirstBattle, config: dict) -> str:
    key = world["key"]
    battle = config["first_battle"]
    shop = ", ".join(toml_str(item) for item in battle["shop"])
    starting = ", ".join(toml_str(o.officer_id) for o in fb.players)
    return "\n".join(
        [
            GENERATED_NOTE,
            f"title = {toml_str(world['name'])}",
            f"start = {toml_str(key + '_opening')}",
            f"starting_officers = [{starting}]",
            f"starting_gold = {battle['starting_gold']}",
            "",
            "[[node]]",
            'type = "drama"',
            f"id = {toml_str(key + '_opening')}",
            f"scene = {toml_str(key + '_opening')}",
            f"next = {toml_str(key + '_camp')}",
            "",
            "[[node]]",
            'type = "camp"',
            f"id = {toml_str(key + '_camp')}",
            f"title = {toml_str(world['name'] + ' — 출진 준비')}",
            f"shop = [{shop}]",
            f"battle = {toml_str(fb.battle_id)}",
            f"next = {toml_str(key + '_battle')}",
            "",
            "[[node]]",
            'type = "battle"',
            f"id = {toml_str(key + '_battle')}",
            f"battle = {toml_str(fb.battle_id)}",
            f"next = {toml_str(key + '_end')}",
            "",
            "[[node]]",
            'type = "ending"',
            f"id = {toml_str(key + '_end')}",
            f"title = {toml_str(world['name'] + ' 첫 전투 완료')}",
            "",
        ]
    )


def render_extra_files(paths: list[str]) -> str:
    """전략 데이터처럼 엔진이 읽어 두기만 하는 파일 목록 (pack.toml 의 extra_files)."""
    return f"extra_files = [{', '.join(toml_str(p) for p in paths)}]"


def render_world_manifest(
    world: dict, config: dict, world_dir: Path, core_dir: Path, battle_id: str, extra_files: list[str]
) -> str:
    return "\n".join(
        [
            GENERATED_NOTE,
            f"id = {toml_str(world['pack_id'])}",
            f"name = {toml_str('삼국지2EX ' + world['role'] + ': ' + world['name'])}",
            'version = "0.1.0"',
            'authors = ["Sam2Ex contributors"]',
            'license = "CC-BY-SA-4.0 (text) / see engine CREDITS.md (media)"',
            f"description = {toml_str(world['name'] + ' 무장 명단과 첫 전투')}",
            f"extends = {toml_str(relative_dir(core_dir, world_dir))}",
            "",
            'officers = "officers.toml"',
            'campaign = "campaign.toml"',
            f'battles = ["battles/{battle_id}.toml"]',
            f'dramas = ["dramas/{world["key"]}.drama"]',
            render_extra_files(extra_files),
            "",
        ]
    )


def render_officers_file(world: dict, officers: list[OfficerOut], base_officers_text: str, config: dict) -> str:
    body = "\n\n".join(render_officer(o, config) for o in officers)
    return "\n".join(
        [
            GENERATED_NOTE,
            f"# {world['name']} 무장 {len(officers)}명 (개발요건서/generals_all_3000.json).",
            "",
            body,
            "",
            "# " + "=" * 98,
            "# 기본 팩 무장 (engine/data/base/officers.toml, CC BY-SA 4.0): 기본 팩의 사수관 전투·대화극이 가리킨다.",
            "# " + "=" * 98,
            "",
            base_officers_text,
        ]
    )


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def build(config: dict) -> dict[str, int]:
    packs_dir = ROOT / config["packs_dir"]
    core_dir = packs_dir / config["core_pack"]["id"]
    write(core_dir / "pack.toml", render_core_manifest(config, core_dir))

    officers = build_officers(config)
    base_officers_text = (ROOT / config["base_pack_dir"] / "officers.toml").read_text(encoding="utf-8")
    template = load_battle_template(config)
    counts: dict[str, int] = {}
    for world in config["worlds"]:
        world_officers = [o for o in officers if o.world == world["id"]]
        fb = pick_first_battle(world["key"], world_officers, config)
        fb.players[0].lord = True
        world_dir = packs_dir / world["pack_id"]
        strategy_files = strategy_data.build_world_strategy(
            world, [o.general for o in world_officers], {o.officer_id for o in world_officers}, config, ROOT
        )
        extra_files = [f"strategy/{name}" for name in strategy_files]
        write(
            world_dir / "pack.toml",
            render_world_manifest(world, config, world_dir, core_dir, fb.battle_id, extra_files),
        )
        write(world_dir / "officers.toml", render_officers_file(world, world_officers, base_officers_text, config))
        write(world_dir / "campaign.toml", render_campaign(world, fb, config))
        write(world_dir / "battles" / f"{fb.battle_id}.toml", render_battle(world, fb, template, config))
        write(world_dir / "dramas" / f"{world['key']}.drama", render_drama(world, fb))
        for path, text in zip(extra_files, strategy_files.values()):
            write(world_dir / path, text)
        counts[world["pack_id"]] = len(world_officers)
    return counts


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="인물 데이터를 영걸전 Reloaded 팩으로 변환")
    parser.add_argument("--config", default=str(ROOT / "tools" / "packs_config.json"))
    args = parser.parse_args(argv)
    counts = build(load_json(Path(args.config)))
    for pack_id, count in counts.items():
        print(f"{pack_id}: 무장 {count}명")
    print(f"합계 {sum(counts.values())}명")
    return 0


if __name__ == "__main__":
    sys.exit(main())
