"""Бичихэд төвөгтэй хариултын сонголт: зөв хариу яг нэг, амархан хариу задгай хэвээр."""

import json
import sys
import unittest
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import server  # noqa: E402
from answer_choices import display, exercise_choices, needs_choices  # noqa: E402


class AnswerChoiceTests(unittest.TestCase):
    def test_easy_answers_stay_open(self):
        for answer in ("12", "-3/4", "0.25", "(3,2)", "-2, 5"):
            self.assertEqual(exercise_choices("seed", answer, server.answer_matches), [], answer)

    def test_hard_answers_offer_one_correct_choice(self):
        for answer in ("-2<x<4", "(x-3)(x+3)@@||(x+3)(x-3)@@", "12√2", "e^x", "]-∞,3/2]", "тийм"):
            choices = exercise_choices("seed", answer, server.answer_matches)
            self.assertGreaterEqual(len(choices), 2, answer)
            self.assertEqual(len(choices), len(set(choices)), answer)
            self.assertEqual([c for c in choices if server.answer_matches(c, answer)], [display(answer)], answer)
            self.assertEqual(choices, exercise_choices("seed", answer, server.answer_matches), answer)

    def test_every_exercise_is_answerable(self):
        for name in sorted((ROOT / "data").glob("exercises*.json")):
            data = json.loads(name.read_text(encoding="utf-8"))
            items = data if isinstance(data, list) else data["exercises"]
            pools = defaultdict(list)
            for item in items:
                pools[item["chapter_id"]].append(item["answer"])
            for item in items:
                choices = exercise_choices(item["id"], item["answer"], server.answer_matches, pools[item["chapter_id"]])
                if not choices:
                    continue
                self.assertTrue(needs_choices(item["answer"]), item["id"])
                correct = [c for c in choices if server.answer_matches(c, item["answer"])]
                self.assertEqual(correct, [c for c in correct if c.lower() == display(item["answer"]).lower()], item["id"])
                self.assertEqual(len(correct), 1, item["id"])

    def test_api_quiz_questions_hide_the_answer(self):
        lesson = server.load_lessons(None)[0]
        for question in server.public_lesson(lesson)["quiz"]:
            self.assertNotIn("answer", question)

    def test_reversed_infinity_interval_does_not_crash(self):
        self.assertFalse(server.answer_matches("]+∞,3[ ∪ ]4,5[", "]-∞,3["))


if __name__ == "__main__":
    unittest.main()
