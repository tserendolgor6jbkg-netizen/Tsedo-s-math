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
    user = test_eesh_pdf.EeshPdfTests.user
    raw_get = test_eesh_pdf.EeshPdfTests.raw_get

    def test_files_have_text_alternatives_and_shared_colours(self):
        files = sorted(FOLDER.glob("*.svg"))
        self.assertTrue({f"banner-{key}.svg" for key in ("default", *range(6, 13))} <= {path.name for path in files})
        icons = ("fraction", "numberline", "balance", "pythagoras", "graph", "unitcircle", "integral", "dice", "coin",
                 "rocket", "basketball", "bank", "speed", "joystick",
                 "clock", "testpaper", "pencil", "trophy", "medal", "star", "mascot", "mascot-happy", "mascot-thinking")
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

    def test_builtin_games_are_listed_by_grade_and_served_in_sandbox(self):
        teacher = self.user("games.teacher@example.test", role="teacher")
        expected = {"10": {"builtin-game-rocket", "builtin-game-basketball"}, "11": {"builtin-game-bank", "builtin-game-speed"}, "12": set()}
        for grade, games in expected.items():
            listed = teacher.request("GET", f"/api/simulations?grade={grade}")[1]["simulations"]
            self.assertEqual({item["id"] for item in listed if item["id"].startswith("builtin-game-")}, games)
            self.assertNotIn("path", listed[0] if listed else {})
        for identifier in expected["10"] | expected["11"]:
            status, headers, body = self.raw_get(teacher, f"/api/simulations/{identifier}/frame")
            self.assertEqual(status, 200)
            self.assertIn("sandbox allow-scripts", headers["Content-Security-Policy"])
            self.assertIn(b"<script>", body)
        for path in server.GAMES_DIR.glob("*.html"):
            source = path.read_text(encoding="utf-8")
            self.assertIsNone(re.search(r"<script[^>]+src=|<form|localStorage|fetch\(", source), path.name)

    def test_page_assets_are_versioned_and_revalidated(self):
        with urllib.request.urlopen(f"{self.base}/") as response:
            self.assertEqual(response.headers["Cache-Control"], "no-cache")
            page = response.read().decode("utf-8")
        for name in ("styles.css", "app.js", "assessment.js", "banner.js"):
            found = re.search(rf'"({re.escape(name)}\?v=\d+)"', page)
            self.assertIsNotNone(found, name)
            with urllib.request.urlopen(f"{self.base}/{found[1]}") as response:
                self.assertEqual(response.headers["Cache-Control"], "no-cache")

    def test_illustration_addresses_carry_a_version(self):
        with urllib.request.urlopen(f"{self.base}/") as response:
            page = response.read().decode("utf-8")
        found = re.search(r'<meta name="art-version" content="(\d{6,})">', page)
        self.assertIsNotNone(found)
        with urllib.request.urlopen(f"{self.base}/assets/illustrations/banner-12.svg?v={found[1]}") as response:
            self.assertEqual(response.status, 200)

    def test_every_banner_has_the_parts_the_animation_moves(self):
        script = (server.ROOT / "banner.js").read_text(encoding="utf-8")
        scenes = re.split(r"\n    (default|\d+): \(svg\)", script.split("const SCENES = {")[1].split("window.bannerMotion")[0])
        self.assertEqual(scenes[1::2], ["default", "6", "7", "8", "9", "10", "11", "12"])
        for key, body in zip(scenes[1::2], scenes[2::2]):
            source = (FOLDER / f"banner-{key}.svg").read_text(encoding="utf-8")
            names = set(re.findall(r'part\(svg, "(\w+)"\)', body)) | ({f"s{k}" for k in range(8)} if key == "6" else set())
            self.assertTrue(names, key)
            for name in names:
                self.assertIn(f'data-a="{name}"', source, f"{key}: {name}")

    def test_other_asset_paths_are_not_served(self):
        for path in ("assets/illustrations/missing.svg", "assets/illustrations/..%2F..%2Fserver.py", "assets/other.svg"):
            with self.assertRaises(urllib.error.HTTPError, msg=path):
                urllib.request.urlopen(f"{self.base}/{path}")


if __name__ == "__main__":
    unittest.main()
