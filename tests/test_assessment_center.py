"""Багшийн "Үнэлгээний төв": тооцоолол, эрх, даалгавар, тайлан."""
import io
import unittest
import urllib.request
import zipfile
from datetime import date, timedelta
from xml.etree import ElementTree as ET

import assessment_center as center
import server
from tests import test_eesh_pdf

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана


class RuleTests(unittest.TestCase):
    def test_levels(self):
        names = [(center.level_of(value) or {}).get("code") for value in (100, 80, 79, 60, 59, 40, 39, 0, None)]
        self.assertEqual(names, ["good", "good", "ok", "ok", "developing", "developing", "attention", "attention", None])

    def test_periods(self):
        today = date(2026, 12, 3)
        settings = {"school_name": "", "quarters": [
            {"start": "2026-09-01", "end": "2026-10-31"}, {"start": "2026-11-09", "end": "2026-12-30"},
            {"start": "", "end": ""}, {"start": "", "end": ""}]}
        period, window, previous, label, before = center.resolve_period("", settings, today)
        self.assertEqual((period, label, before), ("q2", "II улирал", "I улирал"))
        self.assertEqual(previous, (date(2026, 9, 1), date(2026, 10, 31)))
        self.assertEqual(center.resolve_period("30", settings, today)[2], (date(2026, 10, 5), date(2026, 11, 3)))
        self.assertIsNone(center.resolve_period("all", settings, today)[2])
        self.assertIsNone(center.resolve_period("q1", settings, today)[2])
        with self.assertRaises(ValueError):
            center.resolve_period("q3", settings, today)

    def test_two_weeks_of_decline(self):
        def work(day, earned):
            return {"key": day, "chapter": "absolute", "at": f"{day}T04:00:00Z", "earned": earned, "possible": 10, "parts": {}}

        def falling(*rows):
            data = {"records": {"s": {"exercises": [], "quizzes": [], "tests": [work(*row) for row in rows], "eesh": []}}, "questions": {}}
            return center.falling_weeks(data, "s", "test", "", date(2026, 12, 3))

        weeks = [("2026-11-10", 9), ("2026-11-17", 6), ("2026-11-24", 3)]
        self.assertEqual(falling(*weeks), [90, 60, 30])
        self.assertIsNone(falling(*weeks[:2]))
        self.assertIsNone(falling(*weeks, ("2026-12-01", 8)))

    def test_name_order(self):
        names = ["Үүрээ", "Ундрах", "Яруу", "Өлзий", "Оюу"]
        self.assertEqual(sorted(names, key=center.mn_key), ["Оюу", "Өлзий", "Ундрах", "Үүрээ", "Яруу"])


