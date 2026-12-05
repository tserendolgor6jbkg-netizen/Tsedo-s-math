"""Unit-test (нэгжийн шалгалт) questions are separate from, but similar to, practice exercises."""
import json
import tempfile
import unittest
from pathlib import Path

import server

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана


class ExamBankTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous = server.DB_PATH
        server.DB_PATH = Path(self.temp_dir.name) / "platform.sqlite3"
        server.schema()

    def tearDown(self):
        server.DB_PATH = self.previous
        self.temp_dir.cleanup()

    def test_every_unit_test_uses_questions_hidden_from_practice(self):
        with server.connect_db() as db:
            tests = db.execute("SELECT id,chapter_id,question_ids FROM assessments WHERE published=1").fetchall()
            self.assertEqual(len(tests), 72)  # 15 + 10 + 7 + 9 + 9 + 10 + 12 бүлэг
            for test in tests:
                ids = json.loads(test["question_ids"])
                self.assertEqual(len(ids), 10, test["id"])
                rows = db.execute(f"SELECT id,published,level FROM exercises WHERE id IN ({','.join('?' for _ in ids)})", ids).fetchall()
                self.assertEqual(len(rows), 10)
                self.assertFalse([r["id"] for r in rows if r["published"]], f"{test['id']}: дасгал ажилд харагдаж байна")
                levels = [r["level"] for r in rows]
                self.assertEqual((levels.count("basic"), levels.count("standard"), levels.count("advanced")), (4, 4, 2))

    def test_grade12_exam_bank_prompts_differ_from_practice(self):
        bank = server.load_exam_bank()
        self.assertEqual(sum(len(v) for v in bank.values()), 70)
        practice = {r["prompt"] for r in server.load_exercise_records()}
        self.assertFalse([q["id"] for v in bank.values() for q in v if q["prompt"] in practice])
        for questions in bank.values():
            for q in questions:
                self.assertTrue(server.answer_matches(q["answer"].split("||")[0], q["answer"]), q["id"])

    def test_seeding_twice_is_stable(self):
        with server.connect_db() as db:
            before = db.execute("SELECT id,question_ids FROM assessments ORDER BY id").fetchall()
            before = [tuple(r) for r in before]
        server.schema()
        with server.connect_db() as db:
            after = [tuple(r) for r in db.execute("SELECT id,question_ids FROM assessments ORDER BY id").fetchall()]
            hidden = db.execute("SELECT COUNT(*) FROM exercises WHERE published=0 AND id LIKE 'g1%'").fetchone()[0]
        self.assertEqual(before, after)
        self.assertGreaterEqual(hidden, 250)  # 10/11-р ангийн 25 бүлэг × 10


if __name__ == "__main__":
    unittest.main()
