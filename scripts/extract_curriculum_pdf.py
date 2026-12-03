"""OCR a scanned curriculum PDF into page text for curriculum authoring."""
from __future__ import annotations

import argparse
import re
import subprocess
import tempfile
from pathlib import Path

import pypdfium2 as pdfium


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("pdf", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--tessdata", type=Path, required=True)
    parser.add_argument("--tesseract", type=Path, default=Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe"))
    parser.add_argument("--max-pages", type=int, default=0)
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    document = pdfium.PdfDocument(str(args.pdf))
    limit = min(len(document), args.max_pages) if args.max_pages else len(document)
    chunks: list[str] = []
    with tempfile.TemporaryDirectory(prefix="tsedo-ocr-") as temp_dir:
        image_path = Path(temp_dir) / "page.png"
        for index in range(limit):
            page = document[index]
            bitmap = page.render(scale=2.0, rotation=0)
            bitmap.to_pil().save(image_path)
            result = subprocess.run(
                [str(args.tesseract), str(image_path), "stdout", "-l", "mon+eng", "--psm", "6", "--tessdata-dir", str(args.tessdata)],
                check=True, capture_output=True, text=True, encoding="utf-8", errors="replace",
            )
            text = re.sub(r"\n{3,}", "\n\n", result.stdout).strip()
            chunks.append(f"\n===== PAGE {index + 1} =====\n{text}\n")
            print(f"OCR {index + 1}/{limit}", flush=True)
    args.output.write_text("".join(chunks), encoding="utf-8")


if __name__ == "__main__":
    main()
