"""PDF-based ЭЕШ quizzes: upload with key, 100-minute attempt, level summary for teachers."""
import io
import json
import sys
import tempfile
import threading
import types
import unittest
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from unittest import mock

import server
from tests.test_server import APIClient

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"
KEY = "1 B 1\n2 d 2\n3 C 3\n2.1a 5 2\n2.1b 7"  # 2 нь кирилл/жижиг үсгээр өгөгдсөн ч зөв уншигдана


class EeshPdfTests(unittest.TestCase):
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

    def user(self, email, role="student"):
        client = APIClient(self.base)
        payload = {"email": email, "display_name": email.split("@")[0], "password": "SecurePassword12", "selected_grade": "12"}
        if role == "teacher":
            payload.update(role="teacher", teacher_invite_code="TESTTEACHER42")
        self.assertEqual(client.request("POST", "/api/auth/register", payload)[0], 201)
        return client

    def upload(self, teacher, key=KEY, **overrides):
        params = {"year": "2018", "variant": "B", "duration": "100", "key": key, "filename": "2018 B.pdf", **overrides}
        return teacher.request_bytes("POST", "/api/eesh/pdf-quizzes?" + urllib.parse.urlencode(params), PDF)

    def raw_get(self, client, path):
        try:
            with client.opener.open(self.base + path) as response:
                return response.code, response.headers, response.read()
        except urllib.error.HTTPError as error:
            return error.code, error.headers, error.read()

    def test_full_flow(self):
        teacher = self.user("teacher@example.test", "teacher")
        status, made = teacher.request("POST", "/api/classes", {"name": "12А", "grade": "12"})
        student_a, student_b = self.user("studenta@example.test"), self.user("studentb@example.test")
        for student in (student_a, student_b):
            self.assertEqual(student.request("POST", "/api/classes/join", {"join_code": made["class"]["join_code"]})[0], 200)
        outsider = self.user("outsider@example.test")

        # зөвхөн багш оруулна, түлхүүр буруу бол татгалзана
        self.assertEqual(self.upload(student_a)[0], 403)
        self.assertEqual(self.upload(teacher, key="1 ?")[0], 400)
        self.assertEqual(self.upload(teacher, key="1 B\n1 C")[0], 400)
        self.assertEqual(self.upload(teacher, year="1999")[0], 400)
        self.assertEqual(self.upload(teacher, year="2019", key="1 E 1")[0], 400)  # 2019 нь 4 сонголттой
        self.assertEqual(self.upload(teacher, variant="E")[0], 400)  # зөвхөн A–D
        status, body = self.upload(teacher)
        self.assertEqual(self.upload(teacher)[0], 409)  # ижил он+хувилбар давхцахгүй
        self.assertEqual((status, body["question_count"], body["max_points"]), (201, 5, 9))
        quiz_id = body["id"]

        status, listing = student_a.request("GET", "/api/eesh/pdf-quizzes")
        quiz = listing["quizzes"][0]
        self.assertEqual((quiz["duration_minutes"], quiz["status"], quiz["title"]), (100, "new", "2018 – B хувилбар"))
        self.assertNotIn("answer", json.dumps(listing))  # түлхүүр сурагчид харагдахгүй

        # эхлүүлэхээс өмнө PDF нээгдэхгүй
        self.assertEqual(self.raw_get(student_a, f"/api/eesh/pdf-quizzes/{quiz_id}/file")[0], 403)
        status, attempt = student_a.request("POST", f"/api/eesh/pdf-quizzes/{quiz_id}/start", {})
        self.assertEqual(status, 201)
        self.assertEqual(attempt["duration_minutes"], 100)
        self.assertEqual(attempt["questions"][0]["options"], list("ABCDE"))  # 2018 он 5 сонголттой
        self.assertEqual([(q["label"], q["kind"]) for q in attempt["questions"]],
                         [("1", "choice"), ("2", "choice"), ("3", "choice"), ("2.1a", "text"), ("2.1b", "text")])
        code, headers, data = self.raw_get(student_a, attempt["file_url"])
        self.assertEqual((code, headers["Content-Type"], data[:5]), (200, "application/pdf", b"%PDF-"))
        self.assertEqual(self.raw_get(outsider, attempt["file_url"])[0], 403)
        self.assertEqual(student_a.request("POST", f"/api/eesh/pdf-quizzes/{quiz_id}/start", {})[1]["attempt_id"], attempt["attempt_id"])

        status, result = student_a.request("POST", f"/api/eesh/pdf-attempts/{attempt['attempt_id']}/submit",
                                           {"answers": {"1": "b", "2": "D", "3": "A", "2.1a": "5", "2.1b": "8"}})
        self.assertEqual(status, 200)
        self.assertEqual((result["points_earned"], result["points_possible"], result["percentage"]), (5, 9, 56))
        self.assertEqual((result["level"], result["level_label"]), ("II", "Дунд"))
        self.assertEqual(student_a.request("POST", f"/api/eesh/pdf-attempts/{attempt['attempt_id']}/submit", {"answers": {}})[0], 409)
        self.assertEqual(student_a.request("POST", f"/api/eesh/pdf-quizzes/{quiz_id}/start", {})[0], 409)  # нэг л удаа
        self.assertEqual(student_a.request("GET", "/api/eesh/pdf-quizzes")[1]["quizzes"][0]["result"]["level"], "II")

        status, attempt_b = student_b.request("POST", f"/api/eesh/pdf-quizzes/{quiz_id}/start", {})
        status, result_b = student_b.request("POST", f"/api/eesh/pdf-attempts/{attempt_b['attempt_id']}/submit",
                                             {"answers": {"1": "B", "2": "D", "3": "C", "2.1a": "5", "2.1b": "7"}})
        self.assertEqual((result_b["percentage"], result_b["level"]), (100, "IV"))

        # багшийн нэгдсэн дүн: түвшний нэгтгэлтэй
        status, data = teacher.request("GET", f"/api/teacher/eesh/pdf-quizzes/{quiz_id}/results")
        self.assertEqual(status, 200)
        self.assertEqual((data["summary"]["students"], data["summary"]["submitted"]), (2, 2))
        self.assertEqual(data["summary"]["levels"], {"IV": 1, "III": 0, "II": 1, "I": 0})
        self.assertEqual(data["summary"]["average_percent"], 78.0)
        self.assertEqual(data["classes"][0]["IV"], 1)
        self.assertEqual(sorted(r["scaled"] for r in data["rows"])[-1], 800)
        self.assertEqual(data["summary"]["above_threshold"], 2)
        scale = f"/api/teacher/eesh/pdf-quizzes/{quiz_id}/scale"
        self.assertEqual(student_a.request("POST", scale, {"table": "0 200\n100 800"})[0], 403)
        self.assertEqual(teacher.request("POST", scale, {"table": "0 500\n100 300"})[0], 400)
        self.assertEqual(teacher.request("POST", scale, {"table": "0 200\n100 700"})[0], 200)
        rows = teacher.request("GET", f"/api/teacher/eesh/pdf-quizzes/{quiz_id}/results")[1]["rows"]
        self.assertEqual(sorted(r["scaled"] for r in rows), [478, 700])  # 5/9 ба 9/9
        self.assertEqual(self.raw_get(outsider, f"/api/eesh/pdf-quizzes/{quiz_id}/pages")[0], 403)
        self.assertEqual(self.raw_get(student_a, f"/api/eesh/pdf-quizzes/{quiz_id}/pages")[0], 200)
        self.assertEqual(student_a.request("GET", f"/api/teacher/eesh/pdf-quizzes/{quiz_id}/results")[0], 403)
        base = f"/api/teacher/eesh/pdf-quizzes/{quiz_id}/results"
        topics_url = f"/api/teacher/eesh/pdf-quizzes/{quiz_id}/topics"
        self.assertEqual(student_a.request("POST", topics_url, {"text": "1: А"})[0], 403)
        self.assertEqual(teacher.request("POST", topics_url, {"text": "99: А"})[0], 400)
        self.assertEqual(teacher.request("POST", topics_url, {"text": "1-3: Алгебр\n2.1: Геометр"})[1]["assigned"], 5)
        by_topic = teacher.request("GET", base + "?" + urllib.parse.urlencode({"topic": "Алгебр"}))[1]
        self.assertEqual(sorted(r["points_earned"] for r in by_topic["rows"]), [3, 6])
        self.assertEqual([r["max_points"] for r in by_topic["rows"]], [6, 6])
        self.assertIsNone(by_topic["rows"][0]["scaled"])
        other = teacher.request("POST", "/api/classes", {"name": "12Б", "grade": "12"})[1]["class"]
        empty = teacher.request("GET", f"{base}?class_id={other['id']}")[1]
        self.assertEqual((empty["summary"]["students"], [c["class_name"] for c in empty["classes"]]), (0, ["12Б"]))
        stranger = self.user("teacher2@example.test", "teacher")
        self.assertEqual(stranger.request("GET", f"{base}?class_id={other['id']}")[0], 404)
        full = teacher.request("GET", base)[1]
        self.assertEqual([t["topic"] for t in full["topics"]], ["Алгебр", "Геометр"])
        code, headers, one = self.raw_get(teacher, f"{base}.xlsx?class_id={made['class']['id']}&" + urllib.parse.urlencode({"topic": "Геометр"}))
        self.assertEqual(code, 200)
        code, headers, blob = self.raw_get(teacher, f"/api/teacher/eesh/pdf-quizzes/{quiz_id}/results.xlsx")
        self.assertEqual(code, 200)
        with zipfile.ZipFile(io.BytesIO(blob)) as archive:
            names = archive.namelist()
            self.assertIn("xl/worksheets/sheet3.xml", names)
            self.assertIn("xl/workbook.xml", names)
            workbook = archive.read("xl/workbook.xml").decode("utf-8")
            self.assertIn("Түвшний нэгтгэл", workbook)

        # устгах
        self.assertEqual(student_a.request("DELETE", f"/api/eesh/pdf-quizzes/{quiz_id}")[0], 403)
        self.assertEqual(teacher.request("DELETE", f"/api/eesh/pdf-quizzes/{quiz_id}")[0], 200)
        self.assertEqual(student_a.request("GET", "/api/eesh/pdf-quizzes")[1]["quizzes"], [])

    def test_levels(self):
        self.assertEqual([server.eesh_level(p)["level"] for p in (100, 85, 84, 70, 69, 50, 49, 0)],
                         ["IV", "IV", "III", "III", "II", "II", "I", "I"])

    def test_scaled_score_stays_in_range_and_grows(self):
        quiz = {"year": 2024, "scale_json": None}
        values = [server.eesh_scaled(p, 100, quiz)["scaled"] for p in range(101)]
        self.assertEqual((values[0], values[30], values[70], values[100]), (200, 550, 723, 800))  # жилийн мэдээлэлгүй: анхдагч
        self.assertEqual(values, sorted(values))

    def test_pages_are_rendered_with_pdf_library(self):
        class Image:
            def convert(self, mode):
                return self

            def save(self, path, *args, **kwargs):
                Path(path).write_bytes(b"\xff\xd8page")

        class Document:
            def __init__(self, path):
                pass

            def __len__(self):
                return 3

            def __getitem__(self, index):
                bitmap = type("Bitmap", (), {"to_pil": lambda self: Image()})()
                return type("Page", (), {"render": lambda self, scale: bitmap})()

            def close(self):
                pass

        fake = types.ModuleType("pypdfium2")
        fake.PdfDocument = Document
        teacher = self.user("teacher@example.test", "teacher")
        quiz_id = self.upload(teacher)[1]["id"]
        with mock.patch.dict(sys.modules, {"pypdfium2": fake}):
            pages = teacher.request("GET", f"/api/eesh/pdf-quizzes/{quiz_id}/pages")[1]["pages"]
        self.assertEqual(len(pages), 3)
        code, headers, data = self.raw_get(teacher, pages[2])
        self.assertEqual((code, headers["Content-Type"], data[:2]), (200, "image/jpeg", b"\xff\xd8"))
        self.assertEqual(self.raw_get(teacher, f"/api/eesh/pdf-quizzes/{quiz_id}/pages/4")[0], 404)

    def test_default_duration_is_100(self):
        quizzes = json.loads((server.ROOT / "data" / "eesh_quizzes.json").read_text(encoding="utf-8"))["quizzes"]
        self.assertTrue(all(q["duration_minutes"] == 100 for q in quizzes))


