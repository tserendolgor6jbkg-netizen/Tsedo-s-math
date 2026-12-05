"""Word (doc, docx) материал оруулахад сервер PDF болгож хадгална."""
import io
import os
import tempfile
import threading
import unittest
import urllib.request
import zipfile
from pathlib import Path
from unittest import mock
from urllib.parse import urlencode

import server
from tests.test_server import APIClient

server.REQUIRE_APPROVAL = False  # зөвшөөрлийн урсгалыг test_approval.py шалгана

WORD = Path(r"C:\Program Files\Microsoft Office\root\Office16\WINWORD.EXE")


def sample_docx() -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("[Content_Types].xml", (
            '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.'
            'wordprocessingml.document.main+xml"/></Types>'))
        archive.writestr("_rels/.rels", (
            '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
            'officeDocument" Target="word/document.xml"/></Relationships>'))
        archive.writestr("word/document.xml", (
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            '<w:body><w:p><w:r><w:t>Туршилтын хичээл</w:t></w:r></w:p></w:body></w:document>'))
    return buffer.getvalue()


class WordUploadTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous = (server.DB_PATH, server.LESSON_MEDIA_DIR)
        root = Path(self.temp_dir.name)
        server.DB_PATH, server.LESSON_MEDIA_DIR = root / "platform.sqlite3", root / "lessons"
        with server.RATE_LOCK:
            server.RATE_LIMITS.clear()
        server.schema()
        self.httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        self.httpd.teacher_invite_code = "TESTTEACHER42"
        self.httpd.dummy_password_hash = server.password_hash("dummy timing password")
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        self.base = f"http://127.0.0.1:{self.httpd.server_port}"
        self.teacher = APIClient(self.base)
        status, _ = self.teacher.request("POST", "/api/auth/register", {
            "email": "teacher@example.test", "display_name": "Багш", "password": "SecurePassword34",
            "role": "teacher", "teacher_invite_code": "TESTTEACHER42"})
        self.assertEqual(status, 201)

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=3)
        server.DB_PATH, server.LESSON_MEDIA_DIR = self.previous
        self.temp_dir.cleanup()

    def upload(self, filename, data):
        query = urlencode({"title": "Word хичээл", "filename": filename})
        return self.teacher.request_bytes("POST", f"/api/learning/lessons/absolute-modulus/media?{query}", data)

    def stored_files(self):
        return sorted(path.name for path in server.LESSON_MEDIA_DIR.glob("*") if path.is_file()) \
            if server.LESSON_MEDIA_DIR.exists() else []

    def test_word_file_is_stored_as_pdf(self):
        def fake_convert(source, target):
            self.assertEqual(source.suffix, ".docx")
            target.write_bytes(b"%PDF-1.7\nconverted\n%%EOF")

        with mock.patch.object(server, "convert_word_to_pdf", fake_convert):
            status, result = self.upload("Хичээл.docx", sample_docx())
        self.assertEqual(status, 201)
        media = result["media"]
        self.assertEqual((media["extension"], media["media_type"], media["original_name"]),
                         ("pdf", "document", "Хичээл.docx"))
        self.assertEqual(self.stored_files(), [f"lesson-{media['id']}.pdf"])
        with urllib.request.urlopen(self.base + media["url"]) as response:
            self.assertEqual(response.headers["Content-Type"], "application/pdf")
            self.assertTrue(response.read().startswith(b"%PDF-"))

    def test_invalid_word_file_is_rejected(self):
        for filename in ("bad.docx", "bad.doc"):
            self.assertEqual(self.upload(filename, b"not a word file")[0], 400)
        self.assertEqual(self.stored_files(), [])

    def test_failed_conversion_leaves_nothing_behind(self):
        def failing_convert(source, target):
            raise server.APIError(server.HTTPStatus.BAD_REQUEST, "Word файлыг PDF болгож чадсангүй.")

        with mock.patch.object(server, "convert_word_to_pdf", failing_convert):
            self.assertEqual(self.upload("a.docx", sample_docx())[0], 400)
        self.assertEqual(self.stored_files(), [])

    @unittest.skipUnless(os.name == "nt" and WORD.exists(), "Word шаардлагатай")
    def test_real_word_conversion(self):
        status, result = self.upload("Хичээл.docx", sample_docx())
        self.assertEqual(status, 201, result)
        with urllib.request.urlopen(self.base + result["media"]["url"]) as response:
            self.assertTrue(response.read(5) == b"%PDF-")


if __name__ == "__main__":
    unittest.main()
