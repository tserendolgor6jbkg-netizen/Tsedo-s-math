"""Video links saved on a lesson are embedded directly in the page."""
import tempfile
import threading
import unittest
from pathlib import Path

import server
from tests.test_server import APIClient

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана


class LinkParsingTests(unittest.TestCase):
    def test_supported_links_become_safe_embed_urls(self):
        cases = {
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5": ("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", False),
            "youtu.be/dQw4w9WgXcQ?si=abc": ("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", False),
            "https://youtube.com/shorts/dQw4w9WgXcQ": ("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ", True),
            "https://vimeo.com/123456789": ("https://player.vimeo.com/video/123456789", False),
            "https://www.tiktok.com/@user/video/7123456789012345678": ("https://www.tiktok.com/embed/v2/7123456789012345678", True),
            "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view?usp=sharing":
                ("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/preview", False),
        }
        for raw, (embed, vertical) in cases.items():
            link = server.parse_video_link(raw)
            self.assertEqual((link["embed_url"], link["vertical"]), (embed, vertical), raw)
        reel = server.parse_video_link("https://www.facebook.com/reel/123456789")
        self.assertTrue(reel["embed_url"].startswith("https://www.facebook.com/plugins/video.php?href=https%3A%2F%2F"))

    def test_unsupported_or_dangerous_links_are_refused(self):
        for raw in ("", "javascript:alert(1)", "data:text/html,x", "https://evil.example/watch?v=dQw4w9WgXcQ",
                    "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ", "https://youtube.com/watch?v=short",
                    "https://vm.tiktok.com/ZM123/", 'https://youtu.be/dQw4w9WgXcQ"><script>'):
            with self.assertRaises(server.APIError, msg=raw):
                server.parse_video_link(raw)


class LinkAPITests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous = (server.DB_PATH, server.LESSON_MEDIA_DIR)
        server.DB_PATH = Path(self.temp_dir.name) / "platform.sqlite3"
        server.LESSON_MEDIA_DIR = Path(self.temp_dir.name) / "l"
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
        server.DB_PATH, server.LESSON_MEDIA_DIR = self.previous
        self.temp_dir.cleanup()

    def user(self, email, role="student"):
        client = APIClient(self.base)
        payload = {"email": email, "display_name": email.split("@")[0], "password": "SecurePassword12"}
        if role == "teacher":
            payload.update(role="teacher", teacher_invite_code="TESTTEACHER42")
        self.assertEqual(client.request("POST", "/api/auth/register", payload)[0], 201)
        return client

    def test_teacher_saves_link_students_see_it_and_owner_deletes(self):
        teacher, student = self.user("teacher@example.test", "teacher"), self.user("student@example.test")
        lesson_id = server.load_lessons(None)[0]["id"]
        path = f"/api/learning/lessons/{lesson_id}/links"
        body = {"title": "Богино тайлбар", "url": "https://youtube.com/shorts/dQw4w9WgXcQ"}
        self.assertEqual(student.request("POST", path, body)[0], 403)
        self.assertEqual(teacher.request("POST", path, {"title": "x", "url": "https://example.com/v"})[0], 400)
        status, made = teacher.request("POST", path, body)
        self.assertEqual(status, 201)
        media = server.lesson_media_catalog()[lesson_id]
        self.assertEqual((media[0]["media_type"], media[0]["vertical"], media[0]["provider"]), ("link", True, "YouTube"))
        status, listing = student.request("GET", f"/api/learning/lessons/{lesson_id}")
        self.assertEqual(status, 200)
        self.assertIn("youtube-nocookie.com/embed/dQw4w9WgXcQ", str(listing))
        link_id = made["media"]["id"]
        self.assertEqual(student.request("DELETE", f"/api/learning/media/{link_id}")[0], 403)
        self.assertEqual(teacher.request("DELETE", f"/api/learning/media/{link_id}")[0], 200)
        self.assertNotIn(lesson_id, server.lesson_media_catalog())


if __name__ == "__main__":
    unittest.main()
