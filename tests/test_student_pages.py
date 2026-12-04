"""Сурагчийн хуудсууд: түлхэц, итгэл, шалгалтын төлөв, ахицын тайлан."""
import base64
import unittest
import urllib.request
from datetime import timedelta

import server
from tests import test_eesh_pdf

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана


class StudentPageTests(unittest.TestCase):
    setUp = test_eesh_pdf.EeshPdfTests.setUp
    tearDown = test_eesh_pdf.EeshPdfTests.tearDown
    user = test_eesh_pdf.EeshPdfTests.user

    def classroom(self):
        teacher = self.user("teacher@example.test", "teacher")
        classroom = teacher.request("POST", "/api/classes", {"name": "12А", "grade": "12"})[1]["class"]
        student = self.user("alpha@example.test")
        student.request("POST", "/api/classes/join", {"join_code": classroom["join_code"]})
        return teacher, classroom, student

    def exercise(self):
        with server.connect_db() as db:
            return db.execute("""SELECT id,chapter_id,answer_key,hint FROM exercises
                                 WHERE chapter_id='absolute' AND published=1 ORDER BY id""").fetchone()

    def test_hint_confidence_and_solved_flags(self):
        teacher, _, student = self.classroom()
        row = self.exercise()
        code, body = student.request("GET", f"/api/exercises/{row['id']}/hint")
        self.assertEqual((code, body), (200, {"hint": row["hint"]}))

        def listed():
            items = student.request("GET", "/api/exercises?grade=12&chapter_id=absolute")[1]["exercises"]
            self.assertNotIn("hint", items[0])
            self.assertNotIn("answer_key", items[0])
            item = next(entry for entry in items if entry["id"] == row["id"])
            return item["tried"], item["solved"]

        self.assertEqual(listed(), (False, False))
        url = f"/api/exercises/{row['id']}/attempts"
        self.assertEqual(student.request("POST", url, {"answer": "zzz", "confidence": "guess"})[0], 201)
        self.assertEqual(listed(), (True, False))
        answer = server.display_answer(row["answer_key"])
        self.assertTrue(student.request("POST", url, {"answer": answer, "confidence": "nonsense"})[1]["correct"])
        self.assertEqual(listed(), (True, True))
        answers = teacher.request("GET", "/api/teacher/dashboard")[1]["attempts"]
        self.assertEqual(sorted(str(item["confidence"]) for item in answers), ["None", "guess"])
        self.assertNotIn("tried", teacher.request("GET", "/api/exercises?grade=12&chapter_id=absolute")[1]["exercises"][0])

    def test_school_logo_upload(self):
        teacher, _, student = self.classroom()
        data = {"data_url": "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 32).decode()}
        self.assertEqual(student.request("GET", "/api/site/school-logo")[1], {"school_logo": None})
        self.assertEqual(student.request("POST", "/api/site/school-logo", data)[0], 403)
        code, saved = teacher.request("POST", "/api/site/school-logo", data)
        self.assertEqual(code, 200, saved)
        self.assertRegex(saved["school_logo"], r"^/media/cover/school-[a-f0-9]{32}\.png$")
        self.assertEqual(student.request("GET", "/api/site/school-logo")[1], saved)
        with urllib.request.urlopen(self.base + saved["school_logo"]) as response:
            self.assertEqual(response.headers["Content-Type"], "image/png")
        self.assertIsNone(student.request("GET", "/api/site/logo")[1]["logo_image"])

    def test_assessment_status(self):
        teacher, classroom, student = self.classroom()

        def status(assessment_id="absolute-unit-test"):
            items = student.request("GET", "/api/assessments?grade=12")[1]["assessments"]
            return next(item for item in items if item["id"] == assessment_id)

        self.assertEqual((status()["status"], status()["assigned"], status()["in_progress"]), ("open", False, False))
        due = server.timestamp(server.utc_now() - timedelta(days=1))
        self.assertEqual(teacher.request("POST", f"/api/classes/{classroom['id']}/assessment-assignments",
                                         {"assessment_id": "absolute-unit-test", "due_at": due})[0], 201)
        self.assertEqual((status()["status"], status()["assigned"]), ("closed", True))
        # Хаагдсан шалгалтыг хоцорч өгч болно.
        code, attempt = student.request("POST", "/api/assessments/absolute-unit-test/start", {})
        self.assertEqual(code, 201)
        self.assertTrue(status()["in_progress"])
        self.assertLess(student.request("POST", f"/api/assessments/attempts/{attempt['attempt_id']}/submit", {"answers": {}})[0], 300)
        done = status()
        self.assertEqual((done["status"], done["points_earned"], done["percentage"], done["in_progress"]), ("done", 0, 0, False))
        self.assertNotIn("status", teacher.request("GET", "/api/assessments?grade=12")[1]["assessments"][0])

    def test_progress_report_and_teacher_access(self):
        teacher, _, student = self.classroom()
        empty = student.request("GET", "/api/student/progress")[1]
        self.assertEqual(len(empty["weeks"]), server.PROGRESS_WEEKS)
        self.assertEqual({(week["solved"], week["percent"]) for week in empty["weeks"]}, {(None, None)})
        self.assertIsNone(empty["stats"]["average_percent"])
        row = self.exercise()
        student.request("POST", f"/api/exercises/{row['id']}/attempts", {"answer": server.display_answer(row["answer_key"])})
        report = student.request("GET", "/api/student/progress")[1]
        self.assertEqual((report["weeks"][-1]["solved"], report["weeks"][-1]["percent"], report["weeks"][0]["solved"]), (1, 100, None))

        students = teacher.request("GET", "/api/teacher/students")[1]["students"]
        self.assertEqual([item["class_name"] for item in students], ["12А"])
        empty_class = teacher.request("POST", "/api/classes", {"name": "12Б", "grade": "12"})[1]["class"]
        listing = teacher.request("GET", "/api/teacher/students")[1]
        self.assertEqual([item["name"] for item in listing["classes"]], ["12А", "12Б"])
        self.assertNotIn(empty_class["id"], [item["class_id"] for item in listing["students"]])
        url = f"/api/teacher/students/{students[0]['id']}/progress"
        self.assertEqual(teacher.request("GET", url)[1]["weeks"], report["weeks"])
        other = self.user("other@example.test", "teacher")
        self.assertEqual(other.request("GET", url)[0], 404)
        self.assertEqual(other.request("GET", "/api/teacher/students")[1]["students"], [])
        self.assertEqual(student.request("GET", url)[0], 403)
        self.assertEqual(student.request("GET", "/api/teacher/students")[0], 403)
        self.assertEqual(teacher.request("GET", "/api/student/progress")[0], 403)


if __name__ == "__main__":
    unittest.main()
