"""Exact helpers for the grade-11 calculus chapters (derivatives, tangents, extrema).

Every derivative produced here is cross-checked against a finite difference, so a
wrong textbook-style answer cannot slip into the data pack.
"""
from __future__ import annotations

import math
from fractions import Fraction as Fr
from math import gcd, isqrt


def fmt(x) -> str:
    x = Fr(x)
    return str(x.numerator) if x.denominator == 1 else f"{x.numerator}/{x.denominator}"


def dec_or_frac(x) -> str:
    """Exact answer string: decimal first when it terminates, else a fraction."""
    x = Fr(x)
    if x.denominator == 1:
        return str(x.numerator)
    d = x.denominator
    while d % 2 == 0:
        d //= 2
    while d % 5 == 0:
        d //= 5
    if d == 1:
        return f"{float(x):.10f}".rstrip("0").rstrip(".") + "||" + f"{x.numerator}/{x.denominator}"
    return f"{x.numerator}/{x.denominator}"


class Pw:
    """sum of c·x^p with Fraction coefficients and exponents."""

    def __init__(self, terms):
        d: dict[Fr, Fr] = {}
        for c, p in terms:
            c, p = Fr(c), Fr(p)
            if c != 0:
                d[p] = d.get(p, Fr(0)) + c
        self.d = {p: c for p, c in d.items() if c != 0}

    def __call__(self, x):
        x = Fr(x)
        total = Fr(0)
        for p, c in self.d.items():
            if p.denominator == 1:
                total += c * x ** int(p)
            else:
                v = float(x) ** float(p)
                r = Fr(v).limit_denominator(10000)
                assert abs(float(r) - v) < 1e-9, (x, p)
                total += c * r
        return total

    def fl(self, x: float) -> float:
        return sum(float(c) * x ** float(p) for p, c in self.d.items())

    def deriv(self):
        return Pw([(c * p, p - 1) for p, c in self.d.items()])

    def text(self, var="x") -> str:
        if not self.d:
            return "0"
        out = ""
        for i, p in enumerate(sorted(self.d, reverse=True)):
            c = self.d[p]
            mag = abs(c)
            if p == 0:
                body = fmt(mag)
            else:
                xp = var if p == 1 else (f"{var}^{fmt(p)}" if p.denominator == 1 and p > 0 else f"{var}^({fmt(p)})")
                if mag == 1:
                    body = xp
                elif mag.denominator == 1:
                    body = f"{mag.numerator}{xp}"
                else:
                    body = f"({fmt(mag)}){xp}"
            if i == 0:
                out += ("-" if c < 0 else "") + body
            else:
                out += (" - " if c < 0 else " + ") + body
        return out

    def py(self, var="x") -> str:
        parts = []
        for p, c in sorted(self.d.items(), reverse=True):
            parts.append(f"({c.numerator}/{c.denominator})*{var}**({p.numerator}/{p.denominator})")
        return "+".join(parts) or "0"


def verify_derivative(f: Pw, df: Pw):
    for x in (1.3, 1.9, 2.6):
        h = 1e-6
        num = (f.fl(x + h) - f.fl(x - h)) / (2 * h)
        assert abs(num - df.fl(x)) < 1e-4 * max(1, abs(num)), (f.text(), df.text(), x, num, df.fl(x))


def D(f: Pw) -> Pw:
    df = f.deriv()
    verify_derivative(f, df)
    return df


# ------------------------------------------------------------------------ polynomial algebra (integer powers)
def pmul(a: Pw, b: Pw) -> Pw:
    return Pw([(ca * cb, pa + pb) for pa, ca in a.d.items() for pb, cb in b.d.items()])


def padd(a: Pw, b: Pw) -> Pw:
    return Pw(list((c, p) for p, c in a.d.items()) + list((c, p) for p, c in b.d.items()))


def pscale(k, a: Pw) -> Pw:
    return Pw([(Fr(k) * c, p) for p, c in a.d.items()])


def ppow(a: Pw, n: int) -> Pw:
    r = Pw([(1, 0)])
    for _ in range(n):
        r = pmul(r, a)
    return r


def compose(f: Pw, g: Pw) -> Pw:
    """f(g(x)) for integer non-negative powers of f."""
    out = Pw([])
    for p, c in f.d.items():
        assert p.denominator == 1 and p >= 0
        out = padd(out, pscale(c, ppow(g, int(p))))
    return out


