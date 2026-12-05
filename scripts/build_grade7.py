"""Build and validate the grade-7 data pack from scripts/g7/chNN.py (same checks as grade 9).

Run:  python scripts/build_grade7.py
"""
import build_grade9 as base

base.GRADE = "7"
base.DECIMAL_ANSWERS = True
base.CHAPTER_MODULES = [f"ch{n:02d}" for n in range(1, 11)]  # 7-р ангийн номд 10 бүлэгтэй

if __name__ == "__main__":
    base.build()
