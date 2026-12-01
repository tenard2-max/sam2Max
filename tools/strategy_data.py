"""전략 계층 데이터: 세계 팩의 strategy/cities.toml 과 strategy/scenario.toml 을 만든다.

도시 DB(개발요건서/cities_all.json)에는 좌표와 인접 정보가 없다. 그래서
  1. 국가마다 지도 위 사각형을 정하고(설정에 없으면 격자로 나눔), 그 안을 지역별로 다시 나눠
     도시를 고르게 흩어 놓는다. 흩어 놓는 흔들림은 도시코드의 해시로 정해 매번 같은 결과가 나온다.
  2. 각 도시를 가장 가까운 도시 몇 곳과 잇고(양방향), 떨어진 덩어리가 있으면 가장 가까운 두 도시를
     이어 전체가 하나로 이어지게 한다.
결과는 TOML 로 나오므로 나중에 손으로 고칠 수 있다(다시 생성하면 덮어쓴다).

시나리오는 개발요건서/scenario_world{1,2,3}_default.json 을 옮기고, 현세는 무장의 `소속`으로
세력을 나눠 만든다(세력마다 도시 1곳, 군주는 매력이 가장 높은 무장).
"""

from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass
from pathlib import Path

GRADES = {"대도시": "large", "중도시": "medium", "소도시": "small"}


def toml_str(text: str) -> str:
    return json.dumps(text, ensure_ascii=False)


def officer_id(code: int) -> str:
    return f"g{code:04d}"


# ---------------------------------------------------------------------------
# 지도 배치
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Rect:
    x: float
    y: float
    w: float
    h: float


