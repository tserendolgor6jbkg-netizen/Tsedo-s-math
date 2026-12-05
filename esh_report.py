"""Багшийн ЭЕШ-ын тайлан ба 200–800 хөрвүүлэлтийн тохиргоо. server.py-г импортлохгүй."""
from __future__ import annotations

import json
import math
import os
import re
from datetime import datetime

import esh_exam

MODES = {"exam": "Жинхэнэ ЭЕШ", "practice": "Дасгал"}
MISSED_LIMIT = 15
CONFIG_YEARS = range(2017, 2025)


def average(values: list) -> float | None:
    return round(sum(values) / len(values), 1) if values else None


def seconds_between(start: str, end: str) -> int:
    return max(0, int((datetime.fromisoformat(end) - datetime.fromisoformat(start)).total_seconds()))


def task_order(task_id: str) -> list:
    """Даалгаврын дугаарыг тоогоор нь эрэмбэлнэ: "2.10" > "2.9", "1а" шиг үсэгтэй дугаар ч болно."""
    return [(0, int(part), "") if part.isdigit() else (1, 0, part) for part in re.findall(r"\d+|[^\d.]+", task_id)]


def build_report(db, teacher_id: str, filters: dict, mark, scale) -> dict:
    """filters: class_id, student_id, quiz_id, mode. scale(earned, maximum, quiz мөр) → {"scaled", ...}.

    Зөвхөн энэ багшийн ангийн сурагчид. Танихгүй анги, сурагч бол LookupError.
    """
    classes = db.execute("SELECT id,name FROM classes WHERE teacher_id=? ORDER BY name", (teacher_id,)).fetchall()
    members = db.execute(
        """SELECT c.id AS class_id,c.name AS class_name,u.id AS user_id,u.display_name AS name
           FROM classes c JOIN class_memberships m ON m.class_id=c.id JOIN users u ON u.id=m.student_id
           WHERE c.teacher_id=? ORDER BY c.name,u.display_name""", (teacher_id,)).fetchall()
    class_id, student_id = filters.get("class_id", ""), filters.get("student_id", "")
    quiz_id, mode = filters.get("quiz_id", ""), filters.get("mode", "")
    if class_id and class_id not in {row["id"] for row in classes}:
        raise LookupError("Таны удирдах анги олдсонгүй.")
    in_class = [row for row in members if not class_id or row["class_id"] == class_id]
    if student_id and student_id not in {row["user_id"] for row in in_class}:
        raise LookupError("Энэ ангид тийм сурагч алга.")
    wanted = [row for row in in_class if not student_id or row["user_id"] == student_id]
    students: dict[str, dict] = {}
    for row in wanted:
        students.setdefault(row["user_id"], {"name": row["name"], "classes": []})["classes"].append(row["class_name"])

    quizzes = {row["id"]: row for row in db.execute("SELECT * FROM eesh_pdf_quizzes")}
    keys = {name: json.loads(row["key_json"]) for name, row in quizzes.items()}
    title = lambda name: f'{quizzes[name]["year"]} – {quizzes[name]["variant"]}'

    exams, practices = [], []
    if students:
        marks = ",".join("?" for _ in students)
        exams = [row for row in db.execute(
            f"""SELECT * FROM eesh_quiz_attempts WHERE submitted_at IS NOT NULL AND user_id IN ({marks})
                ORDER BY submitted_at,rowid""", tuple(students)) if row["quiz_id"] in quizzes]
        practices = [row for row in db.execute(
            f"SELECT * FROM eesh_practice WHERE user_id IN ({marks}) AND checked_json<>'[]' ORDER BY updated_at",
            tuple(students)) if row["quiz_id"] in quizzes]
    used = sorted({row["quiz_id"] for row in [*exams, *practices]}, key=title, reverse=True)
    if quiz_id:
        exams = [row for row in exams if row["quiz_id"] == quiz_id]
        practices = [row for row in practices if row["quiz_id"] == quiz_id]

    def base(attempt, kind: str, date: str) -> dict:
        student = students[attempt["user_id"]]
        return {"date": date, "student_id": attempt["user_id"], "name": student["name"],
                "classes": ", ".join(student["classes"]), "quiz_id": attempt["quiz_id"], "title": title(attempt["quiz_id"]),
                "mode": kind, "mode_name": MODES[kind], "seconds": seconds_between(attempt["started_at"], date)}

    exam_rows = []
    for attempt in exams:
        result = scale(attempt["points_earned"], attempt["max_points"], quizzes[attempt["quiz_id"]])
        exam_rows.append(base(attempt, "exam", attempt["submitted_at"]) | {
            "earned": attempt["points_earned"] or 0, "possible": attempt["max_points"], "questions": None,
            "scaled": result["scaled"], "approximate": result.get("approximate", True)})
    practice_rows = []
    for session in practices:
        key = keys[session["quiz_id"]]
        checked = set(json.loads(session["checked_json"]))
        _, marked = mark(key, json.loads(session["answers_json"]))
        labels = [item for item in key if esh_exam.task_of(item["label"]) in checked]
        practice_rows.append(base(session, "practice", session["updated_at"]) | {
            "earned": sum(marked[item["label"]]["points"] for item in labels),
            "possible": sum(item["points"] for item in labels), "questions": len(checked),
            "scaled": None, "approximate": False})
    rows = (practice_rows if mode != "exam" else []) + (exam_rows if mode != "practice" else [])
    rows.reverse()  # нэг секундэд илгээсэн бол сүүлд бүртгэгдсэн нь дээр
    rows.sort(key=lambda row: row["date"], reverse=True)

    # Сурагчийн хэмжээст онооны явц (зөвхөн жинхэнэ шалгалт, цагийн дарааллаар)
    progress = []
    for user_id, student in students.items():
        mine = [row for row in exam_rows if row["student_id"] == user_id]
        if mine:
            progress.append({"student_id": user_id, "name": student["name"], "classes": ", ".join(student["classes"]),
                             "count": len(mine), "latest": mine[-1]["scaled"], "best": max(row["scaled"] for row in mine),
                             "points": [{"date": row["date"], "title": row["title"], "scaled": row["scaled"]} for row in mine]})
    progress.sort(key=lambda item: (item["classes"], item["name"]))

    # Дундаж ба алдаа: сурагч бүрийн хувилбар тус бүрийн хамгийн сүүлийн шалгалт
    latest = {(row["user_id"], row["quiz_id"]): row for row in exams}
    scored = {(row["student_id"], row["quiz_id"]): row for row in exam_rows}

    def summary(rows_: list, total: int) -> dict:
        return {"students": total, "tested": len({row["student_id"] for row in rows_}), "exams": len(rows_),
                "average_percent": average([row["earned"] * 100 / max(1, row["possible"]) for row in rows_]),
                "average_scaled": None if not rows_ else round(sum(row["scaled"] for row in rows_) / len(rows_))}

    class_rows, class_quiz_rows = [], []
    for classroom in classes:
        if class_id and classroom["id"] != class_id:
            continue
        ids = {row["user_id"] for row in wanted if row["class_id"] == classroom["id"]}
        mine = [row for (user_id, _), row in scored.items() if user_id in ids]
        if not ids:
            continue
        class_rows.append({"class_name": classroom["name"]} | summary(mine, len(ids)))
        for name in used:
            part = [row for row in mine if row["quiz_id"] == name]
            if part:
                class_quiz_rows.append({"class_name": classroom["name"], "title": title(name)} | summary(part, len(ids)))

    tally: dict[tuple[str, str], list[int]] = {}
    for (_, name), attempt in latest.items():
        marked = json.loads(attempt["answers_json"] or "{}")
        for task in esh_exam.tasks_of(keys[name]):
            count = tally.setdefault((name, task["id"]), [0, 0])
            count[0] += 1
            count[1] += not all(marked.get(item["label"], {}).get("correct") for item in task["items"])
    missed = []
    for (name, task_id), (answered, wrong) in tally.items():
        if not wrong:
            continue
        items = next(task["items"] for task in esh_exam.tasks_of(keys[name]) if task["id"] == task_id)
        missed.append({"quiz_id": name, "title": title(name), "task": task_id, "students": answered, "missed": wrong,
                       "percent": round(wrong * 100 / answered),
                       "expected": items[0]["answer"] if len(items) == 1 else
                       ", ".join(f'{item["label"][len(task_id):]}={item["answer"]}' for item in items),
                       "images": [esh_exam.image_url(name, image) for image in items[0].get("images", [])]})
    order = lambda item: (-item["percent"], -item["missed"], item["title"], task_order(item["task"]))
    missed.sort(key=order)

    return {
        "filters": {"class_id": class_id, "student_id": student_id, "quiz_id": quiz_id, "mode": mode},
        "options": {
            "classes": [{"id": row["id"], "name": row["name"]} for row in classes],
            "students": [{"id": user_id, "name": name} for user_id, name in
                         dict((row["user_id"], row["name"]) for row in in_class).items()],
            "quizzes": [{"id": name, "title": title(name)} for name in used],
        },
        "summary": summary(list(scored.values()), len(students)) | {"practices": len(practice_rows)},
        "rows": rows, "progress": progress, "classes": class_rows, "class_quizzes": class_quiz_rows,
        "missed": missed[:MISSED_LIMIT],
    }


