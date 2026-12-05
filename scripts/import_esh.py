"""ЭЕШ-ын асуулт ба түлхүүрийн файлыг уншиж, сайтын сорилын түлхүүрийн форматад хөрвүүлнэ.

    python scripts/import_esh.py 2024 A
    python scripts/import_esh.py 2018 B --compare instance/platform.sqlite3

Гаралт (esh-materials/<он>/<хувилбар>/ дотор, дахин ажиллуулахад дарж бичнэ):
    import.json          түлхүүр [{label, answer, points, group?, images}] ба асуудлын жагсаалт
    questions/*.jpg      асуулт тус бүрийн тайрсан зураг
Өгөгдлийн санд юу ч бичихгүй. Уншигдаагүй зүйлийг таамаглахгүй: хоосон үлдээж тайланд бичнэ.
"""
import argparse
import json
import re
import shutil
import sqlite3
import sys
from pathlib import Path

import pypdfium2
import pypdfium2.raw as pdfium_c
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
MATERIALS = ROOT / "esh-materials"
LAYOUT = Path(__file__).with_name("esh_layout.json")
KEY_FILES = Path(__file__).with_name("esh_keys")  # зурган түлхүүрийг нүдээр уншиж хуулсан файлууд
VARIANTS = "ABCD"
SCALE = 2.5
PART_II = ("2.1", "2.2", "2.3", "2.4")


def decode(char: str) -> str:
    """ЭЕШ-ын PDF-үүдийн фонт кирилл, цифрийг шилжүүлсэн кодоор хадгалдаг."""
    code = ord(char)
    if 0x230 <= code <= 0x28F:
        return chr(code + 0x1D6)
    if 0x03 <= code <= 0x1E and char not in "\r\n":
        return chr(code + 0x1D)
    return {"ԧ": "ө", "ԛ": "ү", "Ԧ": "Ө", "Ԛ": "Ү", "λ": "ө"}.get(char, char)


class Page:
    def __init__(self, page):
        self.page = page
        self.width, self.height = page.get_size()
        text = page.get_textpage()
        raw = [(chr(pdfium_c.FPDFText_GetUnicode(text, index)), index) for index in range(text.count_chars())]
        self.text = "".join(decode(char) for char, _ in raw)
        self._textpage = text

    def box(self, index: int) -> tuple[float, float]:
        """Тэмдэгтийн (зүүн зах, дээд зах) — дээрээс доош, цэгээр."""
        left, _, _, top = self._textpage.get_charbox(index)
        return left, self.height - top


def find_questions(pages: list[Page], skip: list[int]) -> tuple[dict[str, tuple[int, float]], list[tuple[int, float]], dict[str, int]]:
    """Асуулт бүрийн (хуудас, дээд зах), “Бодлого N-ээс M …” дэд гарчгууд. skip: томьёоны хуудсууд (тэдгээр ч дугаартай)."""
    starts: dict[str, tuple[int, float]] = {}
    headers: list[tuple[int, float]] = []
    offsets: dict[str, int] = {}  # бүх хуудсыг залгасан текст дэх асуулт бүрийн эхлэл
    passed = 0
    expected = 1
    wanted = list(PART_II)
    for number, page in enumerate(pages):
        if number + 1 in skip:
            passed += len(page.text) + 1
            continue
        for match in re.finditer(r"Бодлого\s*\d+-\S+\s+\d+", page.text):
            left, top = page.box(match.start())
            if 0 < left < 150:
                headers.append((number, top))
        for match in re.finditer(r"ХОЁРДУГААР|Хоёрдугаар\s+хэсэг\.?\s+НӨХӨХ", page.text):
            left, top = page.box(match.start())
            if 0 < left < page.width * 0.6:
                headers.append((number, top))
        for match in re.finditer(r"(?<![\d.])(\d{1,2})\.", page.text):
            if expected <= 36 and int(match.group(1)) == expected:
                left, top = page.box(match.start())
                if 0 < left < 80:
                    starts[str(expected)] = (number, top)
                    offsets[str(expected)] = passed + match.start()
                    expected += 1
        for match in re.finditer(r"2\.[1-4]", page.text):
            if expected >= 36 and wanted and match.group() == wanted[0]:  # 36 дутуу эхтэй хувилбар ч бий
                left, top = page.box(match.start())
                if 0 < left < 100:
                    offsets[wanted[0]] = passed + match.start()
                    starts[wanted.pop(0)] = (number, top)
        passed += len(page.text) + 1
    return starts, headers, offsets


