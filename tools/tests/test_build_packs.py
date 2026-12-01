"""tools/build_packs.py 단위 테스트.  실행: python -m unittest discover -s tools/tests"""

from __future__ import annotations

import sys
import tempfile
import tomllib
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import build_packs as bp  # noqa: E402

CONFIG = bp.load_json(bp.ROOT / "tools" / "packs_config.json")


def general(code: int = 1, **fields) -> dict:
    base = {
        "이름": "가상인물",
        "성별": "남",
        "무장코드": code,
        "나이": 30,
        "무력": 500,
        "지력": 500,
        "정치": 500,
        "매력": 500,
        "법술": 500,
        "과학": 500,
        "내공": 500,
    }
    base.update(fields)
    return base


class WorldTest(unittest.TestCase):
    def test_field_priority(self):
        self.assertEqual(bp.world_of(general(국적="중국"), CONFIG), 1)
        self.assertEqual(bp.world_of(general(출처="그리스 신화"), CONFIG), 2)
        self.assertEqual(bp.world_of(general(대륙="엘더랜드"), CONFIG), 3)
        self.assertEqual(bp.world_of(general(소속="서울"), CONFIG), 4)
        # 소속이 가장 먼저 본다
        self.assertEqual(bp.world_of(general(국적="중국", 소속="서울"), CONFIG), 4)

    def test_default_world(self):
        self.assertEqual(bp.world_of(general(), CONFIG), CONFIG["default_world"])


class ClassTest(unittest.TestCase):
    def test_job_maps_to_class(self):
        self.assertEqual(bp.class_of(general(직업="궁수"), 3, CONFIG), "archer")

    def test_unknown_job_fails(self):
        with self.assertRaises(ValueError):
            bp.class_of(general(직업="요리사"), 3, CONFIG)

    def test_strategist_by_intel_and_magic(self):
        self.assertEqual(bp.class_of(general(무력=300, 지력=900, 법술=900), 1, CONFIG), "sorcerer")
        self.assertEqual(bp.class_of(general(무력=780, 지력=920, 법술=600), 1, CONFIG), "short_infantry")

    def test_strong_force_rides(self):
        self.assertEqual(bp.class_of(general(무력=900), 1, CONFIG), "light_cavalry")

    def test_modern_science_comes_first(self):
        g = general(무력=300, 지력=900, 법술=900, 과학=600)
        self.assertEqual(bp.class_of(g, 4, CONFIG), "crossbow")
        self.assertEqual(bp.class_of(g, 1, CONFIG), "sorcerer")