class AssessmentCenterTests(unittest.TestCase):
    setUp = test_eesh_pdf.EeshPdfTests.setUp
    tearDown = test_eesh_pdf.EeshPdfTests.tearDown
    user = test_eesh_pdf.EeshPdfTests.user

    def classroom(self):
        teacher = self.user("teacher@example.test", "teacher")
        classroom = teacher.request("POST", "/api/classes", {"name": "12А", "grade": "12"})[1]["class"]
        strong, weak = self.user("alpha@example.test"), self.user("beta@example.test")
        for student in (strong, weak):
            student.request("POST", "/api/classes/join", {"join_code": classroom["join_code"]})
        with server.connect_db() as db:
            rows = db.execute("""SELECT id,answer_key,points FROM exercises
                                 WHERE chapter_id='absolute' AND published=1 ORDER BY id LIMIT 4""").fetchall()
            ids = {row["display_name"]: row["id"] for row in db.execute("SELECT id,display_name FROM users")}
        for row in rows:
            answer = server.display_answer(row["answer_key"])
            self.assertTrue(strong.request("POST", f"/api/exercises/{row['id']}/attempts", {"answer": answer})[1]["correct"])
            weak.request("POST", f"/api/exercises/{row['id']}/attempts", {"answer": "zzz"})
        return teacher, classroom, strong, weak, rows

    def view(self, teacher, query=""):
        code, body = teacher.request("GET", f"/api/teacher/assessment?{query}")
        self.assertEqual(code, 200, body)
        return body

    def test_table_summary_and_risk(self):
        teacher, classroom, _, _, rows = self.classroom()
        view = self.view(teacher)
        result = view["result"]
        self.assertEqual([item["average"] for item in result["students"]], [100, 0])
        first = result["students"][0]
        self.assertEqual((first["chapters"]["absolute"], first["chapters"]["polynomials"], first["change"]), (100, None, None))
        self.assertEqual(result["chapter_averages"]["absolute"], 50)
        self.assertIsNone(result["chapter_averages"]["polynomials"])
        summary = result["summary"]
        self.assertEqual((summary["average"], summary["passing"], summary["total"], summary["at_risk"], summary["pending_review"], summary["change"]),
                         (50, 1, 2, 1, len(rows), None))
        self.assertEqual(result["risk"][0]["weak_chapter"]["id"], "absolute")
        empty = self.view(teacher, "chapter_id=polynomials")["result"]
        self.assertEqual((empty["summary"]["average"], empty["summary"]["at_risk"], len(empty["chapters"])), (None, 0, 1))
        self.assertIsNone(self.view(teacher, "type=test")["result"]["summary"]["average"])
        self.assertEqual(self.view(teacher, "period=30")["result"]["summary"]["average"], 50)

        url = f"/api/teacher/assessment/cell?class_id={classroom['id']}&student_id={first['id']}&chapter_id=absolute"
        detail = teacher.request("GET", url)[1]
        self.assertEqual(detail["percent"], 100)
        self.assertIn(100, [item["percent"] for item in detail["objectives"]])

    def test_unit_test_is_not_counted_twice(self):
        teacher, _, strong, _, _ = self.classroom()
        attempt = strong.request("POST", "/api/assessments/polynomials-unit-test/start", {})[1]
        self.assertLess(strong.request("POST", f"/api/assessments/attempts/{attempt['attempt_id']}/submit", {"answers": {}})[0], 300)
        exercise_only = self.view(teacher, "type=exercise&chapter_id=polynomials")["result"]
        self.assertIsNone(exercise_only["students"][0]["average"])
        both = self.view(teacher, "chapter_id=polynomials")["result"]["students"][0]
        self.assertEqual(both["average"], 0)

    def test_teacher_review_is_preferred(self):
        teacher, _, _, _, rows = self.classroom()
        attempts = teacher.request("GET", "/api/teacher/dashboard")[1]["attempts"]
        wrong = next(item for item in attempts if not item["correct"])
        self.assertLess(teacher.request("POST", f"/api/teacher/attempts/{wrong['id']}/review", {"points": wrong["points"]})[0], 300)
        result = self.view(teacher)["result"]
        self.assertGreater(result["students"][1]["average"], 0)
        self.assertEqual(result["summary"]["pending_review"], len(rows) - 1)

    def test_access_and_settings(self):
        teacher, classroom, strong, _, _ = self.classroom()
        self.assertEqual(strong.request("GET", "/api/teacher/assessment")[0], 403)
        other = self.user("other@example.test", "teacher")
        self.assertIsNone(self.view(other)["result"])
        self.assertEqual(other.request("GET", f"/api/teacher/assessment?class_id={classroom['id']}")[0], 404)
        self.assertEqual(other.request("GET", f"/api/teacher/assessment/report?scope=class&class_id={classroom['id']}")[0], 404)
        self.assertEqual(teacher.request("GET", "/api/teacher/assessment?type=simulation")[0], 400)
        bad = {"school_name": "x", "quarters": [{"start": "2026-10-01", "end": "2026-09-01"}]}
        self.assertEqual(teacher.request("POST", "/api/teacher/assessment/settings", bad)[0], 400)
        self.assertEqual(strong.request("POST", "/api/teacher/assessment/settings", {})[0], 403)
        today = server.utc_now().astimezone(server.LOCAL_ZONE).date()
        quarters = [{"start": (today - timedelta(days=100)).isoformat(), "end": (today - timedelta(days=40)).isoformat()},
                    {"start": (today - timedelta(days=30)).isoformat(), "end": (today + timedelta(days=30)).isoformat()}]
        code, saved = teacher.request("POST", "/api/teacher/assessment/settings", {"school_name": "1-р сургууль", "quarters": quarters})
        self.assertEqual((code, saved["school_name"]), (200, "1-р сургууль"))
        view = self.view(teacher)
        self.assertEqual((view["filters"]["period"], view["filters"]["previous_label"]), ("q2", "I улирал"))
        self.assertIsNone(view["result"]["summary"]["change"])  # өмнөх улиралд өгөгдөл алга
        self.assertEqual(self.view(other)["settings"]["school_name"], "")

    def test_assignment_for_one_student(self):
        teacher, classroom, strong, weak, rows = self.classroom()
        weak_id = self.view(teacher)["result"]["risk"][0]["id"]
        url = f"/api/classes/{classroom['id']}/assignments"
        self.assertEqual(teacher.request("POST", url, {"exercise_id": rows[0]["id"], "student_id": "nobody"})[0], 404)
        self.assertEqual(teacher.request("POST", url, {"exercise_id": rows[0]["id"], "student_id": weak_id})[0], 201)
        count = lambda client: len(client.request("GET", "/api/assignments")[1]["assignments"])
        self.assertEqual((count(weak), count(strong)), (1, 0))
        self.assertEqual(teacher.request("POST", url, {"exercise_id": rows[1]["id"]})[0], 201)
        self.assertEqual((count(weak), count(strong)), (2, 1))

    def test_report_and_colored_excel(self):
        teacher, classroom, _, _, _ = self.classroom()
        base = f"/api/teacher/assessment/report?scope=class&class_id={classroom['id']}&parts=chapters,objectives,change,items"
        code, report = teacher.request("GET", base)
        self.assertEqual(code, 200, report)
        entry = report["classes"][0]
        self.assertEqual(len(entry["objectives"]), len(entry["chapters"]))
        self.assertEqual({(item["tried"], item["correct"]) for item in entry["items"]}, {(2, 1)})
        student = entry["students"][1]
        one = teacher.request("GET", f"/api/teacher/assessment/report?scope=student&class_id={classroom['id']}&student_id={student['id']}")[1]
        self.assertEqual([item["name"] for item in one["classes"][0]["students"]], [student["name"]])
        teacher.request("POST", "/api/classes", {"name": "12А", "grade": "12"})
        everything = teacher.request("GET", "/api/teacher/assessment/report?scope=all")[1]
        self.assertEqual(len(everything["classes"]), 2)

        sheets = center.report_sheets(everything)
        names = [name for name, _ in sheets]
        self.assertEqual(len(names), len(set(names)))
        self.assertEqual(names[0], "Бүх анги")
        content = server.xlsx_workbook(center.report_sheets(report))
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            self.assertIn("xl/styles.xml", archive.namelist())
            for name in archive.namelist():
                ET.fromstring(archive.read(name))
            space = {"x": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
            book = ET.fromstring(archive.read("xl/workbook.xml"))
            titles = [node.get("name") for node in book.findall(".//x:sheet", space)]
            self.assertEqual(titles[:3], ["Нэгдсэн дүн", "I бүлэг", "II бүлэг"])
            first = ET.fromstring(archive.read("xl/worksheets/sheet1.xml"))
            texts = [node.text for node in first.iter(f"{{{space['x']}}}t")]
            for label in ("№", "Овог нэр", "I бүлэг %", "Дундаж %", "Түвшин", "Өөрчлөлт"):
                self.assertIn(label, texts)
            used = {cell.get("s") for cell in first.iter(f"{{{space['x']}}}c")}
            self.assertTrue({"1", "4", "5"} <= used)
        plain = server.xlsx_workbook([("A", [["x", 1]])])
        with zipfile.ZipFile(io.BytesIO(plain)) as archive:
            self.assertNotIn("xl/styles.xml", archive.namelist())

    def test_new_files_are_served(self):
        for name in ("assessment.js", "school-logo.png", "sitemap.xml"):
            with urllib.request.urlopen(f"{self.base}/{name}") as response:
                self.assertEqual(response.status, 200)


if __name__ == "__main__":
    unittest.main()
