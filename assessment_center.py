"""Багшийн "Үнэлгээний төв": ангийн гүйцэтгэлийн тооцоолол, тайлан.

Зөвхөн бодит бүртгэлээс тооцно. Өгөгдөл байхгүй бол None (дэлгэц, тайланд "—").

Тооцох дүрэм:
- Дасгал: бодлого бүрийн шилдэг оноо (багш засварласан бол багшийн оноо) / боломжит оноо.
  Мини сорил дасгалд орно: хичээл бүрийн шилдэг оролдлого.
- Нэгжийн шалгалт: шалгалт бүрийн хамгийн сүүлд илгээсэн дүн.
- "Бүгд": дасгал, шалгалтын оноог нийлүүлнэ. ЭЕШ-ын сорил бүлэгт хуваагддаггүй тул тусад нь.
"""
import json
import sqlite3
from datetime import date, datetime, timedelta, timezone
from typing import NamedTuple

LOCAL_ZONE = timezone(timedelta(hours=8))
LEVELS = ((80, "good", "Сайн"), (60, "ok", "Хангалттай"), (40, "developing", "Хөгжиж буй"), (0, "attention", "Анхаарах"))
RISK_PERCENT = 40
PASS_PERCENT = 60
KINDS = {"all": ("exercise", "test"), "exercise": ("exercise",), "test": ("test",), "eesh": ("eesh",)}
KIND_NAMES = {"all": "Бүгд (дасгал, нэгжийн шалгалт)", "exercise": "Дасгал, мини сорил",
              "test": "Нэгжийн шалгалт", "eesh": "ЭЕШ-ын сорил"}
QUARTER_NAMES = ("I улирал", "II улирал", "III улирал", "IV улирал")
REPORT_PARTS = ("chapters", "objectives", "change", "items")
# Шалгалт илгээхэд бодлого бүр дасгалын түүхэнд давхар бичигддэг: ийм бичлэгийг хоёр тоолохгүй.
SAME_MOMENT = timedelta(seconds=5)
ALPHABET = "абвгдеёжзийклмноөпрстуүфхцчшщъыьэюя"


class XlsxCell(NamedTuple):
    value: object
    style: str


def mn_key(text: str) -> list:
    return [(1, ALPHABET.index(char)) if char in ALPHABET else (0, ord(char)) for char in text.lower()]


def level_of(percent):
    if percent is None:
        return None
    for floor, code, name in LEVELS:
        if percent >= floor:
            return {"code": code, "name": name}
    return None


def parse_time(value: str) -> datetime:
    moment = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)


def day_of(value: str) -> date:
    return parse_time(value).astimezone(LOCAL_ZONE).date()


def percent_of(items: list):
    possible = sum(item["possible"] for item in items)
    return round(sum(item["earned"] for item in items) * 100 / possible) if possible else None


def mean(values: list):
    known = [value for value in values if value is not None]
    return round(sum(known) / len(known)) if known else None


def difference(current, previous):
    return None if current is None or previous is None else current - previous


# ---------- Тохиргоо, хугацаа ----------

def load_settings(db: sqlite3.Connection, teacher_id: str) -> dict:
    row = db.execute("SELECT school_name,quarters_json FROM teacher_settings WHERE teacher_id=?", (teacher_id,)).fetchone()
    quarters = json.loads(row["quarters_json"]) if row and row["quarters_json"] else []
    quarters += [{"start": "", "end": ""}] * (4 - len(quarters))
    return {"school_name": row["school_name"] if row else "", "quarters": quarters[:4]}


