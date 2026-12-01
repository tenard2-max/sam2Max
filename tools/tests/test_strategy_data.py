"""tools/strategy_data.py 단위 테스트.  실행: python -m unittest discover -s tools/tests"""

from __future__ import annotations

import math
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import strategy_data as sd  # noqa: E402


class TreemapTest(unittest.TestCase):
    def test_areas_follow_weights_and_cover_the_rect(self):
        rect = sd.Rect(0, 0, 100, 60)
        cells = sd.treemap(rect, [("a", 3), ("b", 1), ("c", 2)])
        total = sum(c.w * c.h for c in cells.values())
        self.assertAlmostEqual(total, rect.w * rect.h)
        self.assertAlmostEqual(cells["a"].w * cells["a"].h, total / 2)
        self.assertAlmostEqual(cells["b"].w * cells["b"].h, total / 6)


class ConnectTest(unittest.TestCase):
    def test_links_are_symmetric_and_join_far_groups(self):
        # 두 덩어리: 왼쪽 셋, 멀리 오른쪽 둘
        positions = {"a": (0, 0), "b": (10, 0), "c": (0, 10), "d": (500, 0), "e": (510, 0)}
        links = sd.connect_cities(positions, nearest=1)
        for code, neighbours in links.items():
            self.assertNotIn(code, neighbours)
            for n in neighbours:
                self.assertIn(code, links[n])
        reached, queue = {"a"}, ["a"]
        while queue:
            for n in links[queue.pop()]:
                if n not in reached:
                    reached.add(n)
                    queue.append(n)
        self.assertEqual(reached, set(positions))
        # 두 덩어리는 가장 가까운 쌍(b–d)으로 이어진다
        self.assertIn("d", links["b"])

    def test_cut_and_added_routes(self):
        positions = {"a": (0, 0), "b": (10, 0), "c": (20, 0), "d": (500, 0)}
        links = sd.connect_cities(positions, nearest=1, cut={frozenset("ab")}, add={frozenset("ac")})
        self.assertNotIn("b", links["a"])
        self.assertIn("c", links["a"])
        # 덩어리를 이을 때도 끊은 쌍은 다시 잇지 않는다
        self.assertIn("b", links["c"])
        self.assertIn("d", links["c"])


CITIES = [{"도시코드": "W1-001", "이름": "낙양", "국가": "중국"}, {"도시코드": "W1-002", "이름": "장안", "국가": "중국"}]


def write_geo(text: str) -> Path:
    folder = Path(tempfile.mkdtemp())
    path = folder / "coords.toml"
    path.write_text(text, encoding="utf-8")
    return path


