"""ЭЕШ-ын импортолсон шалгалт: хэмжээст оноо, нийтлэх, жинхэнэ шалгалт, дасгал, үр дүн."""
import io
import json
import tempfile
import unittest
import zipfile
from datetime import timedelta
from pathlib import Path
from unittest import mock

import esh_exam
import esh_report
import server
from tests import test_eesh_pdf

CONFIG = json.loads((server.ROOT / "esh-materials" / "scale-config.json").read_text(encoding="utf-8"))


def item(label, answer, points, group=None):
    record = {"label": label, "answer": answer, "points": points, "images": [f"questions/q{esh_exam.task_of(label)}.jpg"]}
    return record | ({"group": group} if group else {})


# Нийт 100 оноо: I хэсэг 93, II хэсгийн нэг асуулт 7
ITEMS = [item("1", "B", 40), item("2", "D", 53), item("2.1a", "3", 3, "2.1(1)"), item("2.1b", "7", 0, "2.1(1)"),
         item("2.1c", "-", 4)]


def write_materials(root: Path, year: str, variant: str, items: list, issues=()) -> None:
    folder = root / year / variant / "questions"
    folder.mkdir(parents=True, exist_ok=True)
    for name in {path for entry in items for path in entry["images"]}:
        (folder.parent / name).write_bytes(b"\xff\xd8" + name.encode())
    (folder.parent / "import.json").write_text(json.dumps({
        "year": int(year), "variant": variant, "choiceCount": 5,
        "source": f"Эх сурвалж: Боловсролын үнэлгээний төв, ЭЕШ {year}, {variant} хувилбар",
        "formulas": [], "totals": {"part1": 93, "part2": 7, "all": sum(i["points"] for i in items)},
        "items": items, "issues": list(issues)}, ensure_ascii=False), encoding="utf-8")


class ScaleTests(unittest.TestCase):
    def check(self, year, expected):
        for raw, value in expected.items():
            self.assertAlmostEqual(esh_exam.scaled(raw, year, CONFIG)["scaled"], value, delta=1, msg=f"{year}: {raw}")

    def test_values_from_the_task(self):
        self.check(2023, {0: 200, 10: 320, 24: 500, 40: 605, 60: 689, 80: 748, 100: 800})
        self.check(2022, {23: 500, 50: 657})
        self.check(2019, {30: 550, 70: 723})

    def test_source_text_follows_the_data_used(self):
        self.assertEqual(esh_exam.scaled(24, 2023, CONFIG)["scale_source"],
                         "2023 оны ЭЕШ-ын дундаж (27), медиан (24) оноонд үндэслэсэн ойролцоо тооцоо")
        self.assertEqual(esh_exam.scaled(24, 2019, CONFIG)["scale_source"],
                         "Энэ оны мэдээлэл байхгүй тул 2022–2023 оны дүнгээр таамагласан ойролцоо тооцоо")

    def test_mean_and_median_give_mu_sigma_and_table_wins(self):
        config = CONFIG | {"years": {"2019": {"rawMean": 27, "rawMedian": 24}}}
        self.assertEqual(esh_exam.scaled(24, 2019, config)["scaled"], 500)
        self.assertEqual(esh_exam.scaled(40, 2019, config)["scaled"], 605)
        config = CONFIG | {"years": {"2023": {"mu": 3.1781, "sigma": 0.4854, "table": [[0, 200], [100, 700]]}}}
        result = esh_exam.scaled(50, 2023, config)
        self.assertEqual((result["scaled"], result["approximate"], result["scale_source"]),
                         (450, False, "2023 оны албан ёсны хувиргалтын хүснэгтээр"))

    def test_fractional_raw_and_limits(self):
        self.assertEqual(esh_exam.scaled(0.5, 2023, CONFIG)["scaled"], 200)
        self.assertEqual(esh_exam.scaled(99.9, 2023, CONFIG)["scaled"], 794)
        self.assertEqual(esh_exam.scaled(120, 2023, CONFIG)["scaled"], 800)