def part_one_points(pages: list[Page], offsets: dict[str, int]) -> dict[str, int]:
    """“Бодлого 1-ээс 8 тус бүр 1 оноотой” гарчиг, эсвэл асуулт бүрийн ард бичсэн “/2оноо/”."""
    text = "\n".join(page.text for page in pages)
    points: dict[str, int] = {}
    for first, last, value in re.findall(r"Бодлого\s*(\d+)-\S+\s+(\d+)\s+тус\s+бүр\s+(\d)\s+оно", text):
        for number in range(int(first), int(last) + 1):
            points[str(number)] = int(value)
    if points:
        return points
    ordered = sorted(offsets.items(), key=lambda item: item[1])
    for index, (label, start) in enumerate(ordered):
        if "." in label:
            continue
        end = ordered[index + 1][1] if index + 1 < len(ordered) else len(text)
        found = re.search(r"[/(]?\s*(\d)\s*оноо", text[start:end])
        if found:
            points[label] = int(found.group(1))
    return points


def part_two_points(pages: list[Page], starts: dict[str, tuple[int, float]]) -> dict[str, list[int]]:
    """II хэсгийн даалгавар бүрийн дэд асуултын оноонууд, дарааллаар нь."""
    text = "\n".join(page.text for page in pages)
    marks = [(label, text.find(label, text.find("ХЭСЭГ"))) for label in PART_II]
    second = re.search(r"(Х\S{0,3}РДУГААР\s+ХЭСЭГ|Хоёрдугаар\s+хэсэг)", text, flags=re.IGNORECASE)
    if second:
        position = second.end()
        marks = []
        for label in PART_II:
            found = re.compile(r"(?m)^\s*" + re.escape(label)).search(text, position)
            position = found.start() + 1 if found else position
            marks.append((label, found.start() if found else -1))
    result = {}
    for index, (label, start) in enumerate(marks):
        if label not in starts or start < 0:
            continue
        end = next((other for _, other in marks[index + 1:] if other > start), len(text))
        result[label] = [int(value) for value in re.findall(r"\(\s*(\d)\s*оноо\s*\)", text[start:end])]
    return result


# ---------- Түлхүүр ----------

def split_cells(token: str) -> list[tuple[str, str]] | None:
    """“a=3,b=7” → a:3, b:7; “bc=11” → b:1, c:1. Тооцоо таарахгүй бол None."""
    cells = []
    for piece in token.split(","):
        match = re.fullmatch(r"([a-h]+)=(-|\d+)", piece)
        if not match or len(match.group(1)) != len(match.group(2)):
            return None
        cells += list(zip(match.group(1), match.group(2)))
    return cells


def key_from_list(text: str, variant: str) -> tuple[dict[str, str], list[str]]:
    """2024 оны хэлбэр: мөр бүр “дугаар A B C D”, II хэсэг “a=3,b=7 a=1,b=2 …”."""
    column = VARIANTS.index(variant)
    answers: dict[str, str] = {}
    issues: list[str] = []
    task = None
    for line in text.splitlines():
        tokens = line.split()
        if not tokens:
            continue
        if re.fullmatch(r"2\.[1-4]", tokens[0]):
            task, tokens = tokens[0], tokens[1:]
            if not tokens:
                continue
        if len(tokens) == 5 and re.fullmatch(r"\d{1,2}", tokens[0]):
            answers[tokens[0]] = tokens[column + 1]
        elif task and len(tokens) == 4 and all("=" in token for token in tokens):
            cells = split_cells(tokens[column])
            if cells is None:
                issues.append(f"{task}: түлхүүрийн “{tokens[column]}” утгыг нүдэнд хувааж чадсангүй.")
                continue
            for letter, value in cells:
                label = task + letter
                if label in answers:
                    issues.append(f"{label}: түлхүүрт хоёр удаа бичигдсэн.")
                answers[label] = value
    return answers, issues