class GeoTest(unittest.TestCase):
    GOOD = """
[city]
W1-001 = { name = "낙양", lat = 34.68, lon = 112.45 }
W1-002 = { name = "장안", lat = 34.27, lon = 108.95 }
[routes]
cut = [["W1-001", "W1-002"]]
"""

    def test_reads_coordinates_and_routes(self):
        geo = sd.load_geo(write_geo(self.GOOD), CITIES)
        self.assertEqual(geo.coords["W1-002"], (34.27, 108.95))
        self.assertEqual(geo.cut, {frozenset(("W1-001", "W1-002"))})
        self.assertEqual(geo.add, set())

    def test_mismatches_stop_the_build(self):
        cases = {
            "좌표 없음": '[city]\nW1-001 = { name = "낙양", lat = 1, lon = 1 }\n',
            "이름이 다름": self.GOOD.replace('"장안"', '"서안"'),
            "DB 에 없는 도시": self.GOOD.replace("[routes]", 'W1-999 = { name = "x", lat = 1, lon = 1 }\n[routes]'),
            "잘못된 쌍": self.GOOD.replace('["W1-001", "W1-002"]', '["W1-001", "W1-777"]'),
        }
        for message, text in cases.items():
            with self.subTest(message), self.assertRaisesRegex(ValueError, message):
                sd.load_geo(write_geo(text), CITIES)

    AREA = """
[city]
W1-001 = { name = "낙양", lat = 34.0, lon = 112.0 }
W1-002 = { name = "장안", lat = 34.0, lon = 108.0 }
W1-003 = { name = "교주", lat = 21.0, lon = 106.0 }
W1-004 = { name = "진", area = "mainland" }
[area.mainland]
country = "중국"
exclude = ["W1-003"]
"""
    AREA_CITIES = CITIES + [
        {"도시코드": "W1-003", "이름": "교주", "국가": "중국"},
        {"도시코드": "W1-004", "이름": "진", "국가": "중국"},
    ]

    def test_area_city_lies_between_two_area_cities(self):
        geo = sd.load_geo(write_geo(self.AREA), self.AREA_CITIES)
        lat, lon = geo.coords["W1-004"]
        # 기준은 낙양·장안뿐(교주 제외): 둘 사이 30~70% 지점
        self.assertAlmostEqual(lat, 34.0)
        self.assertTrue(108.0 + 0.3 * 4 - 1e-9 <= lon <= 108.0 + 0.7 * 4 + 1e-9, lon)
        self.assertEqual(sd.load_geo(write_geo(self.AREA), self.AREA_CITIES).coords, geo.coords)

    def test_area_mistakes_stop_the_build(self):
        cases = {
            "없는 영역": self.AREA.replace('area = "mainland"', 'area = "moon"'),
            "영역 mainland 은 일본": self.AREA.replace('country = "중국"', 'country = "일본"'),
            "함께 적음": self.AREA.replace('area = "mainland"', 'area = "mainland", lat = 1.0'),
        }
        for message, text in cases.items():
            with self.subTest(message), self.assertRaisesRegex(ValueError, message):
                sd.load_geo(write_geo(text), self.AREA_CITIES)

    def test_projection_keeps_east_west_and_north_south(self):
        coords = {"west": (30.0, 100.0), "east": (30.0, 120.0), "north": (40.0, 110.0)}
        points, (width, height) = sd.project(coords, width=1000, margin=50)
        self.assertEqual(width, 1000)
        self.assertAlmostEqual(points["west"][0], 50)
        self.assertAlmostEqual(points["east"][0], 950)
        self.assertAlmostEqual(points["north"][1], 50)
        self.assertLess(points["north"][1], points["west"][1])
        # 경도 20° 는 cos(35°) 만큼 줄고, 위도 10° 는 그대로라 높이가 그 비율을 따른다
        scale = 900 / (20 * math.cos(math.radians(35)))
        self.assertEqual(height, math.ceil(10 * scale) + 100)

    def test_spreading_moves_only_crowded_cities(self):
        points = {"a": (100.0, 100.0), "b": (101.0, 100.0), "c": (100.0, 100.0), "far": (300.0, 300.0)}
        spread = sd.spread_apart(points, min_gap=10, size=(400, 400))
        for x, y in (("a", "b"), ("a", "c"), ("b", "c")):
            self.assertGreaterEqual(math.dist(spread[x], spread[y]), 9)
        self.assertEqual(spread["far"], (300, 300))


def modern_general(code: int, team: str, charm: int, power: int = 500) -> dict:
    stats = {k: power for k in ("무력", "지력", "정치", "법술", "과학", "내공")}
    return {"무장코드": code, "소속": team, "매력": charm, **stats}


class ModernScenarioTest(unittest.TestCase):
    SPEC = {"id": "w4", "title": "현세"}

    def test_strongest_team_gets_the_largest_city_and_the_most_charming_leader(self):
        generals = [
            modern_general(1, "약팀", 900, power=100),
            modern_general(2, "강팀", 300),
            modern_general(3, "강팀", 800),
        ]
        cities = [{"도시코드": "small", "인구": 10}, {"도시코드": "big", "인구": 500}]
        s = sd.modern_scenario(generals, cities, self.SPEC)
        strong = next(f for f in s.factions if f["name"] == "강팀")
        self.assertEqual(strong["leader"], sd.officer_id(3))
        garrison = next(g for g in s.garrisons if g["faction"] == strong["id"])
        self.assertEqual(garrison["city"], "big")
        self.assertEqual(garrison["officers"], [sd.officer_id(2), sd.officer_id(3)])
        sd.check_scenario(s, {"small", "big"}, {sd.officer_id(c) for c in (1, 2, 3)})

    def test_more_teams_than_cities_fails(self):
        generals = [modern_general(1, "가", 500), modern_general(2, "나", 500)]
        with self.assertRaises(ValueError):
            sd.modern_scenario(generals, [{"도시코드": "only", "인구": 1}], self.SPEC)


class CheckScenarioTest(unittest.TestCase):
    def scenario(self, garrisons: list[dict]) -> sd.Scenario:
        return sd.Scenario("s", "t", 1, [{"id": "wei", "name": "위", "leader": "g0001"}], garrisons)

    def test_officer_in_two_cities_fails(self):
        s = self.scenario(
            [
                {"city": "a", "faction": "wei", "officers": ["g0001"]},
                {"city": "b", "faction": "wei", "officers": ["g0001"]},
            ]
        )
        with self.assertRaisesRegex(ValueError, "두 도시"):
            sd.check_scenario(s, {"a", "b"}, {"g0001"})

    def test_leader_outside_own_city_fails(self):
        s = self.scenario([{"city": "a", "faction": "wei", "officers": []}])
        with self.assertRaisesRegex(ValueError, "군주"):
            sd.check_scenario(s, {"a"}, {"g0001"})


if __name__ == "__main__":
    unittest.main()
