"""Build and validate the grade-9 data pack from scripts/g9/chNN.py.

Writes:
  data/curriculum_9_content.json
  data/lessons_9.json
  data/exercises_9.json

Run:  python scripts/build_grade9.py
"""
from __future__ import annotations

import importlib
import json
import math
import re
import sys
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent / "g9"))
from g9.lib import LEVELS, LEVEL_CODE  # noqa: E402
sys.path.insert(0, str(ROOT))

CHAPTER_MODULES = [f"ch{n:02d}" for n in range(1, 10)]
# build_grade8.py энэ утгыг солиод ижил шалгалт, бүтцээр 8-р ангийг үүсгэнэ.
GRADE = "9"


def load_modules():
    modules = []
    for name in CHAPTER_MODULES:
        if (Path(__file__).resolve().parent / f"g{GRADE}" / f"{name}.py").is_file():
            modules.append(importlib.import_module(f"g{GRADE}.{name}"))
    return modules


def load_formula_examples() -> dict:
    """gN/formula_examples.py байвал томьёо бүрийн өөрийн жишээг уншина."""
    if not (Path(__file__).resolve().parent / f"g{GRADE}" / "formula_examples.py").is_file():
        return {}
    return importlib.import_module(f"g{GRADE}.formula_examples").EXAMPLES


def formula_entry(topic_title: str, name: str, formula: str, meaning: str, examples: dict, used: set, errors: list) -> dict:
    entry = {"name": name, "formula": formula, "meaning": meaning}
    key = (topic_title, name)
    if key in examples:
        prompt, steps, answer, check = examples[key]
        used.add(key)
        try:
            passed = eval(check, {"gcd": math.gcd, "isqrt": math.isqrt}) is True  # noqa: S307 - author-controlled data
        except Exception:  # noqa: BLE001
            passed = False
        if not passed:
            errors.append(f"formula example {key}: check failed: {check}")
        entry["example"] = {"prompt": prompt, "steps": steps, "answer": answer}
    return entry


def parse_number(text: str):
    text = text.strip().replace("−", "-").replace(",", ".")
    try:
        return Fraction(text)
    except (ValueError, ZeroDivisionError):
        return None


SUP = str.maketrans("0123456789-−", "⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁻")
_POW_PAREN = re.compile(r"\^\(([−-]?\d+)\)")
_POW_PLAIN = re.compile(r"\^([−-]?\d+)")


def pretty(text: str) -> str:
    """a^2 / a^(−3) -> a² / a⁻³ (rational exponents like ^(1/2) stay as written)."""
    text = _POW_PAREN.sub(lambda m: m.group(1).translate(SUP), text)
    return _POW_PLAIN.sub(lambda m: m.group(1).translate(SUP), text)


def pretty_deep(value):
    if isinstance(value, str):
        return pretty(value)
    if isinstance(value, list):
        return [pretty_deep(item) for item in value]
    if isinstance(value, dict):
        return {key: pretty_deep(item) for key, item in value.items()}
    return value


def root(x, n):
    x = Fraction(x)
    negative = x < 0
    if negative and n % 2 == 0:
        raise ValueError("even root of negative")
    a = abs(x)
    num, den = round(a.numerator ** (1 / n)), round(a.denominator ** (1 / n))
    result = Fraction(num, den) if num ** n == a.numerator and den ** n == a.denominator else float(a) ** (1 / n)
    return -result if negative else result


def format_number(value) -> str:
    if isinstance(value, Mat):
        return "[" + ",".join("[" + ",".join(format_number(x) for x in row) + "]" for row in value) + "]"
    if isinstance(value, list):
        return ",".join(format_number(item) for item in value)
    if isinstance(value, tuple):
        return "(" + ",".join(format_number(item) for item in value) + ")"
    if isinstance(value, Fraction):
        return str(value.numerator) if value.denominator == 1 else f"{value.numerator}/{value.denominator}"
    return repr(round(float(value), 6)).rstrip("0").rstrip(".")


DECIMAL_ANSWERS = False  # 7-р анги: аравтын бутархайтай бодлогын хариуг аравтаар бичнэ


def prefer_decimal(prompt: str, value, answer: str) -> str:
    """Аравтын тоотой бодлогын төгсгөлөг хариуг "73.71||7371/100" хэлбэрээр буцаана."""
    if not isinstance(value, Fraction) or value.denominator == 1:
        return answer
    if not re.search(r"\d\.\d", prompt) or re.search(r"\d/\d|энгийн бутархай", prompt):
        return answer
    rest = value.denominator
    for factor in (2, 5):
        while rest % factor == 0:
            rest //= factor
    if rest != 1:
        return answer
    text = f"{float(value):.10f}".rstrip("0").rstrip(".")
    return f"{text}||{answer}" if Fraction(text) == value else answer


