"""Teacher–student chat, AI assistant guards, and the teacher exercise-grade rule."""
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

import server
from tests.test_server import APIClient

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана


class ChatAiTests(unittest.TestCase):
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

    def user(self, email, role="student", grade="12"):
        client = APIClient(self.base)
        payload = {"email": email, "display_name": email.split("@")[0], "password": "SecurePassword12", "selected_grade": grade}
        if role == "teacher":
            payload.update(role="teacher", teacher_invite_code="TESTTEACHER42")
        status, body = client.request("POST", "/api/auth/register", payload)
        self.assertEqual(status, 201)
        return client, body["user"]["id"]

    def classroom(self):
        teacher, teacher_id = self.user("teacher@example.test", "teacher")
        status, made = teacher.request("POST", "/api/classes", {"name": "12А", "grade": "12"})
        self.assertEqual(status, 201)
        student, student_id = self.user("student@example.test")
        status, _ = student.request("POST", "/api/classes/join", {"join_code": made["class"]["join_code"]})
        self.assertEqual(status, 200)
        stranger, stranger_id = self.user("stranger@example.test")
        return teacher, teacher_id, student, student_id, stranger, stranger_id

    def test_chat_between_classmates_only_with_unread_counts(self):
        teacher, teacher_id, student, student_id, stranger, stranger_id = self.classroom()
        status, body = student.request("GET", "/api/chat/contacts")
        self.assertEqual([c["id"] for c in body["contacts"]], [teacher_id])
        status, body = teacher.request("GET", "/api/chat/contacts")
        self.assertEqual([c["id"] for c in body["contacts"]], [student_id])
        self.assertEqual(stranger.request("GET", "/api/chat/contacts")[1]["contacts"], [])
        self.assertEqual(student.request("POST", "/api/chat/messages", {"to": teacher_id, "body": "Сайн байна уу багш аа"})[0], 201)
        self.assertEqual(teacher.request("GET", "/api/chat/contacts")[1]["unread_total"], 1)
        status, body = teacher.request("GET", f"/api/chat/messages?with={student_id}")
        self.assertEqual([(m["mine"], m["body"]) for m in body["messages"]], [(False, "Сайн байна уу багш аа")])
        self.assertEqual(teacher.request("GET", "/api/chat/contacts")[1]["unread_total"], 0)
        self.assertEqual(teacher.request("POST", "/api/chat/messages", {"to": student_id, "body": "Сайн уу"})[0], 201)
        status, body = student.request("GET", f"/api/chat/messages?with={teacher_id}")
        self.assertEqual([m["mine"] for m in body["messages"]], [True, False])
        # outsiders and empty/oversized bodies are refused
        self.assertEqual(stranger.request("POST", "/api/chat/messages", {"to": teacher_id, "body": "hi"})[0], 403)
        self.assertEqual(stranger.request("GET", f"/api/chat/messages?with={teacher_id}")[0], 403)
        self.assertEqual(student.request("POST", "/api/chat/messages", {"to": teacher_id, "body": "   "})[0], 400)
        self.assertEqual(student.request("POST", "/api/chat/messages", {"to": teacher_id, "body": "x" * 1001})[0], 400)
        self.assertEqual(student.request("POST", "/api/chat/messages", {"to": stranger_id, "body": "hi"})[0], 403)
        guest = APIClient(self.base)
        self.assertEqual(guest.request("GET", "/api/chat/contacts")[0], 401)

    def test_ai_requires_login_validates_input_and_never_sends_personal_data(self):
        student, _ = self.user("ai@example.test", grade="11")
        guest = APIClient(self.base)
        self.assertEqual(guest.request("POST", "/api/ai/chat", {"messages": [{"role": "user", "content": "hi"}]})[0], 401)
        self.assertEqual(student.request("POST", "/api/ai/chat", {"messages": []})[0], 400)
        self.assertEqual(student.request("POST", "/api/ai/chat", {"messages": [{"role": "system", "content": "x"}]})[0], 400)
        with patch.object(server, "private_setting", return_value=""):
            status, body = student.request("POST", "/api/ai/chat", {"messages": [{"role": "user", "content": "2+2?"}]})
            self.assertEqual((status, body["error"]), (503, "ai_disabled"))
            self.assertEqual(student.request("GET", "/api/ai/status")[1], {"enabled": False})
        captured = {}

        def fake(messages, grade):
            captured["messages"], captured["grade"] = messages, grade
            return "4"

        with patch.object(server, "call_ai", fake):
            status, body = student.request("POST", "/api/ai/chat", {"messages": [
                {"role": "assistant", "content": "орхино"}, {"role": "user", "content": "2+2?"}]})
            self.assertEqual((status, body["reply"]), (200, "4"))
        self.assertEqual(captured["grade"], "11")
        self.assertEqual(captured["messages"], [{"role": "user", "content": "2+2?"}])
        self.assertNotIn("ai@example.test", str(captured))

    def test_ai_is_rate_limited(self):
        student, _ = self.user("rate@example.test")
        with patch.object(server, "call_ai", lambda messages, grade: "ok"):
            codes = [student.request("POST", "/api/ai/chat", {"messages": [{"role": "user", "content": "q"}]})[0] for _ in range(8)]
        self.assertEqual(codes[:6], [200] * 6)
        self.assertEqual(codes[6:], [429, 429])

    def test_teacher_can_try_any_grade_exercise_but_students_cannot_cross_grades(self):
        teacher, _ = self.user("t2@example.test", "teacher")
        student, _ = self.user("s12@example.test", grade="12")
        exercise = next(e for e in server.load_exercise_records() if e["id"] == "g10-01-01-b-01")
        answer = exercise["answer"].split("||")[0]
        self.assertEqual(teacher.request("POST", "/api/exercises/g10-01-01-b-01/attempts", {"answer": answer})[0], 201)
        self.assertEqual(student.request("POST", "/api/exercises/g10-01-01-b-01/attempts", {"answer": answer})[0], 409)


if __name__ == "__main__":
    unittest.main()
