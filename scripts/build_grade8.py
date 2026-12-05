"""Build and validate the grade-8 data pack from scripts/g8/chNN.py (same checks as grade 9).

Run:  python scripts/build_grade8.py
"""
import build_grade9 as base

base.GRADE = "8"

if __name__ == "__main__":
    base.build()