def expand_standard_form(spec: str):
    """'SF:3.96,6' -> alternatives of 3.96·10^6 and its exact value."""
    mantissa, exponent = spec[3:].split(",")
    forms = {mantissa, mantissa.rstrip("0").rstrip(".") if "." in mantissa else mantissa}
    sup = exponent.translate(SUP)
    out = []
    for m in sorted(forms):
        for mul in ("*", "·", "×", "x", " * ", " · ", " × "):
            out.append(f"{m}{mul}10^{exponent}")
            out.append(f"{m}{mul}10{sup}")
        out.append(f"{m}e{exponent}")
        if exponent == "0":
            out.append(m)
    return "||".join(dict.fromkeys(out)), Fraction(mantissa) * Fraction(10) ** int(exponent)


def verify_algebra(original_python: str, answer_text: str):
    """ALG: the answer text (parsed by the platform's own parser) must equal the original expression."""
    import server  # noqa: PLC0415 - platform parser
    first = answer_text.split("||")[0].removesuffix("@@")
    parsed = server.parse_math(first)
    if parsed is None:
        return f"answer {first!r} is not parseable"
    tree, variables = parsed
    variables = set(variables) | set(re.findall(r"(?<![a-z])[a-z](?![a-z])", original_python))
    samples = (1.7, 2.3, 0.6, 3.1, 4.9, 1.2, 5.3)
    ok = 0
    for index in range(len(samples)):
        values = {name: samples[(index + 2 * offset) % len(samples)] + 0.37 * offset for offset, name in enumerate(sorted(variables))}
        env = {"sqrt": math.sqrt, "abs": abs, "pi": math.pi, "sin": math.sin, "cos": math.cos, "tan": math.tan, "radians": math.radians, **values}
        try:
            left = eval(original_python, {"__builtins__": {}}, env)  # noqa: S307 - author-controlled
            right = server._evaluate_math(tree, values)  # noqa: SLF001
        except (ZeroDivisionError, ValueError, OverflowError, TypeError, NameError) as error:
            if isinstance(error, NameError):
                return f"unknown name in check: {error}"
            continue
        if isinstance(left, complex) or abs(left - right) > 1e-7 * max(1.0, abs(left)):
            return f"mismatch at {values}: {left} vs {right}"
        ok += 1
    return None if ok >= 3 else f"too few valid samples ({ok})"


def verify_algebra_at(original_python: str, answer_text: str, points):
    """ALGX: like ALG but at explicit x points (for expressions with a restricted domain)."""
    import server  # noqa: PLC0415
    first = answer_text.split("||")[0].removesuffix("@@")
    parsed = server.parse_math(first)
    if parsed is None:
        return f"answer {first!r} is not parseable"
    tree, variables = parsed
    variables = set(variables) | set(re.findall(r"(?<![a-z])[a-z](?![a-z])", original_python))
    for x in points:
        values = {name: (x if name == "x" else 1.3) for name in variables}
        env = {"sqrt": math.sqrt, "abs": abs, "pi": math.pi, **values}
        left = eval(original_python, {"__builtins__": {}}, env)  # noqa: S307 - author-controlled
        right = server._evaluate_math(tree, values)  # noqa: SLF001
        if isinstance(left, complex) or abs(left - right) > 1e-7 * max(1.0, abs(left)):
            return f"mismatch at x={x}: {left} vs {right}"
    return None


def verify_equation(implicit_python: str, answer_text: str):
    """EQ: the answer equation must be proportional to implicit_python = 0 (any scalar multiple)."""
    import server  # noqa: PLC0415
    first = answer_text.split("||")[0]
    if first.count("=") != 1:
        return f"answer {first!r} is not a single equation"
    left_text, right_text = first.split("=")
    left, right = server.parse_math(left_text), server.parse_math(right_text)
    if left is None or right is None:
        return f"answer {first!r} is not parseable"
    names = sorted(set(left[1]) | set(right[1]) | set(re.findall(r"(?<![a-z])[a-z](?![a-z])", implicit_python)))
    samples = (1.7, 2.3, 0.6, 3.1, 4.9, 1.2, 5.3)
    ratios = []
    for index in range(len(samples)):
        values = {name: samples[(index + 2 * offset) % len(samples)] + 0.41 * offset for offset, name in enumerate(names)}
        env = {"sqrt": math.sqrt, "abs": abs, **values}
        try:
            expected = eval(implicit_python, {"__builtins__": {}}, env)  # noqa: S307
            got = server._evaluate_math(left[0], values) - server._evaluate_math(right[0], values)  # noqa: SLF001
        except (ZeroDivisionError, ValueError, OverflowError):
            continue
        if abs(expected) < 1e-9:
            if abs(got) > 1e-7:
                return f"answer not zero where f=0 at {values}"
            continue
        ratios.append(got / expected)
    if len(ratios) < 3:
        return "too few samples"
    if abs(ratios[0]) < 1e-9 or any(abs(r - ratios[0]) > 1e-7 * max(1, abs(ratios[0])) for r in ratios):
        return f"answer equation not proportional to f=0 ({ratios[:4]})"
    return None


