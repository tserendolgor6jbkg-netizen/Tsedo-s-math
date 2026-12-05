"""6–12-р ангийн сэдэв бүр симуляцитай; тохиргоо нь хөдөлгүүрт орж, sandbox-той өгөгдөнө."""
import json
import re
import unittest

import server
from tests import test_eesh_pdf


class LabTests(unittest.TestCase):
    setUp = test_eesh_pdf.EeshPdfTests.setUp
    tearDown = test_eesh_pdf.EeshPdfTests.tearDown
    user = test_eesh_pdf.EeshPdfTests.user
    raw_get = test_eesh_pdf.EeshPdfTests.raw_get

    def test_every_topic_of_grades_6_to_12_has_a_lab(self):
        engine = (server.LABS_DIR / "lab.html").read_text(encoding="utf-8")
        senior = (server.LABS_DIR / "senior.js").read_text(encoding="utf-8")
        records = json.loads((server.LABS_DIR / "simulations.json").read_text(encoding="utf-8"))
        by_id = {record["id"]: record for record in records}
        self.assertEqual(len(by_id), len(records))
        total = 0
        for grade in ("6", "7", "8", "9", "10", "11", "12"):
            for lesson in server.load_lessons(grade):
                record = by_id[f"builtin-lab-{lesson['id']}"]
                self.assertEqual((record["grade"], record["topic"]), (grade, lesson["topic"]))
                self.assertIn(f"LABS.{record['config']['engine']} = ", engine + senior)
                total += 1
        self.assertEqual(total, len(records))
        self.assertEqual(engine.count("/*CONFIG*/null"), 1)
        self.assertEqual(engine.count("/*SENIOR*/"), 1)
        self.assertIsNone(re.search(r"<script[^>]+src=|</script|<form|localStorage|fetch\(", senior))
        self.assertIsNone(re.search(r"<script[^>]+src=|<form|localStorage|fetch\(", engine))

    def test_lab_frame_receives_its_topic_and_stays_sandboxed(self):
        teacher = self.user("labs.teacher@example.test", role="teacher")
        listed = teacher.request("GET", "/api/simulations?grade=9")[1]["simulations"]
        self.assertEqual(len(listed), len(server.load_lessons("9")))
        self.assertNotIn("config", listed[0])
        status, headers, body = self.raw_get(teacher, "/api/simulations/builtin-lab-g9-06-02/frame")
        self.assertEqual(status, 200)
        self.assertIn("sandbox allow-scripts", headers["Content-Security-Policy"])
        page = body.decode("utf-8")
        self.assertNotIn("/*CONFIG*/", page)
        self.assertIn('"engine": "triangle", "mode": "trig"', page)
        self.assertIn("Тригонометр харьцаа", page)
        self.assertNotIn("/*SENIOR*/", page)
        self.assertIn("LABS.cplx = ", page)


if __name__ == "__main__":
    unittest.main()
