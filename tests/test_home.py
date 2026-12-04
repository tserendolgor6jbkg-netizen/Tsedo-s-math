"""«Өнөөдрийн самбар»: бодит ахицаас тооцно, өгөгдөлгүй бол хоосон."""
import unittest
from datetime import timedelta

import server
from tests import test_eesh_pdf

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана


class HomeBoardTests(unittest.TestCase):
    setUp = test_eesh_pdf.EeshPdfTests.setUp
    tearDown = test_eesh_pdf.EeshPdfTests.tearDown
    user = test_eesh_pdf.EeshPdfTests.user

    def home(self, client, grade="12"):
        code, body = client.request("GET", f"/api/home?grade={grade}")
        self.assertEqual(code, 200)
        return body

    def test_new_student_sees_empty_states(self):
        data = self.home(self.user("new@example.test"))
        self.assertEqual([task["kind"] for task in data["today"]], ["lesson", "daily"])
        self.assertFalse(data["stats"]["has_activity"])
        self.assertIsNone(data["stats"]["average_percent"])
        self.assertEqual(data["streak"], 1)
        self.assertEqual({t["state"] for c in data["journey"] for t in c["topics"]}, {"new"})
        self.assertEqual((data["upcoming"]["unit_test"], data["upcoming"]["eesh"], data["classes"], data["badges"]), (None, None, [], []))

    def test_progress_goals_and_upcoming(self):
        teacher = self.user("teacher@example.test", "teacher")
        classroom = teacher.request("POST", "/api/classes", {"name": "12А", "grade": "12"})[1]["class"]
        student = self.user("alpha@example.test")
        student.request("POST", "/api/classes/join", {"join_code": classroom["join_code"]})
        chapter = server.load_curriculum()["chapters"][0]
        topic = chapter["topics"][0]
        with server.connect_db() as db:
            rows = db.execute("SELECT id,answer_key FROM exercises WHERE chapter_id=? AND topic=? AND published=1 ORDER BY id", (chapter["id"], topic)).fetchall()
        first = rows[0]["id"]
        student.request("POST", f"/api/exercises/{first}/attempts", {"answer": "zzz"})
        data = self.home(student)
        self.assertEqual(data["journey"][0]["topics"][0]["state"], "practicing")
        errors = next(task for task in data["today"] if task["kind"] == "errors")
        self.assertEqual((errors["done"], errors["exercise_id"]), (False, first))
        self.assertEqual(data["stats"]["average_percent"], 0)

        for row in rows[:server.MASTERY_MIN_EXERCISES]:
            answer = server.display_answer(row["answer_key"])
            self.assertTrue(student.request("POST", f"/api/exercises/{row['id']}/attempts", {"answer": answer})[1]["correct"], row["id"])
        due = server.timestamp(server.utc_now() + timedelta(days=3))
        self.assertEqual(teacher.request("POST", f"/api/classes/{classroom['id']}/assessment-assignments", {"assessment_id": f"{chapter['id']}-unit-test", "due_at": due})[0], 201)
        eesh = (server.utc_now().astimezone(server.LOCAL_ZONE).date() + timedelta(days=40)).isoformat()
        goals = f"/api/classes/{classroom['id']}/goals"
        self.assertEqual(student.request("POST", goals, {"weekly_goal": 1})[0], 403)
        self.assertEqual(self.user("other@example.test", "teacher").request("POST", goals, {"weekly_goal": 1})[0], 404)
        self.assertEqual(teacher.request("POST", goals, {"weekly_goal": "-4"})[0], 400)
        self.assertEqual(teacher.request("POST", goals, {"weekly_goal": 50, "eesh_date": eesh})[0], 200)

        data = self.home(student)
        self.assertEqual(data["journey"][0]["topics"][0]["state"], "mastered")
        self.assertTrue(next(task for task in data["today"] if task["kind"] == "errors")["done"])
        self.assertEqual(data["classes"][0]["goal"], 50)
        self.assertEqual(data["classes"][0]["progress"], server.MASTERY_MIN_EXERCISES)
        self.assertEqual(data["upcoming"]["unit_test"]["days_left"], 3)
        self.assertEqual(data["upcoming"]["eesh"]["days_left"], 40)
        self.assertEqual(data["stats"]["mastered_topics"], 1)
        self.assertEqual(data["stats"]["week_days"], 1)
        self.assertEqual(data["badges"], [])
        self.assertEqual(student.request("POST", "/api/games/quiz", {"exercise_id": first, "answer": server.display_answer(rows[0]["answer_key"])})[0] < 300, True)
        self.assertEqual([b["badge_code"] for b in self.home(student)["badges"]], ["first_win"])
        board = self.home(teacher)
        self.assertEqual((board["role"], board["classes"][0]["progress"], board["classes"][0]["goal"]), ("teacher", server.MASTERY_MIN_EXERCISES, 50))

    def test_teacher_preview_is_an_empty_student_board(self):
        teacher = self.user("teacher@example.test", "teacher")
        code, data = teacher.request("GET", "/api/home?grade=12&preview=1")
        self.assertEqual((code, data["role"], data["streak"], data["classes"], data["stats"]["has_activity"]), (200, "student", 0, [], False))
        self.assertEqual(self.home(self.user("student@example.test"), "12&preview=1")["role"], "student")

    def test_guest_and_other_grades(self):
        student = self.user("six@example.test")
        self.assertEqual(self.home(student, "6")["today"], [])
        for grade in ("10", "11"):
            data = self.home(self.user(f"g{grade}@example.test"), grade)
            self.assertTrue(data["journey"] and data["today"])


if __name__ == "__main__":
    unittest.main()
