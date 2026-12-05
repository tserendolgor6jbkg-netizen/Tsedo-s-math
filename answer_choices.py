"""Бичихэд төвөгтэй хариулттай бодлогыг сонгох хариулттай болгоно.

Тоо, бутархай, цэгийн координат зэрэг амархан бичигдэх хариуг сурагч өөрөө бичнэ (задгай).
Бусад (илэрхийлэл, язгуур, зэрэг, завсар, тэгшитгэл, үг) хариунд сонголт үүсгэнэ.
Төөрүүлэгчийг зөв хариуны тэмдэг, тоо, хаалтыг өөрчилж гаргадаг бөгөөд
зөв хариутай тэнцүү гарсан сонголтыг шалгагчаар шүүж хасна.
"""

from __future__ import annotations

import random
import re
from typing import Callable, Iterable

Matches = Callable[[str, str], bool]

# Зөвхөн цифр, тэмдэг, таслал, дугуй хаалтаас тогтсон хариуг гараар бичихэд амархан.
_EASY = re.compile(r"[-−+]?[\d\s.,;/()%−-]+")
_PAIRS = (("тийм", "үгүй"), ("рационал", "иррационал"))
_WORDS = re.compile(r"[А-Яа-яЁёӨөҮү ,\-]+")
_NUMBER = re.compile(r"\d+(?:\.\d+)?")
# Утгагүй харагддаг төөрүүлэгч (0x, 1x, x^1, /0 гэх мэт)
_ODD = re.compile(r"(?<![\d.])[01](?=[a-z(√])|\^\(?[01](?![\d./])|/0(?![\d.])|(?<![\d.])0\d|\+-|-\+|--")


def display(answer_key: str) -> str:
    return answer_key.split("||")[0].strip().removeprefix("@@").removesuffix("@@").strip()


def needs_choices(answer_key: str) -> bool:
    return not _EASY.fullmatch(display(answer_key))


def _replace(text: str, start: int, end: int, new: str) -> str:
    return text[:start] + new + text[end:]


def _relation_variants(text: str) -> Iterable[str]:
    swaps = {"<=": (">=", "<"), ">=": ("<=", ">"), "≤": ("≥", "<"), "≥": ("≤", ">"),
             "<": (">", "≤"), ">": ("<", "≥")}
    found = list(re.finditer(r"<=|>=|≤|≥|<|>", text))
    if not found:
        return
    for option in (0, 1):
        changed = text
        for match in reversed(found):
            changed = _replace(changed, match.start(), match.end(), swaps[match[0]][option])
        yield changed


def _interval_variants(text: str) -> Iterable[str]:
    ends = [match.start() for match in re.finditer(r"[\[\]]", text)]
    if len(ends) < 2 or text.startswith("[["):
        return
    for position in ends:
        if "∞" in text[max(0, position - 3):position + 4]:
            continue
        yield _replace(text, position, position + 1, "]" if text[position] == "[" else "[")


def _sign_variants(text: str) -> Iterable[str]:
    for match in re.finditer(r"[+\-−]", text):
        position, sign = match.start(), match[0]
        if text[position + 1:position + 2] == "∞":
            continue
        before = text[:position].rstrip()
        binary = bool(before) and before[-1] not in "([{,;=<>^*/≤≥"
        if binary:
            yield _replace(text, position, position + 1, "-" if sign == "+" else "+")
        elif sign != "+":
            yield _replace(text, position, position + 1, "")
    if text[:1].isdigit() and not re.search(r"[<>=≤≥]", text):
        yield "-" + text


def _number_variants(text: str, rng: random.Random) -> Iterable[str]:
    found = list(_NUMBER.finditer(text))
    rng.shuffle(found)
    for step in (1, -1, 2):
        for match in found:
            raw = match[0]
            decimals = len(raw.partition(".")[2])
            value = float(raw) + step * (10 ** -decimals if decimals else 1)
            if value <= 0:
                continue
            yield _replace(text, match.start(), match.end(), f"{value:.{decimals}f}")


