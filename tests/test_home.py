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

    def test_cards_list_due_tasks_weekly_eesh_and_messages(self):
        teacher = self.user("teacher@example.test", "teacher")
        classroom = teacher.request("POST", "/api/classes", {"name": "12А", "grade": "12"})[1]["class"]
        student, mate = self.user("alpha@example.test"), self.user("beta@example.test")
        for client in (student, mate):
            client.request("POST", "/api/classes/join", {"join_code": classroom["join_code"]})
        with server.connect_db() as db:
            ids = [row["id"] for row in db.execute(
                """SELECT e.id FROM exercises e JOIN chapters c ON c.id=e.chapter_id
                   WHERE c.grade='12' AND e.published=1 ORDER BY e.id LIMIT 3""")]
            mate_id = db.execute("SELECT id FROM users WHERE email='beta@example.test'").fetchone()["id"]
        now = server.utc_now()
        for identifier, days in zip(ids, (9, None, 2)):
            due = server.timestamp(now + timedelta(days=days)) if days else None
            self.assertEqual(teacher.request("POST", f"/api/classes/{classroom['id']}/assignments", {"exercise_id": identifier, "due_at": due})[0], 201)
        chapter = server.load_curriculum()["chapters"][0]["id"]
        teacher.request("POST", f"/api/classes/{classroom['id']}/assessment-assignments",
                        {"assessment_id": f"{chapter}-unit-test", "due_at": server.timestamp(now + timedelta(days=5))})
        data = self.home(student)
        self.assertEqual((data["tasks_total"], [task["days_left"] for task in data["tasks"]]), (4, [2, 5, 9]))
        self.assertEqual([item["top"] for item in data["weekly_eesh"]["classes"]], [[]])
        self.assertEqual(len(data["weeks"]), server.PROGRESS_WEEKS)
        student.request("POST", f"/api/exercises/{ids[2]}/attempts", {"answer": "zzz"})
        with server.connect_db() as db:
            db.execute("""INSERT INTO eesh_quiz_attempts(id,quiz_id,user_id,started_at,expires_at,submitted_at,points_earned,max_points)
                          VALUES('a1','ep-x',?,?,?,?,30,40)""", (mate_id, server.timestamp(), server.timestamp(), server.timestamp()))
        data = self.home(student)
        self.assertEqual((data["tasks_total"], data["tasks"][0]["days_left"]), (3, 5))
        self.assertEqual([(row["percent"], row["me"]) for row in data["weekly_eesh"]["classes"][0]["top"]], [(75, False)])
        outsider = self.home(self.user("out@example.test"))
        self.assertEqual((outsider["tasks"], outsider["weekly_eesh"]["classes"]), ([], []))
        self.assertIsNone(self.home(student, "11")["weekly_eesh"])
        preview = self.home(teacher, "12&preview=1")
        self.assertEqual((preview["tasks"], preview["weekly_eesh"]["classes"], "messages" in preview), ([], [], False))
        with server.connect_db() as db:
            teacher_id = db.execute("SELECT id FROM users WHERE email='teacher@example.test'").fetchone()["id"]
        self.assertEqual(student.request("POST", "/api/chat/messages", {"to": teacher_id, "body": "Багшаа"})[0] < 300, True)
        messages = self.home(teacher)["messages"]
        self.assertEqual([(m["body"], m["unread"]) for m in messages], [("Багшаа", 1)])

    def test_weekly_eesh_top_five_per_class(self):
        teacher = self.user("teacher@example.test", "teacher")
        rooms = [teacher.request("POST", "/api/classes", {"name": name, "grade": "12"})[1]["class"] for name in ("12А", "12Б")]
        scores = {"a": 40, "b": 90, "c": 70, "d": 80, "e": 60, "f": 50, "zero": 0}
        clients = {}
        for key in [*scores, "other"]:
            clients[key] = self.user(f"top-{key}@example.test")
            clients[key].request("POST", "/api/classes/join", {"join_code": rooms[1 if key == "other" else 0]["join_code"]})
        with server.connect_db() as db:
            for key, score in [*scores.items(), ("other", 100), ("b", 20)]:
                user_id = db.execute("SELECT id FROM users WHERE email=?", (f"top-{key}@example.test",)).fetchone()["id"]
                db.execute("""INSERT INTO eesh_quiz_attempts(id,quiz_id,user_id,started_at,expires_at,submitted_at,points_earned,max_points)
                              VALUES(?,?,?,?,?,?,?,100)""",
                           (f"{key}-{score}", f"ep-{score}", user_id, server.timestamp(), server.timestamp(), server.timestamp(), score))
        groups = self.home(clients["a"])["weekly_eesh"]["classes"]
        self.assertEqual([(g["name"], [row["percent"] for row in g["top"]]) for g in groups], [("12А", [90, 80, 70, 60, 50])])
        mine = self.home(clients["d"])["weekly_eesh"]["classes"][0]["top"]
        self.assertEqual([row["me"] for row in mine], [False, True, False, False, False])
        by_name = {item["name"]: [row["percent"] for row in item["eesh_top"]] for item in self.home(teacher)["classes"]}
        self.assertEqual(by_name, {"12А": [90, 80, 70, 60, 50], "12Б": [100]})

    def test_guest_and_other_grades(self):
        student = self.user("six@example.test")
        self.assertEqual(self.home(student, "6")["today"], [])
        for grade in ("10", "11"):
            data = self.home(self.user(f"g{grade}@example.test"), grade)
            self.assertTrue(data["journey"] and data["today"])


if __name__ == "__main__":
    unittest.main()