class ExamFlowTests(unittest.TestCase):
    setUp_base = test_eesh_pdf.EeshPdfTests.setUp
    tearDown_base = test_eesh_pdf.EeshPdfTests.tearDown
    user = test_eesh_pdf.EeshPdfTests.user
    raw_get = test_eesh_pdf.EeshPdfTests.raw_get

    def setUp(self):
        self.setUp_base()
        self.materials = tempfile.TemporaryDirectory()
        root = Path(self.materials.name)
        (root / "scale-config.json").write_text(json.dumps(CONFIG, ensure_ascii=False), encoding="utf-8")
        write_materials(root, "2024", "A", ITEMS)
        patcher = mock.patch.object(esh_exam, "MATERIALS", root)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.teacher = self.user("teacher@example.test", "teacher")
        status, made = self.teacher.request("POST", "/api/classes", {"name": "12А", "grade": "12"})
        self.student = self.user("student@example.test")
        self.student.request("POST", "/api/classes/join", {"join_code": made["class"]["join_code"]})

    def tearDown(self):
        self.tearDown_base()
        self.materials.cleanup()

    def load(self, publish=True):
        status, body = self.teacher.request("POST", "/api/teacher/eesh/import", {"year": 2024, "variant": "A"})
        self.assertIn(status, (200, 201), body)
        if publish:
            self.assertEqual(self.teacher.request("POST", f"/api/teacher/eesh/pdf-quizzes/{body['id']}/settings",
                                                  {"published": True})[0], 200)
        return body["id"]

    def listing(self, client):
        return client.request("GET", "/api/eesh/pdf-quizzes")[1]["quizzes"]

    def start(self, quiz_id, client=None):
        return (client or self.student).request("POST", f"/api/eesh/pdf-quizzes/{quiz_id}/start", {})

    def call(self, attempt_id, action, payload, client=None):
        return (client or self.student).request("POST", f"/api/eesh/pdf-attempts/{attempt_id}/{action}", payload)

    def result(self, attempt_id):
        return self.student.request("GET", f"/api/eesh/pdf-attempts/{attempt_id}/result")

    def move_expiry(self, attempt_id, delta):
        with server.connect_db() as db:  # sqlite3.connect файлыг нээлттэй үлдээдэг
            db.execute("UPDATE eesh_quiz_attempts SET expires_at=? WHERE id=?",
                       (server.timestamp(server.utc_now() + delta), attempt_id))

    def test_unpublished_exam_is_hidden_and_reimport_does_not_duplicate(self):
        self.assertEqual(self.student.request("POST", "/api/teacher/eesh/import", {"year": 2024, "variant": "A"})[0], 403)
        self.assertEqual(self.teacher.request("POST", "/api/teacher/eesh/import", {"year": 2024, "variant": "B"})[0], 404)
        quiz_id = self.load(publish=False)
        self.assertEqual(self.listing(self.student), [])
        self.assertEqual(self.start(quiz_id)[0], 404)
        self.assertEqual(self.student.request("POST", f"/api/eesh/pdf-quizzes/{quiz_id}/practice", {})[0], 404)
        self.assertEqual(self.raw_get(self.student, f"/api/eesh/pdf-quizzes/{quiz_id}/images/q1.jpg")[0], 404)
        self.assertEqual(self.raw_get(self.teacher, f"/api/eesh/pdf-quizzes/{quiz_id}/images/q1.jpg")[0], 200)
        self.assertEqual(self.load(publish=False), quiz_id)
        self.assertEqual(len(self.listing(self.teacher)), 1)
        self.assertEqual(self.teacher.request("DELETE", f"/api/eesh/pdf-quizzes/{quiz_id}")[0], 200)
        self.assertFalse((server.eesh_pdf_dir() / f"{quiz_id}.images").exists())

    def test_problem_cells_block_publishing_until_teacher_fixes_them(self):
        broken = [dict(i) for i in ITEMS]
        broken[2] = broken[2] | {"answer": ""}
        write_materials(Path(self.materials.name), "2024", "A", broken, ["1: эргэлзээтэй хариу.", "2.1a: эх түлхүүрт алга."])
        quiz_id = self.load(publish=False)
        base = f"/api/teacher/eesh/pdf-quizzes/{quiz_id}"
        self.assertEqual(self.teacher.request("POST", base + "/settings", {"published": True})[0], 409)
        review = self.teacher.request("GET", base + "/review")[1]
        self.assertEqual(sorted(review["problems"]["labels"]), ["1", "2.1a"])
        self.assertEqual(self.student.request("GET", base + "/review")[0], 403)
        self.assertEqual(self.teacher.request("POST", base + "/key", {"answers": {"2.1a": "x"}})[0], 400)
        self.assertEqual(self.teacher.request("POST", base + "/key", {"groups": {"2.1": "ab:3"}})[0], 400)
        saved = self.teacher.request("POST", base + "/key", {"answers": {"2.1a": "3"}, "confirmed": ["1"],
                                                            "explanations": {"1": "Тайлбар"}})[1]
        self.assertEqual(saved["problems"], {"labels": {}, "general": []})
        self.assertEqual(self.teacher.request("POST", base + "/settings", {"published": True})[0], 200)
        self.load(publish=False)  # дахин импорт: гараар зассан утга хэвээр, нийтлэл хэвээр
        quiz = self.listing(self.teacher)[0]
        self.assertEqual((quiz["problem_count"], quiz["published"]), (0, True))
        cells = self.teacher.request("GET", base + "/review")[1]["tasks"]
        self.assertEqual((cells[2]["cells"][0]["answer"], cells[0]["cells"][0]["explanation"]), ("3", "Тайлбар"))

    def test_real_exam_hides_answers_saves_and_scores(self):
        quiz_id = self.load()
        quiz = self.listing(self.student)[0]
        self.assertEqual((quiz["duration_minutes"], quiz["question_count"], quiz["max_points"]), (100, 3, 100))
        self.assertEqual([(p["questions"], p["points"]) for p in quiz["parts"]], [(2, 93), (1, 7)])
        self.assertEqual(self.raw_get(self.student, f"/api/eesh/pdf-quizzes/{quiz_id}/images/q1.jpg")[0], 403)
        status, paper = self.start(quiz_id)
        self.assertEqual(status, 201)
        text = json.dumps(paper, ensure_ascii=False)
        self.assertNotIn("expected", text)
        self.assertNotIn('"answer"', text)
        self.assertEqual([t["cells"] for t in paper["tasks"]], [["1"], ["2"], ["2.1a", "2.1b", "2.1c"]])
        self.assertEqual(self.raw_get(self.student, paper["tasks"][0]["images"][0])[0], 200)
        attempt = paper["attempt_id"]
        self.assertEqual(self.call(attempt, "save", {"answers": {"9": "A"}, "flags": []})[0], 400)
        self.assertEqual(self.call(attempt, "save", {"answers": {"1": "Z"}, "flags": []})[0], 400)
        self.assertEqual(self.call(attempt, "save", {"answers": {"1": "B", "2.1a": "3"}, "flags": ["2", "99"]})[0], 200)
        again = self.start(quiz_id)[1]  # хуудас хаагаад буцаж орсон
        self.assertEqual((again["attempt_id"], again["answers"], again["flags"]), (attempt, {"1": "B", "2.1a": "3"}, ["2"]))
        self.assertEqual(self.result(attempt)[0], 409)  # дуустал хариу харагдахгүй
        self.assertEqual(self.student.request("POST", f"/api/eesh/pdf-quizzes/{quiz_id}/practice", {})[0], 409)
        stranger = self.user("other@example.test")
        self.assertEqual(self.call(attempt, "save", {"answers": {}, "flags": []}, stranger)[0], 404)
        self.assertEqual(self.call(attempt, "submit", {"answers": {"1": "B", "2": "A", "2.1a": "3", "2.1b": "7", "2.1c": "5"}})[0], 200)
        status, result = self.result(attempt)
        self.assertEqual((status, result["points_earned"], result["percentage"], result["scaled"]), (200, 43, 43, 623))
        self.assertEqual([(p["earned"], p["points"]) for p in result["parts"]], [(40, 93), (3, 7)])
        self.assertEqual([q["status"] for q in result["questions"]], ["correct", "wrong", "partial"])
        self.assertEqual(result["questions"][1]["cells"][0]["expected"], "D")
        self.assertIn("ЭЕШ 2024, A хувилбар", result["source"])
        self.assertEqual(self.call(attempt, "save", {"answers": {}, "flags": []})[0], 409)
        self.assertEqual(self.start(quiz_id)[0], 409)  # нэг л удаа
        self.teacher.request("POST", f"/api/teacher/eesh/pdf-quizzes/{quiz_id}/settings", {"attempt_limit": 2})
        second = self.start(quiz_id)[1]
        self.assertNotEqual(second["attempt_id"], attempt)
        rows = self.teacher.request("GET", f"/api/teacher/eesh/pdf-quizzes/{quiz_id}/results")[1]["rows"]
        self.assertEqual((rows[0]["status"], rows[0]["scaled"]), ("Илгээсэн", 623))  # дуусаагүй 2 дахь нь дарахгүй
        # түлхүүр засахад өмнөх дүн дахин бодогдоно
        self.teacher.request("POST", f"/api/teacher/eesh/pdf-quizzes/{quiz_id}/key", {"answers": {"2": "A"}})
        self.assertEqual(self.result(attempt)[1]["points_earned"], 96)

    def test_time_is_enforced_by_the_server(self):
        quiz_id = self.load()
        attempt = self.start(quiz_id)[1]["attempt_id"]
        self.call(attempt, "save", {"answers": {"1": "B"}, "flags": []})
        self.move_expiry(attempt, timedelta(minutes=-2))  # хүлээх хугацааны дотор: интернэт сэргээд илгээсэн
        self.assertEqual(self.listing(self.student)[0]["status"], "expired")
        self.assertEqual(self.call(attempt, "submit", {"answers": {"1": "B", "2": "D"}})[0], 200)
        self.assertEqual(self.result(attempt)[1]["points_earned"], 93)

    def test_expired_exam_is_graded_from_saved_answers(self):
        quiz_id = self.load()
        attempt = self.start(quiz_id)[1]["attempt_id"]
        self.call(attempt, "save", {"answers": {"1": "B"}, "flags": []})
        self.move_expiry(attempt, -esh_exam.GRACE - timedelta(minutes=1))
        quiz = self.listing(self.student)[0]
        self.assertEqual((quiz["status"], quiz["result"]["points_earned"]), ("done", 40))
        self.assertEqual(self.call(attempt, "submit", {"answers": {"1": "B", "2": "D"}})[0], 200)  # хожуу илгээснийг тооцохгүй
        self.assertEqual(self.result(attempt)[1]["points_earned"], 40)

    def test_practice_shows_answers_per_question_and_does_not_score_the_exam(self):
        quiz_id = self.load()
        url = f"/api/eesh/pdf-quizzes/{quiz_id}/practice"
        paper = self.student.request("POST", url, {})[1]
        self.assertEqual(paper["checked"], {})
        self.assertNotIn("expected", json.dumps(paper))
        check = f"/api/eesh/practice/{paper['practice_id']}/check"
        self.assertEqual(self.student.request("POST", check, {"task": "1", "answers": {}})[0], 400)
        marked = self.student.request("POST", check, {"task": "1", "answers": {"1": "C"}})[1]["task"]
        self.assertEqual((marked["status"], marked["cells"][0]["expected"]), ("wrong", "B"))
        retry = self.student.request("POST", check, {"task": "1", "answers": {"1": "B"}})[1]["task"]
        self.assertEqual(retry["status"], "wrong")  # зөв хариуг харсны дараа өөрчлөхгүй
        self.assertEqual(list(self.student.request("POST", url, {})[1]["checked"]), ["1"])
        self.assertEqual(self.student.request("POST", url, {"reset": True})[1]["checked"], {})
        quiz = self.listing(self.student)[0]
        self.assertEqual((quiz["status"], quiz["result"], quiz["attempts_used"]), ("new", None, 0))


