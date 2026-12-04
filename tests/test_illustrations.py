"""SVG иллюстрациуд: сервер өгдөг, утгатай тайлбартай, өнгөө нэг газраас авдаг."""
import re
import unittest
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET

import server
from tests import test_eesh_pdf

FOLDER = server.ROOT / "assets" / "illustrations"
SVG = "{http://www.w3.org/2000/svg}"


class IllustrationTests(unittest.TestCase):
    setUp = test_eesh_pdf.EeshPdfTests.setUp
    tearDown = test_eesh_pdf.EeshPdfTests.tearDown

    def test_files_have_text_alternatives_and_shared_colours(self):
        files = sorted(FOLDER.glob("*.svg"))
        self.assertTrue({f"banner-{key}.svg" for key in ("default", *range(6, 13))} <= {path.name for path in files})
        icons = ("fraction", "numberline", "balance", "pythagoras", "graph", "unitcircle", "integral", "dice", "coin",
                 "rocket", "basketball", "bank", "speed", "joystick")
        self.assertTrue({f"icon-{name}.svg" for name in icons} <= {path.name for path in files})
        for path in files:
            source = path.read_text(encoding="utf-8")
            root = ET.fromstring(source)
            self.assertIn("viewBox", root.attrib, path.name)
            for tag in ("title", "desc"):
                self.assertTrue((root.find(SVG + tag).text or "").strip(), f"{path.name}: {tag}")
            self.assertIsNone(re.search(r"#[0-9A-Fa-f]{6}|Gradient|filter|<image|<script|href=", source), path.name)
            with urllib.request.urlopen(f"{self.base}/assets/illustrations/{path.name}") as response:
                self.assertEqual(response.headers["Content-Type"], "image/svg+xml")

    def test_other_asset_paths_are_not_served(self):
        for path in ("assets/illustrations/missing.svg", "assets/illustrations/..%2F..%2Fserver.py", "assets/other.svg"):
            with self.assertRaises(urllib.error.HTTPError, msg=path):
                urllib.request.urlopen(f"{self.base}/{path}")


if __name__ == "__main__":
    unittest.main()