def save_settings(db: sqlite3.Connection, teacher_id: str, payload: dict) -> dict:
    school = str(payload.get("school_name") or "").strip()
    if len(school) > 120:
        raise ValueError("Сургуулийн нэр 120 тэмдэгтээс урт байна.")
    raw = payload.get("quarters") or []
    if not isinstance(raw, list) or len(raw) > 4:
        raise ValueError("Улирлын мэдээлэл буруу байна.")
    quarters = []
    for index, item in enumerate(raw):
        start, end = (str((item or {}).get(key) or "").strip() for key in ("start", "end"))
        if start or end:
            try:
                valid = date.fromisoformat(start) <= date.fromisoformat(end)
            except ValueError:
                valid = False
            if not valid:
                raise ValueError(f"{QUARTER_NAMES[index]}: эхлэх, дуусах огноогоо зөв оруулна уу.")
        quarters.append({"start": start, "end": end})
    db.execute("""INSERT INTO teacher_settings(teacher_id,school_name,quarters_json) VALUES(?,?,?)
                  ON CONFLICT(teacher_id) DO UPDATE SET school_name=excluded.school_name,
                  quarters_json=excluded.quarters_json""", (teacher_id, school, json.dumps(quarters)))
    return load_settings(db, teacher_id)


def quarter_window(quarter: dict):
    if not quarter.get("start") or not quarter.get("end"):
        return None
    return date.fromisoformat(quarter["start"]), date.fromisoformat(quarter["end"])


def period_options(settings: dict) -> list:
    options = [{"id": "all", "label": "Бүх хугацаа"}, {"id": "30", "label": "Сүүлийн 30 хоног"},
               {"id": "90", "label": "Сүүлийн 90 хоног"}]
    options += [{"id": f"q{index + 1}", "label": QUARTER_NAMES[index]}
                for index, quarter in enumerate(settings["quarters"]) if quarter_window(quarter)]
    return options


def resolve_period(period: str, settings: dict, today: date):
    """(period id, одоогийн цонх, өмнөх цонх, нэр, өмнөх үеийн нэр). Цонх None бол бүх хугацаа."""
    options = {item["id"]: item["label"] for item in period_options(settings)}
    if not period:
        period = next((f"q{index + 1}" for index, quarter in enumerate(settings["quarters"])
                       if quarter_window(quarter) and quarter_window(quarter)[0] <= today <= quarter_window(quarter)[1]), "all")
    if period not in options:
        raise ValueError("Сонгосон хугацаа тохируулагдаагүй байна.")
    if period == "all":
        return period, None, None, options[period], None
    if period.startswith("q"):
        index = int(period[1]) - 1
        previous = quarter_window(settings["quarters"][index - 1]) if index else None
        return (period, quarter_window(settings["quarters"][index]), previous, options[period],
                QUARTER_NAMES[index - 1] if previous else None)
    days = int(period)
    start = today - timedelta(days=days - 1)
    return (period, (start, today), (start - timedelta(days=days), start - timedelta(days=1)), options[period],
            f"өмнөх {days} хоног")


# ---------- Өгөгдөл унших ----------

def chapter_objectives(chapter: dict) -> list:
    return [{"code": item["code"].replace("*", ""), "text": item["text"]} for item in chapter.get("objectives", [])]