# ------------------------------------------------------------------------ lines
def lin_norm(a, b, c):
    a, b, c = Fr(a), Fr(b), Fr(c)
    den = 1
    for v in (a, b, c):
        den = den * v.denominator // gcd(den, v.denominator)
    a, b, c = int(a * den), int(b * den), int(c * den)
    g = gcd(gcd(abs(a), abs(b)), abs(c)) or 1
    a, b, c = a // g, b // g, c // g
    first = a if a != 0 else b
    if first < 0:
        a, b, c = -a, -b, -c
    return a, b, c


def line_answer(a, b, c) -> str:
    def term(coef, name, first):
        if coef == 0:
            return ""
        mag = abs(coef)
        t = name if mag == 1 else f"{mag}{name}"
        if coef < 0:
            return "-" + t
        return t if first else "+" + t
    s = term(a, "x", True)
    s += term(b, "y", s == "")
    if c:
        s += ("+" if c > 0 else "-") + str(abs(c))
    return s + "=0"


def line_text(a, b, c) -> str:
    return line_answer(a, b, c).replace("-", "−")


def tangent(f: Pw, x0):
    x0 = Fr(x0)
    k = D(f)(x0)
    y0 = f(x0)
    return lin_norm(-k, 1, k * x0 - y0), k, y0


def normal(f: Pw, x0):
    x0 = Fr(x0)
    k = D(f)(x0)
    assert k != 0
    y0 = f(x0)
    # y - y0 = -1/k (x - x0)  ->  x + k y - x0 - k y0 = 0
    return lin_norm(1, k, -x0 - k * y0), k, y0


# ------------------------------------------------------------------------ roots / intervals
def quad_roots(a, b, c):
    a, b, c = Fr(a), Fr(b), Fr(c)
    if a == 0:
        return [(-c / b)] if b != 0 else []
    disc = b * b - 4 * a * c
    if disc < 0:
        return []
    n, d = disc.numerator, disc.denominator
    rn, rd = isqrt(n), isqrt(d)
    assert rn * rn == n and rd * rd == d, f"irrational roots {a},{b},{c}"
    s = Fr(rn, rd)
    return sorted({(-b + s) / (2 * a), (-b - s) / (2 * a)})


def coeffs(f: Pw, deg: int):
    return [f.d.get(Fr(k), Fr(0)) for k in range(deg, -1, -1)]


def interval_text(lo, hi, closed_lo=False, closed_hi=False):
    left = "[" if closed_lo else "]"
    right = "]" if closed_hi else "["
    a = "-∞" if lo is None else fmt(lo)
    b = "+∞" if hi is None else fmt(hi)
    return f"{left}{a},{b}{right}"


def monotone_intervals(f: Pw, sign: int):
    """Open intervals where f' has the given sign (+1 / -1) for f'(x) of degree <= 2. Returns list of (lo,hi)."""
    df = D(f)
    if any(p > 2 for p in df.d):
        raise ValueError("derivative degree > 2")
    a, b, c = coeffs(df, 2)
    roots = quad_roots(a, b, c)
    pts = [None] + roots + [None]
    out = []
    for lo, hi in zip(pts[:-1], pts[1:]):
        if lo is None and hi is None:
            mid = Fr(0)
        elif lo is None:
            mid = hi - 1
        elif hi is None:
            mid = lo + 1
        else:
            mid = (lo + hi) / 2
        v = df(mid)
        if (v > 0 and sign > 0) or (v < 0 and sign < 0):
            out.append((lo, hi))
    return out


def merge_intervals(intervals):
    """Join (lo,hi) intervals that touch at a critical point -> keep as-is (separate)."""
    return intervals


def intervals_answer(intervals, closed=False):
    if not intervals:
        return "∅"
    parts = []
    for lo, hi in intervals:
        parts.append(interval_text(lo, hi, closed and lo is not None, closed and hi is not None))
    return "∪".join(parts)


def interval_check_pred(f: Pw, sign: int, closed=False) -> str:
    """Python predicate string over x for the IQ: check."""
    df = D(f).py()
    op = (">=" if closed else ">") if sign > 0 else ("<=" if closed else "<")
    return f"IQ:({df}){op}0"
