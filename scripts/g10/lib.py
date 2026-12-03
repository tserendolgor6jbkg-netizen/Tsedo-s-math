"""Authoring helpers for the grade-10 content pack.

Every chapter module (chNN.py) exposes CHAPTER (metadata) and TOPICS (list of
topic dicts). build_grade10.py turns them into data/*.json and validates them.

Exercise tuple: (prompt, answer, explanation, hint[, source[, check]])
  source : "т.<page> №<n>" for a problem taken from the textbook, otherwise omitted
           (= authored in the textbook's method).
  check  : optional Python expression whose numeric value must equal the answer.
"""
from __future__ import annotations

LEVELS = ("basic", "standard", "advanced")
LEVEL_CODE = {"basic": "b", "standard": "s", "advanced": "a"}


def chapter(**kw):
    return kw


def topic(**kw):
    return kw


def fac(*factors: str) -> str:
    """Strict factorization answer accepting every ordering of the factors."""
    from itertools import permutations
    return "||".join("".join(order) + "@@" for order in permutations(factors))