def _function_variants(text: str) -> Iterable[str]:
    """eˣ, cos x, π мэт тоо, тэмдэг багатай илэрхийллийн төөрүүлэгч."""
    base = text.removeprefix("-")
    if text == "π":
        yield from ("2π", "π/2", "-π")
    elif re.match(r"(?:e\^|sin|cos|tan|ln)", base) and not re.search(r"[=<>≤≥,]", base):
        gap = "" if base.startswith("e") else " "
        if text != base:
            yield from (base, "-2" + gap + base, "-x" + gap + base)
        else:
            yield from ("-" + base, "2" + gap + base, "x" + gap + base)


def _clean(candidate: str, correct: str) -> bool:
    return not (len(_ODD.findall(candidate)) > len(_ODD.findall(correct)))


def exercise_choices(seed: str, answer_key: str, matches: Matches, pool: Iterable[str] = (),
                     force: bool = False) -> list[str]:
    """Сонгох хариулттай бол холисон сонголтууд, задгай бол хоосон жагсаалт буцаана.

    force: амархан бичигддэг хариунд ч сонголт гаргана (нэгжийн шалгалт).
    """
    if not force and not needs_choices(answer_key):
        return []
    rng = random.Random(seed)
    correct = display(answer_key)
    loose = "||".join(part.strip().removeprefix("@@").removesuffix("@@") for part in answer_key.split("||"))
    for pair in _PAIRS:
        if correct.lower() in pair:
            return [correct if word == correct.lower() else word.capitalize() if correct[0].isupper() else word
                    for word in pair]

    seen = {correct.replace(" ", "").lower()}

    def usable(candidate: str) -> bool:
        key = candidate.replace(" ", "").lower()
        if not key or key in seen or not _clean(candidate, correct):
            return False
        if matches(candidate, answer_key) or matches(candidate, loose):
            return False
        seen.add(key)
        return True

    options: list[str] = []
    if re.fullmatch(r"[A-D]", correct):  # цэг, хувилбарын үсэг
        options = [letter for letter in "ABCD" if letter != correct and usable(letter)]
    elif re.fullmatch(r"\d+", correct):
        # Бүхэл тоонд дараалсан 4 тоо гарвал таахад амархан тул өөр өөр зайтай төөрүүлэгч сонгоно.
        value = int(correct)
        near = [value + 1, value - 1, value + 2, value - 2, value + 10, value - 10, value * 2, value + 5]
        near = sorted({number for number in near if number >= 0 and number != value})
        rng.shuffle(near)
        for number in near:
            if len(options) < 3 and usable(str(number)):
                options.append(str(number))
    elif _WORDS.fullmatch(correct):
        words = [text for other in pool if _WORDS.fullmatch(text := display(other)) and not any(text.lower() in pair for pair in _PAIRS)]
        rng.shuffle(words)
        for text in words:
            if len(options) < 3 and usable(text):
                options.append(text)
        if not options:
            return []
    else:
        # Төрөл бүрээс нэг нэгийг ээлжлэн авч, сонголтуудыг ялгаатай болгоно.
        # Эерэг тоон хариунд сөрөг төөрүүлэгч хэт амархан танигддаг тул гаргахгүй.
        signs = [] if force and _NUMBER.fullmatch(correct) else list(_sign_variants(correct))
        rng.shuffle(signs)
        sources = [iter(list(_relation_variants(correct))), iter(list(_interval_variants(correct))),
                   iter(signs), iter(list(_number_variants(correct, rng))), iter(list(_function_variants(correct)))]
        while sources and len(options) < 3:
            for source in list(sources):
                for candidate in source:
                    if usable(candidate):
                        options.append(candidate)
                        break
                else:
                    sources.remove(source)
                if len(options) >= 3:
                    break
        if len(options) < 3:
            others = [display(other) for other in pool]
            rng.shuffle(others)
            for text in others:
                if len(options) < 3 and usable(text):
                    options.append(text)
        if len(options) < 2:
            return []
    result = [correct] + options
    rng.shuffle(result)
    return result
