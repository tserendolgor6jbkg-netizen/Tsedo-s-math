"""Teacher downloads a report for one class only, split by chapter and topic."""
import io
import unittest
import urllib.parse
import zipfile
from xml.etree import ElementTree as ET

import server
from tests import test_eesh_pdf

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def sheets(blob):
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        names = [s.get("name") for s in ET.fromstring(archive.read("xl/workbook.xml")).iter(NS + "sheet")]
        return {name: "|".join(node.text or "" for node in ET.fromstring(archive.read(f"xl/worksheets/sheet{i}.xml")).iter()
                               if node.tag in (NS + "t", NS + "v")) for i, name in enumerate(names, 1)}


class ClassReportTests(unittest.TestCase):
    setUp = test_eesh_pdf.EeshPdfTests.setUp
    tearDown = test_eesh_pdf.EeshPdfTests.tearDown
    user = test_eesh_pdf.EeshPdfTests.user
    raw_get = test_eesh_pdf.EeshPdfTests.raw_get

    def test_report_is_limited_to_one_class_and_grouped(self):
        teacher = self.user("teacher@example.test", "teacher")
        classes = {name: teacher.request("POST", "/api/classes", {"name": name, "grade": "12"})[1]["class"] for name in ("12А", "12Б")}
        chapter = server.load_curriculum()["chapters"][0]
        students = {}
        for name, email in (("12А", "alpha@example.test"), ("12Б", "bravo@example.test")):
            students[name] = self.user(email)
            students[name].request("POST", "/api/classes/join", {"join_code": classes[name]["join_code"]})
        with server.connect_db() as db:
            exercise = db.execute("SELECT id,topic FROM exercises WHERE chapter_id=? AND published=1 LIMIT 1", (chapter["id"],)).fetchone()
        self.assertEqual(students["12А"].request("POST", f"/api/exercises/{exercise['id']}/attempts", {"answer": "zzz"})[0] < 300, True)

        base = f"/api/teacher/report.xlsx?class_id={classes['12А']['id']}"
        code, headers, blob = self.raw_get(teacher, base)
        self.assertEqual(code, 200)
        self.assertIn("filename*=UTF-8''", headers["Content-Disposition"])
        book = sheets(blob)
        self.assertEqual(len(book), len(server.load_curriculum()["chapters"]) + 1)
        text = "|".join(book.values())
        self.assertIn("alpha", text)
        self.assertNotIn("bravo", text)
        self.assertIn("zzz", book["Бүлэг 1"])

        query = urllib.parse.urlencode({"chapter_id": chapter["id"], "topic": exercise["topic"]})
        book = sheets(self.raw_get(teacher, f"{base}&{query}")[2])
        self.assertEqual(len(book), 2)
        other_topics = [t for t in chapter["topics"] if t != exercise["topic"]]
        self.assertFalse([t for t in other_topics if f"|{t}|" in "|".join(book.values())])

        other = self.user("other@example.test", "teacher")
        self.assertEqual(self.raw_get(other, base)[0], 404)
        self.assertEqual(self.raw_get(students["12А"], base)[0], 403)
        self.assertEqual(teacher.request("GET", "/api/teacher/report-chapters?grade=10")[0], 200)
