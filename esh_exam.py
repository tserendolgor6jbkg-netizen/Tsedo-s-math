"""Файлаас импортолсон ЭЕШ-ын шалгалт: тохиргоо, 200–800 хэмжээст оноо, түлхүүрийн шалгалт,
жинхэнэ шалгалт ба дасгалын горим.

server.py-г импортлохгүй: ExamHandlers.core-д серверийн модулийг server.py өөрөө онооно.
"""
from __future__ import annotations

import json
import math
import re
import secrets
import shutil
import sys
import uuid
from datetime import datetime, timedelta
from http import HTTPStatus
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MATERIALS = ROOT / "esh-materials"
# Хугацаа дууссаны дараа төхөөрөмж дээр үлдсэн хариултыг хүлээн авах хугацаа (интернэт тасарсан үед).
GRACE = timedelta(minutes=10)
CHOICES = "ABCDE"
PART_NAMES = {1: "I хэсэг – сонгох даалгавар", 2: "II хэсэг – нөхөх даалгавар"}
TASK_POINTS = 7  # II хэсгийн асуулт бүрийн оноо
SCALE_NOTE = ("Албан ёсны хэмжээст оноо тухайн жил шалгалт өгсөн бүх шалгуулагчийн гүйцэтгэлээс "
              "хамаардаг тул энэ тооцооноос зөрж болно.")
DEFAULT_CONFIG = {"durationMinutes": 100, "maxRaw": 100,
                  "default": {"mu": 3.1568, "sigma": 0.4903, "basis": "2022–2023 оны дундаж"}, "years": {}}
_LATIN = str.maketrans({"А": "A", "В": "B", "С": "C", "Д": "D", "Е": "E", "а": "A", "в": "B", "с": "C", "е": "E",
                        "−": "-", "–": "-"})
_CELL = re.compile(r"(\d+\.\d+)([a-z])")
_IMAGE = re.compile(r"[a-z0-9][a-z0-9.\-]{0,40}\.jpg")


# ---------------------------------------------------------------- тохиргоо ба хэмжээст оноо

def load_config() -> dict:
    try:
        data = json.loads((MATERIALS / "scale-config.json").read_text(encoding="utf-8"))
        return DEFAULT_CONFIG | data
    except FileNotFoundError:
        return dict(DEFAULT_CONFIG)
    except (OSError, ValueError) as error:
        print(f"[АНХААР] scale-config.json уншиж чадсангүй: {error}", file=sys.stderr)
        return dict(DEFAULT_CONFIG)


def interpolate(points: list, x: float) -> float:
    if x <= points[0][0]:
        return points[0][1]
    if x >= points[-1][0]:
        return points[-1][1]
    (x0, y0), (x1, y1) = next((a, b) for a, b in zip(points, points[1:]) if a[0] <= x <= b[0])
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0)


def _rounded(value: float) -> int:
    return max(200, min(800, int(value + 0.5)))


def scaled(raw: float, year: int, config: dict, custom: list | None = None) -> dict:
    """Анхны оноо (0–maxRaw) → хэмжээст оноо (200–800) ба тооцооны эх сурвалж."""
    entry = (config.get("years") or {}).get(str(year)) or {}
    table = custom or entry.get("table")
    if table:
        source = "Багшийн оруулсан хөрвүүлэх хүснэгтээр" if custom else f"{year} оны албан ёсны хувиргалтын хүснэгтээр"
        return {"scaled": _rounded(interpolate(sorted(table), raw)), "scale_source": source, "approximate": False}
    mean, median = entry.get("rawMean"), entry.get("rawMedian")
    usable = bool(mean and median and mean > median > 0)
    mu, sigma = entry.get("mu"), entry.get("sigma")
    if not (mu is not None and sigma) and usable:
        mu, sigma = math.log(median), math.sqrt(2 * math.log(mean / median))
    if mu is not None and sigma:
        source = (f"{year} оны ЭЕШ-ын дундаж ({mean:g}), медиан ({median:g}) оноонд үндэслэсэн ойролцоо тооцоо"
                  if mean and median else f"{year} оны мэдээлэлд үндэслэсэн ойролцоо тооцоо")
    else:
        fallback = config.get("default") or DEFAULT_CONFIG["default"]
        mu, sigma = fallback["mu"], fallback["sigma"]
        source = "Энэ оны мэдээлэл байхгүй тул 2022–2023 оны дүнгээр таамагласан ойролцоо тооцоо"
    if raw <= 0:
        value = 200
    elif raw >= config.get("maxRaw", 100):
        value = 800
    else:
        value = _rounded(500 + 100 * (math.log(raw) - mu) / sigma)
    return {"scaled": value, "scale_source": source, "approximate": True}


# ---------------------------------------------------------------- түлхүүрийн бүтэц

def task_of(label: str) -> str:
    match = _CELL.fullmatch(label)
    return match.group(1) if match else label


def tasks_of(key: list[dict]) -> list[dict]:
    """Самбар дээрх нэг “асуулт”: I хэсгийн дугаар эсвэл II хэсгийн 2.x (бүх нүдтэйгээ)."""
    tasks: dict[str, dict] = {}
    for item in key:
        name = task_of(item["label"])
        task = tasks.setdefault(name, {"id": name, "part": 2 if _CELL.fullmatch(item["label"]) else 1, "items": []})
        task["items"].append(item)
    return list(tasks.values())


def parts_of(key: list[dict]) -> list[dict]:
    tasks = tasks_of(key)
    result = []
    for part in (1, 2):
        mine = [task for task in tasks if task["part"] == part]
        if mine:
            result.append({"part": part, "name": PART_NAMES[part], "questions": len(mine),
                           "points": sum(item["points"] for task in mine for item in task["items"])})
    return result


