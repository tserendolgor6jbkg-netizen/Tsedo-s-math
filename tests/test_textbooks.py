"""Сурах бичгийн холбоос: багш нэмж, устгана; бүгд уншина."""
import unittest

import server
from tests import test_eesh_pdf


class TextbookTests(unittest.TestCase):
    tearDown = test_eesh_pdf.EeshPdfTests.tearDown
    user = test_eesh_pdf.EeshPdfTests.user

    def setUp(self):
        test_eesh_pdf.EeshPdfTests.setUp(self)
        server.RATE_LIMITS.clear()

    def test_teacher_manages_links_by_grade(self):
        teacher = self.user("teacher@example.test", "teacher")
        student = self.user("alpha@example.test")
        book = {"grade": "10", "title": "Математик X", "url": "https://example.org/math10"}
        self.assertEqual(student.request("POST", "/api/textbooks", book)[0], 403)
        for url in ("http://example.org/a", "javascript:alert(1)", "https://", "https://a b.org/", "https://u:p@example.org/"):
            self.assertEqual(teacher.request("POST", "/api/textbooks", book | {"url": url})[0], 400, url)
        self.assertEqual(teacher.request("POST", "/api/textbooks", book)[0], 201)
        items = student.request("GET", "/api/textbooks?grade=10")[1]["textbooks"]
        self.assertEqual([(item["title"], item["host"], item["can_delete"]) for item in items],
                         [("Математик X", "example.org", False)])
        self.assertEqual(student.request("GET", "/api/textbooks?grade=11")[1], {"textbooks": []})
        link = f"/api/textbooks/{items[0]['id']}"
        self.assertEqual(student.request("DELETE", link, {})[0], 403)
        self.assertTrue(teacher.request("GET", "/api/textbooks?grade=10")[1]["textbooks"][0]["can_delete"])
        self.assertEqual(teacher.request("DELETE", link, {})[0], 200)
        self.assertEqual(student.request("GET", "/api/textbooks?grade=10")[1], {"textbooks": []})


if __name__ == "__main__":
    unittest.main()
