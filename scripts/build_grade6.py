"""Build and validate the grade-6 data pack from scripts/g6/chNN.py (same checks as grade 9).

Run:  python scripts/build_grade6.py
"""
import build_grade9 as base

base.GRADE = "6"
base.DECIMAL_ANSWERS = True
base.CHAPTER_MODULES = [f"ch{n:02d}" for n in range(1, 13)]  # 6-р ангийн номд 12 бүлэгтэй

if __name__ == "__main__":
    base.build()