def format_groups(items: list[dict]) -> str:
    """II хэсгийн нэг асуултын дэд асуултууд: `abc:3, de:2, fg:2`."""
    groups: list[list] = []
    seen: dict[str, list] = {}
    for item in items:
        letter = _CELL.fullmatch(item["label"]).group(2)
        name = item.get("group")
        if name and name in seen:
            seen[name][0] += letter
            seen[name][1] += item["points"]
            continue
        groups.append([letter, item["points"]])
        if name:
            seen[name] = groups[-1]
    return ", ".join(f"{letters}:{points}" for letters, points in groups)


def parse_groups(text: str, letters: str) -> list[tuple[str, int]]:
    parsed = []
    for token in (item for item in re.split(r"[,;\s]+", str(text).strip().lower()) if item):
        match = re.fullmatch(r"([a-z]+):(\d)", token)
        if not match or int(match.group(2)) > TASK_POINTS:
            raise ValueError(f"“{token}” буруу байна. “abc:3, de:2, fg:2” хэлбэрээр бичнэ.")
        parsed.append((match.group(1), int(match.group(2))))
    if "".join(name for name, _ in parsed) != letters:
        raise ValueError(f"Бүх нүдийг ({letters}) дарааллаар нь нэг нэг удаа бичнэ.")
    return parsed


def with_groups(task: str, items: list[dict], groups: list[tuple[str, int]]) -> None:
    by_letter = {_CELL.fullmatch(item["label"]).group(2): item for item in items}
    for index, (letters, points) in enumerate(groups, 1):
        for position, letter in enumerate(letters):
            item = by_letter[letter]
            item["points"] = points if position == 0 else 0
            item.pop("group", None)
            if len(letters) > 1:
                item["group"] = f"{task}({index})"


def problems(key: list[dict], meta: dict) -> dict:
    """Нийтлэхийг хориглох асуудлууд: {"labels": {асуулт эсвэл нүд: [тайлбар]}, "general": [тайлбар]}."""
    labels: dict[str, list[str]] = {}
    general: list[str] = []
    for item in key:
        if not item["answer"]:
            labels.setdefault(item["label"], []).append("Зөв хариу хоосон байна.")
    for label, text in (meta.get("doubts") or {}).items():
        if label not in meta.get("confirmed", []):
            labels.setdefault(label, []).append(f"Эргэлзээтэй: {text}")
    for task in tasks_of(key):
        total = sum(item["points"] for item in task["items"])
        if task["part"] == 1 and total < 1:
            labels.setdefault(task["id"], []).append("Оноо оруулаагүй байна.")
        elif task["part"] == 2 and total != TASK_POINTS:
            labels.setdefault(task["id"], []).append(f"Дэд асуултуудын нийт оноо {total} байна ({TASK_POINTS} байх ёстой).")
    total = sum(item["points"] for item in key)
    if total != 100:
        general.append(f"Нийт оноо {total} байна (100 байх ёстой).")
    return {"labels": labels, "general": general}


def clean_choice(value) -> str:
    return str(value).strip().translate(_LATIN).upper()


def clean_cell(value) -> str:
    return str(value).strip().translate(_LATIN)


def clean_answers(answers, key: list[dict], choice_count: int) -> dict[str, str]:
    if not isinstance(answers, dict) or len(answers) > 100:
        raise ValueError("Хариултын бүтэц буруу байна.")
    known = {item["label"] for item in key}
    result = {}
    for label, value in answers.items():
        if label not in known:
            raise ValueError("Энэ сорилд байхгүй асуултын хариу илгээгдсэн байна.")
        cell = bool(_CELL.fullmatch(label))
        text = clean_cell(value) if cell else clean_choice(value)
        if not text:
            continue
        if not (re.fullmatch(r"[0-9\-]", text) if cell else text in CHOICES[:choice_count]):
            raise ValueError(f"{label}: хариулт буруу хэлбэртэй байна.")
        result[label] = text
    return result


def clean_flags(flags, key: list[dict]) -> list[str]:
    known = [task["id"] for task in tasks_of(key)]
    wanted = {str(item) for item in flags} if isinstance(flags, list) else set()
    return [name for name in known if name in wanted]


def image_url(quiz_id: str, name: str) -> str:
    return f"/api/eesh/pdf-quizzes/{quiz_id}/images/{name}"


def sheet(row, key: list[dict], meta: dict) -> dict:
    """Сурагчид өгөх асуултын хуудас: зөв хариу, тайлбар огт орохгүй."""
    return {
        "quiz_id": row["id"], "year": row["year"], "variant": row["variant"],
        "title": f'ЭЕШ {row["year"]} – {row["variant"]} хувилбар', "source": meta.get("source", ""),
        "choices": list(CHOICES[:row["choice_count"]]),
        "formulas": [image_url(row["id"], name) for name in meta.get("formulas", [])],
        "tasks": [{"id": task["id"], "part": task["part"], "points": sum(i["points"] for i in task["items"]),
                   "images": [image_url(row["id"], name) for name in task["items"][0].get("images", [])],
                   "cells": [item["label"] for item in task["items"]]} for task in tasks_of(key)],
    }


def review_task(task: dict, marked: dict, quiz_id: str, topic: str) -> dict:
    """Шалгасны дараах нэг асуулт: сурагчийн хариу, зөв хариу, оноо."""
    cells = []
    for item in task["items"]:
        result = marked.get(item["label"], {})
        cells.append({"label": item["label"], "answer": result.get("answer", ""), "expected": item["answer"],
                      "correct": bool(result.get("correct")), "explanation": item.get("explanation", "")})
    earned = sum(marked.get(item["label"], {}).get("points", 0) for item in task["items"])
    if all(cell["correct"] for cell in cells):
        status = "correct"
    elif not any(cell["answer"] for cell in cells):
        status = "blank"
    elif earned or any(cell["correct"] for cell in cells):
        status = "partial"
    else:
        status = "wrong"
    return {"id": task["id"], "part": task["part"], "topic": topic, "status": status, "cells": cells,
            "points_earned": earned, "points_max": sum(item["points"] for item in task["items"]),
            "images": [image_url(quiz_id, name) for name in task["items"][0].get("images", [])]}