def report_sheets(report: dict, local_time) -> list[tuple[str, list]]:
    minutes = lambda seconds: round(seconds / 60, 1)
    return [
        ("Оролдлогууд", [
            ["Огноо", "Анги", "Сурагч", "Он – хувилбар", "Горим", "Анхны оноо", "Боломжит оноо",
             "Хэмжээст оноо (200–800)", "Зарцуулсан минут", "Дасгалд шалгасан асуулт"],
            *[[local_time(r["date"]), r["classes"], r["name"], r["title"], r["mode_name"], r["earned"], r["possible"],
               r["scaled"], minutes(r["seconds"]), r["questions"]] for r in report["rows"]]]),
        ("Сурагчийн явц", [
            ["Анги", "Сурагч", "Шалгалтын тоо", "Сүүлийн оноо", "Хамгийн өндөр", "Оноо (цагийн дарааллаар)"],
            *[[p["classes"], p["name"], p["count"], p["latest"], p["best"],
               ", ".join(f'{x["title"]}: {x["scaled"]}' for x in p["points"])] for p in report["progress"]]]),
        ("Ангийн дундаж", [
            ["Анги", "Он – хувилбар", "Сурагч", "Шалгалт өгсөн", "Дундаж хувь", "Дундаж хэмжээст оноо"],
            *[[c["class_name"], "Бүгд", c["students"], c["tested"], c["average_percent"], c["average_scaled"]]
              for c in report["classes"]],
            *[[c["class_name"], c["title"], c["students"], c["tested"], c["average_percent"], c["average_scaled"]]
              for c in report["class_quizzes"]]]),
        ("Их алдсан асуулт", [
            ["Он – хувилбар", "Асуулт", "Өгсөн", "Алдсан эсвэл хоосон", "Хувь", "Зөв хариу"],
            *[[m["title"], m["task"], m["students"], m["missed"], m["percent"], m["expected"]] for m in report["missed"]]]),
    ]