class TeacherReportTests(ExamFlowTests):
    def take(self, quiz_id, answers):
        attempt = self.start(quiz_id)[1]["attempt_id"]
        self.assertEqual(self.call(attempt, "submit", {"answers": answers})[0], 200)

    def test_report_lists_both_modes_averages_progress_and_missed_questions(self):
        quiz_id = self.load()
        practice = self.student.request("POST", f"/api/eesh/pdf-quizzes/{quiz_id}/practice", {})[1]["practice_id"]
        self.student.request("POST", f"/api/eesh/practice/{practice}/check", {"task": "1", "answers": {"1": "B"}})
        self.take(quiz_id, {"1": "B"})
        self.teacher.request("POST", f"/api/teacher/eesh/pdf-quizzes/{quiz_id}/settings", {"attempt_limit": 2})
        self.take(quiz_id, {"1": "B", "2.1a": "3", "2.1b": "7", "2.1c": "-"})
        data = self.teacher.request("GET", "/api/teacher/eesh/report")[1]
        self.assertEqual([(r["mode"], r["earned"], r["possible"]) for r in data["rows"]],
                         [("exam", 47, 100), ("exam", 40, 100), ("practice", 40, 40)])
        self.assertIsNone(data["rows"][2]["scaled"])
        first, second = (esh_exam.scaled(raw, 2024, CONFIG)["scaled"] for raw in (40, 47))
        self.assertEqual([p["scaled"] for p in data["progress"][0]["points"]], [first, second])
        self.assertEqual((data["summary"]["average_scaled"], data["classes"][0]["tested"]), (second, 1))  # сүүлийнх нь
        self.assertEqual([(m["task"], m["missed"], m["percent"]) for m in data["missed"]], [("2", 1, 100)])
        only = self.teacher.request("GET", "/api/teacher/eesh/report?mode=practice")[1]
        self.assertEqual([r["mode"] for r in only["rows"]], ["practice"])
        self.assertEqual(self.student.request("GET", "/api/teacher/eesh/report")[0], 403)
        self.assertEqual(self.teacher.request("GET", "/api/teacher/eesh/report?class_id=x")[0], 404)
        other = self.user("teacher2@example.test", "teacher")
        self.assertEqual(other.request("GET", "/api/teacher/eesh/report")[1]["rows"], [])
        code, headers, blob = self.raw_get(self.teacher, "/api/teacher/eesh/report.xlsx")
        self.assertEqual(code, 200)
        with zipfile.ZipFile(io.BytesIO(blob)) as archive:
            self.assertIn("xl/worksheets/sheet4.xml", archive.namelist())
            self.assertIn("Их алдсан асуулт", archive.read("xl/workbook.xml").decode("utf-8"))

    def test_scale_config_page_recomputes_parameters_and_old_results(self):
        quiz_id = self.load()
        self.take(quiz_id, {"1": "B"})
        url = "/api/teacher/eesh/scale-config"
        self.assertEqual(self.student.request("GET", url)[0], 403)
        self.assertEqual(self.student.request("POST", url, {"years": {}})[0], 403)
        for bad in ({"rawMean": "20", "rawMedian": ""}, {"rawMean": "20", "rawMedian": "25"}, {"table": "0,500\n100,300"},
                    {"rawMean": "x", "rawMedian": "2"}):
            self.assertEqual(self.teacher.request("POST", url, {"years": {"2024": bad}})[0], 400, bad)
        saved = self.teacher.request("POST", url, {"years": {"2024": {"rawMean": "27", "rawMedian": "24"}}})[1]
        year = next(y for y in saved["years"] if y["year"] == "2024")
        self.assertEqual((year["mu"], year["sigma"]), (3.1781, 0.4854))
        self.assertEqual(self.listing(self.student)[0]["result"]["scaled"], 605)  # 40 оноо, өмнөх дүн
        self.teacher.request("POST", url, {"years": {"2024": {"rawMean": "27", "rawMedian": "24",
                                                                "table": "raw,scaled\n0,200\n40,555\n100,800"}}})
        result = self.listing(self.student)[0]["result"]
        self.assertEqual((result["scaled"], result["approximate"]), (555, False))
        stored = json.loads((esh_exam.MATERIALS / "scale-config.json").read_text(encoding="utf-8"))
        self.assertEqual(stored["years"]["2022"], CONFIG["years"]["2022"])  # бусад он хөндөгдөхгүй

    # эцэг ангийн тестүүдийг дахин ажиллуулахгүй
    test_unpublished_exam_is_hidden_and_reimport_does_not_duplicate = None
    test_problem_cells_block_publishing_until_teacher_fixes_them = None
    test_real_exam_hides_answers_saves_and_scores = None
    test_time_is_enforced_by_the_server = None
    test_expired_exam_is_graded_from_saved_answers = None
    test_practice_shows_answers_per_question_and_does_not_score_the_exam = None


