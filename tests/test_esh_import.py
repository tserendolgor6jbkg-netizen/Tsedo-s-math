"""ЭЕШ-ын импорт: түлхүүрийн хуваалт, бүлэг оноо, 2024 A ба 2018 B-гийн бүтэн импорт."""
import json
import sys
import unittest

import server

sys.path.insert(0, str(server.ROOT / "scripts"))
import import_esh  # noqa: E402

# Түлхүүрийн хүснэгтийг зураг болгож харж, гараар хуулсан (импортоос хараат бус шалгуур).
KEY_2024_A_PART_I = "EDCAADCBDEAACDEAACBBDEDAACDEAACBDEAA"
KEY_2024_A_PART_II = {"2.1": "37147114", "2.2": "511810 33", "2.3": "624 9211", "2.4": "07919 157"}


def materials(year: str, variant: str) -> bool:
    return (import_esh.MATERIALS / year / variant / "asuult.pdf").is_file()


class KeyParsingTests(unittest.TestCase):
    def test_cells_are_split_one_by_one(self):
        self.assertEqual(import_esh.split_cells("a=3,b=7"), [("a", "3"), ("b", "7")])
        self.assertEqual(import_esh.split_cells("bc=11"), [("b", "1"), ("c", "1")])
        self.assertEqual(import_esh.split_cells("fgh=157"), [("f", "1"), ("g", "5"), ("h", "7")])
        self.assertIsNone(import_esh.split_cells("de=9"))  # тоо нь нүдний тоонд таарахгүй бол таамаглахгүй


class GroupScoringTests(unittest.TestCase):
    KEY = [{"label": "1", "answer": "B", "points": 1},
           {"label": "2.1a", "answer": "3", "points": 2, "group": "2.1(1)"},
           {"label": "2.1b", "answer": "7", "points": 0, "group": "2.1(1)"},
           {"label": "2.1c", "answer": "1", "points": 1}]

    def test_group_scores_only_when_every_cell_is_right(self):
        total, marked = server.eesh_mark(self.KEY, {"1": "B", "2.1a": "3", "2.1b": "7", "2.1c": "1"})
        self.assertEqual((total, marked["2.1a"]["points"]), (4, 2))
        for wrong in ("2.1a", "2.1b"):
            answers = {"1": "B", "2.1a": "3", "2.1b": "7", "2.1c": "1", wrong: "9"}
            total, marked = server.eesh_mark(self.KEY, answers)
            self.assertEqual(total, 2)
            self.assertFalse(marked[wrong]["correct"])
            self.assertEqual(marked["2.1a"]["points"], 0)

    def test_old_keys_without_groups_score_cell_by_cell(self):
        key = [{"label": "2.1a", "answer": "1", "points": 1}, {"label": "2.1b", "answer": "2", "points": 1}]
        self.assertEqual(server.eesh_mark(key, {"2.1a": "1", "2.1b": "5"})[0], 1)
        self.assertEqual(server.eesh_mark(key, {})[0], 0)


class ImportTests(unittest.TestCase):
    def check_complete(self, result: dict, folder) -> dict:
        self.assertEqual(result["issues"], [])
        self.assertEqual(result["totals"], {"part1": 72, "part2": 28, "all": 100})
        items = {item["label"]: item for item in result["items"]}
        self.assertEqual(len(items), len(result["items"]))
        for item in items.values():
            self.assertTrue(item["answer"])
            self.assertTrue(all((folder / name).is_file() for name in item["images"]) and item["images"], item["label"])
        return items

    @unittest.skipUnless(materials("2024", "A"), "esh-materials/2024/A алга")
    def test_2024_a_matches_the_key_table_and_rerun_does_not_duplicate(self):
        folder = import_esh.MATERIALS / "2024" / "A"
        items = self.check_complete(import_esh.build(2024, "A"), folder)
        self.assertEqual("".join(items[str(n)]["answer"] for n in range(1, 37)), KEY_2024_A_PART_I)
        for task, digits in KEY_2024_A_PART_II.items():
            cells = [items[label]["answer"] for label in sorted(items) if label.startswith(task)]
            self.assertEqual("".join(cells), digits.replace(" ", ""), task)
        self.assertEqual([items[str(n)]["points"] for n in (1, 8, 9, 28, 29, 36)], [1, 1, 2, 2, 3, 3])
        first = ((folder / "import.json").read_bytes(), sorted(p.name for p in (folder / "questions").iterdir()))
        import_esh.build(2024, "A")
        self.assertEqual(first, ((folder / "import.json").read_bytes(), sorted(p.name for p in (folder / "questions").iterdir())))
        self.assertEqual(server.eesh_mark(json.loads(first[0])["items"], {i["label"]: i["answer"] for i in items.values()})[0], 100)

    @unittest.skipUnless(materials("2020", "D"), "esh-materials/2020/D алга")
    def test_2020_d_question_printed_without_a_number_does_not_shift_the_key(self):
        result = import_esh.build(2020, "D")
        items = {item["label"]: item for item in result["items"]}
        self.assertEqual([items[n]["answer"] for n in ("12", "13", "36")], ["B", "D", "E"])
        self.assertTrue(all(items[str(n)]["images"] for n in range(1, 37)))
        self.assertEqual([issue.split(":")[0] for issue in result["issues"]], ["1"])  # багшаар шалгуулах эргэлзээ

    @unittest.skipUnless(materials("2021", "C"), "esh-materials/2021/C алга")
    def test_missing_or_doubtful_answers_stay_empty_and_are_reported(self):
        result = import_esh.build(2021, "C")
        items = {item["label"]: item for item in result["items"]}
        for label in ("2.1f", "2.1g", "2.2a", "2.2h"):
            self.assertEqual(items[label]["answer"], "", label)
            self.assertTrue(any(issue.startswith(label + ":") for issue in result["issues"]), label)
        self.assertLess(result["totals"]["all"], 100)
        self.assertTrue(any("100" in issue for issue in result["issues"]))

    @unittest.skipUnless(materials("2018", "B"), "esh-materials/2018/B алга")
    def test_2018_b_matches_the_key_already_used_on_the_site(self):
        folder = import_esh.MATERIALS / "2018" / "B"
        items = self.check_complete(import_esh.build(2018, "B"), folder)
        site = server.parse_eesh_key((server.ROOT / "eesh_keys" / "2018-B.txt").read_text(encoding="utf-8"))
        for row in site:
            self.assertEqual((items[row["label"]]["answer"], items[row["label"]]["points"]), (row["answer"], row["points"]), row["label"])


if __name__ == "__main__":
    unittest.main()