# ---------------------------------------------------------------- хөрвүүлэлтийн тохиргоо

def parse_table(text: str, max_raw: float) -> list | None:
    """CSV: мөр бүр `анхны_оноо,хэмжээст_оноо`. “;” эсвэл таб тусгаарлагчтай бол “,” нь бутархайн таслал."""
    points: dict[float, float] = {}
    first = True
    for number, line in enumerate(str(text).lstrip("﻿").splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        if ";" in line or "\t" in line:
            tokens = [t.strip().replace(",", ".") for t in re.split(r"[;\t]+", line)]
        else:
            tokens = [t for t in re.split(r"[,\s]+", line) if t]
        header, first = first, False
        try:
            if len(tokens) != 2:
                raise ValueError
            raw, value = float(tokens[0]), float(tokens[1])
        except ValueError:
            if header and re.search(r"[^\d\s.,;-]", line):
                continue  # гарчгийн мөр
            raise ValueError(f"Хүснэгтийн {number}-р мөр буруу: “анхны оноо,хэмжээст оноо” хоёр тоо бичнэ.") from None
        if not 0 <= raw <= max_raw or not 200 <= value <= 800 or raw in points:
            raise ValueError(f"{number}-р мөр: анхны оноо 0–{max_raw:g} (давхардахгүй), хэмжээст оноо 200–800 байна.")
        points[raw] = value
    if not points:
        return None
    ordered = sorted(points.items())
    if len(ordered) < 2 or len(ordered) > 1001 or any(b[1] < a[1] for a, b in zip(ordered, ordered[1:])):
        raise ValueError("Хүснэгт дор хаяж 2 мөртэй, анхны оноо өсөхөд хэмжээст оноо буурахгүй байна.")
    return [[int(v) if v == int(v) else v for v in pair] for pair in ordered]


def year_entry(year: str, values: dict, max_raw: float) -> dict:
    """Багшийн оруулсан дундаж, медиан, хүснэгтээс тухайн жилийн тохиргоо; mu, sigma-г эндээс тооцно."""
    numbers = {}
    for field, name in (("rawMean", "дундаж"), ("rawMedian", "медиан")):
        text = str(values.get(field) if values.get(field) is not None else "").strip().replace(",", ".")
        if not text:
            numbers[field] = None
            continue
        try:
            number = float(text)
        except ValueError:
            raise ValueError(f"{year}: {name} нь тоо байна.") from None
        if not 0 < number < max_raw:
            raise ValueError(f"{year}: {name} 0-ээс их, {max_raw:g}-аас бага байна.")
        numbers[field] = int(number) if number == int(number) else number
    mean, median = numbers["rawMean"], numbers["rawMedian"]
    if (mean is None) != (median is None):
        raise ValueError(f"{year}: дундаж, медиан хоёрыг хамт бөглөнө (эсвэл хоёуланг нь хоосон үлдээнэ).")
    mu = sigma = None
    if mean is not None:
        if mean <= median:
            raise ValueError(f"{year}: энэ загвараар тооцоход дундаж нь медианаас их байх ёстой.")
        mu, sigma = round(math.log(median), 4), round(math.sqrt(2 * math.log(mean / median)), 4)
    try:
        table = parse_table(str(values.get("table") or "")[:30000], max_raw)
    except ValueError as error:
        raise ValueError(f"{year}: {error}") from None
    return {"mu": mu, "sigma": sigma, "rawMean": mean, "rawMedian": median, "table": table}


def config_view(config: dict) -> dict:
    examples = (20, 40, 60, 80)
    years = sorted({str(year) for year in CONFIG_YEARS} | set(config.get("years", {})))
    result = []
    for year in years:
        entry = config.get("years", {}).get(year) or {}
        scaled = [esh_exam.scaled(raw, int(year), config) for raw in examples]
        result.append({"year": year, "rawMean": entry.get("rawMean"), "rawMedian": entry.get("rawMedian"),
                       "mu": entry.get("mu"), "sigma": entry.get("sigma"),
                       "table": "\n".join(f"{raw:g},{value:g}" for raw, value in entry.get("table") or []),
                       "source": scaled[0]["scale_source"], "examples": [item["scaled"] for item in scaled]})
    return {"years": result, "examples": list(examples), "default": config["default"], "maxRaw": config["maxRaw"],
            "note": config.get("note", "")}


def save_config(changes: dict) -> dict:
    """Өөрчилсөн жилүүдийг scale-config.json-д бичнэ. Бүх жил зөв бол л хадгална."""
    path = esh_exam.MATERIALS / "scale-config.json"
    config = esh_exam.load_config()
    if not isinstance(changes, dict) or not changes or len(changes) > 40:
        raise ValueError("Өөрчлөлт алга.")
    years = dict(config.get("years", {}))
    for year, values in changes.items():
        if not re.fullmatch(r"20\d\d", str(year)) or not isinstance(values, dict):
            raise ValueError("Оны бүтэц буруу байна.")
        years[year] = year_entry(year, values, config["maxRaw"])
    config["years"] = dict(sorted(years.items()))
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)
    return config