if __name__ == "__main__":
    unittest.main()


class EeshFiveVariantsTests(EeshPdfTests):
    def test_four_variants_per_year(self):
        teacher = self.user("teacher@example.test", "teacher")
        for variant in ("A", "B", "C", "D"):
            self.assertEqual(self.upload(teacher, variant=variant)[0], 201)
        student = self.user("student5@example.test")
        listing = student.request("GET", "/api/eesh/pdf-quizzes")[1]["quizzes"]
        self.assertEqual(sorted(q["variant"] for q in listing), ["A", "B", "C", "D"])
        self.assertEqual({q["year"] for q in listing}, {2018})


class EeshChoiceCountTests(EeshPdfTests):
    def test_other_years_have_four_options(self):
        teacher = self.user("teacher@example.test", "teacher")
        status, made = teacher.request("POST", "/api/classes", {"name": "12А", "grade": "12"})
        student = self.user("student4@example.test")
        student.request("POST", "/api/classes/join", {"join_code": made["class"]["join_code"]})
        quiz_id = self.upload(teacher, year="2019", key="1 B 1\n2 D 1")[1]["id"]
        attempt = student.request("POST", f"/api/eesh/pdf-quizzes/{quiz_id}/start", {})[1]
        self.assertEqual([q["options"] for q in attempt["questions"]], [list("ABCD")] * 2)


class EeshBuiltinChoiceTests(unittest.TestCase):
    def test_builtin_quiz_gets_four_distinct_choices_with_one_correct(self):
        quizzes = server.load_eesh_quizzes()
        for quiz in quizzes:
            choices = server.eesh_quiz_choices("seed", quiz)
            for question in quiz["questions"]:
                options = choices[question["id"]]
                self.assertEqual(len(options), 4)
                self.assertEqual(len(set(options)), 4)
                self.assertEqual(sum(server.answer_matches(o, question["answer"]) for o in options), 1, question["id"])
            self.assertEqual(choices, server.eesh_quiz_choices("seed", quiz))


class EeshKeyFileTests(unittest.TestCase):
    def test_prepared_2018_b_key_parses_to_36_choice_questions(self):
        key = server.parse_eesh_key((server.ROOT / "eesh_keys" / "2018-B.txt").read_text(encoding="utf-8"))
        self.assertEqual((len(key), sum(i["points"] for i in key)), (36, 72))
        self.assertTrue(all(q["options"] == list("ABCDE") for q in server.eesh_question_list(key, 5)))  # 2018 В файл 5 сонголттой
