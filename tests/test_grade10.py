"""Grade-10 content pack, grade isolation and the extra answer-grader features."""
import json
import tempfile
import threading
import unittest
from pathlib import Path

import server
from tests.test_server import APIClient

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана


class GraderExtrasTests(unittest.TestCase):
    CASES = [
        # algebra / expression equivalence
        ("2+x", "x+2", True), ("x²/9", "x^2/9", True), ("(x²−4)/(x−2)", "x+2", True), ("x+3", "x+2", False),
        ("sqrt(2)*3", "3√2", True), ("(x+4)(x+3)", "(x+3)(x+4)@@||(x+4)(x+3)@@", True), ("x^2+7x+12", "(x+3)(x+4)@@", False),
        ("250pi/9", "250π/9", True), ("36π", "36*pi", True), ("18√2π", "18*sqrt(2)*pi", True), ("4/3 π 27", "36π", True),
        # tuples
        ("D(7,0)", "(7,0)", True), ("(1.5,-1)", "(3/2,-1)", True), ("(0,7)", "(7,0)", False), ("(1,2)", "(1,2,3)", False),
        # equations
        ("y=-x+1", "x+y-1=0", True), ("2x+2y-2=0", "y=-x+1", True), ("y=-x+2", "y=-x+1", False), ("x^2+y^2-9=0", "x²+y²=9", True),
        # intervals / inequalities
        ("x<3", "]-∞,3[", True), ("x<3", "]-∞,3]", False), ("1<x", "x>1", True), ("x>3", "x<3", False),
        ("]-∞,-2[∪]3,+∞[", "x<-2 or x>3", True), ("{2}", "x=2", True), ("[1,4[", "[1,4]", False),
        # matrices
        ("[[1,2],[3,4]]", "[[1,2],[3,4]]", True), ("(1 2; 3 4)", "[[1,2],[3,4]]", True), ("[[1,2],[3,5]]", "[[1,2],[3,4]]", False),
        ("[[0.5,1],[2,3]]", "[[1/2,1],[2,3]]", True), ("[[1,3],[2,4]]", "[[1,2],[3,4]]", False), ("8", "[[8]]||8", True),
    ]

    def test_grader_accepts_equivalent_forms_and_rejects_wrong_ones(self):
        bad = [(a, b, e) for a, b, e in self.CASES if server.answer_matches(a, b) != e]
        self.assertEqual(bad, [])


class Grade10ContentTests(unittest.TestCase):
    def test_pack_is_complete_and_every_answer_key_grades_itself(self):
        lessons = server.load_lessons("10")
        self.assertEqual(len(lessons), 62)
        chapters = server.lesson_grade_chapters("10")
        self.assertEqual(len(chapters), 15)
        exercises = [e for e in server.load_exercise_records() if str(e["id"]).startswith("g10-")]
        self.assertEqual(len(exercises), 1860)
        ids = [e["id"] for e in exercises]
        self.assertEqual(len(ids), len(set(ids)))
        by_topic: dict[tuple, int] = {}
        for e in exercises:
            key = (e["chapter_id"], e["topic"], e["level"])
            by_topic[key] = by_topic.get(key, 0) + 1
            first = e["answer"].split("||")[0].removesuffix("@@")
            self.assertTrue(server.answer_matches(first, e["answer"]), (e["id"], e["answer"]))
            self.assertTrue(e["source"], e["id"])
        self.assertEqual(len(by_topic), 62 * 3)
        self.assertTrue(all(count == 10 for count in by_topic.values()))
        # grades 11/12 are untouched by the grade-10 pack
        self.assertEqual(len(server.load_lessons("12")), 37)
        self.assertFalse(any(str(l["id"]).startswith("g10-") for l in server.load_lessons("12")))
        self.assertFalse(any(str(l["id"]).startswith("g10-") for l in server.load_lessons("11")))
        self.assertTrue(all(l["grade"] == "10" for l in lessons))