class ConfigParsingTests(unittest.TestCase):
    def test_2022_and_2023_parameters_match_the_given_values(self):
        for year in ("2022", "2023"):
            entry = esh_report.year_entry(year, CONFIG["years"][year], 100)
            self.assertEqual((entry["mu"], entry["sigma"]), (CONFIG["years"][year]["mu"], CONFIG["years"][year]["sigma"]))

    def test_csv_with_semicolons_and_decimal_commas(self):
        self.assertEqual(esh_report.parse_table("\ufeffАнхны;Хэмжээст\n0;200\n23,5;500\n100;800", 100),
                         [[0, 200], [23.5, 500], [100, 800]])
        self.assertIsNone(esh_report.parse_table("  \n", 100))
        with self.assertRaises(ValueError):
            esh_report.parse_table("0,200\nabc,def", 100)


@unittest.skipUnless(len(list(esh_exam.MATERIALS.glob("20*/[A-D]/import.json"))) == 32, "32 импорт бүрэн алга")
class AllVariantsTests(unittest.TestCase):
    setUp = test_eesh_pdf.EeshPdfTests.setUp
    tearDown = test_eesh_pdf.EeshPdfTests.tearDown
    user = test_eesh_pdf.EeshPdfTests.user

    def test_all_32_load_and_only_known_gaps_block_publishing(self):
        teacher = self.user("teacher@example.test", "teacher")
        listed = teacher.request("GET", "/api/teacher/eesh/imports")[1]["imports"]
        blocked = []
        for item in listed:
            status, made = teacher.request("POST", "/api/teacher/eesh/import", {"year": item["year"], "variant": item["variant"]})
            self.assertEqual((status, made["question_count"]), (201, 40), item)
            if made["problem_count"]:
                blocked.append(f'{item["year"]}{item["variant"]}')
        self.assertEqual(len(listed), 32)
        self.assertEqual(blocked, ["2020D", "2021A", "2021B", "2021C", "2021D"])
        self.assertEqual(len(teacher.request("GET", "/api/eesh/pdf-quizzes")[1]["quizzes"]), 32)


