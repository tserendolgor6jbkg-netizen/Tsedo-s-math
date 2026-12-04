"""Multiple-choice unit tests with visible grades, and in-page lesson file previews."""
import os
import tempfile
import threading
import unittest
from pathlib import Path

import server
from tests.test_server import APIClient

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана

ROOT = Path(__file__).resolve().parent.parent


class AssessmentMediaTests(unittest.TestCase):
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

    def student(self, grade):
        client = APIClient(self.base)
        status, _ = client.request("POST", "/api/auth/register", {
            "email": f"s{grade}@example.test", "display_name": "Сурагч", "password": "SecurePassword12", "selected_grade": grade})
        self.assertEqual(status, 201)
        return client

    def answer_keys(self):
        with server.connect_db() as db:
            return {row["id"]: row["answer_key"] for row in db.execute("SELECT id,answer_key FROM exercises")}

    def test_unit_test_is_multiple_choice_and_grade_is_visible(self):
        for grade in ("10", "11"):
            client = self.student(grade)
            status, listing = client.request("GET", "/api/assessments")
            self.assertEqual(status, 200)
            self.assertTrue(listing["assessments"])
            assessment_id = listing["assessments"][0]["id"]
            status, started = client.request("POST", f"/api/assessments/{assessment_id}/start", {})
            self.assertEqual(status, 201)
            keys = self.answer_keys()
            for question in started["questions"]:
                choices = question["choices"]
                self.assertEqual(len(choices), len(set(choices)))
                self.assertGreaterEqual(len(choices), 4)
                matching = [c for c in choices if server.answer_matches(c, keys[question["id"]])]
                self.assertEqual(len(matching), 1, question["id"])  # яг нэг зөв сонголт
            # хоёр дахь эхлүүлэлт ижил сонголттой (дахин ачаалахад өөрчлөгдөхгүй)
            _, again = client.request("POST", f"/api/assessments/{assessment_id}/start", {})
            self.assertEqual(again["attempt_id"], started["attempt_id"])
            self.assertEqual([q["choices"] for q in again["questions"]], [q["choices"] for q in started["questions"]])
            answers = {q["id"]: next(c for c in q["choices"] if server.answer_matches(c, keys[q["id"]]))
                       for q in started["questions"]}
            status, result = client.request("POST", f"/api/assessments/attempts/{started['attempt_id']}/submit", {"answers": answers})
            self.assertEqual((status, result["percentage"], result["grade"], result["grade_label"]), (200, 100, "A", "Онц"))
            status, dashboard = client.request("GET", "/api/student/dashboard")
            self.assertEqual(dashboard["assessments"][0]["grade"], "A")
            self.assertEqual(dashboard["assessments"][0]["percentage"], 100)
            # буруу/хоосон хариулт
            _, second = client.request("POST", f"/api/assessments/{assessment_id}/start", {})
            status, result = client.request("POST", f"/api/assessments/attempts/{second['attempt_id']}/submit", {"answers": {}})
            self.assertEqual((result["percentage"], result["grade"]), (0, "F"))
            self.assertTrue(all(item["correct_answer"] for item in result["answers"].values()))

    def test_grade_scale(self):
        self.assertEqual([server.grade_for_percent(p)["grade"] for p in (100, 90, 89, 80, 70, 60, 59, 0)],
                         ["A", "A", "B", "B", "C", "D", "F", "F"])

    def test_media_catalog_has_inline_preview_urls(self):
        server.LESSON_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
        self.student("12")
        with server.connect_db() as db:
            uploader = db.execute("SELECT id FROM users").fetchone()["id"]
            for media_id, ext, kind in (("a" * 32, "pdf", "document"), ("b" * 32, "pptx", "presentation"), ("c" * 32, "mp4", "video")):
                db.execute("""INSERT INTO lesson_media(id,lesson_id,title,original_name,extension,media_type,size_bytes,uploaded_by,created_at)
                              VALUES(?,?,?,?,?,?,?,?,?)""", (media_id, "L1", "t", f"f.{ext}", ext, kind, 10, uploader, "2026-01-01T00:00:00+00:00"))
        by_ext = {m["extension"]: m for m in server.lesson_media_catalog()["L1"]}
        self.assertEqual(by_ext["pdf"]["preview_url"], by_ext["pdf"]["url"])
        self.assertEqual(by_ext["pptx"]["preview_url"], f"/media/lessons/{'b' * 32}.preview.pptx")
        self.assertIsNone(by_ext["mp4"]["preview_url"])

    @unittest.skipUnless(os.name == "nt" and Path(r"C:\Program Files\Microsoft Office\root\Office16\POWERPNT.EXE").exists(), "PowerPoint шаардлагатай")
    def test_powerpoint_is_converted_to_pdf_for_inline_view(self):
        server.LESSON_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
        media_id = "d" * 32
        source = server.LESSON_MEDIA_DIR / f"lesson-{media_id}.pptx"
        source.write_bytes((ROOT / "data" / "eesh_materials" / "2024-a.pptx").read_bytes())
        preview = server.ensure_presentation_preview(media_id, source)
        self.assertTrue(preview.read_bytes().startswith(b"%PDF-"))
        # HTTP-ээр ч дотроо харагдах PDF болж ирнэ
        self.student("12")
        with server.connect_db() as db:
            uploader = db.execute("SELECT id FROM users").fetchone()["id"]
            db.execute("""INSERT INTO lesson_media(id,lesson_id,title,original_name,extension,media_type,size_bytes,uploaded_by,created_at)
                          VALUES(?,?,?,?,?,?,?,?,?)""", (media_id, "L1", "t", "f.pptx", "pptx", "presentation", 10, uploader, "2026-01-01T00:00:00+00:00"))
        import urllib.request
        with urllib.request.urlopen(f"{self.base}/media/lessons/{media_id}.preview.pptx") as response:
            self.assertEqual(response.headers["Content-Type"], "application/pdf")
            self.assertIn("inline", response.headers["Content-Disposition"])
            self.assertTrue(response.read(5) == b"%PDF-")


if __name__ == "__main__":
    unittest.main()
