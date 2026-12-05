"""2017–2024 оны ЭЕШ-ын эмхэтгэл PDF-ийг esh-materials/<он>/<хувилбар>/asuult.pdf, <он>/hariult.pdf болгон хуваана.

Хуудасны дугаарыг эмхэтгэлийг харж тогтоосон. Дахин ажиллуулахад файлууд дарж бичигдэнэ (давхардахгүй).
Гаргасан PDF-үүд git-д орохгүй.

    python scripts/split_esh_compilation.py "эмхэтгэл.pdf"
"""
import sys
from pathlib import Path

from pypdf import PdfReader, PdfWriter

OUT = Path(__file__).resolve().parent.parent / "esh-materials"
PAGE_COUNT = 239

# он: {хувилбар: [(эхний хуудас, сүүлийн хуудас), ...]}
QUESTIONS = {
    2017: {"A": [(1, 7)], "B": [(8, 14)], "C": [(15, 21)], "D": [(22, 28)]},
    2018: {"A": [(30, 35)], "B": [(36, 41)], "C": [(42, 47)], "D": [(48, 53)]},
    2019: {"A": [(55, 60)], "B": [(61, 66)], "C": [(67, 72)], "D": [(73, 78)]},
    # 80-р хуудас бол 2020 оны дөрвөн хувилбарын нийтлэг томьёоны хуудас
    2020: {"A": [(80, 86)], "B": [(80, 80), (87, 92)], "C": [(80, 80), (93, 98)], "D": [(80, 80), (99, 104)]},
    2021: {"A": [(110, 117)], "B": [(118, 125)], "C": [(126, 132)], "D": [(133, 139)]},
    # 150, 151-р хуудас ижил томьёоны хуудас тул нэгийг нь авна
    2022: {"A": [(142, 149)], "B": [(151, 158)], "C": [(159, 166)], "D": [(167, 174)]},
    2023: {"A": [(198, 204)], "B": [(177, 183)], "C": [(184, 190)], "D": [(191, 197)]},
    2024: {"A": [(206, 213)], "B": [(214, 221)], "C": [(222, 229)], "D": [(230, 237)]},
}
KEYS = {
    2017: [(107, 107)], 2018: [(107, 107)], 2019: [(107, 107)], 2020: [(108, 109)],
    2021: [(140, 141)], 2022: [(175, 176)], 2023: [(205, 205)], 2024: [(238, 239)],
}


def write(reader: PdfReader, spans: list[tuple[int, int]], target: Path) -> int:
    writer = PdfWriter()
    for first, last in spans:
        for number in range(first, last + 1):
            writer.add_page(reader.pages[number - 1])
    writer.compress_identical_objects()
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("wb") as stream:
        writer.write(stream)
    return len(writer.pages)


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    reader = PdfReader(sys.argv[1])
    if len(reader.pages) != PAGE_COUNT:
        sys.exit(f"Энэ бол өөр файл байна: {len(reader.pages)} хуудастай ({PAGE_COUNT} байх ёстой).")
    for year, variants in QUESTIONS.items():
        pages = {variant: write(reader, spans, OUT / str(year) / variant / "asuult.pdf") for variant, spans in variants.items()}
        key = write(reader, KEYS[year], OUT / str(year) / "hariult.pdf")
        print(year, "асуулт:", ", ".join(f"{v} {n} хуудас" for v, n in sorted(pages.items())), f"| түлхүүр {key} хуудас")


if __name__ == "__main__":
    main()
