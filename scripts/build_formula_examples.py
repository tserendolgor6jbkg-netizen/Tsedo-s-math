"""Томьёо бүрийн жишээг scripts/examples/*.py-ээс шалгаж data/formula_examples.json үүсгэнэ.

Файл бүр: EXAMPLES = {хичээлийн id: {томьёоны нэр: (бодлого, алхмууд, хариу, шалгалт)}}
Шалгалт нь True гарах Python илэрхийлэл; тоогоор шалгах боломжгүй ойлголтын жишээнд None.

Run:  python scripts/build_formula_examples.py
"""
from __future__ import annotations

import cmath
import importlib.util
import json
import math
import sys
from fractions import Fraction
from itertools import combinations, permutations, product
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True
import server  # noqa: E402

OUTPUT = ROOT / "data" / "formula_examples.json"


def close(a, b, tolerance=1e-9):
    if isinstance(a, (list, tuple)):
        return len(a) == len(b) and all(close(x, y, tolerance) for x, y in zip(a, b))
    return abs(a - b) <= tolerance * max(1, abs(b))


def deriv(f, x, h=1e-5):
    return (f(x + h) - f(x - h)) / (2 * h)


def integral(f, a, b, n=2000):
    h = (b - a) / n
    return (f(a) + f(b) + sum((4 if i % 2 else 2) * f(a + i * h) for i in range(1, n))) * h / 3


ENV = {name: getattr(math, name) for name in dir(math) if not name.startswith("_")}
ENV |= {"F": Fraction, "close": close, "deriv": deriv, "integral": integral, "cmath": cmath,
        "combinations": combinations, "permutations": permutations, "product": product}


def load_sources():
    for path in sorted((ROOT / "scripts" / "examples").glob("g*.py")):
        spec = importlib.util.spec_from_file_location(path.stem, path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        yield path.name, module.EXAMPLES


def build() -> None:
    lessons = {lesson["id"]: lesson for lesson in server.load_all_lessons()}
    names = {key: {item["name"] for item in lesson["formulas"]} for key, lesson in lessons.items()}
    result: dict[str, dict] = {}
    errors: list[str] = []
    unchecked = 0
    for filename, examples in load_sources():
        for lesson_id, entries in examples.items():
            for name, (prompt, steps, answer, check) in entries.items():
                where = f"{filename} {lesson_id} {name!r}"
                if name not in names.get(lesson_id, set()):
                    errors.append(f"{where}: хичээл эсвэл томьёо олдсонгүй")
                    continue
                if name in result.get(lesson_id, {}):
                    errors.append(f"{where}: давхардсан")
                if not (prompt.strip() and steps and all(step.strip() for step in steps) and answer.strip()):
                    errors.append(f"{where}: хоосон талбар")
                if check is None:
                    unchecked += 1
                else:
                    try:
                        passed = eval(check, dict(ENV))  # noqa: S307 - author-controlled data
                        if passed is not True:
                            errors.append(f"{where}: шалгалт {passed!r}: {check}")
                    except Exception as error:  # noqa: BLE001
                        errors.append(f"{where}: {type(error).__name__} {error}: {check}")
                result.setdefault(lesson_id, {})[name] = {"prompt": prompt, "steps": steps, "answer": answer}
    if errors:
        print("\n".join(errors[:60]))
        print(f"{len(errors)} алдаа")
        sys.exit(1)
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    total = sum(len(item["formulas"]) for item in lessons.values())
    done = sum(len(item) for item in result.values())
    print(f"OK: {done}/{total} томьёо жишээтэй; тоогоор шалгаагүй {unchecked}")


if __name__ == "__main__":
    build()
