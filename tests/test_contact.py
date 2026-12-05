"""Холбоо барих мэдээлэл ба линк хуваалцах зураг."""
import base64
import unittest
import urllib.request

import server
from tests import test_eesh_pdf


class ContactTests(unittest.TestCase):
    tearDown = test_eesh_pdf.EeshPdfTests.tearDown
    user = test_eesh_pdf.EeshPdfTests.user

    def setUp(self):
        test_eesh_pdf.EeshPdfTests.setUp(self)
        server.RATE_LIMITS.clear()
        self.teacher = self.user("teacher@example.test", "teacher")

    def fetch(self, path):
        with urllib.request.urlopen(self.base + path) as response:
            return response.headers["Content-Type"], response.read()

    def test_teacher_edits_contact(self):
        student = self.user("alpha@example.test")
        empty = student.request("GET", "/api/site/contact")[1]["contact"]
        self.assertEqual(set(empty.values()), {""})
        data = {"name": "Туршилт", "phone": "9911-2233", "email": "t@example.test", "note": "Даваа\nМягмар"}
        self.assertEqual(student.request("POST", "/api/site/contact", data)[0], 403)
        for bad in ({"facebook": "javascript:alert(1)"}, {"email": "x"}, {"phone": "abc"}, {"name": "а" * 81}):
            self.assertEqual(self.teacher.request("POST", "/api/site/contact", data | bad)[0], 400, bad)
        self.assertEqual(self.teacher.request("POST", "/api/site/contact", data)[0], 200)
        saved = student.request("GET", "/api/site/contact")[1]["contact"]
        self.assertEqual((saved["phone"], saved["note"], saved["facebook"]), ("9911-2233", "Даваа\nМягмар", ""))

    def test_share_and_favicon_images_follow_teacher_uploads(self):
        default = (server.ROOT / "school-logo.png").read_bytes()
        self.assertEqual(self.fetch("/share-image"), ("image/png", default))
        self.assertEqual(self.fetch("/favicon-image"), ("image/png", default))
        cover = b"\xff\xd8\xff" + b"1" * 32
        data = {"data_url": "data:image/jpeg;base64," + base64.b64encode(cover).decode()}
        self.assertEqual(self.teacher.request("POST", "/api/site/cover", data)[0], 200)
        self.assertEqual(self.fetch("/share-image"), ("image/png", default))  # ковер зураг холбоосонд нөлөөлөхгүй
        logo = b"\xff\xd8\xff" + b"2" * 32
        data = {"data_url": "data:image/jpeg;base64," + base64.b64encode(logo).decode()}
        self.assertEqual(self.teacher.request("POST", "/api/site/logo", data)[0], 200)
        self.assertEqual(self.fetch("/share-image"), ("image/jpeg", logo))
        self.assertEqual(self.fetch("/favicon-image"), ("image/jpeg", logo))


if __name__ == "__main__":
    unittest.main()
