"""Математикийн бичиглэлийн файлуудыг сервер өгнө; vendor хавтсаар өөр файл гарахгүй."""
import threading
import unittest
import urllib.error
import urllib.request

import server


class MathAssetTests(unittest.TestCase):
    def setUp(self):
        self.httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.httpd.server_port}/"

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()

    def status(self, path):
        try:
            with urllib.request.urlopen(self.base + path, timeout=10) as response:
                return response.status, response.headers["Content-Type"]
        except urllib.error.HTTPError as error:
            return error.code, None

    def test_math_files_are_served(self):
        self.assertEqual(self.status("mathtext.js")[0], 200)
        self.assertEqual(self.status("vendor/katex/katex.min.js")[0], 200)
        self.assertEqual(self.status("vendor/katex/katex.min.css")[0], 200)
        self.assertEqual(self.status("vendor/katex/fonts/KaTeX_Main-Regular.woff2"), (200, "font/woff2"))
        with urllib.request.urlopen(self.base, timeout=10) as response:
            page = response.read().decode("utf-8")
        self.assertIn('src="mathtext.js?v=', page)

    def test_nothing_else_is_served(self):
        for path in ("vendor/katex/LICENSE", "vendor/katex/fonts/../../../server.py", "vendor/katex/fonts/%2e%2e/%2e%2e/%2e%2e/.env"):
            self.assertEqual(self.status(path)[0], 404, path)


if __name__ == "__main__":
    unittest.main()
