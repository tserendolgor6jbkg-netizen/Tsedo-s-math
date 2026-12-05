"""Grade-7 content pack (from the textbook) and isolation from grades 8, 9, 10 and 12."""
import json
import unittest

import server
from tests import test_grade11 as g11

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана


class Grade7ContentTests(unittest.TestCase):
    def test_pack_is_complete_and_answer_keys_grade_themselves(self):
        lessons = server.load_lessons("7")
        self.assertEqual(len(lessons), 53)
        self.assertTrue(all(l["grade"] == "7" and l["id"].startswith("g7-") for l in lessons))
        chapters = server.lesson_grade_chapters("7")
        self.assertEqual([c["number"] for c in chapters], ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"])
        exercises = [e for e in server.load_exercise_records() if str(e["id"]).startswith("g7-")]
        self.assertEqual(len(exercises), 1590)
        self.assertEqual(len({e["id"] for e in exercises}), 1590)
        counts: dict[tuple, int] = {}
        for e in exercises:
            key = (e["chapter_id"], e["topic"], e["level"])
            counts[key] = counts.get(key, 0) + 1
            first = e["answer"].split("||")[0].removesuffix("@@")
            self.assertTrue(server.answer_matches(first, e["answer"]), (e["id"], e["answer"]))
            self.assertTrue(e["source"], e["id"])
            self.assertNotIn("Дээрх", e["prompt"], e["id"])  # бодлого бүр бие даасан
        self.assertEqual(len(counts), 53 * 3)
        self.assertTrue(all(count == 10 for count in counts.values()))
        for grade in ("8", "9", "10", "11", "12"):
            self.assertFalse(any(str(l["id"]).startswith("g7-") for l in server.load_lessons(grade)))


class Grade7IsolationAPITests(unittest.TestCase):
    setUp = g11.Grade11IsolationAPITests.setUp
    tearDown = g11.Grade11IsolationAPITests.tearDown
    student = g11.Grade11IsolationAPITests.student

    def test_grade7_student_sees_only_grade7(self):
        s7 = self.student("s7@example.test", "7")
        s10 = self.student("s10@example.test", "10")
        status, body = s7.request("GET", "/api/exercises?chapter_id=grade7-functions&level=basic")
        self.assertEqual(status, 200)
        self.assertEqual(len(body["exercises"]), 36)  # суурь бодлогын хэсэг нэгжийн шалгалтад нөөцлөгдсөн
        self.assertNotIn("answer", json.dumps(body["exercises"][0]))
        status, body = s10.request("GET", "/api/exercises?chapter_id=grade7-functions&level=basic")
        self.assertEqual(body["exercises"], [])
        status, body = s7.request("GET", "/api/learning/lessons?grade=7")
        self.assertEqual(sum(c["lesson_count"] for c in body["chapters"]), 53)
        status, body = s7.request("GET", "/api/assessments")
        ids = {a["chapter_id"] for a in body["assessments"]}
        self.assertEqual(len(ids), 10)
        self.assertTrue(all(i.startswith("grade7-") for i in ids))
        status, body = s7.request("GET", "/api/learning/quizzes/daily?grade=7")
        self.assertEqual(status, 200)
        self.assertTrue(body["lesson_id"].startswith("g7-"), body["lesson_id"])
        record = next(e for e in server.load_exercise_records() if e["id"] == "g7-01-01-b-01")
        status, body = s10.request("POST", "/api/exercises/g7-01-01-b-01/attempts", {"answer": "1"})
        self.assertEqual(status, 409)
        status, body = s7.request("POST", "/api/exercises/g7-01-01-b-01/attempts", {"answer": record["answer"].split("||")[0].removesuffix("@@")})
        self.assertEqual(status, 201)
        self.assertTrue(body["correct"])


if __name__ == "__main__":
    unittest.main()