def key_from_grid(pages: list[Page], year: int, variant: str) -> tuple[dict[str, str], list[str]]:
    """Хэдэн оны түлхүүр нэг хүснэгтэд байдаг хэлбэр (2016–2019): нүдийг байрлалаар нь уншина."""
    for page in pages:
        textpage = page._textpage
        chars = []
        for index in range(textpage.count_chars()):
            char = page.text[index]
            if char.strip():
                left, bottom, right, top = textpage.get_charbox(index)
                chars.append(((left + right) / 2, page.height - (top + bottom) / 2, char))
        rows: list[list[tuple[float, float, str]]] = []
        for item in sorted(chars, key=lambda c: c[1]):
            if rows and abs(item[1] - rows[-1][0][1]) < 4:
                rows[-1].append(item)
            else:
                rows.append([item])
        words = []
        for row in rows:
            line: list[list] = []
            for x, y, char in sorted(row):
                if line and x - line[-1][1] < 7:
                    line[-1][1] = x
                    line[-1][2] += char
                else:
                    line.append([x, x, char])
            words.append([((a + b) / 2, text) for a, b, text in line])
        years = [(x, text) for row in words[:3] for x, text in row]
        title = next((x for x, text in years if str(year) in text), None)
        header = next((row for row in words[:4] if sum(1 for _, text in row if text in VARIANTS) >= 8), None)
        if title is None or header is None:
            continue
        near = sorted((x for x, text in header if text in VARIANTS), key=lambda x: abs(x - title))[:4]
        target = sorted(near)[VARIANTS.index(variant)]
        answers: dict[str, str] = {}
        letters: list[tuple[str, str]] = []
        for row in words[words.index(header) + 1:]:
            value = next((text for x, text in row if abs(x - target) < 9), "")
            labels = [text for x, text in row if x < min(x for x, _ in header) - 12]
            number = next((text for text in labels if re.fullmatch(r"\d{1,2}", text)), None)
            if number and int(number) <= 36:
                answers[number] = value
                continue
            letter = next((text[-1] for text in labels if re.fullmatch(r"(?:2\.[1-4])?[a-h]", text)), None)
            if letter:
                letters.append((letter, value))
        task = 0
        for letter, value in letters:
            if letter == "a":
                task += 1
            if 1 <= task <= 4 and value:
                answers[f"2.{task}{letter}"] = value
        return answers, []
    return {}, [f"Түлхүүрийн файлаас {year} оны {variant} баганыг олсонгүй."]


def key_from_file(text: str, variant: str) -> tuple[dict, dict, list[str]]:
    """esh_keys/<он>.txt. Буцаах: хариултууд, I хэсгийн оноо / II хэсгийн бүлгүүд, асуудлууд.

    I хэсэг: “дугаар A B C D оноо”.  II хэсэг: “2.x A B C D оноо”, оноо нь тоо, “?” эсвэл хувилбар тус бүрээр “2/1/1/2”.
    """
    column = VARIANTS.index(variant)
    answers: dict[str, str] = {}
    scoring: dict = {"points": {}, "groups": {task: [] for task in PART_II}}
    issues: list[str] = []
    for line in text.splitlines():
        tokens = line.split()
        if not tokens or tokens[0].startswith("#"):
            continue
        if len(tokens) != 6:
            raise ValueError(f"Түлхүүрийн файлын мөр буруу: {line}")
        label, value = tokens[0], tokens[column + 1]
        worth = tokens[5].split("/")[column] if "/" in tokens[5] else tokens[5]
        if label in PART_II:
            cells = []
            for piece in value.split(","):
                letter, _, digit = piece.partition("=")
                cell = label + letter
                answers[cell] = "" if digit == "?" else digit
                if digit == "?":
                    issues.append(f"{cell}: эх түлхүүрийн утга эргэлзээтэй тул хоосон үлдээв.")
                cells.append(letter)
            scoring["groups"][label].append(("".join(cells), None if worth == "?" else int(worth)))
        else:
            answers[label] = value
            scoring["points"][label] = int(worth)
    return answers, scoring, issues