def load_records(db: sqlite3.Connection, student_ids: list, grade: str, chapters: list, lessons: list) -> dict:
    """Сурагч бүрийн дасгал, мини сорил, нэгжийн шалгалт, ЭЕШ-ын бүртгэл."""
    criteria = {chapter["id"]: {item["id"]: [code.replace("*", "") for code in item.get("objectives", [])]
                                for item in chapter.get("criteria", [])} for chapter in chapters}
    questions = {}
    for row in db.execute("""SELECT e.id,e.chapter_id,e.topic,e.level,e.prompt,e.points,e.criteria_json
                             FROM exercises e JOIN chapters c ON c.id=e.chapter_id WHERE c.grade=?""", (grade,)):
        codes = set()
        for criterion in json.loads(row["criteria_json"]):
            codes.update(criteria.get(row["chapter_id"], {}).get(criterion, []))
        questions[row["id"]] = {**dict(row), "objectives": codes}
    records = {student: {"exercises": [], "quizzes": [], "tests": [], "eesh": []} for student in student_ids}
    result = {"records": records, "questions": questions}
    if not student_ids:
        return result
    marks = ",".join("?" * len(student_ids))
    lesson_map = {lesson["id"]: lesson for lesson in lessons}
    for row in db.execute(f"""SELECT user_id,assessment_id,points_earned,max_points,submitted_at,answers_json,
                              a.question_ids,s.question_ids AS default_ids,s.chapter_id
                              FROM assessment_attempts a JOIN assessments s ON s.id=a.assessment_id
                              JOIN chapters c ON c.id=s.chapter_id
                              WHERE c.grade=? AND a.submitted_at IS NOT NULL AND a.user_id IN ({marks})
                              ORDER BY a.submitted_at""", (grade, *student_ids)):
        answers = json.loads(row["answers_json"] or "{}")
        ids = json.loads(row["question_ids"] or row["default_ids"])
        records[row["user_id"]]["tests"].append({
            "key": row["assessment_id"], "chapter": row["chapter_id"], "at": row["submitted_at"],
            "earned": row["points_earned"] or 0, "possible": row["max_points"],
            "parts": {qid: (answers.get(qid) or {}).get("points", 0) for qid in ids if qid in questions}})
    for row in db.execute(f"""SELECT a.user_id,a.exercise_id,a.points_earned,a.reviewed_points,a.correct,a.created_at
                              FROM exercise_attempts a JOIN exercises e ON e.id=a.exercise_id
                              JOIN chapters c ON c.id=e.chapter_id
                              WHERE c.grade=? AND a.user_id IN ({marks}) ORDER BY a.created_at,a.rowid""",
                          (grade, *student_ids)):
        made = parse_time(row["created_at"])
        test = next((item for item in records[row["user_id"]]["tests"]
                     if row["exercise_id"] in item["parts"] and abs(parse_time(item["at"]) - made) <= SAME_MOMENT), None)
        records[row["user_id"]]["exercises"].append({**dict(row), "from_test": test is not None})
        # Багш шалгалтын хариултын оноог засвал шалгалтын дүнд тусгана.
        if test is not None and row["reviewed_points"] is not None:
            test["earned"] += row["reviewed_points"] - test["parts"][row["exercise_id"]]
            test["parts"][row["exercise_id"]] = row["reviewed_points"]
    for row in db.execute(f"""SELECT user_id,lesson_id,points_earned,max_points,submitted_at FROM lesson_quiz_attempts
                              WHERE quiz_type='mini' AND user_id IN ({marks}) ORDER BY submitted_at""", tuple(student_ids)):
        lesson = lesson_map.get(row["lesson_id"])
        if lesson:
            records[row["user_id"]]["quizzes"].append({
                "key": row["lesson_id"], "chapter": lesson["chapter_id"], "at": row["submitted_at"],
                "earned": row["points_earned"], "possible": row["max_points"],
                "objectives": {code.replace("*", "") for code in lesson.get("objective_codes", [])}})
    if grade == "12":
        for row in db.execute(f"""SELECT user_id,quiz_id,points_earned,max_points,submitted_at FROM eesh_quiz_attempts
                                  WHERE submitted_at IS NOT NULL AND user_id IN ({marks}) ORDER BY submitted_at""",
                              tuple(student_ids)):
            records[row["user_id"]]["eesh"].append({
                "key": row["quiz_id"], "chapter": None, "at": row["submitted_at"],
                "earned": row["points_earned"] or 0, "possible": row["max_points"]})
    return result