# ---------------------------------------------------------------- хугацаа, оноо

def finalize_expired(db, mark, now: datetime, quiz_id: str = "", user_id: str = "") -> None:
    """Хугацаа (ба нэмэлт хүлээлт) дууссан ч илгээгээгүй шалгалтыг хадгалсан хариултаар нь дүгнэнэ."""
    clauses, values = ["a.submitted_at IS NULL", "a.draft_json IS NOT NULL", "a.expires_at<?"], [(now - GRACE).isoformat()]
    if quiz_id:
        clauses.append("a.quiz_id=?")
        values.append(quiz_id)
    if user_id:
        clauses.append("a.user_id=?")
        values.append(user_id)
    rows = db.execute(f"""SELECT a.id,a.expires_at,a.draft_json,q.key_json FROM eesh_quiz_attempts a
                          JOIN eesh_pdf_quizzes q ON q.id=a.quiz_id WHERE {" AND ".join(clauses)}""", values).fetchall()
    for row in rows:
        grade_attempt(db, mark, row["id"], json.loads(row["key_json"]), json.loads(row["draft_json"]), row["expires_at"])


def grade_attempt(db, mark, attempt_id: str, key: list[dict], answers: dict, submitted_at: str) -> None:
    total, marked = mark(key, answers)
    db.execute(
        """UPDATE eesh_quiz_attempts SET submitted_at=?,answers_json=?,points_earned=?,max_points=?
           WHERE id=? AND submitted_at IS NULL""",
        (submitted_at, json.dumps(marked, ensure_ascii=False), total, sum(i["points"] for i in key), attempt_id))


def regrade(db, mark, quiz_id: str, key: list[dict]) -> int:
    """Түлхүүр засагдвал өмнө илгээсэн дүнг шинэ түлхүүрээр дахин бодно."""
    rows = db.execute("SELECT id,answers_json FROM eesh_quiz_attempts WHERE quiz_id=? AND submitted_at IS NOT NULL",
                      (quiz_id,)).fetchall()
    maximum = sum(item["points"] for item in key)
    for row in rows:
        old = json.loads(row["answers_json"] or "{}")
        total, marked = mark(key, {label: value.get("answer", "") for label, value in old.items()})
        db.execute("UPDATE eesh_quiz_attempts SET answers_json=?,points_earned=?,max_points=? WHERE id=?",
                   (json.dumps(marked, ensure_ascii=False), total, maximum, row["id"]))
    return len(rows)


# ---------------------------------------------------------------- файлаас өгөгдлийн санд

def read_import(year: int, variant: str) -> dict | None:
    path = MATERIALS / str(year) / variant / "import.json"
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None


def available_imports(db) -> list[dict]:
    rows = {(row["year"], row["variant"]): row for row in db.execute("SELECT id,year,variant,source FROM eesh_pdf_quizzes")}
    result = []
    for path in sorted(MATERIALS.glob("[0-9][0-9][0-9][0-9]/[A-D]/import.json")):
        year, variant = int(path.parent.parent.name), path.parent.name
        data = json.loads(path.read_text(encoding="utf-8"))
        row = rows.get((year, variant))
        result.append({"year": year, "variant": variant, "total": data["totals"]["all"], "issues": len(data["issues"]),
                       "quiz_id": row["id"] if row and row["source"] == "import" else None,
                       "uploaded": bool(row and row["source"] != "import")})
    return result


def build_key(data: dict, previous: list[dict] | None, meta: dict) -> list[dict]:
    """import.json-ийн мөрүүд. Багшийн гараар зассан утгыг дахин импорт дарахгүй."""
    key = []
    for item in data["items"]:
        record = {name: item[name] for name in ("label", "answer", "points", "group") if name in item}
        record["images"] = [Path(name).name for name in item.get("images", [])]
        key.append(record)
    old = {item["label"]: item for item in previous or []}
    for item in key:
        before = old.get(item["label"])
        if not before:
            continue
        for field in meta.get("edited", {}).get(item["label"], []):
            if field in before:
                item[field] = before[field]
        if task_of(item["label"]) in meta.get("edited_tasks", []):
            item["points"] = before["points"]
            item.pop("group", None)
            if "group" in before:
                item["group"] = before["group"]
    return key


def copy_images(year: int, variant: str, names: list[str], target: Path) -> None:
    source = MATERIALS / str(year) / variant / "questions"
    target.mkdir(parents=True, exist_ok=True)
    for name in names:
        if not _IMAGE.fullmatch(name) or not (source / name).is_file():
            raise ValueError(f"Асуултын зураг олдсонгүй: {name}")
        shutil.copyfile(source / name, target / name)


def doubts_of(data: dict, key: list[dict]) -> dict[str, str]:
    """Импортын тайлан дахь “хариу бий боловч эргэлзээтэй” мөрүүд."""
    answered = {item["label"] for item in key if item["answer"] and (item["points"] or item.get("group"))}
    doubts = {}
    for issue in data.get("issues", []):
        label, separator, text = issue.partition(": ")
        if separator and label in answered:
            doubts[label] = text
    return doubts


# ---------------------------------------------------------------- HTTP