class Grade10IsolationAPITests(unittest.TestCase):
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

    def test_grade10_students_see_only_grade10_and_cannot_cross_grades(self):
        s10 = self.student("s10@example.test", "10")
        s12 = self.student("s12@example.test", "12")
        status, body = s10.request("GET", "/api/exercises?chapter_id=grade10-sets&level=basic")
        self.assertEqual(status, 200)
        expected = [e for e in server.load_exercise_records() if e["chapter_id"] == "grade10-sets" and e["level"] == "basic"]
        with server.connect_db() as db:
            held_out = set(json.loads(db.execute("SELECT question_ids FROM assessments WHERE id='grade10-sets-unit-test'").fetchone()[0]))
        self.assertEqual(len(held_out), 10)
        self.assertEqual(len(body["exercises"]), len(expected) - 4)  # шалгалтад нөөцөлсөн 4 суурь бодлого дасгалд харагдахгүй
        self.assertFalse(held_out & {e["id"] for e in body["exercises"]})
        self.assertTrue(len(expected) % 10 == 0 and expected)
        self.assertTrue(all(e["id"].startswith("g10-01-") for e in body["exercises"]))
        self.assertNotIn("answer", json.dumps(body["exercises"][0]))
        status, body = s10.request("GET", "/api/exercises?chapter_id=absolute&level=basic")
        self.assertEqual(body["exercises"], [])  # grade-12 chapter is invisible to a grade-10 student
        status, body = s12.request("GET", "/api/exercises?chapter_id=grade10-sets&level=basic")
        self.assertEqual(body["exercises"], [])
        status, body = s12.request("POST", "/api/exercises/g10-01-01-b-01/attempts", {"answer": "1"})
        self.assertEqual(status, 409)
        self.assertEqual(body.get("error"), "grade_mismatch")
        status, body = s10.request("POST", "/api/exercises/absolute-basic-01/attempts", {"answer": "1"})
        self.assertEqual(status, 409)
        ex = next(e for e in server.load_exercise_records() if e["id"] == "g10-01-01-b-01")
        status, body = s10.request("POST", "/api/exercises/g10-01-01-b-01/attempts", {"answer": ex["answer"].split("||")[0]})
        self.assertEqual(status, 201)
        self.assertTrue(body["correct"])

    def test_lessons_and_assessments_are_grade_scoped(self):
        s10 = self.student("l10@example.test", "10")
        status, body = s10.request("GET", "/api/learning/lessons?grade=10")
        self.assertEqual(status, 200)
        self.assertEqual(sum(c["lesson_count"] for c in body["chapters"]), 62)
        status, body = s10.request("GET", "/api/learning/lessons?grade=12")
        self.assertEqual(sum(c["lesson_count"] for c in body["chapters"]), 37)
        status, body = s10.request("GET", "/api/assessments")
        ids = {a["chapter_id"] for a in body["assessments"]}
        self.assertTrue(ids and all(i.startswith("grade10-") for i in ids))
        self.assertEqual(len(ids), 15)

    def test_class_grade_must_match_student_grade(self):
        teacher = APIClient(self.base)
        teacher.request("POST", "/api/auth/register", {
            "email": "t@example.test", "display_name": "Багш", "password": "SecurePassword34",
            "role": "teacher", "teacher_invite_code": "TESTTEACHER42"})
        status, made = teacher.request("POST", "/api/classes", {"name": "10А", "grade": "10"})
        self.assertEqual(status, 201)
        self.assertEqual(made["class"]["grade"], "10")
        s12 = self.student("wrong@example.test", "12")
        status, body = s12.request("POST", "/api/classes/join", {"join_code": made["class"]["join_code"]})
        self.assertEqual(status, 409)
        s10 = self.student("right@example.test", "10")
        status, _ = s10.request("POST", "/api/classes/join", {"join_code": made["class"]["join_code"]})
        self.assertEqual(status, 200)
        status, _ = teacher.request("POST", f"/api/classes/{made['class']['id']}/assignments", {"exercise_id": "g10-01-01-b-01"})
        self.assertEqual(status, 201)
        status, body = teacher.request("POST", f"/api/classes/{made['class']['id']}/assignments", {"exercise_id": "absolute-basic-01"})
        self.assertEqual(status, 409)


if __name__ == "__main__":
    unittest.main()
