"""Томьёоны лавлах: 6-12-р ангийн томьёо бүр өөрийн жишээтэй."""
import json
import sys
import unittest

import server

sys.dont_write_bytecode = True
sys.path.insert(0, str(server.ROOT / "scripts"))
import build_formula_examples as builder  # noqa: E402


class FormulaExampleTests(unittest.TestCase):
    def test_every_formula_has_a_complete_example(self):
        lessons = server.load_all_lessons()
        self.assertEqual({lesson["grade"] for lesson in lessons}, {"6", "7", "8", "9", "10", "11", "12"})
        for lesson in lessons:
            for formula in lesson["formulas"]:
                example = formula.get("example")
                self.assertIsNotNone(example, (lesson["id"], formula["name"]))
                self.assertTrue(example["prompt"] and example["steps"] and example["answer"], (lesson["id"], formula["name"]))

    def test_data_file_matches_sources_and_every_check_passes(self):
        sources = {}
        for _, examples in builder.load_sources():
            for lesson_id, entries in examples.items():
                for name, (prompt, steps, answer, check) in entries.items():
                    if check is not None:
                        self.assertIs(eval(check, dict(builder.ENV)), True, (lesson_id, name, check))
                    sources.setdefault(lesson_id, {})[name] = {"prompt": prompt, "steps": steps, "answer": answer}
        built = json.loads(builder.OUTPUT.read_text(encoding="utf-8"))
        self.assertEqual(built, sources)


if __name__ == "__main__":
    unittest.main()