def grid_cells(rect: Rect, count: int) -> list[Rect]:
    """rect 를 count 칸 이상의 격자로 나눈 앞 count 칸 (행 우선)."""
    cols = max(1, math.ceil(math.sqrt(count * rect.w / max(rect.h, 1))))
    rows = max(1, math.ceil(count / cols))
    cw, ch = rect.w / cols, rect.h / rows
    return [Rect(rect.x + (i % cols) * cw, rect.y + (i // cols) * ch, cw, ch) for i in range(count)]


def jitter(code: str, salt: str) -> float:
    """도시코드에서 정해지는 -0.5..0.5 의 값 (실행마다 같다)."""
    digest = hashlib.sha256(f"{code}:{salt}".encode()).digest()
    return int.from_bytes(digest[:4], "big") / 0xFFFFFFFF - 0.5


def ordered_unique(values: list[str]) -> list[str]:
    return list(dict.fromkeys(values))


def treemap(rect: Rect, weights: list[tuple[str, int]]) -> dict[str, Rect]:
    """rect 를 무게(도시 수)에 비례한 넓이로 나눈다. 순서를 지키며 반씩 갈라 긴 변을 자른다."""
    if len(weights) == 1:
        return {weights[0][0]: rect}
    total = sum(w for _, w in weights)
    running, split = 0, 1
    for index, (_, w) in enumerate(weights[:-1], start=1):
        running += w
        split = index
        if running * 2 >= total:
            break
    head, tail = weights[:split], weights[split:]
    share = sum(w for _, w in head) / total
    if rect.w >= rect.h:
        first = Rect(rect.x, rect.y, rect.w * share, rect.h)
        second = Rect(rect.x + first.w, rect.y, rect.w - first.w, rect.h)
    else:
        first = Rect(rect.x, rect.y, rect.w, rect.h * share)
        second = Rect(rect.x, rect.y + first.h, rect.w, rect.h - first.h)
    return {**treemap(first, head), **treemap(second, tail)}


def layout_cities(cities: list[dict], size: tuple[int, int], country_rects: dict[str, list[float]]) -> dict[str, tuple[int, int]]:
    """도시코드 → 지도 좌표. 국가 사각형 → 지역 칸 → 도시 칸 순으로, 도시 수에 비례한 넓이로 나눈다."""
    world = Rect(0, 0, size[0], size[1])
    countries = ordered_unique([c["국가"] for c in cities])
    unplaced = [(name, sum(1 for c in cities if c["국가"] == name)) for name in countries if name not in country_rects]
    auto_rects = treemap(world, unplaced) if unplaced else {}
    positions: dict[str, tuple[int, int]] = {}
    for country in countries:
        rect = Rect(*country_rects[country]) if country in country_rects else auto_rects[country]
        in_country = [c for c in cities if c["국가"] == country]
        regions = ordered_unique([c.get("지역") or country for c in in_country])
        counts = [(r, sum(1 for c in in_country if (c.get("지역") or country) == r)) for r in regions]
        for region, cell in treemap(rect, counts).items():
            members = [c for c in in_country if (c.get("지역") or country) == region]
            for city, slot in zip(members, grid_cells(cell, len(members))):
                code = city["도시코드"]
                x = slot.x + slot.w * (0.5 + 0.6 * jitter(code, "x"))
                y = slot.y + slot.h * (0.5 + 0.6 * jitter(code, "y"))
                positions[code] = (round(x), round(y))
    return positions


def distance(a: tuple[int, int], b: tuple[int, int]) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def connect_cities(positions: dict[str, tuple[int, int]], nearest: int) -> dict[str, set[str]]:
    """가장 가까운 `nearest` 곳과 양방향으로 잇고, 떨어진 덩어리는 가장 가까운 쌍으로 잇는다."""
    codes = sorted(positions)
    links: dict[str, set[str]] = {code: set() for code in codes}
    for code in codes:
        others = sorted((c for c in codes if c != code), key=lambda c: (distance(positions[code], positions[c]), c))
        for other in others[:nearest]:
            links[code].add(other)
            links[other].add(code)

    def components() -> list[set[str]]:
        seen: set[str] = set()
        groups = []
        for start in codes:
            if start in seen:
                continue
            group, stack = set(), [start]
            while stack:
                node = stack.pop()
                if node in group:
                    continue
                group.add(node)
                stack.extend(links[node] - group)
            seen |= group
            groups.append(group)
        return groups

    groups = components()
    while len(groups) > 1:
        first, rest = groups[0], set().union(*groups[1:])
        a, b = min(
            ((a, b) for a in first for b in rest),
            key=lambda pair: (distance(positions[pair[0]], positions[pair[1]]), pair),
        )
        links[a].add(b)
        links[b].add(a)
        groups = components()
    return links


# ---------------------------------------------------------------------------
# 도시 파일
# ---------------------------------------------------------------------------


def initial_farming(city: dict, rules: dict) -> int:
    value = rules["grade_default"][city["등급"]]
    if rules["agri_keyword"] in (city.get("주산업") or ""):
        value += rules["agri_bonus"]
    return min(value, 999)


def render_cities(world: dict, cities: list[dict], config: dict) -> str:
    strategy = config["strategy"]
    rects = strategy["map"]["country_rects"].get(str(world["id"]), {})
    positions = layout_cities(cities, tuple(strategy["map"]["size"]), rects)
    links = connect_cities(positions, strategy["map"]["nearest"])
    lines = [
        "# 자동 생성 파일: tools/build_packs.py 로 다시 만든다.",
        f"# {world['name']} 도시 {len(cities)}곳 (개발요건서/cities_all.json). 인구는 만 명, 방어·상업·농업은 0~999.",
        "# pos(지도 좌표)와 neighbors(인접 도시)는 국가·지역으로 묶어 자동으로 만든 값이다.",
        f"map_size = [{strategy['map']['size'][0]}, {strategy['map']['size'][1]}]",
        "",
    ]
    for city in cities:
        code = city["도시코드"]
        x, y = positions[code]
        neighbors = ", ".join(toml_str(n) for n in sorted(links[code]))
        lines += [
            "[[city]]",
            f"id = {toml_str(code)}",
            f"name = {toml_str(city['이름'])}",
            f"country = {toml_str(city['국가'])}",
            f"region = {toml_str(city.get('지역') or city['국가'])}",
            f"grade = {toml_str(GRADES[city['등급']])}",
            f"industry = {toml_str(city.get('주산업') or '농업')}",
            f"population = {city['인구']}",
            f"farming = {initial_farming(city, strategy['farming'])}",
            f"commerce = {city['상업']}",
            f"defense = {city['방어']}",
            f"pos = [{x}, {y}]",
            f"neighbors = [{neighbors}]",
            "",
        ]
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# 시나리오 파일
# ---------------------------------------------------------------------------


@dataclass
class Scenario:
    scenario_id: str
    title: str
    world: int
    factions: list[dict]  # {id, name, leader}
    garrisons: list[dict]  # {city, faction, officers}


def scenario_from_json(data: dict) -> Scenario:
    return Scenario(
        scenario_id=data["scenario_id"],
        title=data["title"],
        world=data["world"],
        factions=[{"id": f["id"], "name": f["name"], "leader": officer_id(f["leader_code"])} for f in data["factions"]],
        garrisons=[
            {"city": a["city_code"], "faction": a["faction"], "officers": [officer_id(c) for c in a["generals"]]}
            for a in data["city_assignments"]
        ],
    )


def modern_scenario(generals: list[dict], cities: list[dict], spec: dict) -> Scenario:
    """`소속`마다 세력 하나. 능력치 합이 큰 세력부터 인구가 많은 도시를 받는다."""
    groups: dict[str, list[dict]] = {}
    for g in sorted(generals, key=lambda g: g["무장코드"]):
        if g.get("소속"):
            groups.setdefault(g["소속"], []).append(g)
    if len(groups) > len(cities):
        raise ValueError(f"현세: 소속 {len(groups)}개가 도시 {len(cities)}곳보다 많음")

    def total(members: list[dict]) -> int:
        return sum(g[k] for g in members for k in ("무력", "지력", "정치", "매력", "법술", "과학", "내공"))

    ranked = sorted(groups.items(), key=lambda item: (-total(item[1]), item[0]))
    by_population = sorted(cities, key=lambda c: (-c["인구"], c["도시코드"]))
    factions, garrisons = [], []
    for index, ((name, members), city) in enumerate(zip(ranked, by_population), start=1):
        faction_id = f"f{index:02d}"
        leader = min(members, key=lambda g: (-g["매력"], g["무장코드"]))
        factions.append({"id": faction_id, "name": name, "leader": officer_id(leader["무장코드"])})
        garrisons.append(
            {"city": city["도시코드"], "faction": faction_id, "officers": [officer_id(g["무장코드"]) for g in members]}
        )
    return Scenario(spec["id"], spec["title"], 4, factions, garrisons)


def check_scenario(s: Scenario, city_codes: set[str], officer_ids: set[str]) -> None:
    """Rust 쪽에서도 검사하지만, 변환 단계에서 원인 데이터를 바로 알 수 있게 미리 본다."""
    faction_ids = {f["id"] for f in s.factions}
    placed: dict[str, str] = {}
    for g in s.garrisons:
        if g["city"] not in city_codes:
            raise ValueError(f"{s.scenario_id}: 없는 도시 {g['city']}")
        if g["faction"] not in faction_ids:
            raise ValueError(f"{s.scenario_id}: 없는 세력 {g['faction']}")
        for officer in g["officers"]:
            if officer not in officer_ids:
                raise ValueError(f"{s.scenario_id}: 이 세계에 없는 무장 {officer}")
            if officer in placed:
                raise ValueError(f"{s.scenario_id}: 무장 {officer} 가 두 도시에 배치됨")
            placed[officer] = g["faction"]
    for f in s.factions:
        if placed.get(f["leader"]) != f["id"]:
            raise ValueError(f"{s.scenario_id}: 세력 {f['id']} 군주 {f['leader']} 가 자기 세력 도시에 없음")


def render_scenario(s: Scenario, colors: list[str]) -> str:
    lines = [
        "# 자동 생성 파일: tools/build_packs.py 로 다시 만든다.",
        "# 배치되지 않은 이 세계의 무장은 모두 재야(등용 대상)로 시작한다.",
        f"id = {toml_str(s.scenario_id)}",
        f"title = {toml_str(s.title)}",
        f"world = {s.world}",
        "",
    ]
    for index, f in enumerate(s.factions):
        lines += [
            "[[faction]]",
            f"id = {toml_str(f['id'])}",
            f"name = {toml_str(f['name'])}",
            f"leader = {toml_str(f['leader'])}",
            f"color = {toml_str(colors[index % len(colors)])}",
            "",
        ]
    for g in s.garrisons:
        officers = ", ".join(toml_str(o) for o in g["officers"])
        lines += [
            "[[garrison]]",
            f"city = {toml_str(g['city'])}",
            f"faction = {toml_str(g['faction'])}",
            f"officers = [{officers}]",
            "",
        ]
    return "\n".join(lines)


def build_world_strategy(world: dict, generals: list[dict], officer_ids: set[str], config: dict, root: Path) -> dict[str, str]:
    """세계 하나의 strategy/ 파일 내용 (파일 이름 → 텍스트)."""
    strategy = config["strategy"]
    all_cities = json.loads((root / strategy["cities"]).read_text(encoding="utf-8"))["cities"]
    cities = [c for c in all_cities if c["도시코드"].startswith(f"W{world['id']}-")]
    source = strategy["scenarios"].get(str(world["id"]))
    if source:
        scenario = scenario_from_json(json.loads((root / source).read_text(encoding="utf-8")))
    else:
        world_generals = [g for g in generals if officer_id(g["무장코드"]) in officer_ids]
        scenario = modern_scenario(world_generals, cities, strategy["modern_scenario"])
    check_scenario(scenario, {c["도시코드"] for c in cities}, officer_ids)
    return {
        "cities.toml": render_cities(world, cities, config),
        "scenario.toml": render_scenario(scenario, strategy["faction_colors"]),
    }