# ---------- Зураг ----------

def ink_bbox(image: Image.Image) -> tuple[int, int, int, int] | None:
    return image.convert("L").point(lambda value: 255 if value < 190 else 0).getbbox()


def separator(image: Image.Image, top: int, bottom: int) -> tuple[int, int, int] | None:
    """Асуултын баганыг зургийн баганаас тусгаарласан босоо шугамын (дээд x, доод x, өндрийн зах). Бага зэрэг налсан байж болно."""
    left, right = int(image.width * 0.45), int(image.width * 0.9)
    height = bottom - top
    dark = image.convert("L").crop((left, top, right, bottom)).point(lambda value: 255 if value < 160 else 0)
    dark = dark.filter(ImageFilter.MaxFilter(5))
    best = (0, 0, 0)  # (бүрхэлт, x, дээрээс доошхи шилжилт)
    for shift in sorted(range(-48, 49, 3), key=abs):
        sheared = dark.transform(dark.size, Image.AFFINE, (1, shift / height, 0, 0, 1, 0))
        columns = sheared.resize((dark.width, 1), Image.BOX).tobytes()
        for x in range(int(image.width * 0.5) - left, int(image.width * 0.85) - left):
            if columns[x] > best[0] + 4:
                best = (columns[x], x, shift)
    if best[0] <= 255 * 0.7:
        return None
    return left + best[1], left + best[1] + best[2], top


def erase_frames(image: Image.Image, top: int, bottom: int) -> None:
    """Хуудасны хүрээ, баганын урт шулуун шугамуудыг арилгана (асуултын зурагт хэрэггүй)."""
    dark = image.convert("L").point(lambda value: 1 if value < 140 else 0)
    height = bottom - top
    columns = [x for x in range(image.width) if sum(dark.crop((x, top, x + 1, bottom)).tobytes()) > height * 0.6]
    rows = [y for y in range(top - int(40 * SCALE), min(image.height, bottom + int(20 * SCALE)))
            if y >= 0 and sum(dark.crop((0, y, image.width, y + 1)).tobytes()) > image.width * 0.55]
    for x in columns:
        image.paste("white", (max(0, x - 2), max(0, top - int(40 * SCALE)), x + 3, min(image.height, bottom + int(20 * SCALE))))
    if columns and columns[-1] - columns[0] > image.width * 0.2:  # ажлын талбайн хүрээний дээд, доод ирмэг
        a, b = columns[0] + 3, columns[-1] - 2
        for y in range(max(0, top - int(40 * SCALE)), min(image.height, bottom + int(20 * SCALE))):
            if sum(dark.crop((a, y, b, y + 1)).tobytes()) > (b - a) * 0.95:
                image.paste("white", (columns[0], max(0, y - 2), columns[-1] + 1, y + 3))
    for y in rows:
        image.paste("white", (0, max(0, y - 2), image.width, y + 3))


def blobs(image: Image.Image, gap: int = 34) -> list[tuple[int, int]]:
    """Зургийн багана дахь тусдаа зургуудын (дээд, доод) мөрүүд."""
    dark = image.convert("L").point(lambda value: 255 if value < 190 else 0)
    rows = [bool(dark.crop((0, y, image.width, y + 1)).getbbox()) for y in range(image.height)]
    found: list[list[int]] = []
    for y, filled in enumerate(rows):
        if not filled:
            continue
        if found and y - found[-1][1] <= gap:
            found[-1][1] = y
        else:
            found.append([y, y])
    return [(a, b + 1) for a, b in found if b - a > 12]


def trim(image: Image.Image, pad: int = 12) -> Image.Image | None:
    box = ink_bbox(image)
    if not box:
        return None
    return image.crop((max(0, box[0] - pad), max(0, box[1] - pad),
                       min(image.width, box[2] + pad), min(image.height, box[3] + pad)))


def stack(images: list[Image.Image]) -> Image.Image:
    canvas = Image.new("RGB", (max(i.width for i in images), sum(i.height for i in images)), "white")
    y = 0
    for image in images:
        canvas.paste(image, (0, y))
        y += image.height
    return canvas