def work_items(data: dict, student: str, kind: str, window, chapter_id: str = "") -> list:
    """Тооцоонд орох нэгжүүд. parts: (бодлогын id эсвэл None, авсан, боломжит, зорилтууд)."""
    record, questions = data["records"][student], data["questions"]
    inside = (lambda at: True) if window is None else (lambda at: window[0] <= day_of(at) <= window[1])
    kinds = KINDS[kind]
    items = []
    if "exercise" in kinds:
        grouped = {}
        for row in record["exercises"]:
            if not row["from_test"] and inside(row["created_at"]):
                grouped.setdefault(row["exercise_id"], []).append(row)
        for exercise_id, rows in grouped.items():
            question = questions[exercise_id]
            reviewed = [row["reviewed_points"] for row in rows if row["reviewed_points"] is not None]
            earned = reviewed[-1] if reviewed else max(row["points_earned"] for row in rows)
            items.append({"chapter": question["chapter_id"], "earned": earned, "possible": question["points"],
                          "at": rows[-1]["created_at"],
                          "parts": [(exercise_id, earned, question["points"], question["objectives"])]})
        best = {}
        for row in record["quizzes"]:
            if inside(row["at"]) and row["possible"]:
                if row["key"] not in best or row["earned"] / row["possible"] > best[row["key"]]["earned"] / best[row["key"]]["possible"]:
                    best[row["key"]] = row
        items += [{**row, "parts": [(None, row["earned"], row["possible"], row["objectives"])]} for row in best.values()]
    if "test" in kinds:
        latest = {row["key"]: row for row in record["tests"] if inside(row["at"])}
        items += [{**row, "parts": [(qid, earned, questions[qid]["points"], questions[qid]["objectives"])
                                    for qid, earned in row["parts"].items()]} for row in latest.values()]
    if "eesh" in kinds:
        latest = {row["key"]: row for row in record["eesh"] if inside(row["at"])}
        items += [{**row, "parts": []} for row in latest.values()]
    return [item for item in items if not chapter_id or item["chapter"] == chapter_id]


def falling_weeks(data: dict, student: str, kind: str, chapter_id: str, today: date):
    """Дараалсан 3 долоо хоног бүгд өгөгдөлтэй бөгөөд 2 удаа дараалан буурсан бол гурван хувийг буцаана."""
    monday = today - timedelta(days=today.weekday())
    weeks = [percent_of(work_items(data, student, kind, (monday - timedelta(weeks=back), monday - timedelta(weeks=back - 1, days=1)), chapter_id))
             for back in (3, 2, 1, 0)]
    # Энэ долоо хоногт хараахан ажиллаагүй бол өмнөх гурвыг харна.
    last = weeks[1:] if weeks[3] is not None else weeks[:3]
    return last if None not in last and last[0] > last[1] > last[2] else None


def objective_scores(items: list, chapter: dict) -> list:
    totals = {}
    for item in items:
        if item["chapter"] != chapter["id"]:
            continue
        for _, earned, possible, codes in item["parts"]:
            for code in codes:
                total = totals.setdefault(code, [0, 0])
                total[0] += earned
                total[1] += possible
    result = []
    for objective in chapter_objectives(chapter):
        earned, possible = totals.get(objective["code"], (0, 0))
        percent = round(earned * 100 / possible) if possible else None
        result.append({**objective, "earned": earned, "possible": possible, "percent": percent, "level": level_of(percent)})
    return result


# ---------- Нэг ангийн үнэлгээ ----------

def class_members(db: sqlite3.Connection, class_id: str) -> list:
    rows = db.execute("""SELECT u.id,u.display_name AS name FROM class_memberships m JOIN users u ON u.id=m.student_id
                         WHERE m.class_id=?""", (class_id,)).fetchall()
    return sorted((dict(row) for row in rows), key=lambda item: mn_key(item["name"]))


