"""Grade-6 content pack (from the textbook) and isolation from grades 7, 8, 10 and 12."""
import json
import unittest

import server
from tests import test_grade11 as g11

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана


class Grade6ContentTests(unittest.TestCase):
    def test_pack_is_complete_and_answer_keys_grade_themselves(self):
        lessons = server.load_lessons("6")
        self.assertEqual(len(lessons), 63)
        self.assertTrue(all(l["grade"] == "6" and l["id"].startswith("g6-") for l in lessons))
        chapters = server.lesson_grade_chapters("6")
        self.assertEqual([c["number"] for c in chapters], ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"])
        first_chapter = [f for l in lessons if l["chapter_id"] == "grade6-integers" for f in l["formulas"]]
        self.assertEqual(len(first_chapter), 40)
        for formula in first_chapter:  # I бүлгийн томьёо бүр өөрийн жишээтэй
            self.assertTrue(formula["example"]["prompt"] and formula["example"]["steps"] and formula["example"]["answer"], formula["name"])
        exercises = [e for e in server.load_exercise_records() if str(e["id"]).startswith("g6-")]
        self.assertEqual(len(exercises), 1890)
        self.assertEqual(len({e["id"] for e in exercises}), 1890)
        counts: dict[tuple, int] = {}
        for e in exercises:
            key = (e["chapter_id"], e["topic"], e["level"])
            counts[key] = counts.get(key, 0) + 1
            first = e["answer"].split("||")[0].removesuffix("@@")
            self.assertTrue(server.answer_matches(first, e["answer"]), (e["id"], e["answer"]))
            self.assertTrue(e["source"], e["id"])
            self.assertNotIn("Дээрх", e["prompt"], e["id"])  # бодлого бүр бие даасан
        self.assertEqual(len(counts), 63 * 3)
        self.assertTrue(all(count == 10 for count in counts.values()))
        for grade in ("7", "8", "9", "10", "11", "12"):
            self.assertFalse(any(str(l["id"]).startswith("g6-") for l in server.load_lessons(grade)))


class Grade6IsolationAPITests(unittest.TestCase):
    setUp = g11.Grade11IsolationAPITests.setUp
    tearDown = g11.Grade11IsolationAPITests.tearDown
    student = g11.Grade11IsolationAPITests.student

    def test_grade6_student_sees_only_grade6(self):
        s6 = self.student("s6@example.test", "6")
        s10 = self.student("s10@example.test", "10")
        status, body = s6.request("GET", "/api/exercises?chapter_id=grade6-sequences&level=basic")
        self.assertEqual(status, 200)
        self.assertEqual(len(body["exercises"]), 46)  # суурь бодлогын хэсэг нэгжийн шалгалтад нөөцлөгдсөн
        self.assertNotIn("answer", json.dumps(body["exercises"][0]))
        status, body = s10.request("GET", "/api/exercises?chapter_id=grade6-sequences&level=basic")
        self.assertEqual(body["exercises"], [])
        status, body = s6.request("GET", "/api/learning/lessons?grade=6")
        self.assertEqual(sum(c["lesson_count"] for c in body["chapters"]), 63)
        status, body = s6.request("GET", "/api/assessments")
        ids = {a["chapter_id"] for a in body["assessments"]}
        self.assertEqual(len(ids), 12)
        self.assertTrue(all(i.startswith("grade6-") for i in ids))
        status, body = s6.request("GET", "/api/learning/quizzes/daily?grade=6")
        self.assertEqual(status, 200)
        self.assertTrue(body["lesson_id"].startswith("g6-"), body["lesson_id"])
        record = next(e for e in server.load_exercise_records() if e["id"] == "g6-01-01-b-01")
        status, body = s10.request("POST", "/api/exercises/g6-01-01-b-01/attempts", {"answer": "1"})
        self.assertEqual(status, 409)
        status, body = s6.request("POST", "/api/exercises/g6-01-01-b-01/attempts", {"answer": record["answer"].split("||")[0].removesuffix("@@")})
        self.assertEqual(status, 201)
        self.assertTrue(body["correct"])


if __name__ == "__main__":
    unittest.main()
