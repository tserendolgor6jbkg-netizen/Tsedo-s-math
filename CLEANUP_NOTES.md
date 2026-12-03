# Цэгцэлгээний тэмдэглэл (2026-12-03)

Энд юуг ч устгаагүй. Устгах бол эхлээд зөвшөөрөл авна.

## 1. Python орчин: venv ба .venv

| Орчин | Суусан гол сангууд |
|---|---|
| `venv` | pillow, qrcode |
| `.venv` | pillow, qrcode, pypdf, pypdfium2, pytesseract |
| Системийн Python 3.15 | дээрх сангуудын аль нь ч алга |

Шалгах үед ажиллаж байсан сервер **системийн Python**-оор явж байсан (аль ч орчныг ашиглаагүй).
`start_lan.ps1` нь терминалын PATH дахь `python`-ийг авдаг тул терминалаас хамаарч өөр байна.

**Санал:** `.venv`-ийг үлдээж `venv`-ийг устгах (`.venv` нь `venv`-ийн бүх санг агуулдаг).
Дараа нь `start_lan.ps1`-ийг `.venv\Scripts\python.exe` байвал түүгээр ажиллахаар болгох.
Ингэвэл ЭЕШ-ын PDF-ийн бүх нүүр харагдах `pypdfium2` сан шууд ашиглагдана.
VS Code-ийн сонгосон interpreter `venv` байвал `.venv` болгож солино.

## 2. data/ доторх төстэй нэртэй файлууд

| Файл | Үүрэг | Ашиглагдаж байгаа эсэх |
|---|---|---|
| `exercises.json` | 12-р ангийн 120 дасгал | Тийм |
| `exercises_10.json` | 10-р ангийн 1860 дасгал | Тийм |
| `exercises_11.json` | 11-р ангийн 1320 дасгал | Тийм |
| `lessons.json`, `lessons_10.json`, `lessons_11.json` | 12, 10, 11-р ангийн цахим хичээл | Тийм |
| `curriculum_10_content.json`, `curriculum_11_content.json` | 10, 11-р ангийн хөтөлбөр (12-р ангийнх нь `curriculum.js`) | Тийм |
| `curriculum_11.json` | 11-р ангийн хуучин бүтцийн файл | Код дотор дуудлага олдсонгүй |
| `assessment_bank_12.json` | 12-р ангийн нэгжийн шалгалтын тусгай бодлого | Тийм |

Эдгээр нь давхардал биш, анги тус бүрийнх. Зөвхөн `curriculum_11.json` илүүдэл байж болзошгүй.

**Анхааруулга:** `scripts/generate_exercises_11.py` нь `exercises_11.json`-д бичдэг хуучин скрипт.
11-р ангийн агуулгыг одоо `scripts/build_grade11.py` үүсгэдэг тул хуучныг ажиллуулахгүй байх.

## 3. Ашиглагдахгүй код (эх кодод тайлбараар тэмдэглэсэн)

`styles.css` дахь 14 класс: art-caption, art-card-main, art-orbit, art-symbol, dot-a, dot-b,
floating-dot, floating-symbol, orbit-one, orbit-two, symbol-pi, symbol-root, welcome-art,
welcome-decoration. (Утасны @media дүрмүүд дотор ч welcome-art, art-card-main, art-symbol бий.)

`app.js`: `legacyQuizSection` (хуучин 3 асуулттай сорил), `renderAssessment` доторх `currentIndex`, `savedAnswers`.

Автомат хайлтаар олсон тул устгахын өмнө дахин шалгана.

## 4. Git

Өөрчлөлтийн өмнөх нөөц: `ui-cleanup` салбарын "Нөөц: интерфейс цэгцлэхээс өмнөх байдал" commit.
`data/curriculum/` (сурах бичгийн PDF), `data/ocr/`, `venv/`, `.venv/`-ийг `.gitignore`-д нэмсэн.

## Өнөөдрийн самбар (2026-12-03)

Хуучин нүүр хуудсыг сольсон тул styles.css дахь `.welcome-*`, `.stats-grid`, `.stat-card`, `.stat-icon`, `.study-picker-section`, `.study-picker-controls` дүрмүүд ашиглагдахаа больсон. Устгаагүй.