def evaluate_class(db, classroom: dict, filters: dict, env: dict, student_id: str = "") -> dict:
    """env: chapters_for(grade), lessons_for(grade), eesh_titles(db), today."""
    chapters = env["chapters_for"](classroom["grade"])
    kind, chapter_id = filters["type"], filters["chapter_id"]
    if kind == "eesh":
        chapter_id = ""
    elif chapter_id and chapter_id not in {chapter["id"] for chapter in chapters}:
        raise ValueError("Сонгосон бүлэг энэ ангийн хөтөлбөрт алга.")
    shown = [chapter for chapter in chapters if not chapter_id or chapter["id"] == chapter_id] if kind != "eesh" else []
    members = class_members(db, classroom["id"])
    if student_id:
        members = [item for item in members if item["id"] == student_id]
        if not members:
            raise LookupError("Энэ ангид ийм сурагч алга.")
    data = load_records(db, [item["id"] for item in members], classroom["grade"], chapters,
                        env["lessons_for"](classroom["grade"]))
    window, previous = filters["window"], filters["previous"]
    students, risk, pending, eesh_rows, eesh_keys = [], [], 0, [], []
    for member in members:
        items = work_items(data, member["id"], kind, window, chapter_id)
        before = work_items(data, member["id"], kind, previous, chapter_id) if previous else []
        cells = {chapter["id"]: percent_of([item for item in items if item["chapter"] == chapter["id"]]) for chapter in shown}
        cell_changes = {chapter["id"]: difference(cells[chapter["id"]],
                        percent_of([item for item in before if item["chapter"] == chapter["id"]])) for chapter in shown}
        average, earlier = percent_of(items), percent_of(before)
        student = {**member, "chapters": cells, "chapter_changes": cell_changes, "average": average, "previous": earlier,
                   "change": difference(average, earlier), "level": level_of(average), "items": items}
        students.append(student)
        reasons = []
        if average is not None and average < RISK_PERCENT:
            reasons.append(f"Дундаж {average}% – {RISK_PERCENT}%-иас доош")
        falling = falling_weeks(data, member["id"], kind, chapter_id, env["today"])
        if falling:
            reasons.append("Долоо хоногийн дундаж 2 удаа дараалан буурсан: " + " → ".join(f"{value}%" for value in falling))
        if reasons:
            weak = min(((value, key) for key, value in cells.items() if value is not None), default=None)
            chapter = next((item for item in chapters if weak and item["id"] == weak[1]), None)
            risk.append({"id": member["id"], "name": member["name"], "average": average, "reasons": reasons,
                         "falling_only": average is None or average >= RISK_PERCENT,
                         "weak_chapter": {"id": chapter["id"], "number": chapter["number"], "title": chapter["title"],
                                          "percent": weak[0]} if chapter else None})
        if kind != "eesh":
            pending += sum(
                1 for row in data["records"][member["id"]]["exercises"]
                if row["reviewed_points"] is None and not row["correct"]
                and (window is None or window[0] <= day_of(row["created_at"]) <= window[1])
                and (not chapter_id or data["questions"][row["exercise_id"]]["chapter_id"] == chapter_id))
        if kind in ("all", "eesh"):
            scores = {item["key"]: percent_of([item]) for item in work_items(data, member["id"], "eesh", window)}
            eesh_keys += [key for key in scores if key not in eesh_keys]
            eesh_rows.append({"id": member["id"], "name": member["name"], "scores": scores})
    titles = env["eesh_titles"](db) if eesh_keys else {}
    return {
        "class": classroom,
        "chapters": [{key: chapter[key] for key in ("id", "number", "title")} for chapter in shown],
        "students": students,
        "chapter_averages": {chapter["id"]: mean([item["chapters"][chapter["id"]] for item in students]) for chapter in shown},
        "summary": {
            "average": mean([item["average"] for item in students]),
            "change": difference(mean([item["average"] for item in students]), mean([item["previous"] for item in students])),
            "passing": sum(item["average"] is not None and item["average"] >= PASS_PERCENT for item in students),
            "with_data": sum(item["average"] is not None for item in students),
            "total": len(students), "at_risk": len(risk), "pending_review": None if kind == "eesh" else pending},
        "risk": sorted(risk, key=lambda item: (item["average"] is None, item["average"] or 0)),
        "eesh": {"quizzes": [{"id": key, "title": titles.get(key, key)} for key in eesh_keys], "rows": eesh_rows},
        "_data": data, "_chapters": shown,
    }


def public_class(result: dict) -> dict:
    cleaned = {key: value for key, value in result.items() if not key.startswith("_")}
    cleaned["students"] = [{key: value for key, value in item.items() if key not in ("items", "previous")}
                           for item in result["students"]]
    return cleaned


def teacher_classes(db: sqlite3.Connection, teacher_id: str) -> list:
    rows = db.execute("""SELECT c.id,c.name,c.grade,
                         (SELECT COUNT(*) FROM class_memberships m WHERE m.class_id=c.id) AS student_count
                         FROM classes c WHERE c.teacher_id=? ORDER BY c.grade,c.name""", (teacher_id,)).fetchall()
    return [dict(row) for row in rows]