def content_bottom(page: Page, number: int, config: dict) -> float:
    """Асуултын агуулга дуусах доод зах (хуудасны өндрийн хувь). Хөл бичиг дээр гарвал түүний дээгүүр."""
    share = config.get("pageBottom", {}).get(str(number + 1), config.get("contentBottom", 0.9))
    for match in re.finditer(r"Элсэлтийн\s+ерөнхий\s+шалгалт", page.text):
        top = page.box(match.start())[1]
        if top > page.height * 0.86:
            share = min(share, (top - 3) / page.height)
    return share


def remove_corner_logos(page: Page) -> None:
    """Хуудасны доод булангийн сүлд, лого (зөвхөн санах ойд, эх файл өөрчлөгдөхгүй)."""
    logos = []
    for item in page.page.get_objects(max_depth=1):
        if item.type not in (pdfium_c.FPDF_PAGEOBJ_IMAGE, pdfium_c.FPDF_PAGEOBJ_FORM):
            continue
        left, _, right, top = item.get_bounds()
        if page.height - top > page.height * 0.85 and right - left < page.width * 0.2:
            logos.append(item)
    for item in logos:
        page.page.remove_obj(item)


def crop_questions(pages: list[Page], starts, headers, config: dict, folder: Path) -> dict[str, str]:
    """Асуулт бүрийг тайрна. Баганад тусдаа байгаа зургийг тухайн асуултын доор залгана (утсанд тохиромжтой)."""
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    saved: dict[str, str] = {}
    for number, page in enumerate(pages):
        here = sorted((top, label) for label, (where, top) in starts.items() if where == number)
        if not here:
            continue
        remove_corner_logos(page)
        image = page.page.render(scale=SCALE).to_pil().convert("RGB")
        bottom = int(image.height * content_bottom(page, number, config))
        first = int((here[0][0] - 6) * SCALE)
        found = separator(image, first, bottom) if any("." not in label for _, label in here) else None
        line = None
        for top, label in here:
            if label in config.get("hideNumbers", ()):
                row = image.crop((int(image.width * 0.04), int((top + 1) * SCALE), image.width // 2, int((top + 8) * SCALE)))
                ink = ink_bbox(row)
                if ink:
                    x = int(image.width * 0.04) + ink[0]
                    image.paste("white", (x - 4, int((top - 2) * SCALE), x + int(16 * SCALE), int((top + 13) * SCALE)))
        erase_frames(image, first, bottom)
        if found:  # шугамыг налуугаар нь арилгана
            upper, lower, _ = found
            slope = (lower - upper) / (bottom - first)
            start_y, end_y = max(0, first - int(40 * SCALE)), min(image.height, bottom + int(20 * SCALE))
            ImageDraw.Draw(image).line([(upper + slope * (start_y - first) + 2, start_y),
                                        (upper + slope * (end_y - first) + 2, end_y)], fill="white", width=11)
            line = min(upper, lower)

        def cut(top: float) -> int:
            """Асуултын дээд талын хамгийн ойрын хоосон зурвас: бутархай, зэрэг дээшээ гарсан байдаг."""
            start = min(bottom, int((top - 2) * SCALE))
            # баганагүй хуудсанд зураг баруун талд, асуултын мөрөөс дээш эхэлж болно: бүтэн өргөнөөр, илүү дээш хайна
            strip = image.crop((int(image.width * 0.04), 0, int(image.width * (0.5 if line else 0.96)), image.height))
            reach = 30 if line else 70
            blank = 0
            for y in range(start, max(0, start - int(reach * SCALE)), -1):
                blank = 0 if ink_bbox(strip.crop((0, y, strip.width, y + 1))) else blank + 1
                if blank:
                    return y
            return max(0, int((top - 6) * SCALE))

        bands = {}
        for index, (top, label) in enumerate(here):
            limit = here[index + 1][0] if index + 1 < len(here) else None
            for where, header_top in headers:
                if where == number and header_top > top + 4 and (limit is None or header_top < limit):
                    limit = header_top
            bands[label] = (cut(top - config.get("raise", {}).get(label, 0)), bottom if limit is None else cut(limit))
        left, right = int(image.width * 0.04), int(image.width * 0.96)
        figures: dict[str, list[Image.Image]] = {}
        if line:
            # толгой хэсгийн бичиг орохгүй, харин эхний асуултын зураг бага зэрэг дээрээс эхэлж болно
            top = max(int(image.height * config.get("columnTop", 0.095)), int((here[0][0] - config.get("columnReach", 22)) * SCALE))
            column = image.crop((max(found[:2]) + 6, max(0, top), right, bottom))
            for a, b in blobs(column):
                a_page, b_page = a + max(0, top), b + max(0, top)
                if b_page < here[0][0] * SCALE:  # эхний асуултаас бүхэлдээ дээр байгаа нь толгой хэсгийн бичиг
                    continue
                overlap = {label: min(b_page, end) - max(a_page, start) for label, (start, end) in bands.items()}
                figures.setdefault(max(overlap, key=overlap.get), []).append(column.crop((0, a, column.width, b)))
            for label, wanted in config.get("figures", {}).items():
                if label in bands and wanted in bands and wanted in figures:
                    figures.setdefault(label, []).extend(figures.pop(wanted))
        for index, (_, label) in enumerate(here[:-1]):  # дараагийн асуултыг дээш татсан бол өмнөхийг тэнд дуусгана
            following = here[index + 1][1]
            bands[label] = (bands[label][0], min(bands[label][1], bands[following][0]))
        for label, (start, end) in bands.items():
            text = trim(image.crop((left, start, (line - 4) if line else right, end)))
            parts = [text] if text else []
            parts += [piece for piece in (trim(figure) for figure in figures.get(label, [])) if piece]
            if not parts:
                continue
            name = f"q{label}.jpg"
            stack(parts).save(folder / name, "JPEG", quality=88, optimize=True)
            saved[label] = f"questions/{name}"
    for number, label in config.get("continues", {}).items():  # өмнөх хуудаснаас үргэлжилсэн асуулт
        index = int(number) - 1
        page = pages[index]
        image = page.page.render(scale=SCALE).to_pil().convert("RGB")
        limits = [top for where, top in starts.values() if where == index] + [top for where, top in headers if where == index]
        end = int((min(limits) - 2) * SCALE)
        while end > 0 and ink_bbox(image.crop((int(image.width * 0.04), end, int(image.width * 0.96), end + 1))):
            end -= 1  # дараагийн асуултын дээш гарсан хэсгийг авахгүй
        piece = trim(image.crop((int(image.width * 0.04), int(image.height * 0.06), int(image.width * 0.96), end)))
        if piece and label in saved:
            with Image.open(folder.parent / saved[label]) as before:
                joined = stack([before.convert("RGB"), piece])
            joined.save(folder.parent / saved[label], "JPEG", quality=88, optimize=True)
    formulas = [index - 1 for index in config.get("formulaPages", [])]
    for position, index in enumerate(formulas, 1):
        image = pages[index].page.render(scale=2).to_pil().convert("RGB")
        image.save(folder / f"formulas-{position}.jpg", "JPEG", quality=85, optimize=True)
    return saved


# ---------- Нэгтгэл ----------

def build(year: int, variant: str, materials: Path = MATERIALS) -> dict:
    layout = json.loads(LAYOUT.read_text(encoding="utf-8"))
    config = layout.get(str(year), {}) | layout.get(f"{year}/{variant}", {})
    folder = materials / str(year) / variant
    question_file = folder / "asuult.pdf"
    key_file = folder / "hariult.pdf" if (folder / "hariult.pdf").is_file() else folder.parent / "hariult.pdf"
    for path in (question_file, key_file):
        if not path.is_file():
            raise FileNotFoundError(f"Файл алга: {path}")
    document, key_document = pypdfium2.PdfDocument(str(question_file)), pypdfium2.PdfDocument(str(key_file))
    pages = [Page(document[i]) for i in range(len(document))]
    key_pages = [Page(key_document[i]) for i in range(len(key_document))]

    issues: list[str] = []
    starts, headers, offsets = find_questions(pages, config.get("formulaPages", []))
    shift = config.get("renumberFrom")  # эхэд нэг асуулт дугааргүй хэвлэгдэж, дараагийнх нь гулссан
    if shift:
        moved = {str(int(label) + 1) for label in starts if "." not in label and int(label) >= shift}
        starts = {str(int(label) + 1) if "." not in label and int(label) >= shift else label: place
                  for label, place in starts.items()}
        config = config | {"hideNumbers": moved}  # зурган дээрх хуучин дугаарыг далдална
    for label, (page, top) in config.get("starts", {}).items():  # текстгүй (сканнердсан) хуудас: байрлалыг гараар
        starts[label] = (page - 1, top)
    one = part_one_points(pages, offsets) if offsets else {}
    two = part_two_points(pages, starts) if offsets else {}
    transcribed = KEY_FILES / f"{year}.txt"
    scoring = None
    if transcribed.is_file():
        answers, scoring, key_issues = key_from_file(transcribed.read_text(encoding="utf-8"), variant)
        one = scoring["points"]
    else:
        key_text = "\n".join(page._textpage.get_text_range() for page in key_pages)
        if re.search(r"\w=\w", key_text):
            answers, key_issues = key_from_list(key_text, variant)
        else:
            answers, key_issues = key_from_grid(key_pages, year, variant)
    issues += key_issues
    issues += [f"{label}: {text}" for label, text in config.get("doubts", {}).items()]  # багшаар шалгуулах
    images = crop_questions(pages, starts, headers, config, folder / "questions")

    items = []
    for number in range(1, 37):
        label = str(number)
        answer = answers.get(label, "")
        if answer not in set("ABCDE"):
            issues.append(f"{label}: хариулт уншигдсангүй эсвэл A–E биш (“{answer}”).")
            answer = ""
        if label not in one:
            one[label] = 0
            issues.append(f"{label}: оноо файлаас уншигдсангүй.")
        if label not in images:
            issues.append(f"{label}: асуултын зураг холбогдсонгүй.")
        items.append({"label": label, "answer": answer, "points": one.get(label, 0),
                      "images": [images[label]] if label in images else []})
    for task in PART_II:
        present = {label[-1] for label in answers if label.startswith(task) and len(label) == len(task) + 1}
        expected = config.get("cells", {}).get(task, "")  # асуултын хуудсан дээрх нүднүүд
        letters = "".join(sorted(present | set(expected)))
        if not letters or letters != "abcdefgh"[:len(letters)]:
            issues.append(f"{task}: нүдний дараалал дутуу ({letters or 'хоосон'}).")
        if expected and present - set(expected):
            issues.append(f"{task}: түлхүүрт асуултад байхгүй нүд байна ({''.join(sorted(present - set(expected)))}).")
        if task not in images:
            issues.append(f"{task}: асуултын зураг холбогдсонгүй.")
        if scoring:  # оноо, бүлэглэл нь түлхүүрийн мөрөөр
            groups = scoring["groups"][task]
        else:  # бүлэглэл нь тохиргооноос, оноо нь асуултын файлаас
            names, worth = config.get("groups", {}).get(task), two.get(task, [])
            groups = []
            if names:
                if "".join(names) != letters:
                    issues.append(f"{task}: дэд асуултын нүд ({''.join(names)}) түлхүүрийнхтэй ({letters}) таарахгүй.")
                worth = config.get("points", {}).get(task, worth)
                if len(worth) != len(names):
                    issues.append(f"{task}: файлаас {len(worth)} оноо уншсан, дэд асуулт {len(names)}.")
                groups = [(name, worth[i] if i < len(worth) else None) for i, name in enumerate(names)]
            elif config.get("pointsPerCell") != 1:
                issues.append(f"{task}: нүдний бүлэглэл, оноо тохируулаагүй.")
                groups = [(letter, None) for letter in letters]
        subtotal = 0
        for letter in letters:
            label = task + letter
            value = answers.get(label, "")
            if label not in answers:
                issues.append(f"{label}: эх түлхүүрт энэ нүдний хариу алга.")
            elif value and not re.fullmatch(r"\d|-", value):
                issues.append(f"{label}: нүдний утга цифр эсвэл тэмдэг биш (“{value}”).")
                value = ""
            elif not value and not any(label in issue for issue in issues):
                issues.append(f"{label}: хариулт уншигдсангүй.")
            item = {"label": label, "answer": value, "points": 1 if config.get("pointsPerCell") == 1 and not scoring else 0,
                    "images": [images[task]] if task in images else []}
            for index, (name, points) in enumerate(groups, 1):
                if letter in name:
                    if len(name) > 1:
                        item["group"] = f"{task}({index})"
                    item["points"] = points if points is not None and letter == name[0] else 0
            subtotal += item["points"]
            items.append(item)
        unknown = [name for name, points in groups if points is None]
        if unknown:
            issues.append(f"{task}: {', '.join(unknown)} нүднүүдийн оноо эх файлд тодорхойгүй.")
        if subtotal != 7:
            issues.append(f"{task}: нийт оноо {subtotal} (асуултад 7 оноо).")
    totals = {"part1": sum(i["points"] for i in items if "." not in i["label"]),
              "part2": sum(i["points"] for i in items if "." in i["label"])}
    totals["all"] = totals["part1"] + totals["part2"]
    if totals["all"] != 100:
        issues.append(f"Нийт оноо {totals['all']} байна (100 байх ёстой).")
    result = {"year": year, "variant": variant, "choiceCount": 5,
              "source": f"Эх сурвалж: Боловсролын үнэлгээний төв, ЭЕШ {year}, {variant} хувилбар",
              "formulas": [f"questions/formulas-{i}.jpg" for i in range(1, len(config.get("formulaPages", [])) + 1)],
              "totals": totals, "items": items, "issues": issues}
    (folder / "import.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    return result


def report(result: dict) -> str:
    items = result["items"]
    first = [i for i in items if "." not in i["label"]]
    second = [i for i in items if "." in i["label"]]
    filled = sum(1 for i in items if i["answer"])
    lines = [f"== {result['year']} {result['variant']}",
             f"I хэсэг: {len(first)} асуулт, {result['totals']['part1']} оноо",
             f"II хэсэг: {len(second)} нүд, {result['totals']['part2']} оноо",
             f"Хариулт: {filled}/{len(items)}",
             f"Зурагтай: {sum(1 for i in items if i['images'])}/{len(items)}",
             f"Нийт оноо: {result['totals']['all']}",
             f"Асуудал: {len(result['issues'])}"]
    return "\n".join(lines + [f"  - {issue}" for issue in result["issues"]])


def compare(result: dict, database: Path) -> str:
    """Сайтад багшийн оруулсан түлхүүртэй тулгана (зөвхөн уншина)."""
    db = sqlite3.connect(f"file:{database.resolve().as_posix()}?mode=ro", uri=True)
    try:
        row = db.execute("SELECT key_json FROM eesh_pdf_quizzes WHERE year=? AND variant=?",
                         (result["year"], result["variant"])).fetchone()
    finally:
        db.close()
    if not row:
        return "Сайтад энэ он, хувилбарын сорил алга."
    site = {i["label"].replace("а", "a"): i for i in json.loads(row[0])}  # сайтад кирилл “а” орсон нүд бий
    mine = {i["label"]: i for i in result["items"]}
    wrong_answer = [label for label in mine if label not in site or site[label]["answer"] != mine[label]["answer"]]
    wrong_points = [f"{label} (сайт {site[label]['points']}, файл {mine[label]['points']})"
                    for label in mine if label in site and site[label]["points"] != mine[label]["points"]]
    extra = sorted(set(site) - set(mine))
    return "\n".join([f"Сайттай тулгалт: хариулт {len(mine) - len(wrong_answer)}/{len(site)} таарсан",
                      f"  зөрсөн хариулт: {wrong_answer or 'алга'}",
                      f"  зөрсөн оноо: {wrong_points or 'алга'}",
                      f"  зөвхөн сайтад: {extra or 'алга'}"])


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("year", type=int)
    parser.add_argument("variant", choices=list(VARIANTS))
    parser.add_argument("--compare", type=Path, help="сайтын өгөгдлийн сан (зөвхөн уншина)")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    result = build(args.year, args.variant)
    print(report(result))
    if args.compare:
        print(compare(result, args.compare))


if __name__ == "__main__":
    main()