@unittest.skipUnless((esh_exam.MATERIALS / "2024" / "A" / "import.json").is_file(), "2024 A импорт алга")
class RealImportTests(unittest.TestCase):
    setUp = test_eesh_pdf.EeshPdfTests.setUp
    tearDown = test_eesh_pdf.EeshPdfTests.tearDown
    user = test_eesh_pdf.EeshPdfTests.user

    def test_2024_a_loads_clean_and_full_marks_give_800(self):
        teacher = self.user("teacher@example.test", "teacher")
        status, made = teacher.request("POST", "/api/teacher/eesh/import", {"year": 2024, "variant": "A"})
        self.assertEqual((status, made["question_count"], made["max_points"], made["problem_count"]), (201, 40, 100, 0))
        paper = teacher.request("POST", f"/api/eesh/pdf-quizzes/{made['id']}/start", {})[1]
        data = json.loads((esh_exam.MATERIALS / "2024" / "A" / "import.json").read_text(encoding="utf-8"))
        answers = {i["label"]: i["answer"] for i in data["items"]}
        teacher.request("POST", f"/api/eesh/pdf-attempts/{paper['attempt_id']}/submit", {"answers": answers})
        result = teacher.request("GET", f"/api/eesh/pdf-attempts/{paper['attempt_id']}/result")[1]
        self.assertEqual((result["points_earned"], result["scaled"]), (100, 800))


if __name__ == "__main__":
    unittest.main()