def pick_class(classes: list, class_id: str) -> dict:
    if not class_id:
        found = next((item for item in classes if item["student_count"]), classes[0] if classes else None)
    else:
        found = next((item for item in classes if item["id"] == class_id), None)
        if not found:
            raise LookupError("Таны удирдах анги олдсонгүй.")
    return found


def read_filters(db, teacher_id: str, params: dict, today: date) -> tuple:
    settings = load_settings(db, teacher_id)
    kind = params.get("type") or "all"
    if kind not in KINDS:
        raise ValueError("Үнэлгээний төрөл буруу байна.")
    period, window, previous, label, previous_label = resolve_period(params.get("period", ""), settings, today)
    return settings, {"type": kind, "chapter_id": params.get("chapter_id", ""), "period": period, "window": window,
                      "previous": previous, "period_label": label, "previous_label": previous_label}


def center_view(db, teacher_id: str, params: dict, env: dict) -> dict:
    settings, filters = read_filters(db, teacher_id, params, env["today"])
    classes = teacher_classes(db, teacher_id)
    classroom = pick_class(classes, params.get("class_id", ""))
    view = {"classes": classes, "settings": settings, "periods": period_options(settings),
            "filters": {key: filters[key] for key in ("type", "chapter_id", "period", "period_label", "previous_label")},
            "result": None, "all_chapters": []}
    if classroom:
        view["all_chapters"] = [{key: chapter[key] for key in ("id", "number", "title")}
                                for chapter in env["chapters_for"](classroom["grade"])]
        if filters["chapter_id"] not in {item["id"] for item in view["all_chapters"]}:
            filters["chapter_id"] = view["filters"]["chapter_id"] = ""
        view["result"] = public_class(evaluate_class(db, classroom, filters, env))
    return view


def cell_detail(db, teacher_id: str, params: dict, env: dict) -> dict:
    _, filters = read_filters(db, teacher_id, params, env["today"])
    classroom = pick_class(teacher_classes(db, teacher_id), params.get("class_id") or "-")
    filters["chapter_id"] = params.get("chapter_id", "")
    chapter = next((item for item in env["chapters_for"](classroom["grade"]) if item["id"] == filters["chapter_id"]), None)
    if not chapter or filters["type"] == "eesh":
        raise LookupError("Бүлэг олдсонгүй.")
    result = evaluate_class(db, classroom, filters, env, params.get("student_id") or "-")
    student = result["students"][0]
    return {"student": {"id": student["id"], "name": student["name"]},
            "chapter": {key: chapter[key] for key in ("id", "number", "title")},
            "percent": student["average"], "level": student["level"],
            "objectives": objective_scores(student["items"], chapter)}


# ---------- Тайлан ----------

def question_analysis(result: dict) -> list:
    """Бодлого бүрийг хэдэн сурагч оролдож, хэд нь бүтэн оноо авсан."""
    tally = {}
    for student in result["students"]:
        best = {}
        for item in student["items"]:
            for qid, earned, possible, _ in item["parts"]:
                if qid and possible:
                    best[qid] = max(best.get(qid, 0), earned / possible)
        for qid, ratio in best.items():
            counts = tally.setdefault(qid, [0, 0])
            counts[0] += 1
            counts[1] += ratio >= 1
    questions = result["_data"]["questions"]
    order = {chapter["id"]: index for index, chapter in enumerate(result["_chapters"])}
    rows = [{"chapter_id": questions[qid]["chapter_id"], "topic": questions[qid]["topic"], "level": questions[qid]["level"],
             "prompt": questions[qid]["prompt"], "tried": tried, "correct": correct, "percent": round(correct * 100 / tried)}
            for qid, (tried, correct) in tally.items()]
    return sorted(rows, key=lambda row: (order.get(row["chapter_id"], 99), row["percent"], row["prompt"]))