class Mat(list):
    """Matrix of Fractions used by exercise checks."""


def M(rows):
    return Mat([[Fraction(x) for x in row] for row in rows])


def mm(a, b):
    return Mat([[sum(a[i][k] * b[k][j] for k in range(len(b))) for j in range(len(b[0]))] for i in range(len(a))])


def madd(a, b):
    return Mat([[x + y for x, y in zip(r1, r2)] for r1, r2 in zip(a, b)])


def msub(a, b):
    return Mat([[x - y for x, y in zip(r1, r2)] for r1, r2 in zip(a, b)])


def msc(k, a):
    return Mat([[Fraction(k) * x for x in row] for row in a])


def mdet(a):
    return a[0][0] * a[1][1] - a[0][1] * a[1][0]


def minv(a):
    d = mdet(a)
    if d == 0:
        raise ZeroDivisionError("singular")
    return Mat([[a[1][1] / d, -a[0][1] / d], [-a[1][0] / d, a[0][0] / d]])


def mpow(a, n):
    result = M([[1 if i == j else 0 for j in range(len(a))] for i in range(len(a))])
    for _ in range(n):
        result = mm(result, a)
    return result


def meye(n):
    return M([[1 if i == j else 0 for j in range(n)] for i in range(n)])


def real_roots(a, b, c):
    a, b, c = Fraction(a), Fraction(b), Fraction(c)
    disc = b * b - 4 * a * c
    if disc < 0:
        return []
    root_d = root(disc, 2)
    values = {(-b + root_d) / (2 * a), (-b - root_d) / (2 * a)}
    return sorted(values, key=float)


def verify_inequality(predicate_python: str, answer_text: str):
    """IQ: the answer interval(s) must equal {x | predicate(x)} (sampled on a fine grid and at the bounds)."""
    import server  # noqa: PLC0415
    intervals = server.parse_interval_set(answer_text.split("||")[0])
    if intervals is None:
        return f"answer {answer_text!r} is not a parseable interval"
    points = {Fraction(n, 16) for n in range(-30 * 16, 30 * 16 + 1)}
    for low, _, high, _ in intervals:
        for bound in (low, high):
            if bound not in ("inf", "-inf"):
                points |= {bound, bound + Fraction(1, 1000), bound - Fraction(1, 1000)}
    env = {"sqrt": math.sqrt, "abs": abs, "F": Fraction}
    for point in sorted(points):
        try:
            expected = bool(eval(predicate_python, {"__builtins__": {}}, {**env, "x": float(point)}))  # noqa: S307
        except (ZeroDivisionError, ValueError, OverflowError):
            expected = False
        got = server.interval_contains(intervals, point)
        if expected != got:
            return f"x={point}: predicate {expected} but answer interval {got}"
    return None


def solve2(a, b, c, d, e, f):
    """{ax+by=c, dx+ey=f} системийн шийд (x, y)."""
    a, b, c, d, e, f = (Fraction(v) for v in (a, b, c, d, e, f))
    det = a * e - b * d
    return ((c * e - b * f) / det, (a * f - c * d) / det)


def check_value(expression: str):
    env = {"Fraction": Fraction, "solve2": solve2, "M": M, "mm": mm, "madd": madd, "msub": msub, "msc": msc, "mdet": mdet, "minv": minv, "mpow": mpow, "meye": meye, "roots": real_roots, "root": root, "F": Fraction, "sqrt": math.sqrt, "pi": math.pi, "comb": math.comb, "perm": math.perm,
           "factorial": math.factorial, "isqrt": math.isqrt, "gcd": math.gcd, "sin": math.sin, "cos": math.cos,
           "tan": math.tan, "radians": math.radians, "asin": math.asin, "acos": math.acos, "atan": math.atan, "log": math.log, "abs": abs, "round": round}
    return eval(expression, {"__builtins__": {}}, env)  # noqa: S307 - author-controlled data


def numbers_equal(value, expected: Fraction) -> bool:
    if isinstance(value, Fraction):
        return value == expected
    return abs(float(value) - float(expected)) < 1e-9 * max(1, abs(float(expected)))


