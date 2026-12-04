"""Grade-11 content pack (rebuilt from the textbook) and isolation from grades 10 and 12."""
import json
import tempfile
import threading
import unittest
from pathlib import Path

import server
from tests.test_server import APIClient

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана


class Grade11ContentTests(unittest.TestCase):
    def test_pack_is_complete_and_answer_keys_grade_themselves(self):
        lessons = server.load_lessons("11")
        self.assertEqual(len(lessons), 44)
        self.assertTrue(all(l["grade"] == "11" and l["id"].startswith("g11-") for l in lessons))
        chapters = server.lesson_grade_chapters("11")
        self.assertEqual([c["number"] for c in chapters], ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"])
        exercises = [e for e in server.load_exercise_records() if str(e["id"]).startswith("g11-")]
        self.assertEqual(len(exercises), 1320)
        self.assertEqual(len({e["id"] for e in exercises}), 1320)
        counts: dict[tuple, int] = {}
        for e in exercises:
            key = (e["chapter_id"], e["topic"], e["level"])
            counts[key] = counts.get(key, 0) + 1
            first = e["answer"].split("||")[0].removesuffix("@@")
            self.assertTrue(server.answer_matches(first, e["answer"]), (e["id"], e["answer"]))
            self.assertTrue(e["source"], e["id"])
            self.assertNotIn("хувилбар", e["prompt"])  # no templated "variant N" exercises
        self.assertEqual(len(counts), 44 * 3)
        self.assertTrue(all(count == 10 for count in counts.values()))
        # content never leaks between grades
        for grade in ("10", "12"):
            self.assertFalse(any(str(l["id"]).startswith("g11-") for l in server.load_lessons(grade)))
        self.assertEqual(len(server.load_lessons("12")), 37)
        self.assertEqual(len(server.load_lessons("10")), 62)


class Grade11IsolationAPITests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous = (server.DB_PATH, server.PROFILE_PHOTO_DIR, server.COVER_IMAGE_DIR, server.LESSON_MEDIA_DIR)
        root = Path(self.temp_dir.name)
        server.DB_PATH = root / "platform.sqlite3"
        server.PROFILE_PHOTO_DIR, server.COVER_IMAGE_DIR, server.LESSON_MEDIA_DIR = root / "p", root / "c", root / "l"
        with server.RATE_LOCK:
            server.RATE_LIMITS.clear()
        server.schema()
        self.httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        self.httpd.teacher_invite_code = "TESTTEACHER42"
        self.httpd.dummy_password_hash = server.password_hash("dummy timing password")
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        self.base = f"http://127.0.0.1:{self.httpd.server_port}"

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=3)
        server.DB_PATH, server.PROFILE_PHOTO_DIR, server.COVER_IMAGE_DIR, server.LESSON_MEDIA_DIR = self.previous
        self.temp_dir.cleanup()

    def student(self, email, grade):
        client = APIClient(self.base)
        status, _ = client.request("POST", "/api/auth/register", {
            "email": email, "display_name": "Сурагч", "password": "SecurePassword12", "selected_grade": grade})
        self.assertEqual(status, 201)
        return client

    def test_each_grade_sees_only_its_own_chapters_lessons_and_assessments(self):
        s11 = self.student("s11@example.test", "11")
        s10 = self.student("s10@example.test", "10")
        s12 = self.student("s12@example.test", "12")
        status, body = s11.request("GET", "/api/exercises?chapter_id=grade11-derivatives&level=basic")
        self.assertEqual(status, 200)
        self.assertEqual(len(body["exercises"]), 86)  # 4 суурь бодлого нэгжийн шалгалтад нөөцлөгдсөн
        self.assertTrue(all(e["id"].startswith("g11-08-") for e in body["exercises"]))
        self.assertNotIn("answer", json.dumps(body["exercises"][0]))
        for client in (s10, s12):
            status, body = client.request("GET", "/api/exercises?chapter_id=grade11-derivatives&level=basic")
            self.assertEqual(body["exercises"], [])
        status, body = s11.request("GET", "/api/exercises?chapter_id=absolute&level=basic")
        self.assertEqual(body["exercises"], [])
        status, body = s11.request("GET", "/api/learning/lessons?grade=11")
        self.assertEqual(sum(c["lesson_count"] for c in body["chapters"]), 44)
        status, body = s11.request("GET", "/api/assessments")
        ids = {a["chapter_id"] for a in body["assessments"]}
        self.assertEqual(len(ids), 10)
        self.assertTrue(all(i.startswith("grade11-") for i in ids))
        # attempts across grades are refused both ways
        status, body = s12.request("POST", "/api/exercises/g11-01-01-b-01/attempts", {"answer": "1"})
        self.assertEqual((status, body.get("error")), (409, "grade_mismatch"))
        status, body = s11.request("POST", "/api/exercises/absolute-basic-01/attempts", {"answer": "1"})
        self.assertEqual(status, 409)
        status, body = s10.request("POST", "/api/exercises/g11-01-01-b-01/attempts", {"answer": "1"})
        self.assertEqual(status, 409)
        ex = next(e for e in server.load_exercise_records() if e["id"] == "g11-01-01-b-01")
        status, body = s11.request("POST", "/api/exercises/g11-01-01-b-01/attempts", {"answer": ex["answer"].split("||")[0]})
        self.assertEqual(status, 201)
        self.assertTrue(body["correct"])

    def test_stale_old_grade11_chapters_are_archived_not_shown(self):
        import sqlite3
        db = sqlite3.connect(server.DB_PATH)
        db.row_factory = sqlite3.Row
        # simulate a database created before the rebuild: an obsolete chapter with an exercise and an assessment
        db.execute("INSERT INTO chapters(id,number,title,goal,hours,grade) VALUES('grade11-derivative-applications','IX','Хуучин','x',0,'11')")
        db.execute("INSERT INTO exercises(id,chapter_id,topic,level,prompt,answer_key,explanation,hint,points,criteria_json) VALUES('g11-old-1','grade11-derivative-applications','t','basic','p','1','e','h',1,'[]')")
        db.execute("INSERT INTO assessments(id,chapter_id,title,duration_minutes,question_ids) VALUES('grade11-derivative-applications-unit-test','grade11-derivative-applications','old',30,'[\"g11-old-1\"]')")
        db.commit()
        db.close()
        server.schema()
        s11 = self.student("old@example.test", "11")
        status, body = s11.request("GET", "/api/assessments")
        self.assertNotIn("grade11-derivative-applications", {a["chapter_id"] for a in body["assessments"]})
        status, body = s11.request("GET", "/api/exercises?chapter_id=grade11-derivative-applications&level=basic")
        self.assertEqual(body["exercises"], [])


if __name__ == "__main__":
    unittest.main()