def build_report(db, teacher: dict, params: dict, env: dict) -> dict:
    settings, filters = read_filters(db, teacher["id"], params, env["today"])
    scope = params.get("scope") or "class"
    if scope not in ("all", "class", "student"):
        raise ValueError("Тайлангийн хамрах хүрээ буруу байна.")
    parts = [part for part in (params.get("parts") or "chapters,change").split(",") if part in REPORT_PARTS]
    if not parts:
        raise ValueError("Тайланд орох дор хаяж нэг зүйл сонгоно уу.")
    classes = teacher_classes(db, teacher["id"])
    if not classes:
        raise LookupError("Танд анги алга.")
    student_id = ""
    if scope == "all":
        selected = classes
        filters["chapter_id"] = ""
    else:
        selected = [pick_class(classes, params.get("class_id") or "-")]
        if scope == "student":
            student_id = params.get("student_id") or "-"
    results = [evaluate_class(db, classroom, filters, env, student_id) for classroom in selected]
    report = {"school_name": settings["school_name"], "teacher": teacher["display_name"],
              "date": env["today"].isoformat(), "scope": scope, "parts": parts,
              "type_label": KIND_NAMES[filters["type"]], "period_label": filters["period_label"],
              "previous_label": filters["previous_label"], "classes": []}
    for result in results:
        entry = public_class(result)
        if "objectives" in parts:
            entry["objectives"] = []
            for chapter in result["_chapters"]:
                per_student = {student["id"]: objective_scores(student["items"], chapter) for student in result["students"]}
                pooled = objective_scores([item for student in result["students"] for item in student["items"]], chapter)
                entry["objectives"].append({"chapter_id": chapter["id"], "list": pooled, "students": {
                    key: {item["code"]: item["percent"] for item in value} for key, value in per_student.items()}})
        if "items" in parts:
            entry["items"] = question_analysis(result)
        report["classes"].append(entry)
    return report


def percent_cell(value):
    level = level_of(value)
    return XlsxCell("—", "empty") if level is None else XlsxCell(value, level["code"])


def change_cell(value):
    return "—" if value is None else value


def sheet_name(name: str, used: set) -> str:
    cleaned = "".join(" " if char in "[]:*?/\\" else char for char in name).strip()[:31] or "Хуудас"
    candidate, number = cleaned, 2
    while candidate.lower() in used:
        suffix = f" {number}"
        candidate, number = cleaned[:31 - len(suffix)] + suffix, number + 1
    used.add(candidate.lower())
    return candidate