# 9-р ангийн цагийн төлөвлөгөө ирүүлээгүй тул 0.
CHAPTER_HOURS: dict[str, int] = {}


def register(catalog_path: Path, lessons: int, exercises: int, assessments: int) -> None:
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    entry = {"grade": GRADE, "subject": "mathematics", "status": "ready", "lesson_count": lessons,
             "exercise_count": exercises, "assessment_count": assessments,
             "source": f"{GRADE}-р ангийн математикийн сурах бичиг (2019)", "source_url": "",
             "curriculum_url": f"/api/curriculum/{GRADE}/mathematics"}
    content = [item for item in catalog["content"] if not (item["grade"] == GRADE and item["subject"] == "mathematics")]
    index = next((i for i, item in enumerate(content) if int(item["grade"]) > int(GRADE)), len(content))
    content.insert(index, entry)
    catalog["content"] = content
    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")


def build():
    modules = load_modules()
    errors: list[str] = []
    chapters_out, lessons_out, exercises_out = [], [], []
    pretty_lessons = True
    formula_examples, used_examples = load_formula_examples(), set()
    for number, module in enumerate(modules, start=1):
        meta = module.CHAPTER
        chapter_id = meta["id"]
        topics = module.TOPICS
        objective_codes = {code for code, _ in meta["objectives"]}
        criteria_ids = {cid for cid, _, _ in meta["criteria"]}
        chapters_out.append({
            "id": chapter_id, "number": meta["number"], "title": meta["title"], "goal": meta["goal"],
            "hours": CHAPTER_HOURS.get(meta["number"], 0), "topics": [t["title"] for t in topics],
            "objectives": [{"code": c, "text": t} for c, t in meta["objectives"]],
            "outcomes": meta["outcomes"],
            "criteria": [{"id": i, "text": t, "objectives": o} for i, t, o in meta["criteria"]],
            "sourceLessons": [f"{GRADE}-р ангийн математикийн сурах бичиг · {meta['number']} бүлэг"],
        })
        for t_index, t in enumerate(topics, start=1):
            prefix = f"g{GRADE}-{number:02d}-{t_index:02d}"
            lesson_id = prefix
            L = t["lesson"]
            if not set(t["criteria"]) <= criteria_ids:
                errors.append(f"{prefix}: criteria not in chapter")
            if not set(t["objectives"]) <= objective_codes:
                errors.append(f"{prefix}: objectives not in chapter")
            connections = []
            if t_index > 1:
                connections.append({"lesson_id": f"g{GRADE}-{number:02d}-{t_index - 1:02d}",
                                    "label": f"Өмнөх сэдэв: {topics[t_index - 2]['title']}"})
            if t_index < len(topics):
                connections.append({"lesson_id": f"g{GRADE}-{number:02d}-{t_index + 1:02d}",
                                    "label": f"Дараагийн сэдэв: {topics[t_index]['title']}"})
            quiz = [{"id": f"{prefix}-q{i}", "prompt": p, "answer": expand_standard_form(a)[0] if a.startswith("SF:") else a,
                     "explanation": e, "points": 1} for i, (p, a, e) in enumerate(L["quiz"], start=1)]
            if len(quiz) < 2:
                errors.append(f"{prefix}: need >=2 quiz questions")
            lessons_out.append({
                "id": lesson_id, "chapter_id": chapter_id, "topic": t["title"], "title": L["title"],
                "objective_codes": t["objectives"], "criteria": t["criteria"],
                "source_note": L["source"], "intro": L["intro"], "theory": L["theory"],
                "formulas": [formula_entry(t["title"], n, f, m, formula_examples, used_examples, errors) for n, f, m in L["formulas"]],
                "worked_examples": [{"prompt": p, "steps": s, "answer": a} for p, s, a in L["examples"]],
                "application": {"prompt": L["application"][0], "steps": L["application"][1], "answer": L["application"][2]},
                "connections": connections,
                "glossary": [{"term": a, "definition": b} for a, b in L["glossary"]],
                "recap": L["recap"], "quiz": quiz,
            })
            for level in LEVELS:
                items = t["ex"][level]
                if len(items) != 10:
                    errors.append(f"{prefix} {level}: {len(items)} exercises (need 10)")
                for n, item in enumerate(items, start=1):
                    prompt, answer, explanation, hint = item[:4]
                    source = item[4] if len(item) > 4 and item[4] else ""
                    check = item[5] if len(item) > 5 else None
                    ex_id = f"{prefix}-{LEVEL_CODE[level]}-{n:02d}"
                    sf_value = None
                    if answer.startswith("SF:"):
                        answer, sf_value = expand_standard_form(answer)
                    if answer == "=":
                        try:
                            value = check_value(check)
                            answer = format_number(value)
                            if DECIMAL_ANSWERS:
                                answer = prefer_decimal(prompt, value, answer)
                        except Exception as error:  # noqa: BLE001
                            errors.append(f"{ex_id}: cannot compute answer ({error})")
                            continue
                    elif check and check.startswith("IQ:"):
                        problem = verify_inequality(check[3:], answer)
                        if problem:
                            errors.append(f"{ex_id}: {problem}")
                    elif check and check.startswith("EQ:"):
                        problem = verify_equation(check[3:], answer)
                        if problem:
                            errors.append(f"{ex_id}: {problem}")
                    elif check and check.startswith("ALGX:"):
                        pts, expr = check[5:].split(":", 1)
                        problem = verify_algebra_at(expr, answer, [float(v) for v in pts.split(",")])
                        if problem:
                            errors.append(f"{ex_id}: {problem}")
                    elif check and check.startswith("ALG:"):
                        problem = verify_algebra(check[4:], answer)
                        if problem:
                            errors.append(f"{ex_id}: {problem}")
                    elif check:
                        try:
                            value = check_value(check)
                            if isinstance(value, (tuple, list)):  # Mat is a list subclass
                                if format_number(value).replace(" ", "") != answer.split("||")[0].replace(" ", ""):
                                    errors.append(f"{ex_id}: check {check} = {format_number(value)} but answer {answer!r}")
                                continue_flag = True
                            else:
                                continue_flag = False
                            expected = sf_value if sf_value is not None else parse_number(answer.split("||")[0])
                            if continue_flag:
                                pass
                            elif expected is None or not numbers_equal(value, expected):
                                errors.append(f"{ex_id}: check {check} = {value!r} but answer {answer!r}")
                        except Exception as error:  # noqa: BLE001
                            errors.append(f"{ex_id}: check failed ({error})")
                    prompt, explanation, hint = pretty(prompt), pretty(explanation), pretty(hint)
                    if not all(isinstance(x, str) and x.strip() for x in (prompt, answer, explanation, hint)):
                        errors.append(f"{ex_id}: empty field")
                    exercises_out.append({
                        "id": ex_id, "chapter_id": chapter_id, "topic": t["title"], "level": level,
                        "prompt": prompt, "answer": answer, "explanation": explanation, "hint": hint,
                        "points": {"basic": 1, "standard": 2, "advanced": 3}[level],
                        "criteria": t["criteria"],
                        "source": source or "авторын бодлого (сурах бичгийн аргаар)",
                    })
    errors.extend(f"formula example {key}: no such topic/formula" for key in formula_examples if key not in used_examples)
    lessons_out = pretty_deep(lessons_out)
    ids = [e["id"] for e in exercises_out]
    if len(ids) != len(set(ids)):
        errors.append("duplicate exercise ids")
    seen_prompts: dict[tuple[str, str], str] = {}
    for e in exercises_out:
        key = (e["chapter_id"], e["prompt"])
        if key in seen_prompts:
            errors.append(f"duplicate prompt in chapter: {e['id']} == {seen_prompts[key]}: {e['prompt'][:50]}")
        else:
            seen_prompts[key] = e["id"]
    if errors:
        print("\n".join(errors[:60]))
        print(f"{len(errors)} error(s)")
        sys.exit(1)
    data = ROOT / "data"
    (data / f"curriculum_{GRADE}_content.json").write_text(json.dumps({
        "grade": GRADE, "subject": "mathematics", "source_pdf": "",
        "source_unit_plan": f"{GRADE}-р ангийн математикийн сурах бичиг (2019)",
        "chapters": chapters_out}, ensure_ascii=False, indent=1), encoding="utf-8")
    (data / f"lessons_{GRADE}.json").write_text(json.dumps({"lessons": lessons_out}, ensure_ascii=False, indent=1), encoding="utf-8")
    (data / f"exercises_{GRADE}.json").write_text(json.dumps(exercises_out, ensure_ascii=False, indent=1), encoding="utf-8")
    # Бүлэг дутуу үед ангийг сайтын жагсаалтад "бэлэн" гэж бүртгэхгүй.
    if len(modules) == len(CHAPTER_MODULES):
        register(data / "grade_catalog.json", len(lessons_out), len(exercises_out), len(chapters_out))
    print(f"OK: {len(chapters_out)} бүлэг, {len(lessons_out)} сэдэв, {len(exercises_out)} дасгал")


if __name__ == "__main__":
    build()
