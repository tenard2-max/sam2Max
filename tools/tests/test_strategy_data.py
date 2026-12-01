"""tools/strategy_data.py 단위 테스트.  실행: python -m unittest discover -s tools/tests"""

from __future__ import annotations

import sys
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