def report_sheets(report: dict) -> list:
    parts, used, sheets = report["parts"], set(), []
    with_change = "change" in parts
    heading = [
        [XlsxCell("Үнэлгээний тайлан", "title")],
        ["Сургууль", report["school_name"] or "—"], ["Багш", report["teacher"]], ["Огноо", report["date"]],
        ["Төрөл", report["type_label"]], ["Хугацаа", report["period_label"]],
        ["Өөрчлөлт", f"{report['previous_label']}тай харьцуулсан, нэгж хувь" if report["previous_label"] else "Харьцуулах өмнөх үе алга"],
        ["Түвшин", XlsxCell("Сайн 80%+", "good"), XlsxCell("Хангалттай 60–79%", "ok"),
         XlsxCell("Хөгжиж буй 40–59%", "developing"), XlsxCell("Анхаарах 40%-иас доош", "attention")],
        [],
    ]
    header = lambda *values: [XlsxCell(value, "header") for value in values]
    many = len(report["classes"]) > 1
    if many:
        rows = heading + [header("Анги", "Сурагч", "Дундаж %", "Түвшин", "60%-иас дээш", "Анхаарах", *(["Өөрчлөлт"] if with_change else []))]
        for entry in report["classes"]:
            summary = entry["summary"]
            level = level_of(summary["average"])
            rows.append([entry["class"]["name"], summary["total"], percent_cell(summary["average"]),
                         level["name"] if level else "—", summary["passing"], summary["at_risk"],
                         *([change_cell(summary["change"])] if with_change else [])])
        sheets.append((sheet_name("Бүх анги", used), rows))
    for entry in report["classes"]:
        name = entry["class"]["name"]
        prefix = f"{name} " if many else ""
        chapters = entry["chapters"]
        shown = chapters if "chapters" in parts else []
        columns = ["№", "Овог нэр", *[f"{chapter['number']} бүлэг %" for chapter in shown], "Дундаж %", "Түвшин",
                   *(["Өөрчлөлт"] if with_change else [])]
        rows = [*([] if many else heading), [XlsxCell(f"{name} анги", "title")], header(*columns)]
        for number, student in enumerate(entry["students"], 1):
            rows.append([number, student["name"], *[percent_cell(student["chapters"][chapter["id"]]) for chapter in shown],
                         percent_cell(student["average"]), student["level"]["name"] if student["level"] else "—",
                         *([change_cell(student["change"])] if with_change else [])])
        if report["scope"] != "student":
            level = level_of(entry["summary"]["average"])
            rows.append(["", XlsxCell("Ангийн дундаж", "header"),
                         *[percent_cell(entry["chapter_averages"][chapter["id"]]) for chapter in shown],
                         percent_cell(entry["summary"]["average"]), level["name"] if level else "—",
                         *([change_cell(entry["summary"]["change"])] if with_change else [])])
        sheets.append((sheet_name(f"{prefix}Нэгдсэн дүн", used), rows))
        objectives = {item["chapter_id"]: item for item in entry.get("objectives", [])}
        for chapter in chapters if "chapters" in parts or "objectives" in parts else []:
            detail = objectives.get(chapter["id"])
            codes = [item["code"] for item in detail["list"]] if detail else []
            rows = [[XlsxCell(f"{name} – {chapter['number']} бүлэг – {chapter['title']}", "title")],
                    header("№", "Овог нэр", "Бүлгийн дүн %", "Түвшин", *(["Өөрчлөлт"] if with_change else []),
                           *[f"{code} %" for code in codes])]
            for number, student in enumerate(entry["students"], 1):
                value = student["chapters"][chapter["id"]]
                rows.append([number, student["name"], percent_cell(value), level_of(value)["name"] if value is not None else "—",
                             *([change_cell(student["chapter_changes"][chapter["id"]])] if with_change else []),
                             *[percent_cell(detail["students"][student["id"]][code]) for code in codes]])
            average = entry["chapter_averages"][chapter["id"]]
            if report["scope"] != "student":
                rows.append(["", XlsxCell("Ангийн дундаж", "header"), percent_cell(average),
                             level_of(average)["name"] if average is not None else "—",
                             *([""] if with_change else []), *[percent_cell(item["percent"]) for item in (detail["list"] if detail else [])]])
            if detail:
                rows += [[], header("Зорилт", "Агуулга")] + [[item["code"], item["text"]] for item in detail["list"]]
            sheets.append((sheet_name(f"{prefix}{chapter['number']} бүлэг", used), rows))
        if "items" in parts:
            numbers = {chapter["id"]: chapter["number"] for chapter in chapters}
            rows = [header("Бүлэг", "Сэдэв", "Түвшин", "Бодлого", "Оролдсон сурагч", "Бүтэн оноо авсан", "Зөв %")]
            rows += [[numbers.get(item["chapter_id"], "—"), item["topic"],
                      {"basic": "Суурь", "standard": "Стандарт", "advanced": "Ахисан"}.get(item["level"], item["level"]),
                      item["prompt"], item["tried"], item["correct"], percent_cell(item["percent"])] for item in entry["items"]]
            if len(rows) == 1:
                rows.append(["—", "Энэ хугацаанд бодсон бодлого алга."])
            sheets.append((sheet_name(f"{prefix}Асуултын шинжилгээ", used), rows))
        if entry["eesh"]["quizzes"]:
            quizzes = entry["eesh"]["quizzes"]
            rows = [header("№", "Овог нэр", *[f"{quiz['title']} %" for quiz in quizzes])]
            rows += [[number, row["name"], *[percent_cell(row["scores"].get(quiz["id"])) for quiz in quizzes]]
                     for number, row in enumerate(entry["eesh"]["rows"], 1)]
            sheets.append((sheet_name(f"{prefix}ЭЕШ сорил", used), rows))
    return sheets