class LevelTest(unittest.TestCase):
    def test_level_from_ability_mean(self):
        step = CONFIG["level"]["ability_mean_step"]
        low = CONFIG["level"]["min"]
        self.assertEqual(bp.level_of(general(**dict.fromkeys(("무력", "지력", "정치", "매력", "법술", "과학", "내공"), 0)), CONFIG), low)
        self.assertEqual(bp.level_of(general(), CONFIG), low + 500 // step)


class PortraitTest(unittest.TestCase):
    TABLE = (
        "[portraits.cao_cao]  # 조조 曹操\nsource = 1\n\n"
        "[portraits.fake]  # 유비 劉備\nstand_in = true\n\n"
        "[portraits.ling_tong]  # 능통 淩統\n\n"
        "[pages]\nx = 1\n"
    )

    def table(self) -> list[bp.PortraitEntry]:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "portraits.toml"
            path.write_text(self.TABLE, encoding="utf-8")
            return bp.parse_portrait_table(path)

    def test_parses_entries_and_stand_ins(self):
        entries = {e.key: e for e in self.table()}
        self.assertEqual(set(entries), {"cao_cao", "fake", "ling_tong"})
        self.assertTrue(entries["fake"].stand_in)
        self.assertFalse(entries["cao_cao"].stand_in)

    def test_keys_match_name_and_hanja_but_skip_stand_ins(self):
        bio = {
            "1": {"이름": "조조", "한자명": "曹操"},
            "2": {"이름": "유비", "한자명": "劉備"},
            "3": {"이름": "능통", "한자명": "凌統"},
        }
        self.assertEqual(bp.portrait_keys_by_code(self.table(), bio), {1: "cao_cao", 3: "ling_tong"})


class BioTest(unittest.TestCase):
    HISTORY = {"7": {"이름": "제갈량", "한자명": "諸葛亮", "생년": 181, "몰년": 234}}

    def test_actual_person_shows_own_hanja(self):
        text = bp.bio_text(general(국적="중국"), 1, CONFIG, self.HISTORY["7"], None, self.HISTORY)
        self.assertIn("諸葛亮 (181~234)", text)
        self.assertNotIn("[대체]", text)

    def test_substitute_names_the_borrowed_source(self):
        text = bp.bio_text(general(대륙="엘더랜드"), 3, CONFIG, None, {"대체원": 7}, self.HISTORY)
        self.assertIn("엘더랜드 출신", text)
        self.assertIn("[대체]", text)
        self.assertIn("제갈량(諸葛亮, 181~234)", text)


class RenderTest(unittest.TestCase):
    def officer(self, code: int, **fields) -> bp.OfficerOut:
        g = general(code, 국적="중국", **fields)
        return bp.OfficerOut(code, 1, g, bp.officer_id(code), "", "_unknown", 'bio "따옴표"')

    def test_officer_is_valid_toml_without_legacy_stats(self):
        o = self.officer(12, 이름='이름 "별칭"')
        o.lord = True
        doc = tomllib.loads(bp.render_officer(o, CONFIG))["officer"][0]
        self.assertEqual(doc["id"], "g0012")
        self.assertEqual(doc["name"], '이름 "별칭"')
        self.assertEqual(doc["abilities"]["stamina"], 500)
        self.assertTrue(doc["lord"])
        self.assertNotIn("hanja", doc)
        for legacy in ("str", "int", "lead"):
            self.assertNotIn(legacy, doc)

    def test_first_battle_faces_the_weakest_led_by_the_strongest_of_them(self):
        # 무장코드 1..12, 무력이 코드마다 달라 능력치 합이 모두 다르다. 코드 12가 가장 약하다.
        officers = [self.officer(code, 무력=900 - code * 10) for code in range(1, 13)]
        fb = bp.pick_first_battle("history", officers, CONFIG)
        players = CONFIG["first_battle"]["player_count"]
        self.assertEqual([o.code for o in fb.players], list(range(1, players + 1)))
        doc = tomllib.loads(bp.render_battle(CONFIG["worlds"][0], fb, bp.load_battle_template(CONFIG), CONFIG))
        officer_units = [u for u in doc["units"] if "officer" in u]
        self.assertEqual([u["officer"] for u in officer_units], ["g0009", "g0010", "g0011", "g0012"])
        self.assertTrue(officer_units[0]["commander"])
        self.assertEqual(doc["victory"][0]["target"], "g0009")
        self.assertEqual(doc["deploy"]["max"], players)
        spots = CONFIG["first_battle"]["enemy_officer_spots"]
        self.assertEqual([u["level"] for u in officer_units], [s["level"] for s in spots])

    def test_too_few_officers_fails(self):
        with self.assertRaises(ValueError):
            bp.pick_first_battle("history", [self.officer(1)], CONFIG)

    def test_campaign_chain(self):
        officers = [self.officer(code) for code in range(1, 13)]
        fb = bp.pick_first_battle("myth", officers, CONFIG)
        doc = tomllib.loads(bp.render_campaign(CONFIG["worlds"][1], fb, CONFIG))
        self.assertEqual([n["type"] for n in doc["node"]], ["drama", "camp", "battle", "ending"])
        self.assertEqual(doc["starting_officers"], [o.officer_id for o in fb.players])


if __name__ == "__main__":
    unittest.main()