class ExamHandlers:
    """server.Handler-т холилдоно."""

    core = None  # server модуль

    def exam_fail(self, status, message: str, code: str = "bad_request"):
        raise self.core.APIError(status, message, code)

    def exam_quiz(self, db, quiz_id: str, owner: str = ""):
        row = db.execute("SELECT * FROM eesh_pdf_quizzes WHERE id=? AND source='import'", (quiz_id,)).fetchone()
        if not row:
            self.exam_fail(HTTPStatus.NOT_FOUND, "ЭЕШ-ын сорил олдсонгүй.", "not_found")
        if owner and row["created_by"] != owner:
            self.exam_fail(HTTPStatus.FORBIDDEN, "Зөвхөн өөрийн оруулсан сорилыг өөрчилнө.", "permission_denied")
        return row

    def exam_visible(self, db, quiz_id: str, user):
        row = self.exam_quiz(db, quiz_id)
        if user["role"] != "teacher" and not row["published"]:
            self.exam_fail(HTTPStatus.NOT_FOUND, "ЭЕШ-ын сорил олдсонгүй.", "not_found")
        return row

    # ---- жагсаалт

    def exam_summary(self, db, row, user) -> dict:
        key, meta = json.loads(row["key_json"]), json.loads(row["meta_json"] or "{}")
        record = {
            "id": row["id"], "exam": True, "year": row["year"], "variant": row["variant"],
            "title": f'{row["year"]} – {row["variant"]} хувилбар', "duration_minutes": row["duration_minutes"],
            "parts": parts_of(key), "question_count": len(tasks_of(key)), "max_points": sum(i["points"] for i in key),
            "choice_count": row["choice_count"], "source": meta.get("source", ""),
            "published": bool(row["published"]), "attempt_limit": row["attempt_limit"],
        }
        if user["role"] == "teacher":
            found = problems(key, meta)
            record |= {"can_delete": row["created_by"] == user["id"],
                       "problem_count": len(found["labels"]) + len(found["general"])}
            record["scale_table"] = "\n".join(f"{raw:g} {value:g}" for raw, value in json.loads(row["scale_json"] or "[]"))
        attempts = db.execute("SELECT * FROM eesh_quiz_attempts WHERE quiz_id=? AND user_id=? ORDER BY started_at,rowid",
                              (row["id"], user["id"])).fetchall()
        done = [item for item in attempts if item["submitted_at"]]
        running = next((item for item in attempts if not item["submitted_at"]), None)
        result = None
        if done:
            last = done[-1]
            result = {"attempt_id": last["id"], "points_earned": last["points_earned"], "max_points": last["max_points"],
                      "percentage": round((last["points_earned"] or 0) / max(1, last["max_points"]) * 100),
                      **self.core.eesh_scaled(last["points_earned"], last["max_points"], row)}
        if running:
            status = "in_progress" if running["expires_at"] > self.core.timestamp() else "expired"
        else:
            status = "done" if done else "new"
        record |= {"status": status, "result": result, "attempts_used": len(attempts),
                   "can_start": bool(running) or user["role"] == "teacher" or len(attempts) < row["attempt_limit"]}
        return record

    # ---- багш: импорт, шалгах, нийтлэх

    def exam_imports(self) -> None:
        self.require_role("teacher")
        with self.core.connect_db() as db:
            self.send_json(HTTPStatus.OK, {"imports": available_imports(db)})

    def exam_import(self, payload: dict) -> None:
        teacher = self.require_role("teacher")
        try:
            year, variant = int(payload.get("year")), str(payload.get("variant", "")).upper()
        except (TypeError, ValueError):
            year, variant = 0, ""
        data = read_import(year, variant) if variant in "ABCD" and len(variant) == 1 else None
        if not data:
            self.exam_fail(HTTPStatus.NOT_FOUND, "Энэ хувилбарын импортын файл алга. Эхлээд scripts/import_esh.py ажиллуулна.", "not_found")
        config = load_config()
        with self.core.connect_db() as db:
            row = db.execute("SELECT * FROM eesh_pdf_quizzes WHERE year=? AND variant=?", (year, variant)).fetchone()
            if row and row["source"] != "import":
                self.exam_fail(HTTPStatus.CONFLICT, f"{year} оны {variant} хувилбарыг PDF-ээр оруулсан байна. Түүнийг хэвээр үлдээлээ.", "duplicate_variant")
            if row and row["created_by"] != teacher["id"]:
                self.exam_fail(HTTPStatus.FORBIDDEN, "Энэ хувилбарыг өөр багш оруулсан байна.", "permission_denied")
            quiz_id = row["id"] if row else "ep-" + secrets.token_hex(8)
            meta = json.loads(row["meta_json"] or "{}") if row else {}
            key = build_key(data, json.loads(row["key_json"]) if row else None, meta)
            meta |= {"source": data["source"], "formulas": [Path(name).name for name in data.get("formulas", [])],
                     "doubts": doubts_of(data, key)}
            names = sorted({name for item in key for name in item["images"]} | set(meta["formulas"]))
            try:
                copy_images(year, variant, names, self.core.eesh_pdf_dir() / f"{quiz_id}.images")
            except ValueError as error:
                self.exam_fail(HTTPStatus.CONFLICT, str(error), "missing_image")
            found = problems(key, meta)
            blocked = bool(found["labels"] or found["general"])
            if row:
                db.execute("UPDATE eesh_pdf_quizzes SET key_json=?,meta_json=?,published=?,choice_count=? WHERE id=?",
                           (json.dumps(key, ensure_ascii=False), json.dumps(meta, ensure_ascii=False),
                            0 if blocked else row["published"], data["choiceCount"], quiz_id))
                regrade(db, self.core.eesh_mark, quiz_id, key)
            else:
                db.execute(
                    """INSERT INTO eesh_pdf_quizzes(id,year,variant,duration_minutes,key_json,original_name,created_by,
                                                    created_at,choice_count,source,published,meta_json,attempt_limit)
                       VALUES(?,?,?,?,?,?,?,?,?,'import',0,?,1)""",
                    (quiz_id, year, variant, int(config["durationMinutes"]), json.dumps(key, ensure_ascii=False),
                     f"esh-materials/{year}/{variant}", teacher["id"], self.core.timestamp(), data["choiceCount"],
                     json.dumps(meta, ensure_ascii=False)))
        self.send_json(HTTPStatus.OK if row else HTTPStatus.CREATED, {
            "id": quiz_id, "created": not row, "question_count": len(tasks_of(key)),
            "max_points": sum(i["points"] for i in key), "problem_count": len(found["labels"]) + len(found["general"])})

    def exam_review(self, quiz_id: str) -> None:
        teacher = self.require_role("teacher")
        with self.core.connect_db() as db:
            row = self.exam_quiz(db, quiz_id, teacher["id"])
        key, meta = json.loads(row["key_json"]), json.loads(row["meta_json"] or "{}")
        tasks = []
        for task in tasks_of(key):
            tasks.append({"id": task["id"], "part": task["part"],
                          "images": [image_url(quiz_id, name) for name in task["items"][0].get("images", [])],
                          "groups": format_groups(task["items"]) if task["part"] == 2 else "",
                          "points": sum(i["points"] for i in task["items"]),
                          "cells": [{"label": i["label"], "answer": i["answer"], "points": i["points"],
                                     "explanation": i.get("explanation", "")} for i in task["items"]]})
        self.send_json(HTTPStatus.OK, {
            "id": quiz_id, "title": f'ЭЕШ {row["year"]} – {row["variant"]} хувилбар', "choices": list(CHOICES[:row["choice_count"]]),
            "formulas": [image_url(quiz_id, name) for name in meta.get("formulas", [])], "tasks": tasks,
            "problems": problems(key, meta), "total": sum(i["points"] for i in key),
            "published": bool(row["published"]), "attempt_limit": row["attempt_limit"]})

    def exam_save_key(self, quiz_id: str, payload: dict) -> None:
        teacher = self.require_role("teacher")
        answers, points, groups, explanations = (payload.get(name) or {} for name in ("answers", "points", "groups", "explanations"))
        confirmed = payload.get("confirmed") or []
        if not all(isinstance(item, dict) for item in (answers, points, groups, explanations)) or not isinstance(confirmed, list):
            self.exam_fail(HTTPStatus.BAD_REQUEST, "Засварын бүтэц буруу байна.")
        with self.core.connect_db() as db:
            row = self.exam_quiz(db, quiz_id, teacher["id"])
            key, meta = json.loads(row["key_json"]), json.loads(row["meta_json"] or "{}")
            by_label = {item["label"]: item for item in key}
            by_task = {task["id"]: task for task in tasks_of(key)}
            if not (set(answers) | set(points) | set(explanations)) <= set(by_label) or not set(groups) <= set(by_task):
                self.exam_fail(HTTPStatus.BAD_REQUEST, "Энэ сорилд байхгүй асуулт засахаар илгээсэн байна.")
            edited = meta.setdefault("edited", {})

            def change(label: str, field: str, value) -> None:
                if by_label[label].get(field, "") == value:
                    return
                by_label[label][field] = value
                edited[label] = sorted({*edited.get(label, []), field})
                if field == "answer":
                    meta["confirmed"] = sorted({*meta.get("confirmed", []), label})

            try:
                for label, value in answers.items():
                    cell = bool(_CELL.fullmatch(label))
                    text = clean_cell(value) if cell else clean_choice(value)
                    if text and not (re.fullmatch(r"[0-9\-]", text) if cell else text in CHOICES[:row["choice_count"]]):
                        raise ValueError(f"{label}: {'нэг цифр эсвэл “-”' if cell else 'A–E үсэг'} бичнэ.")
                    change(label, "answer", text)
                for label, value in points.items():
                    if _CELL.fullmatch(label) or not str(value).isdigit() or not 0 <= int(value) <= 10:
                        raise ValueError(f"{label}: оноо буруу байна.")
                    change(label, "points", int(value))
                for label, value in explanations.items():
                    change(label, "explanation", str(value).strip()[:2000])
                for name, text in groups.items():
                    task = by_task[name]
                    if task["part"] != 2:
                        raise ValueError(f"{name}: дэд асуултын хуваарилалт зөвхөн II хэсэгт бий.")
                    letters = "".join(_CELL.fullmatch(i["label"]).group(2) for i in task["items"])
                    parsed = parse_groups(text, letters)
                    before = format_groups(task["items"])
                    with_groups(name, task["items"], parsed)
                    if format_groups(task["items"]) != before:
                        meta["edited_tasks"] = sorted({*meta.get("edited_tasks", []), name})
            except ValueError as error:
                self.exam_fail(HTTPStatus.BAD_REQUEST, str(error))
            if confirmed:
                meta["confirmed"] = sorted({*meta.get("confirmed", []), *(str(i) for i in confirmed)})
            found = problems(key, meta)
            blocked = bool(found["labels"] or found["general"])
            published = 0 if blocked else row["published"]
            db.execute("UPDATE eesh_pdf_quizzes SET key_json=?,meta_json=?,published=? WHERE id=?",
                       (json.dumps(key, ensure_ascii=False), json.dumps(meta, ensure_ascii=False), published, quiz_id))
            regraded = regrade(db, self.core.eesh_mark, quiz_id, key)
        self.send_json(HTTPStatus.OK, {"ok": True, "problems": found, "published": bool(published), "regraded": regraded,
                                       "total": sum(i["points"] for i in key)})

    def exam_settings(self, quiz_id: str, payload: dict) -> None:
        teacher = self.require_role("teacher")
        with self.core.connect_db() as db:
            row = self.exam_quiz(db, quiz_id, teacher["id"])
            published, limit = row["published"], row["attempt_limit"]
            if "attempt_limit" in payload:
                value = payload["attempt_limit"]
                if not str(value).isdigit() or not 1 <= int(value) <= 20:
                    self.exam_fail(HTTPStatus.BAD_REQUEST, "Оролдлогын тоо 1–20 байна.")
                limit = int(value)
            if "published" in payload:
                published = 1 if payload["published"] else 0
                found = problems(json.loads(row["key_json"]), json.loads(row["meta_json"] or "{}"))
                if published and (found["labels"] or found["general"]):
                    self.exam_fail(HTTPStatus.CONFLICT, "Шалгаагүй асуудалтай тул нийтлэх боломжгүй. “Шалгах, засах”-ыг нээнэ үү.", "has_problems")
            db.execute("UPDATE eesh_pdf_quizzes SET published=?,attempt_limit=? WHERE id=?", (published, limit, quiz_id))
        self.send_json(HTTPStatus.OK, {"ok": True, "published": bool(published), "attempt_limit": limit})

    def exam_image(self, quiz_id: str, name: str) -> None:
        user = self.current_user()
        with self.core.connect_db() as db:
            row = self.exam_visible(db, quiz_id, user)
            if user["role"] != "teacher" and not db.execute(
                    """SELECT 1 FROM eesh_quiz_attempts WHERE quiz_id=:q AND user_id=:u
                       UNION ALL SELECT 1 FROM eesh_practice WHERE quiz_id=:q AND user_id=:u""",
                    {"q": quiz_id, "u": user["id"]}).fetchone():
                self.exam_fail(HTTPStatus.FORBIDDEN, "Сорилыг эхлүүлсний дараа асуулт нээгдэнэ.", "permission_denied")
        meta = json.loads(row["meta_json"] or "{}")
        known = {item for entry in json.loads(row["key_json"]) for item in entry.get("images", [])} | set(meta.get("formulas", []))
        path = self.core.eesh_pdf_dir() / f"{quiz_id}.images" / name
        if name not in known or not path.is_file():
            self.exam_fail(HTTPStatus.NOT_FOUND, "Асуултын зураг олдсонгүй.", "not_found")
        data = path.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "image/jpeg")
        self.send_header("Content-Length", str(len(data)))
        # Интернэт тасарсан ч урьдчилан ачаалсан асуултууд харагдана. Нийтийн кэшэд хадгалахгүй.
        self.send_header("Cache-Control", "private, max-age=86400")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)

    # ---- жинхэнэ шалгалт

    def exam_attempt_payload(self, row, attempt) -> dict:
        key, meta = json.loads(row["key_json"]), json.loads(row["meta_json"] or "{}")
        return sheet(row, key, meta) | {
            "exam": True, "attempt_id": attempt["id"], "started_at": attempt["started_at"],
            "expires_at": attempt["expires_at"], "server_now": self.core.timestamp(),
            "duration_minutes": row["duration_minutes"], "grace_seconds": int(GRACE.total_seconds()),
            "answers": json.loads(attempt["draft_json"] or "{}"), "flags": json.loads(attempt["flags_json"] or "[]")}

    def exam_start(self, quiz_id: str) -> None:
        user = self.require_any_role("student", "teacher")
        with self.core.connect_db() as db:
            row = self.exam_visible(db, quiz_id, user)
            finalize_expired(db, self.core.eesh_mark, self.core.utc_now(), quiz_id, user["id"])
            attempts = db.execute("SELECT * FROM eesh_quiz_attempts WHERE quiz_id=? AND user_id=? ORDER BY started_at",
                                  (quiz_id, user["id"])).fetchall()
            attempt = next((item for item in attempts if not item["submitted_at"]), None)
            if not attempt:
                if user["role"] == "student" and len(attempts) >= row["attempt_limit"]:
                    self.exam_fail(HTTPStatus.CONFLICT, "Энэ хувилбарын шалгалт өгөх эрх дууссан байна.", "already_submitted")
                attempt_id, started = str(uuid.uuid4()), self.core.utc_now()
                db.execute(
                    """INSERT INTO eesh_quiz_attempts(id,quiz_id,user_id,started_at,expires_at,max_points,draft_json,flags_json)
                       VALUES(?,?,?,?,?,?,'{}','[]')""",
                    (attempt_id, quiz_id, user["id"], self.core.timestamp(started),
                     self.core.timestamp(started + timedelta(minutes=row["duration_minutes"])),
                     sum(item["points"] for item in json.loads(row["key_json"]))))
                attempt = db.execute("SELECT * FROM eesh_quiz_attempts WHERE id=?", (attempt_id,)).fetchone()
        self.send_json(HTTPStatus.CREATED, self.exam_attempt_payload(row, attempt))

    def exam_own_attempt(self, db, attempt_id: str, user_id: str):
        attempt = db.execute(
            """SELECT a.* FROM eesh_quiz_attempts a JOIN eesh_pdf_quizzes q ON q.id=a.quiz_id
               WHERE a.id=? AND a.user_id=? AND q.source='import'""", (attempt_id, user_id)).fetchone()
        if not attempt:
            self.exam_fail(HTTPStatus.NOT_FOUND, "Сорилын оролдлого олдсонгүй.", "not_found")
        return attempt, self.exam_quiz(db, attempt["quiz_id"])

    def exam_save(self, attempt_id: str, payload: dict) -> None:
        user = self.require_any_role("student", "teacher")
        with self.core.connect_db() as db:
            attempt, row = self.exam_own_attempt(db, attempt_id, user["id"])
            finalize_expired(db, self.core.eesh_mark, self.core.utc_now(), row["id"], user["id"])
            attempt, row = self.exam_own_attempt(db, attempt_id, user["id"])
            closed = bool(attempt["submitted_at"])
            if not closed:
                key = json.loads(row["key_json"])
                try:
                    answers = clean_answers(payload.get("answers"), key, row["choice_count"])
                except ValueError as error:
                    self.exam_fail(HTTPStatus.BAD_REQUEST, str(error))
                db.execute("UPDATE eesh_quiz_attempts SET draft_json=?,flags_json=? WHERE id=?",
                           (json.dumps(answers), json.dumps(clean_flags(payload.get("flags"), key)), attempt_id))
        if closed:
            self.exam_fail(HTTPStatus.CONFLICT, "Энэ шалгалт дууссан байна.", "already_submitted")
        self.send_json(HTTPStatus.OK, {"saved": True, "server_now": self.core.timestamp()})

    def exam_submit(self, attempt_id: str, payload: dict) -> None:
        """answers байхгүй бол серверт хадгалагдсан хариултаар дүгнэнэ."""
        user = self.require_any_role("student", "teacher")
        with self.core.connect_db() as db:
            attempt, row = self.exam_own_attempt(db, attempt_id, user["id"])
            now = self.core.utc_now()
            finalize_expired(db, self.core.eesh_mark, now, row["id"], user["id"])
            attempt, row = self.exam_own_attempt(db, attempt_id, user["id"])
            if not attempt["submitted_at"]:
                key = json.loads(row["key_json"])
                answers = json.loads(attempt["draft_json"] or "{}")
                if payload.get("answers") is not None:
                    try:
                        answers = clean_answers(payload["answers"], key, row["choice_count"])
                    except ValueError as error:
                        self.exam_fail(HTTPStatus.BAD_REQUEST, str(error))
                    db.execute("UPDATE eesh_quiz_attempts SET draft_json=? WHERE id=?", (json.dumps(answers), attempt_id))
                finished = min(self.core.timestamp(now), attempt["expires_at"])
                grade_attempt(db, self.core.eesh_mark, attempt_id, key, answers, finished)
        self.send_json(HTTPStatus.OK, {"attempt_id": attempt_id, "submitted": True})

    def exam_result(self, attempt_id: str) -> None:
        user = self.require_any_role("student", "teacher")
        with self.core.connect_db() as db:
            finalize_expired(db, self.core.eesh_mark, self.core.utc_now(), user_id=user["id"])
            attempt, row = self.exam_own_attempt(db, attempt_id, user["id"])
        if not attempt["submitted_at"]:
            self.exam_fail(HTTPStatus.CONFLICT, "Шалгалт дуусаагүй байна. Хариу, оноо илгээсний дараа харагдана.", "not_submitted")
        key, meta = json.loads(row["key_json"]), json.loads(row["meta_json"] or "{}")
        marked = json.loads(attempt["answers_json"] or "{}")
        assigned = json.loads(row["topics_json"] or "{}")
        questions = [review_task(task, marked, row["id"], assigned.get(task["items"][0]["label"], self.core.EESH_NO_TOPIC))
                     for task in tasks_of(key)]
        parts = [part | {"earned": sum(q["points_earned"] for q in questions if q["part"] == part["part"])} for part in parts_of(key)]
        topics = []
        if assigned:
            for name in dict.fromkeys(q["topic"] for q in questions):
                mine = [q for q in questions if q["topic"] == name]
                correct = sum(1 for q in mine if q["status"] == "correct")
                topics.append({"topic": name, "correct": correct, "wrong": len(mine) - correct,
                               "points_earned": sum(q["points_earned"] for q in mine), "points_max": sum(q["points_max"] for q in mine)})
        seconds = (datetime.fromisoformat(attempt["submitted_at"]) - datetime.fromisoformat(attempt["started_at"])).total_seconds()
        percent = round((attempt["points_earned"] or 0) / max(1, attempt["max_points"]) * 100)
        self.send_json(HTTPStatus.OK, sheet(row, key, meta) | {
            "attempt_id": attempt_id, "points_earned": attempt["points_earned"], "points_possible": attempt["max_points"],
            "percentage": percent, **self.core.eesh_level(percent),
            **self.core.eesh_scaled(attempt["points_earned"], attempt["max_points"], row), "scale_note": SCALE_NOTE,
            "submitted_at": attempt["submitted_at"], "seconds_spent": max(0, int(seconds)),
            "parts": parts, "topics": topics, "questions": questions})

    # ---- дасгал горим

    def exam_practice_payload(self, row, session) -> dict:
        key, meta = json.loads(row["key_json"]), json.loads(row["meta_json"] or "{}")
        answers, checked = json.loads(session["answers_json"]), json.loads(session["checked_json"])
        _, marked = self.core.eesh_mark(key, answers)
        feedback = {task["id"]: review_task(task, marked, row["id"], "") for task in tasks_of(key) if task["id"] in checked}
        return sheet(row, key, meta) | {"practice_id": session["id"], "answers": answers, "checked": feedback}

    def exam_practice(self, quiz_id: str, payload: dict) -> None:
        user = self.require_any_role("student", "teacher")
        with self.core.connect_db() as db:
            row = self.exam_visible(db, quiz_id, user)
            finalize_expired(db, self.core.eesh_mark, self.core.utc_now(), quiz_id, user["id"])
            if db.execute("SELECT 1 FROM eesh_quiz_attempts WHERE quiz_id=? AND user_id=? AND submitted_at IS NULL AND expires_at>?",
                          (quiz_id, user["id"], self.core.timestamp())).fetchone():
                self.exam_fail(HTTPStatus.CONFLICT, "Энэ хувилбарын жинхэнэ шалгалт үргэлжилж байна. Эхлээд дуусгана уу.", "exam_running")
            session = db.execute("SELECT * FROM eesh_practice WHERE quiz_id=? AND user_id=? ORDER BY started_at DESC LIMIT 1",
                                 (quiz_id, user["id"])).fetchone()
            if not session or payload.get("reset") is True:
                practice_id, now = str(uuid.uuid4()), self.core.timestamp()
                db.execute("INSERT INTO eesh_practice(id,quiz_id,user_id,started_at,updated_at,answers_json,checked_json) VALUES(?,?,?,?,?,'{}','[]')",
                           (practice_id, quiz_id, user["id"], now, now))
                session = db.execute("SELECT * FROM eesh_practice WHERE id=?", (practice_id,)).fetchone()
        self.send_json(HTTPStatus.OK, self.exam_practice_payload(row, session))

    def exam_practice_check(self, practice_id: str, payload: dict) -> None:
        user = self.require_any_role("student", "teacher")
        with self.core.connect_db() as db:
            session = db.execute("SELECT * FROM eesh_practice WHERE id=? AND user_id=?", (practice_id, user["id"])).fetchone()
            if not session:
                self.exam_fail(HTTPStatus.NOT_FOUND, "Дасгалын бүртгэл олдсонгүй.", "not_found")
            row = self.exam_visible(db, session["quiz_id"], user)
            if db.execute("SELECT 1 FROM eesh_quiz_attempts WHERE quiz_id=? AND user_id=? AND submitted_at IS NULL AND expires_at>?",
                          (row["id"], user["id"], self.core.timestamp())).fetchone():
                self.exam_fail(HTTPStatus.CONFLICT, "Энэ хувилбарын жинхэнэ шалгалт үргэлжилж байна.", "exam_running")
            key = json.loads(row["key_json"])
            task = next((item for item in tasks_of(key) if item["id"] == str(payload.get("task", ""))), None)
            if not task:
                self.exam_fail(HTTPStatus.BAD_REQUEST, "Асуулт олдсонгүй.")
            answers, checked = json.loads(session["answers_json"]), json.loads(session["checked_json"])
            if task["id"] not in checked:
                try:
                    given = clean_answers(payload.get("answers"), task["items"], row["choice_count"])
                except ValueError as error:
                    self.exam_fail(HTTPStatus.BAD_REQUEST, str(error))
                if not given:
                    self.exam_fail(HTTPStatus.BAD_REQUEST, "Эхлээд хариултаа сонгоно уу.")
                answers |= given
                checked.append(task["id"])
                db.execute("UPDATE eesh_practice SET answers_json=?,checked_json=?,updated_at=? WHERE id=?",
                           (json.dumps(answers), json.dumps(checked), self.core.timestamp(), practice_id))
        _, marked = self.core.eesh_mark(key, answers)
        self.send_json(HTTPStatus.OK, {"task": review_task(task, marked, row["id"], "")})

    # ---- багш: тайлан, хөрвүүлэлтийн тохиргоо

    def exam_report(self, query: dict, as_xlsx: bool) -> None:
        import esh_report

        teacher = self.require_role("teacher")
        filters = {name: query.get(name, [""])[0] for name in ("class_id", "student_id", "quiz_id", "mode")}
        try:
            with self.core.connect_db() as db:
                finalize_expired(db, self.core.eesh_mark, self.core.utc_now())
                report = esh_report.build_report(db, teacher["id"], filters, self.core.eesh_mark, self.core.eesh_scaled)
        except LookupError as error:
            self.exam_fail(HTTPStatus.NOT_FOUND, str(error.args[0]), "not_found")
        if not as_xlsx:
            self.send_json(HTTPStatus.OK, report)
            return
        zone = self.core.LOCAL_ZONE
        local = lambda value: datetime.fromisoformat(value).astimezone(zone).strftime("%Y-%m-%d %H:%M")
        used: set[str] = set()
        sheets = [(self.core.sheet_name(name, used), rows) for name, rows in esh_report.report_sheets(report, local)]
        self.send_file(HTTPStatus.OK, "eesh-tailan.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                       self.core.xlsx_workbook(sheets))

    def exam_scale_config(self, payload: dict | None = None) -> None:
        import esh_report

        self.require_role("teacher")
        try:
            config = load_config() if payload is None else esh_report.save_config(payload.get("years"))
        except ValueError as error:
            self.exam_fail(HTTPStatus.BAD_REQUEST, str(error))
        except OSError as error:
            print(f"[СЕРВЕРИЙН АЛДАА] scale-config.json бичиж чадсангүй: {error}", file=sys.stderr)
            self.exam_fail(HTTPStatus.INTERNAL_SERVER_ERROR, "Тохиргоог хадгалж чадсангүй. Дахин оролдоно уу.", "write_failed")
        with self.core.connect_db() as db:
            custom = [f'{row["year"]} {row["variant"]}' for row in
                      db.execute("SELECT year,variant FROM eesh_pdf_quizzes WHERE scale_json IS NOT NULL ORDER BY year,variant")]
        self.send_json(HTTPStatus.OK, esh_report.config_view(config) | {"custom_quizzes": custom})

    # ---- чиглүүлэгч

    def route_exam_get(self, path: str, query: dict) -> bool:
        quiz = r"(ep-[a-f0-9]{16})"
        if path == "/api/teacher/eesh/imports":
            self.exam_imports()
        elif path in ("/api/teacher/eesh/report", "/api/teacher/eesh/report.xlsx"):
            self.exam_report(query, path.endswith(".xlsx"))
        elif path == "/api/teacher/eesh/scale-config":
            self.exam_scale_config()
        elif match := re.fullmatch(rf"/api/teacher/eesh/pdf-quizzes/{quiz}/review", path):
            self.exam_review(match.group(1))
        elif match := re.fullmatch(rf"/api/eesh/pdf-quizzes/{quiz}/images/([a-z0-9.\-]{{1,45}})", path):
            self.exam_image(match.group(1), match.group(2))
        elif match := re.fullmatch(r"/api/eesh/pdf-attempts/([a-f0-9-]{36})/result", path):
            self.exam_result(match.group(1))
        else:
            return False
        return True

    def route_exam_post(self, path: str, payload: dict) -> bool:
        quiz = r"(ep-[a-f0-9]{16})"
        if path == "/api/teacher/eesh/import":
            self.exam_import(payload)
        elif path == "/api/teacher/eesh/scale-config":
            self.exam_scale_config(payload)
        elif match := re.fullmatch(rf"/api/teacher/eesh/pdf-quizzes/{quiz}/key", path):
            self.exam_save_key(match.group(1), payload)
        elif match := re.fullmatch(rf"/api/teacher/eesh/pdf-quizzes/{quiz}/settings", path):
            self.exam_settings(match.group(1), payload)
        elif match := re.fullmatch(rf"/api/eesh/pdf-quizzes/{quiz}/practice", path):
            self.exam_practice(match.group(1), payload)
        elif match := re.fullmatch(r"/api/eesh/practice/([a-f0-9-]{36})/check", path):
            self.exam_practice_check(match.group(1), payload)
        elif match := re.fullmatch(r"/api/eesh/pdf-attempts/([a-f0-9-]{36})/save", path):
            self.exam_save(match.group(1), payload)
        else:
            return False
        return True
