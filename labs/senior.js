// 10-12-р ангийн загварууд. Сервер энэ файлыг lab.html дотор оруулж өгнө.
const sup = (n) => String(n).replace(/-/g, "⁻").replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
const poly2 = (a, b, c) => [a ? `${a === 1 ? "" : a === -1 ? "−" : show(a)}x²` : "", b ? `${a ? (b < 0 ? " − " : " + ") : b < 0 ? "−" : ""}${Math.abs(b) === 1 ? "" : show(Math.abs(b))}x` : "", c || (!a && !b) ? (a || b ? ` ${sign(c)}` : show(c)) : ""].join("");
const num = (q, a, tol) => ({ q, a: r(a, 6), tol: tol ?? (Math.abs(a - r(a, 2)) > 1e-6 ? .011 : .006) });
const choose = (q, a, options) => ({ q, a, options });
const slope = (f, x, h = 1e-5) => (f(x + h) - f(x - h)) / (2 * h);
const integral = (f, a, b, n = 400) => { const h = (b - a) / n; let s = f(a) + f(b); for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2); return s * h / 3; };
const nz = (v, other = 1) => v || other;
const fact = (n) => n <= 1 ? 1 : n * fact(n - 1);
const comb = (n, k) => Math.round(fact(n) / fact(k) / fact(n - k));
const C = (re, im) => im === 0 ? show(re) : re === 0 ? `${show(im)}i` : `${show(re)} ${im < 0 ? "−" : "+"} ${show(Math.abs(im))}i`;

// Дурын хязгаартай координатын хавтгай
function view(x0, x1, y0, y1) {
  const x = (v) => 40 + (v - x0) / (x1 - x0) * 560;
  const y = (v) => 340 - (v - y0) / (y1 - y0) * 320;
  const tick = (span) => { const raw = span / 8, base = 10 ** Math.floor(Math.log10(raw)); return base * [1, 2, 5, 10].find((m) => base * m >= raw); };
  const ax = Math.min(Math.max(0, x0), x1), ay = Math.min(Math.max(0, y0), y1);
  let s = "";
  const tx = tick(x1 - x0), ty = tick(y1 - y0);
  for (let v = Math.ceil(x0 / tx) * tx; v <= x1 + 1e-9; v += tx) s += line(x(v), y(y0), x(v), y(y1), "#e2e8f0", 1) + (Math.abs(v) > 1e-9 ? text(x(v), Math.min(354, y(ay) + 17), show(v)) : "");
  for (let v = Math.ceil(y0 / ty) * ty; v <= y1 + 1e-9; v += ty) s += line(x(x0), y(v), x(x1), y(v), "#e2e8f0", 1) + (Math.abs(v) > 1e-9 ? text(Math.max(28, x(ax) - 8), y(v) + 5, show(v), "end") : "");
  s += line(x(x0), y(ay), x(x1) + 10, y(ay)) + line(x(ax), y(y0), x(ax), y(y1) - 8) + text(x(x1) + 22, y(ay) + 5, "x") + text(x(ax) + 12, y(y1) + 4, "y");
  const path2 = (points) => { let d = "", on = false; for (const [u, w] of points) { if (!Number.isFinite(w) || w < y0 || w > y1 || u < x0 || u > x1) { on = false; continue; } d += `${on ? "L" : "M"}${r(x(u))},${r(y(w))} `; on = true; } return d; };
  const graph = (f, c = "#7c3aed", from = x0, to = x1) => path(path2(Array.from({ length: 401 }, (_, i) => { const u = from + (to - from) * i / 400; return [u, f(u)]; })) || "M0,0", c, "none", 3);
  const mark = (u, w, c = "#db2777", label = "") => Number.isFinite(w) && u >= x0 && u <= x1 && w >= y0 && w <= y1 ? dot(x(u), y(w), c, 7) + (label ? text(Math.min(x(u) + 10, 580), Math.max(y(w) - 10, 30), label, "start") : "") : "";
  const shade = (f, a, b, g = () => 0, c = "rgba(124,58,237,.25)") => { const clamp = (w) => Math.min(y1, Math.max(y0, w)); const pts = []; for (let i = 0; i <= 120; i++) { const u = a + (b - a) * i / 120; pts.push([r(x(u)), r(y(clamp(f(u))))]); } for (let i = 120; i >= 0; i--) { const u = a + (b - a) * i / 120; pts.push([r(x(u)), r(y(clamp(g(u))))]); } return poly(pts, c, "none"); };
  const seg = (u, w, p, q, c = "#ea580c", extra = "") => line(x(u), y(w), x(p), y(q), c, 2.5, extra);
  return { x, y, s, graph, mark, shade, seg };
}
const rows = (list, top = 60, gap = 52) => list.map((s, i) => text(320, top + i * gap, s)).join("");
const grid = (m, x, y, name, hot = () => false) => { const h = m.length, w = m[0].length, cw = 52, ch = 46; let s = text(x + w * cw / 2, y - 14, name); m.forEach((row, i) => row.forEach((v, j) => { s += rect(x + j * cw, y + i * ch, cw - 4, ch - 4, hot(i, j) ? "#fde68a" : "#ede9fe", "none", 'rx="6"') + text(x + j * cw + cw / 2 - 2, y + i * ch + 27, show(v)); })); return s + path(`M${x - 4},${y - 4}h-6v${h * ch + 4}h6 M${x + w * cw},${y - 4}h6v${h * ch + 4}h-6`, "#17233c"); };

LABS.sets = (c) => {
  if (c.mode === "list") return { hint: "A олонлогийг шинжээр нь өг: 1-ээс n хүртэлх, k-д хуваагддаг натурал тоонууд. B = {1, …, m}. A × B нь бүх (a, b) хосын олонлог.", params: [P("n", "n", 6, 30, 18), P("k", "k", 2, 6, 3), P("m", "B-ийн элементийн тоо", 2, 6, 4)],
    draw(v) { const A = Array.from({ length: v.n }, (_, i) => i + 1).filter((x) => x % v.k === 0); let s = text(320, 40, `A = {${A.join(", ")}}`); A.slice(0, 10).forEach((a, i) => { for (let j = 0; j < v.m; j++) s += dot(120 + i * 44, 90 + j * 36, COLORS[j % 6], 9); }); return { svg: s + text(320, 340, `B = {1, …, ${v.m}}`), facts: F(["|A|", A.length], ["|B|", v.m], ["|A × B|", `${A.length} · ${v.m} = ${A.length * v.m}`], ["Дэд олонлогийн тоо (A)", 2 ** A.length]) }; },
    task(v) { const k = Math.floor(v.n / v.k); return pick([num(`A = {x ∈ N | x ≤ ${v.n}, x нь ${v.k}-д хуваагдана}. |A| = ?`, k), num(`|A| = ${k}, |B| = ${v.m}. |A × B| = ?`, k * v.m)]); } };
  const iv = (v) => ({ a: v.a, b: Math.max(v.b, v.a + 1), p: v.p, q: Math.max(v.q, v.p + 1) });
  if (c.mode === "interval") { const kinds = [["≤", "≤", "[", "]"], ["<", "<", "]", "["], ["≤", "<", "[", "["], ["<", "≤", "]", "]"]];
    return { hint: "Хаалттай төгсгөл (будсан цэг) завсарт орно, задгай төгсгөл (цагаан цэг) орохгүй.", params: [P("a", "Эхлэл a", -9, 7, -3), P("b", "Төгсгөл b", -7, 9, 4), P("t", "Төрөл 1–4", 1, 4, 1)],
      draw(v) { const w = iv(v), k = kinds[v.t - 1], n = axisLine(-10, 10, 200, 2); return { svg: n.s + line(n.x(w.a), 170, n.x(w.b), 170, "#16a34a", 8) + circle(n.x(w.a), 170, 9, k[0] === "≤" ? "#16a34a" : "#fff", "#16a34a", 3) + circle(n.x(w.b), 170, 9, k[1] === "≤" ? "#16a34a" : "#fff", "#16a34a", 3) + text(320, 80, `${show(w.a)} ${k[0]} x ${k[1]} ${show(w.b)}`), facts: F(["Завсар", `${k[2]}${show(w.a)}; ${show(w.b)}${k[3]}`], ["Бүхэл тоонууд", w.b - w.a + 1 - (k[0] === "<" ? 1 : 0) - (k[1] === "<" ? 1 : 0)]) }; },
      task(v) { const w = iv(v), k = kinds[v.t - 1]; return num(`${show(w.a)} ${k[0]} x ${k[1]} ${show(w.b)} завсарт хэдэн бүхэл тоо байх вэ?`, w.b - w.a + 1 - (k[0] === "<" ? 1 : 0) - (k[1] === "<" ? 1 : 0)); } }; }
  return { hint: "Огтлолцол M∩N: хоёуланд нь орох; нэгдэл M∪N: ядаж нэгд нь орох тоонууд.", params: [P("a", "M эхлэл", -9, 5, -5), P("b", "M төгсгөл", -5, 9, 3), P("p", "N эхлэл", -9, 5, -1), P("q", "N төгсгөл", -5, 9, 7)],
    draw(v) { const w = iv(v), n = axisLine(-10, 10, 250, 2), lo = Math.max(w.a, w.p), hi = Math.min(w.b, w.q); return { svg: n.s + line(n.x(w.a), 100, n.x(w.b), 100, "#7c3aed", 10) + text(n.x(w.a), 80, "M") + line(n.x(w.p), 160, n.x(w.q), 160, "#ea580c", 10) + text(n.x(w.p), 140, "N") + (lo <= hi ? line(n.x(lo), 250, n.x(hi), 250, "#16a34a", 8) : ""), facts: F(["M", `[${show(w.a)}; ${show(w.b)}]`], ["N", `[${show(w.p)}; ${show(w.q)}]`], ["M ∩ N", lo <= hi ? `[${show(lo)}; ${show(hi)}]` : "хоосон"], ["M ∪ N", lo <= hi ? `[${show(Math.min(w.a, w.p))}; ${show(Math.max(w.b, w.q))}]` : "хоёр тусдаа завсар"]) }; },
    task(v) { const w = iv(v), lo = Math.max(w.a, w.p), hi = Math.min(w.b, w.q); return num(`M = [${show(w.a)}; ${show(w.b)}], N = [${show(w.p)}; ${show(w.q)}]. M ∩ N-д хэдэн бүхэл тоо байх вэ?`, Math.max(0, hi - lo + 1)); } };
};

LABS.num = (c) => {
  if (c.mode === "negpow") return { hint: "a⁰ = 1, a⁻ⁿ = 1/aⁿ. Илтгэгч нэгээр буурах бүрт утга a дахин багасна.", params: [P("a", "Суурь a", 2, 5, 2), P("n", "Илтгэгч n", -4, 4, -2)],
    draw(v) { const list = [-4, -3, -2, -1, 0, 1, 2, 3, 4]; const top = v.a ** 4; let s = line(30, 300, 620, 300); list.forEach((k, i) => { const h = Math.max(2, v.a ** k / top * 240); s += rect(45 + i * 64, 300 - h, 44, h, k === v.n ? "#db2777" : "#c4b5fd", "none") + text(67 + i * 64, 325, show(k)); }); return { svg: s + text(320, 35, `${v.a}${sup(v.n)}`), facts: F(["Утга", v.n < 0 ? `1/${v.a ** -v.n}` : v.a ** v.n]) }; },
    task: (v) => ({ q: `${v.a}${sup(v.n)} = ? (бутархайгаар бичиж болно)`, a: v.a ** v.n, tol: 1e-6 }) };
  if (c.mode === "nroot") return { hint: "bⁿ = a бол b нь a-ийн n зэргийн язгуур. y = xⁿ график y = a шулуунтай огтлолцох цэгийг ажигла.", params: [P("b", "b", 1, 4, 2), P("n", "n", 2, 5, 3)],
    draw(v) { const a = v.b ** v.n, q = view(-1, 5, -a * .2, a * 1.4); return { svg: q.s + q.graph((x) => x ** v.n) + q.graph(() => a, "#ea580c") + q.mark(v.b, a, "#16a34a", `(${v.b}; ${a})`), facts: F(["Зэрэг", `${v.b}${sup(v.n)} = ${a}`], ["Язгуур", `${sup(v.n)}√${a} = ${v.b}`], ["Тэгш зэрэгт", v.n % 2 ? "нэг бодит язгуур" : `±${v.b}`]) }; },
    task: (v) => num(`${sup(v.n)}√${v.b ** v.n} = ?`, v.b) };
  if (c.mode === "ratexp") return { hint: "a^(k/n) = (ⁿ√a)ᵏ. Эхлээд язгуур гаргаад дараа нь зэрэгт дэвшүүл.", params: [P("b", "ⁿ√a", 2, 4, 2), P("n", "n", 2, 4, 3), P("k", "k", 1, 4, 2)],
    draw(v) { const a = v.b ** v.n; return { svg: rows([`${a}^(${v.k}/${v.n})`, `= (${sup(v.n)}√${a})${sup(v.k)}`, `= ${v.b}${sup(v.k)}`, `= ${v.b ** v.k}`], 80, 66), facts: F(["Утга", v.b ** v.k], ["Сөрөг илтгэгч", `${a}^(−${v.k}/${v.n}) = 1/${v.b ** v.k}`]) }; },
    task: (v) => num(`${v.b ** v.n}^(${v.k}/${v.n}) = ?`, v.b ** v.k) };
  return { hint: "Стандарт хэлбэрийн тоог үржүүлэхэд коэффициентыг үржүүлж илтгэгчийг нэмнэ, хуваахад хасна.", params: [P("a", "a", 2, 9, 6), P("n", "n", -4, 8, 5), P("b", "b", 2, 9, 4), P("k", "k", -4, 8, 2), P("op", "1 үржих, 2 хуваах", 1, 2, 1)],
    draw(v) { let m = v.op === 1 ? v.a * v.b : v.a / v.b, e = v.op === 1 ? v.n + v.k : v.n - v.k; const raw = `${show(m, 3)} · 10${sup(e)}`; while (m >= 10) { m /= 10; e++; } while (m < 1) { m *= 10; e--; } return { svg: rows([`(${v.a}·10${sup(v.n)}) ${v.op === 1 ? "·" : ":"} (${v.b}·10${sup(v.k)})`, `= ${raw}`, `= ${show(m, 3)} · 10${sup(e)}`], 100, 80), facts: F(["Стандарт хэлбэр", `${show(m, 3)} · 10${sup(e)}`]) }; },
    task(v) { let m = v.op === 1 ? v.a * v.b : v.a / v.b, e = v.op === 1 ? v.n + v.k : v.n - v.k; while (m >= 10) { m /= 10; e++; } while (m < 1) { m *= 10; e--; } return num(`(${v.a}·10${sup(v.n)}) ${v.op === 1 ? "·" : ":"} (${v.b}·10${sup(v.k)}) = m·10ᵏ стандарт хэлбэрт k = ?`, e); } };
};

LABS.expr = (c) => {
  if (c.mode === "conjugate") return { hint: "(√c − √d)(√c + √d) = c − d: хосмог илэрхийллээр үржүүлж язгуурыг арилгана.", params: [P("c", "c", 3, 30, 7), P("d", "d", 2, 29, 3)],
    draw(v) { const d = v.d === v.c ? v.c - 1 : v.d; return { svg: rows([`(√${v.c} − √${d})(√${v.c} + √${d})`, `= (√${v.c})² − (√${d})²`, `= ${v.c} − ${d} = ${show(v.c - d)}`, `1/(√${v.c} − √${d}) = (√${v.c} + √${d})/${par(v.c - d)}`], 80, 64), facts: F(["Үржвэр", show(v.c - d)]) }; },
    task(v) { const d = v.d === v.c ? v.c - 1 : v.d; return num(`(√${v.c} − √${d})(√${v.c} + √${d}) = ?`, v.c - d); } };
  return { hint: "Хуваарь ялгаатай алгебрын бутархайг ерөнхий хуваарьт шилжүүлж нэмнэ. Хуваарь 0 байж болохгүй.", params: [P("a", "a", 1, 9, 2), P("b", "b", 1, 9, 3), P("k", "k", 1, 6, 1), P("x", "x", 1, 9, 2)],
    draw(v) { return { svg: rows([`${v.a}/x + ${v.b}/(x + ${v.k})`, `= (${v.a}(x + ${v.k}) + ${v.b}x) / (x(x + ${v.k}))`, `= (${v.a + v.b}x + ${v.a * v.k}) / (x(x + ${v.k}))`, `x = ${v.x} үед ${frac((v.a + v.b) * v.x + v.a * v.k, v.x * (v.x + v.k))}`], 80, 66), facts: F(["Тодорхойлогдох муж", `x ≠ 0, x ≠ −${v.k}`], ["Утга", frac((v.a + v.b) * v.x + v.a * v.k, v.x * (v.x + v.k))]) }; },
    task: (v) => ({ q: `x = ${v.x} үед ${v.a}/x + ${v.b}/(x + ${v.k}) = ?`, a: v.a / v.x + v.b / (v.x + v.k), tol: .006 }) };
};

LABS.geo = (c) => {
  if (c.mode === "twopoint") return { hint: "Хоёр цэгийг дайрсан шулуун: y − y₁ = m(x − x₁), m = (y₂ − y₁)/(x₂ − x₁).", params: [P("a", "x₁", -6, -1, -3), P("b", "y₁", -6, 6, -1), P("c", "x₂", 1, 6, 3), P("d", "y₂", -6, 6, 5)],
    draw(v) { const m = (v.d - v.b) / (v.c - v.a), k = v.b - m * v.a, q = view(-8, 8, -8, 8); return { svg: q.s + q.graph((x) => m * x + k) + q.mark(v.a, v.b, "#ea580c", "A") + q.mark(v.c, v.d, "#16a34a", "B"), facts: F(["Налалт", show(m, 3)], ["y тэнхлэгтэй огтлолцол", show(k, 3)], ["Тэгшитгэл", `y = ${show(m)}x ${sign(k)}`]) }; },
    task: (v) => num(`A(${show(v.a)}; ${show(v.b)}), B(${show(v.c)}; ${show(v.d)}) цэгийг дайрсан шулууны c (y = mx + c) = ?`, v.b - (v.d - v.b) / (v.c - v.a) * v.a, .011) };
  if (c.mode === "circleeq") return { hint: "Эх дээр төвтэй тойрог: x² + y² = r². Цэг тойрог дээр, дотор, гадна эсэхийг x² + y²-аар шалга.", params: [P("a", "x₀", -7, 7, 3), P("b", "y₀", -7, 7, 4), P("R", "r", 1, 7, 5)],
    draw(v) { const q = view(-12.25, 12.25, -7, 7); return { svg: q.s + circle(q.x(0), q.y(0), q.x(v.R) - q.x(0), "rgba(124,58,237,.12)", "#7c3aed", 3) + q.mark(v.a, v.b, "#ea580c", "P"), facts: F(["Тойргийн тэгшитгэл", `x² + y² = ${v.R ** 2}`], ["P цэгийн x² + y²", v.a ** 2 + v.b ** 2], ["Байршил", v.a ** 2 + v.b ** 2 === v.R ** 2 ? "тойрог дээр" : v.a ** 2 + v.b ** 2 < v.R ** 2 ? "дотор" : "гадна"], ["P-г дайрах тойргийн радиус", show(Math.hypot(v.a, v.b), 3)]) }; },
    task: (v) => num(`Эх дээр төвтэй, (${show(v.a)}; ${show(v.b)}) цэгийг дайрсан тойргийн r² = ?`, v.a ** 2 + v.b ** 2) };
  if (c.mode === "perp") return { hint: "Параллел шулуунуудын налалт тэнцүү (m₁ = m₂), перпендикуляр бол m₁·m₂ = −1.", params: [P("m", "m (0 биш)", -4, 4, 2), P("x", "x₀", -5, 5, 2), P("y", "y₀", -5, 5, 1)],
    draw(v) { const m = nz(v.m), q = view(-14, 14, -8, 8); return { svg: q.s + q.graph((x) => m * x) + q.graph((x) => m * (x - v.x) + v.y, "#16a34a") + q.graph((x) => -(x - v.x) / m + v.y, "#ea580c") + q.mark(v.x, v.y, "#db2777", "P"), facts: F(["Өгсөн шулуун", `y = ${show(m)}x`], ["Параллел", `y = ${show(m)}x ${sign(v.y - m * v.x)}`], ["Перпендикуляр налалт", frac(-1, m)]) }; },
    task(v) { const m = nz(v.m); return pick([{ q: `y = ${show(m)}x шулуунд перпендикуляр шулууны налалт?`, a: -1 / m, tol: .006 }, num(`y = ${show(m)}x шулуунд параллел, (${show(v.x)}; ${show(v.y)}) цэгийг дайрсан y = mx + c шулууны c = ?`, v.y - m * v.x)]); } };
  if (c.mode === "incircle") return { hint: "Тэгш өнцөгт гурвалжинд багтсан тойргийн радиус r = (a + b − c)/2, багтаасан тойргийнх R = c/2.", params: [P("t", "Гурвалжин: 1 (3,4,5), 2 (5,12,13), 3 (8,15,17), 4 (7,24,25)", 1, 4, 1), P("k", "Өсгөх дахин", 1, 4, 2)],
    draw(v) { const [a, b, cc] = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]][v.t - 1].map((s) => s * v.k), u = Math.min(430 / b, 270 / a), x = 110, y = 310, rr = (a + b - cc) / 2; return { svg: poly([[x, y], [x + b * u, y], [x, y - a * u]]) + circle(x + rr * u, y - rr * u, rr * u, "rgba(234,88,12,.2)", "#ea580c") + text(x + b * u / 2, y + 22, b) + text(x - 20, y - a * u / 2, a) + text(x + b * u / 2 + 14, y - a * u / 2 - 8, cc), facts: F(["Талбай", a * b / 2], ["Хагас периметр p", (a + b + cc) / 2], ["r = S/p", show(rr)], ["R = c/2", show(cc / 2)]) }; },
    task(v) { const [a, b, cc] = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]][v.t - 1].map((s) => s * v.k); return pick([num(`Катет ${a}, ${b}, гипотенуз ${cc}. Багтсан тойргийн радиус?`, (a + b - cc) / 2), num(`Катет ${a}, ${b}, гипотенуз ${cc}. Багтаасан тойргийн радиус?`, cc / 2)]); } };
  if (c.mode === "chords") return { hint: "Огтлолцсон хөвчүүд: PA·PB = PC·PD. Гадна цэгээс: шүргэгч² = огтлогч · түүний гадаад хэсэг.", params: [P("a", "PA", 2, 12, 6), P("b", "PB", 2, 12, 4), P("c", "PC", 1, 12, 3)],
    draw(v) { const d = v.a * v.b / v.c; return { svg: circle(320, 175, 140, "#f5f3ff", "#7c3aed", 3) + line(196, 110, 430, 266, "#ea580c", 3) + line(200, 250, 428, 90, "#16a34a", 3) + dot(318, 191, "#17233c") + text(318, 215, "P") + text(188, 104, "A") + text(442, 280, "B") + text(188, 262, "C") + text(440, 84, "D") + text(320, 345, `PA = ${v.a}, PB = ${v.b}, PC = ${v.c} (схем)`), facts: F(["PD", `${v.a}·${v.b} : ${v.c} = ${show(d)}`], ["Шүргэгч (гадна цэгээс PA, PB огтлогч бол)", show(Math.sqrt(v.a * v.b))]) }; },
    task: (v) => num(`Хөвчүүд P цэгт огтлолцов. PA = ${v.a}, PB = ${v.b}, PC = ${v.c}. PD = ?`, v.a * v.b / v.c) };
  return { hint: "Хоёр тойрог: |r₁ − r₂| < d < r₁ + r₂ бол хоёр цэгт огтлолцоно; тэнцэх бол шүргэнэ.", params: [P("a", "r₁", 2, 6, 4), P("b", "r₂", 1, 5, 2), P("d", "Төвүүдийн зай d", 0, 14, 5)],
    draw(v) { const u = 20, n = v.d > v.a + v.b || v.d < Math.abs(v.a - v.b) ? 0 : v.d === v.a + v.b || v.d === Math.abs(v.a - v.b) ? (v.d === 0 ? 0 : 1) : 2; return { svg: circle(180, 180, v.a * u, "rgba(124,58,237,.15)", "#7c3aed", 3) + circle(180 + v.d * u, 180, v.b * u, "rgba(234,88,12,.15)", "#ea580c", 3) + dot(180, 180) + dot(180 + v.d * u, 180, "#ea580c") + text(320, 345, `d = ${v.d}`), facts: F(["Ерөнхий цэгийн тоо", v.d === 0 && v.a === v.b ? "давхцана" : n], ["Цэгийн геометр байр", `O-оос ${v.a} зайд орших цэгүүд нь тойрог`]) }; },
    task(v) { const d = v.d === 0 ? 1 : v.d, n = d > v.a + v.b || d < Math.abs(v.a - v.b) ? 0 : d === v.a + v.b || d === Math.abs(v.a - v.b) ? 1 : 2; return num(`r₁ = ${v.a}, r₂ = ${v.b}, d = ${d}. Ерөнхий цэгийн тоо?`, n); } };
};

LABS.func = (c) => {
  if (c.mode === "domain") return { hint: "Тодорхойлогдох муж: язгуур доторх илэрхийлэл сөрөг биш. Дүр: авах утгуудын олонлог.", params: [P("a", "a", -5, 5, 2), P("b", "b", -4, 4, -1), P("x", "x", -5, 10, 6)],
    draw(v) { const q = view(-6, 11, -6, 8), f = (x) => x >= v.a ? Math.sqrt(x - v.a) + v.b : NaN; return { svg: q.s + q.graph(f, "#7c3aed", v.a, 11) + q.mark(v.a, v.b, "#16a34a") + q.mark(v.x, f(v.x), "#db2777"), facts: F(["Функц", `y = √(x ${sign(-v.a)}) ${sign(v.b)}`], ["Тодорхойлогдох муж", `x ≥ ${show(v.a)}`], ["Дүр", `y ≥ ${show(v.b)}`], [`f(${show(v.x)})`, v.x >= v.a ? show(f(v.x), 3) : "тодорхойлогдохгүй"]) }; },
    task: (v) => pick([num(`y = √(x ${sign(-v.a)}) ${sign(v.b)} функцийн тодорхойлогдох мужийн хамгийн бага x?`, v.a), num(`y = √(x ${sign(-v.a)}) ${sign(v.b)} функцийн хамгийн бага утга?`, v.b)]) };
  const families = [["y = a/x²", (a, x) => x ? a / (x * x) : NaN], ["y = a√x", (a, x) => x >= 0 ? a * Math.sqrt(x) : NaN], ["y = ax³", (a, x) => a * x ** 3], ["y = ax²", (a, x) => a * x * x]];
  if (c.mode === "power") return { hint: "Зэрэгт функцүүдийн графикийг харьцуул: тодорхойлогдох муж, тэгш хэм, өсөлт.", params: [P("t", "1) a/x²  2) a√x  3) ax³  4) ax²", 1, 4, 2), P("a", "a (0 биш)", -4, 4, 2), P("x", "x", 1, 4, 4)],
    draw(v) { const a = nz(v.a), [name, f] = families[v.t - 1], q = view(-6, 6, -10, 10); return { svg: q.s + (v.t === 1 ? q.graph((x) => f(a, x), "#7c3aed", -6, -.05) + q.graph((x) => f(a, x), "#7c3aed", .05, 6) : q.graph((x) => f(a, x), "#7c3aed", v.t === 2 ? 0 : -6, 6)) + q.mark(v.x, f(a, v.x)), facts: F(["Функц", `${name}, a = ${show(a)}`], [`f(${v.x})`, show(f(a, v.x), 3)], ["Тэгш хэм", ["Oy-ийн хувьд", "тэгш хэмгүй", "эхийн хувьд", "Oy-ийн хувьд"][v.t - 1]]) }; },
    task(v) { const a = nz(v.a), [name, f] = families[v.t - 1]; return num(`${name}, a = ${show(a)}. x = ${v.x} үед y = ?`, f(a, v.x), .011); } };
  if (c.mode === "exp") return { hint: "y = k·aˣ: (0; k) цэгийг дайрна. a > 1 бол өснө, 0 < a < 1 бол буурна.", params: [P("a", "Суурь a", .5, 3, 2, .5), P("k", "k", 1, 4, 1), P("x", "x", -3, 3, 2)],
    draw(v) { const a = v.a === 1 ? 1.5 : v.a, q = view(-4, 4, -1, 12); return { svg: q.s + q.graph((x) => v.k * a ** x) + q.mark(0, v.k, "#16a34a") + q.mark(v.x, v.k * a ** v.x), facts: F(["Функц", `y = ${v.k}·${show(a)}ˣ`], [`y(${show(v.x)})`, show(v.k * a ** v.x, 4)], ["Чиглэл", a > 1 ? "өснө" : "буурна"]) }; },
    task(v) { const a = v.a === 1 ? 1.5 : v.a; return { q: `y = ${v.k}·${show(a)}ˣ. x = ${show(v.x)} үед y = ? (3 орноор)`, a: v.k * a ** v.x, tol: .006 }; } };
  if (c.mode === "table") return { hint: "Функцийг томьёо, хүснэгт, графикаар өгч болно. Гурвыг нь харьцуул.", params: [P("a", "a", -2, 2, 1), P("b", "b", -4, 4, -2), P("c", "c", -4, 4, 1)],
    draw(v) { const f = (x) => v.a * x * x + v.b * x + v.c, q = view(-5, 5, -10, 12); return { svg: q.s + q.graph(f) + [-2, -1, 0, 1, 2].map((x) => q.mark(x, f(x), "#ea580c")).join(""), facts: F(["Томьёо", `y = ${poly2(v.a, v.b, v.c)}`], ["Хүснэгт", [-2, -1, 0, 1, 2].map((x) => `(${x}; ${f(x)})`).join(" ")]) }; },
    task(v) { const x = pick([-3, 3, 4]); return num(`f(x) = ${poly2(v.a, v.b, v.c)}. f(${show(x)}) = ?`, v.a * x * x + v.b * x + v.c); } };
  if (c.mode === "injective") return { hint: "Хэвтээ шулууны шалгуур: y = b шулуун графикийг нэгээс олон цэгт огтолбол харилцан нэг утгатай биш.", params: [P("t", "1) 2x−1  2) x²  3) x³  4) |x|", 1, 4, 2), P("b", "Хэвтээ шулуун y = b", -6, 8, 4)],
    draw(v) { const f = [(x) => 2 * x - 1, (x) => x * x, (x) => x ** 3, Math.abs][v.t - 1], q = view(-6, 6, -8, 9), one = v.t % 2 === 1, n = one ? 1 : v.b > 0 ? 2 : v.b === 0 ? 1 : 0; return { svg: q.s + q.graph(f) + q.graph(() => v.b, "#ea580c"), facts: F(["Огтлолцлын цэгийн тоо", n], ["Харилцан нэг утгатай", one ? "тийм" : "үгүй"]) }; },
    task: (v) => yesNo(`y = ${["2x − 1", "x²", "x³", "|x|"][v.t - 1]} (бүх бодит тоон дээр) харилцан нэг утгатай функц мөн үү?`, v.t % 2 === 1) };
  if (c.mode === "compose") return { hint: "(g∘f)(x) = g(f(x)): эхлээд f, дараа нь g. Дараалал солиход үр дүн өөрчлөгдөнө.", params: [P("a", "f(x) = ax + b: a", -4, 4, 2), P("b", "b", -5, 5, 1), P("k", "g(x) = x² + k: k", -5, 5, -3), P("x", "x", -4, 4, 2)],
    draw(v) { const f = v.a * v.x + v.b, g = f * f + v.k, f2 = v.a * (v.x * v.x + v.k) + v.b; return { svg: rows([`x = ${show(v.x)}`, `→ f →  ${show(f)}  → g →  ${show(g)}`, `x = ${show(v.x)}`, `→ g →  ${show(v.x * v.x + v.k)}  → f →  ${show(f2)}`], 70, 74), facts: F(["g(f(x))", show(g)], ["f(g(x))", show(f2)]) }; },
    task: (v) => pick([num(`f(x) = ${show(v.a)}x ${sign(v.b)}, g(x) = x² ${sign(v.k)}. g(f(${show(v.x)})) = ?`, (v.a * v.x + v.b) ** 2 + v.k), num(`f(x) = ${show(v.a)}x ${sign(v.b)}, g(x) = x² ${sign(v.k)}. f(g(${show(v.x)})) = ?`, v.a * (v.x * v.x + v.k) + v.b)]) };
  if (c.mode === "inverse") return { hint: "Урвуу функцийн график y = x шулууны хувьд тэгш хэмтэй. y = ax + b бол x = (y − b)/a.", params: [P("a", "a (0 биш)", -3, 3, 2), P("b", "b", -4, 4, 1), P("x", "x", -3, 3, 2)],
    draw(v) { const a = nz(v.a), f = (x) => a * x + v.b, g = (x) => (x - v.b) / a, q = view(-10.5, 10.5, -6, 6); return { svg: q.s + q.graph((x) => x, "#94a3b8") + q.graph(f) + q.graph(g, "#ea580c") + q.mark(v.x, f(v.x), "#7c3aed") + q.mark(f(v.x), v.x, "#ea580c"), facts: F(["f(x)", `${show(a)}x ${sign(v.b)}`], ["f⁻¹(x)", `(x ${sign(-v.b)}) / ${par(a)}`], ["Цэгүүд", `(${show(v.x)}; ${show(f(v.x))}) ↔ (${show(f(v.x))}; ${show(v.x)})`]) }; },
    task(v) { const a = nz(v.a), y = a * v.x + v.b; return num(`f(x) = ${show(a)}x ${sign(v.b)}. f⁻¹(${show(y)}) = ?`, v.x); } };
  if (c.mode === "monotonic") return { hint: "Квадрат функц оройн x₀ = −b/(2a) цэгийн хоёр талд өсөх, буурах нь солигдоно.", params: [P("h", "Оройн x₀", -4, 4, 1), P("k", "Оройн y", -4, 4, -2), P("s", "a: 1 эсвэл −1", -1, 1, 1, 2)],
    draw(v) { const f = (x) => v.s * (x - v.h) ** 2 + v.k, q = view(-8, 8, -9, 9); return { svg: q.s + q.graph(f, v.s > 0 ? "#ea580c" : "#16a34a", -8, v.h) + q.graph(f, v.s > 0 ? "#16a34a" : "#ea580c", v.h, 8) + q.mark(v.h, v.k), facts: F(["Орой", `(${show(v.h)}; ${show(v.k)})`], ["Өсөх", v.s > 0 ? `x > ${show(v.h)}` : `x < ${show(v.h)}`], ["Буурах", v.s > 0 ? `x < ${show(v.h)}` : `x > ${show(v.h)}`], ["Дүр", v.s > 0 ? `y ≥ ${show(v.k)}` : `y ≤ ${show(v.k)}`]) }; },
    task: (v) => choose(`y = ${v.s > 0 ? "" : "−"}(x ${sign(-v.h)})² ${sign(v.k)} функц x > ${show(v.h)} үед өсөх үү, буурах уу?`, v.s > 0 ? "Өсөх" : "Буурах", ["Өсөх", "Буурах"]) };
  if (c.mode === "parity") { const list = [["x²", (x) => x * x, "Тэгш"], ["x³", (x) => x ** 3, "Сондгой"], ["|x| − 2", (x) => Math.abs(x) - 2, "Тэгш"], ["x + 1", (x) => x + 1, "Аль нь ч биш"], ["1/x", (x) => x ? 1 / x : NaN, "Сондгой"], ["x² + x", (x) => x * x + x, "Аль нь ч биш"]];
    return { secret: false, hint: "Тэгш: f(−x) = f(x), график Oy-ийн хувьд тэгш хэмтэй. Сондгой: f(−x) = −f(x), эхийн хувьд тэгш хэмтэй.", params: [P("t", "Функц: 1) x² 2) x³ 3) |x|−2 4) x+1 5) 1/x 6) x²+x", 1, 6, 1), P("x", "x", 1, 3, 2)],
      draw(v) { const [name, f, kind] = list[v.t - 1], q = view(-6, 6, -8, 8); return { svg: q.s + (v.t === 5 ? q.graph(f, "#7c3aed", -6, -.05) + q.graph(f, "#7c3aed", .05, 6) : q.graph(f)) + q.mark(v.x, f(v.x), "#ea580c") + q.mark(-v.x, f(-v.x), "#16a34a"), facts: F(["Функц", `y = ${name}`], [`f(${v.x})`, show(f(v.x), 3)], [`f(−${v.x})`, show(f(-v.x), 3)], ["Төрөл", kind]) }; },
      task: (v) => choose(`y = ${list[v.t - 1][0]} функц тэгш үү, сондгой юу?`, list[v.t - 1][2], ["Тэгш", "Сондгой", "Аль нь ч биш"]) }; }
  return { hint: "y = a/(x − h) + k: x = h босоо асимптот, y = k хэвтээ асимптот.", params: [P("a", "a (0 биш)", -6, 6, 3), P("h", "h", -4, 4, 2), P("k", "k", -4, 4, 1), P("x", "x", -6, 6, 5)],
    draw(v) { const a = nz(v.a), f = (x) => a / (x - v.h) + v.k, q = view(-10.5, 10.5, -8, 8); return { svg: q.s + q.graph(f, "#7c3aed", -10.5, v.h - .05) + q.graph(f, "#7c3aed", v.h + .05, 10.5) + q.seg(v.h, -8, v.h, 8, "#ea580c", 'stroke-dasharray="6 4"') + q.seg(-10.5, v.k, 10.5, v.k, "#16a34a", 'stroke-dasharray="6 4"') + (v.x !== v.h ? q.mark(v.x, f(v.x)) : ""), facts: F(["Босоо асимптот", `x = ${show(v.h)}`], ["Хэвтээ асимптот", `y = ${show(v.k)}`], [`f(${show(v.x)})`, v.x === v.h ? "тодорхойлогдохгүй" : show(f(v.x), 3)]) }; },
    task(v) { const a = nz(v.a), x = v.x === v.h ? v.h + 1 : v.x; return pick([num(`y = ${show(a)}/(x ${sign(-v.h)}) ${sign(v.k)} функцийн босоо асимптот x = ?`, v.h), { q: `y = ${show(a)}/(x ${sign(-v.h)}) ${sign(v.k)}, x = ${show(x)} үед y = ? (2 орноор)`, a: a / (x - v.h) + v.k, tol: .011 }]); } };
};

LABS.eq = (c) => {
  if (c.mode === "biquadratic") return { hint: "x⁴ + bx² + c = 0: y = x² орлуулга хийнэ. y > 0 бүрээс хоёр язгуур гарна.", params: [P("p", "y₁ (x² = y₁)", -4, 9, 4), P("q", "y₂", -4, 9, 1)],
    draw(v) { const b = -(v.p + v.q), cc = v.p * v.q, f = (x) => x ** 4 + b * x * x + cc, roots = [...new Set([v.p, v.q].flatMap((y) => y > 0 ? [-Math.sqrt(y), Math.sqrt(y)] : y === 0 ? [0] : []))], q = view(-4, 4, -20, 25); return { svg: q.s + q.graph(f) + roots.map((x) => q.mark(x, 0, "#16a34a")).join(""), facts: F(["Тэгшитгэл", `x⁴ ${sign(b)}x² ${sign(cc)} = 0`], ["y = x² үед", `y = ${show(v.p)}, ${show(v.q)}`], ["Язгууруудын тоо", roots.length]) }; },
    task(v) { const roots = new Set([v.p, v.q].flatMap((y) => y > 0 ? [-Math.sqrt(y), Math.sqrt(y)] : y === 0 ? [0] : [])); return num(`x⁴ ${sign(-(v.p + v.q))}x² ${sign(v.p * v.q)} = 0 тэгшитгэл хэдэн бодит язгууртай вэ?`, roots.size); } };
  if (c.mode === "region") return { hint: "y > kx + b тэнцэтгэл бишийн шийд нь шулууны дээд хагас хавтгай. Цэгийг орлуулж шалга.", params: [P("k", "k", -3, 3, 1), P("b", "b", -4, 4, 1), P("x", "Цэгийн x", -5, 5, 2), P("y", "Цэгийн y", -6, 6, 5)],
    draw(v) { const f = (x) => v.k * x + v.b, q = view(-9, 9, -7, 7); return { svg: q.s + q.shade(() => 7, -9, 9, f, "rgba(22,163,74,.22)") + q.graph(f) + q.mark(v.x, v.y), facts: F(["Тэнцэтгэл биш", `y > ${show(v.k)}x ${sign(v.b)}`], [`Цэг (${show(v.x)}; ${show(v.y)})`, v.y > f(v.x) ? "шийд мөн" : "шийд биш"]) }; },
    task: (v) => yesNo(`(${show(v.x)}; ${show(v.y)}) цэг y > ${show(v.k)}x ${sign(v.b)} тэнцэтгэл бишийн шийд мөн үү?`, v.y > v.k * v.x + v.b) };
  if (c.mode === "exponential") return { hint: "aᶠ⁽ˣ⁾ = aᵍ⁽ˣ⁾ бол f(x) = g(x). Графикаар: y = aˣ ба y = b-ийн огтлолцол.", params: [P("a", "Суурь a", 2, 4, 2), P("x", "Шийд x", -2, 4, 3), P("k", "Зөөлт k (aˣ⁺ᵏ)", -3, 3, 1)],
    draw(v) { const b = v.a ** (v.x + v.k), q = view(-6, 7, -b * .15 - .5, b * 1.5 + 1); return { svg: q.s + q.graph((x) => v.a ** (x + v.k)) + q.graph(() => b, "#ea580c") + q.mark(v.x, b, "#16a34a"), facts: F(["Тэгшитгэл", `${v.a}^(x ${sign(v.k)}) = ${show(b, 5)}`], ["Ижил суурь", `${v.a}^(x ${sign(v.k)}) = ${v.a}^(${show(v.x + v.k)})`], ["Шийд", `x = ${show(v.x)}`], ["Тэнцэтгэл биш", `${v.a}^(x ${sign(v.k)}) > ${show(b, 5)} ⇔ x > ${show(v.x)}`]) }; },
    task(v) { const e = v.x + v.k, side = e >= 0 ? String(v.a ** e) : `1/${v.a ** -e}`; return num(`${v.a}^(x ${sign(v.k)}) = ${side} тэгшитгэлийг бод.`, v.x); } };
  if (c.mode === "quadineq" || c.mode === "quadgraph") return { hint: "(x − x₁)(x − x₂) < 0 бол язгууруудын хооронд, > 0 бол гадна. a < 0 бол тэмдэг эсрэгээр.", params: [P("p", "x₁", -6, 3, -2), P("w", "x₂ − x₁", 1, 8, 5), P("a", "a: 1 эсвэл −1", -1, 1, 1, 2)],
    draw(v) { const x2 = v.p + v.w, f = (x) => v.a * (x - v.p) * (x - x2), q = view(-9, 12, -18, 18); return { svg: q.s + (v.a > 0 ? q.shade(f, v.p, x2) : "") + q.graph(f) + (v.a < 0 ? q.shade(f, v.p, x2) : "") + q.mark(v.p, 0, "#16a34a") + q.mark(x2, 0, "#16a34a"), facts: F(["f(x)", poly2(v.a, -v.a * (v.p + x2), v.a * v.p * x2)], ["f(x) > 0", v.a > 0 ? `x < ${show(v.p)} эсвэл x > ${show(x2)}` : `${show(v.p)} < x < ${show(x2)}`], ["f(x) < 0", v.a > 0 ? `${show(v.p)} < x < ${show(x2)}` : `x < ${show(v.p)} эсвэл x > ${show(x2)}`]) }; },
    task(v) { const x2 = v.p + v.w, f = poly2(v.a, -v.a * (v.p + x2), v.a * v.p * x2); return c.mode === "quadgraph" ? choose(`${f} > 0 тэнцэтгэл бишийн шийд язгууруудын хаана байх вэ?`, v.a > 0 ? "Гадна" : "Хооронд", ["Гадна", "Хооронд"]) : num(`${f} ${v.a > 0 ? "<" : ">"} 0 тэнцэтгэл бишийн бүхэл шийд хэд вэ?`, v.w - 1); } };
  if (c.mode === "linepar") return { hint: "y = x² ба y = mx + c системийг орлуулах аргаар бод: x² − mx − c = 0. D > 0 бол хоёр шийд.", params: [P("m", "m", -4, 4, 1), P("c", "c", -4, 8, 2)],
    draw(v) { const D = v.m * v.m + 4 * v.c, roots = D > 0 ? [(v.m - Math.sqrt(D)) / 2, (v.m + Math.sqrt(D)) / 2] : D === 0 ? [v.m / 2] : [], q = view(-6, 6, -6, 18); return { svg: q.s + q.graph((x) => x * x) + q.graph((x) => v.m * x + v.c, "#ea580c") + roots.map((x) => q.mark(x, x * x, "#16a34a")).join(""), facts: F(["Квадрат тэгшитгэл", `${poly2(1, -v.m, -v.c)} = 0`], ["D", D], ["Шийд", roots.length ? roots.map((x) => `(${show(x)}; ${show(x * x)})`).join(", ") : "шийдгүй"]) }; },
    task(v) { const D = v.m * v.m + 4 * v.c; return num(`y = x² ба y = ${show(v.m)}x ${sign(v.c)} система хэдэн шийдтэй вэ?`, D > 0 ? 2 : D === 0 ? 1 : 0); } };
  return { hint: "Крамерын дүрэм: |A| = ad − bc ≠ 0 бол x = (dp − bq)/|A|, y = (aq − cp)/|A|.", params: [P("a", "a", -4, 4, 2), P("b", "b", -4, 4, 1), P("c", "c", -4, 4, 1), P("d", "d", -4, 4, 3), P("x", "Шийд x", -4, 4, 1), P("y", "Шийд y", -4, 4, 2)],
    draw(v) { const D = v.a * v.d - v.b * v.c, p = v.a * v.x + v.b * v.y, q2 = v.c * v.x + v.d * v.y; return { svg: grid([[v.a, v.b], [v.c, v.d]], 120, 90, "A") + grid([[p], [q2]], 380, 90, "B") + rows([`${show(v.a)}x ${sign(v.b)}y = ${show(p)}`, `${show(v.c)}x ${sign(v.d)}y = ${show(q2)}`], 240, 44), facts: F(["|A|", show(D)], ["Шийд", D ? `(${show(v.x)}; ${show(v.y)})` : "|A| = 0: шийдгүй эсвэл олон шийдтэй"]) }; },
    task(v) { const D = v.a * v.d - v.b * v.c, p = v.a * v.x + v.b * v.y, q = v.c * v.x + v.d * v.y; return D ? num(`${show(v.a)}x ${sign(v.b)}y = ${show(p)}, ${show(v.c)}x ${sign(v.d)}y = ${show(q)}. x = ?`, v.x) : num(`|A| = ad − bc, a = ${show(v.a)}, b = ${show(v.b)}, c = ${show(v.c)}, d = ${show(v.d)}. |A| = ?`, 0); } };
};

LABS.trig = (c) => {
  const unit = (a) => { const x = 220 + 140 * Math.cos(rad(a)), y = 180 - 140 * Math.sin(rad(a)); return line(40, 180, 400, 180) + line(220, 10, 220, 350) + circle(220, 180, 140, "none", "#7c3aed", 3) + line(220, 180, x, y, "#17233c", 3) + line(x, 180, x, y, "#ea580c", 4) + line(220, 180, x, 180, "#16a34a", 4) + dot(x, y) + arc(220, 180, 34, 0, a % 360 || .1) + text(520, 100, `α = ${show(a)}°`) + text(520, 160, `cos α = ${show(Math.cos(rad(a)), 3)}`) + text(520, 220, `sin α = ${show(Math.sin(rad(a)), 3)}`); };
  const tg = (a) => Math.abs(Math.cos(rad(a))) < 1e-9 ? "тодорхойгүй" : show(Math.tan(rad(a)), 3);
  if (c.mode === "obtuse" || c.mode === "circle" || c.mode === "special") { const max = c.mode === "obtuse" ? 180 : c.mode === "circle" ? 720 : 360;
    return { hint: c.mode === "obtuse" ? "Нэгж тойрог дээрх цэгийн ордината sin α, абсцисс cos α. sin(180° − α) = sin α, cos(180° − α) = −cos α." : c.mode === "circle" ? "Нэгж тойрог: α өнцөгт харгалзах цэг (cos α; sin α). 360° нэмэхэд утга давтагдана." : "30°, 45°, 60° болон тэдгээрийн мөч бүрийн утгыг тогтоо.", params: [P("a", "α өнцөг", 0, max, c.mode === "special" ? 60 : 150, c.mode === "special" ? 15 : 5)],
      draw: (v) => ({ svg: unit(v.a), facts: F(["sin α", show(Math.sin(rad(v.a)), 3)], ["cos α", show(Math.cos(rad(v.a)), 3)], ["tg α", tg(v.a)], ["Мөч", v.a % 90 === 0 ? "тэнхлэг дээр" : ["I", "II", "III", "IV"][Math.floor((v.a % 360) / 90)]]) }),
      task(v) { const f = pick(["sin", "cos"]); return { q: `${f} ${v.a}° = ? (2 орноор)`, a: Math[f](rad(v.a)), tol: .011 }; } }; }
  if (c.mode === "identity") return { hint: "sin²α + cos²α = 1, tg α = sin α / cos α, 1 + tg²α = 1/cos²α.", params: [P("a", "α өнцөг", 5, 85, 35, 5)],
    draw: (v) => { const s = Math.sin(rad(v.a)) ** 2; return { svg: unit(v.a) + rect(40, 330, 360 * s, 18, "#ea580c", "none") + rect(40 + 360 * s, 330, 360 * (1 - s), 18, "#16a34a", "none"), facts: F(["sin²α + cos²α", `${show(s, 3)} + ${show(1 - s, 3)} = 1`], ["tg α", tg(v.a)], ["1 + tg²α", show(1 / (1 - s), 3)]) }; },
    task: (v) => ({ q: `Хурц өнцөг α-ийн sin α = ${show(Math.sin(rad(v.a)), 3)}. cos α = ? (2 орноор)`, a: Math.sqrt(1 - r(Math.sin(rad(v.a)), 3) ** 2), tol: .011 }) };
  const tri = (v) => { const p = fit([[0, 0], [v.b, 0], [v.c * Math.cos(rad(v.g)), v.c * Math.sin(rad(v.g))]]); return poly(p) + names(p); };
  const params = [P("b", "b тал", 3, 15, 8), P("c", "c тал", 3, 15, 5), P("g", "Хоорондын өнцөг A", 20, 150, 60, 5)];
  if (c.mode === "cosine") return { hint: "Косинусын теорем: a² = b² + c² − 2bc·cos A. Синусын теорем: a / sin A = 2R.", params,
    draw(v) { const a = Math.sqrt(v.b ** 2 + v.c ** 2 - 2 * v.b * v.c * Math.cos(rad(v.g))); return { svg: tri(v) + text(320, 350, `b = ${v.b}, c = ${v.c}, A = ${v.g}°`), facts: F(["a", show(a, 3)], ["2R = a / sin A", show(a / Math.sin(rad(v.g)), 3)], ["∠B", `${show(Math.asin(Math.min(1, v.b * Math.sin(rad(v.g)) / a)) * 180 / Math.PI, 1)}° (эсвэл хамар нь)`]) }; },
    task: (v) => ({ q: `b = ${v.b}, c = ${v.c}, A = ${v.g}°. a = ? (1 орноор)`, a: Math.sqrt(v.b ** 2 + v.c ** 2 - 2 * v.b * v.c * Math.cos(rad(v.g))), tol: .11 }) };
  return { hint: "S = ½·bc·sin A. Гурван тал мэдэгдвэл Героны томьёо: S = √(p(p−a)(p−b)(p−c)).", params,
    draw(v) { const a = Math.sqrt(v.b ** 2 + v.c ** 2 - 2 * v.b * v.c * Math.cos(rad(v.g))), S = v.b * v.c * Math.sin(rad(v.g)) / 2, p = (a + v.b + v.c) / 2; return { svg: tri(v) + text(320, 350, `b = ${v.b}, c = ${v.c}, A = ${v.g}°`), facts: F(["Талбай", show(S, 3)], ["Параллелограммын талбай", show(2 * S, 3)], ["r = S/p", show(S / p, 3)], ["R = abc/(4S)", show(a * v.b * v.c / (4 * S), 3)]) }; },
    task: (v) => ({ q: `b = ${v.b}, c = ${v.c}, A = ${v.g}°. Гурвалжны талбай? (1 орноор)`, a: v.b * v.c * Math.sin(rad(v.g)) / 2, tol: .11 }) };
};

LABS.vec = (c) => {
  const arrows = (list) => { const q = view(-14, 14, -8, 8); return q.s + list.map(([u, w, color, name]) => q.seg(0, 0, u, w, color) + q.mark(u, w, color, name)).join(""); };
  const ab = [P("a", "a: x", -6, 6, 3), P("b", "a: y", -4, 4, 2), P("m", "b: x", -6, 6, -2), P("n", "b: y", -4, 4, 3)];
  if (c.mode === "length") return { hint: "|a| = √(x² + y²). x₁y₂ = x₂y₁ бол векторууд параллел (коллинеар).", params: ab,
    draw: (v) => ({ svg: arrows([[v.a, v.b, "#7c3aed", "a"], [v.m, v.n, "#ea580c", "b"]]), facts: F(["|a|", show(Math.hypot(v.a, v.b), 3)], ["|b|", show(Math.hypot(v.m, v.n), 3)], ["x₁y₂ − x₂y₁", show(v.a * v.n - v.m * v.b)], ["Параллел эсэх", v.a * v.n === v.m * v.b ? "тийм" : "үгүй"]) }),
    task: (v) => pick([{ q: `a(${show(v.a)}; ${show(v.b)}) векторын урт (2 орноор)?`, a: Math.hypot(v.a, v.b), tol: .011 }, yesNo(`a(${show(v.a)}; ${show(v.b)}), b(${show(v.m)}; ${show(v.n)}) параллел үү?`, v.a * v.n === v.m * v.b)]) };
  if (c.mode === "ops") return { hint: "k·a = (kx; ky). a + b болон k·a-г координатаар нь тооцоол.", params: [P("a", "a: x", -3, 3, 2), P("b", "a: y", -2, 2, 1), P("k", "k", -3, 3, 2), P("m", "b: x", -4, 4, 1), P("n", "b: y", -2, 2, -2)],
    draw: (v) => ({ svg: arrows([[v.a, v.b, "#7c3aed", "a"], [v.k * v.a + v.m, v.k * v.b + v.n, "#16a34a", "ka+b"], [v.m, v.n, "#ea580c", "b"]]), facts: F(["k·a", `(${show(v.k * v.a)}; ${show(v.k * v.b)})`], ["k·a + b", `(${show(v.k * v.a + v.m)}; ${show(v.k * v.b + v.n)})`]) }),
    task(v) { const i = rnd(0, 1); return num(`a(${show(v.a)}; ${show(v.b)}), b(${show(v.m)}; ${show(v.n)}). ${show(v.k)}·a + b векторын ${i ? "y" : "x"} координат?`, i ? v.k * v.b + v.n : v.k * v.a + v.m); } };
  return { hint: "a·b = x₁x₂ + y₁y₂ = |a||b|cos α. a·b = 0 бол перпендикуляр.", params: ab,
    draw(v) { const d = v.a * v.m + v.b * v.n, len = Math.hypot(v.a, v.b) * Math.hypot(v.m, v.n); return { svg: arrows([[v.a, v.b, "#7c3aed", "a"], [v.m, v.n, "#ea580c", "b"]]), facts: F(["a·b", show(d)], ["Өнцөг", len ? `${show(Math.acos(Math.max(-1, Math.min(1, d / len))) * 180 / Math.PI, 1)}°` : "тэг вектортой өнцөг тодорхойгүй"], ["Перпендикуляр эсэх", d === 0 ? "тийм" : "үгүй"]) }; },
    task: (v) => num(`a(${show(v.a)}; ${show(v.b)}), b(${show(v.m)}; ${show(v.n)}). a·b = ?`, v.a * v.m + v.b * v.n) };
};

LABS.space = (c) => {
  const pr = (x, y, z) => [300 + y * 34 - x * 18, 195 - z * 26 + x * 14];
  const axes = () => [[7, 0, 0, "x"], [0, 8, 0, "y"], [0, 0, 6, "z"]].map(([x, y, z, n]) => line(...pr(0, 0, 0), ...pr(x, y, z), "#64748b", 2) + text(...pr(x * 1.08, y * 1.08, z * 1.08), n)).join("");
  const point = (p, color, name) => line(...pr(p[0], 0, 0), ...pr(p[0], p[1], 0), "#cbd5e1", 1.5) + line(...pr(0, p[1], 0), ...pr(p[0], p[1], 0), "#cbd5e1", 1.5) + line(...pr(p[0], p[1], 0), ...pr(...p), color, 1.5, 'stroke-dasharray="5 4"') + dot(...pr(...p), color, 7) + text(pr(...p)[0] + 16, pr(...p)[1] - 8, name);
  const P3 = (keys, label, d) => keys.map((k, i) => P(k, `${label}: ${"xyz"[i]}`, -3, 4, d[i]));
  const A = (v) => [v.a, v.b, v.c], B = (v) => [v.m, v.n, v.k];
  const co = (p) => `(${p.map((x) => show(x)).join("; ")})`;
  if (c.mode === "point") return { hint: "Огторгуйн цэг (x; y; z). Oxy хавтгайн хувьд тэгш хэм: z-ийн тэмдэг солигдоно.", params: [...P3(["a", "b", "c"], "A", [2, 3, 4]), P("t", "Тэгш хэм: 1) Oxy 2) Ox 3) эх", 1, 3, 1)],
    draw(v) { const q = v.t === 1 ? [v.a, v.b, -v.c] : v.t === 2 ? [v.a, -v.b, -v.c] : [-v.a, -v.b, -v.c]; return { svg: axes() + point(A(v), "#7c3aed", "A") + point(q, "#ea580c", "A′"), facts: F(["A", co(A(v))], ["A′", co(q)], ["Oxy дээрх проекц", co([v.a, v.b, 0])]) }; },
    task(v) { const q = v.t === 1 ? [v.a, v.b, -v.c] : v.t === 2 ? [v.a, -v.b, -v.c] : [-v.a, -v.b, -v.c], i = rnd(0, 2); return num(`A${co(A(v))} цэгийн ${["Oxy хавтгайн", "Ox тэнхлэгийн", "эхийн"][v.t - 1]} хувьд тэгш хэмтэй цэгийн ${"xyz"[i]} координат?`, q[i]); } };
  if (c.mode === "vector") return { hint: "|a| = √(x² + y² + z²). Эсрэг вектор −a: координат бүрийн тэмдэг солигдоно.", params: P3(["a", "b", "c"], "a", [2, 3, 3]),
    draw: (v) => ({ svg: axes() + line(...pr(0, 0, 0), ...pr(...A(v)), "#7c3aed", 4) + point(A(v), "#7c3aed", "a"), facts: F(["a", co(A(v))], ["−a", co([-v.a, -v.b, -v.c])], ["|a|", show(Math.hypot(...A(v)), 3)]) }),
    task: (v) => ({ q: `a${co(A(v))} векторын урт (2 орноор)?`, a: Math.hypot(...A(v)), tol: .011 }) };
  const two = [...P3(["a", "b", "c"], "A", [3, -1, 2]), ...P3(["m", "n", "k"], "B", [-1, 4, 3])];
  const both = (v) => axes() + point(A(v), "#7c3aed", "A") + point(B(v), "#ea580c", "B") + line(...pr(...A(v)), ...pr(...B(v)), "#16a34a", 3);
  if (c.mode === "distance") return { hint: "|AB| = √(Δx² + Δy² + Δz²), дундаж цэг: координатуудын дундаж.", params: two,
    draw: (v) => ({ svg: both(v) + dot(...pr((v.a + v.m) / 2, (v.b + v.n) / 2, (v.c + v.k) / 2), "#16a34a"), facts: F(["|AB|", show(Math.hypot(v.m - v.a, v.n - v.b, v.k - v.c), 3)], ["Дундаж цэг", co([(v.a + v.m) / 2, (v.b + v.n) / 2, (v.c + v.k) / 2])]) }),
    task: (v) => ({ q: `A${co(A(v))}, B${co(B(v))}. |AB| = ? (2 орноор)`, a: Math.hypot(v.m - v.a, v.n - v.b, v.k - v.c), tol: .011 }) };
  if (c.mode === "operations" || c.mode === "coords") return { hint: c.mode === "coords" ? "AB вектор = B-ийн координатаас A-гийнхыг хасна." : "Векторуудыг координат тус бүрээр нь нэмж, хасна, тоогоор үржүүлнэ.", params: two,
    draw: (v) => ({ svg: both(v), facts: F(["AB", co([v.m - v.a, v.n - v.b, v.k - v.c])], ["a + b", co([v.a + v.m, v.b + v.n, v.c + v.k])], ["a − b", co([v.a - v.m, v.b - v.n, v.c - v.k])], ["2a", co([2 * v.a, 2 * v.b, 2 * v.c])]) }),
    task(v) { const i = rnd(0, 2); return c.mode === "coords" ? num(`A${co(A(v))}, B${co(B(v))}. AB векторын ${"xyz"[i]} координат?`, B(v)[i] - A(v)[i]) : num(`a${co(A(v))}, b${co(B(v))}. a + b векторын ${"xyz"[i]} координат?`, A(v)[i] + B(v)[i]); } };
  return { hint: "a·b = x₁x₂ + y₁y₂ + z₁z₂; cos α = a·b/(|a||b|).", params: two,
    draw(v) { const d = v.a * v.m + v.b * v.n + v.c * v.k, len = Math.hypot(...A(v)) * Math.hypot(...B(v)); return { svg: axes() + line(...pr(0, 0, 0), ...pr(...A(v)), "#7c3aed", 4) + line(...pr(0, 0, 0), ...pr(...B(v)), "#ea580c", 4) + point(A(v), "#7c3aed", "a") + point(B(v), "#ea580c", "b"), facts: F(["a·b", show(d)], ["Өнцөг", len ? `${show(Math.acos(Math.max(-1, Math.min(1, d / len))) * 180 / Math.PI, 1)}°` : "тодорхойгүй"], ["Перпендикуляр", d === 0 ? "тийм" : "үгүй"]) }; },
    task: (v) => num(`a${co(A(v))}, b${co(B(v))}. a·b = ?`, v.a * v.m + v.b * v.n + v.c * v.k) };
};

LABS.matrix = (c) => {
  const A = (v) => [[v.a, v.b], [v.c, v.d]];
  const four = [P("a", "a₁₁", -5, 6, 2), P("b", "a₁₂", -5, 6, 1), P("c", "a₂₁", -5, 6, 3), P("d", "a₂₂", -5, 6, 4)];
  const more = [P("e", "b₁₁", -5, 6, 1), P("f", "b₁₂", -5, 6, 2), P("g", "b₂₁", -5, 6, 0), P("h", "b₂₂", -5, 6, -1)];
  const B = (v) => [[v.e, v.f], [v.g, v.h]];
  const mul = (x, y) => [0, 1].map((i) => [0, 1].map((j) => x[i][0] * y[0][j] + x[i][1] * y[1][j]));
  const list = (m) => `(${m[0].map((x) => show(x)).join(", ")}; ${m[1].map((x) => show(x)).join(", ")})`;
  const det = (v) => v.a * v.d - v.b * v.c;
  if (c.mode === "info") return { hint: "m × n матриц: m мөр, n баганатай. aᵢⱼ нь i-р мөр, j-р баганын элемент.", params: [P("m", "Мөрийн тоо m", 1, 4, 2), P("n", "Баганын тоо n", 1, 5, 3), P("i", "i", 1, 4, 2), P("j", "j", 1, 5, 3)],
    draw(v) { const i = Math.min(v.i, v.m), j = Math.min(v.j, v.n), M = Array.from({ length: v.m }, (_, a) => Array.from({ length: v.n }, (_, b) => 10 * (a + 1) + b + 1)); return { svg: grid(M, 320 - v.n * 26, 90, "A", (a, b) => a === i - 1 && b === j - 1), facts: F(["Хэмжээ", `${v.m} × ${v.n}`], ["Элементийн тоо", v.m * v.n], [`a(${i},${j})`, 10 * i + j]) }; },
    task: (v) => pick([num(`${v.m} × ${v.n} матриц хэдэн элементтэй вэ?`, v.m * v.n), num(`aᵢⱼ = 10i + j дүрэмтэй матрицын ${v.i}-р мөр ${v.j}-р баганын элемент?`, 10 * v.i + v.j)]) };
  if (c.mode === "add") return { hint: "Ижил хэмжээтэй матрицыг харгалзах элементээр нь нэмнэ; тоогоор үржүүлэхэд элемент бүрийг үржүүлнэ.", params: [...four, ...more, P("k", "k", -3, 3, 2)],
    draw(v) { const S = A(v).map((row, i) => row.map((x, j) => v.k * x + B(v)[i][j])); return { svg: grid(A(v), 50, 90, "A") + grid(B(v), 230, 90, "B") + grid(S, 450, 90, "kA + B", () => true) + text(320, 260, `k = ${show(v.k)}`), facts: F(["kA + B", list(S)]) }; },
    task(v) { const i = rnd(0, 1), j = rnd(0, 1); return num(`A = ${list(A(v))}, B = ${list(B(v))}. ${show(v.k)}A + B матрицын ${i + 1}-р мөр ${j + 1}-р баганын элемент? (мөрүүдийг ; тэмдгээр заасан)`, v.k * A(v)[i][j] + B(v)[i][j]); } };
  if (c.mode === "multiply") return { hint: "cᵢⱼ = A-гийн i-р мөрийг B-гийн j-р баганаар скаляр үржүүлнэ. AB ≠ BA.", params: [...four, ...more],
    draw(v) { const M = mul(A(v), B(v)); return { svg: grid(A(v), 50, 90, "A") + grid(B(v), 230, 90, "B") + grid(M, 450, 90, "AB", () => true) + text(320, 260, `c₁₁ = ${par(v.a)}·${par(v.e)} + ${par(v.b)}·${par(v.g)} = ${show(M[0][0])}`), facts: F(["AB", list(M)], ["BA", list(mul(B(v), A(v)))]) }; },
    task(v) { const i = rnd(0, 1), j = rnd(0, 1); return num(`A = ${list(A(v))}, B = ${list(B(v))}. AB-ийн ${i + 1}-р мөр ${j + 1}-р баганын элемент?`, mul(A(v), B(v))[i][j]); } };
  if (c.mode === "identity") return { hint: "Нэгж матриц E: A·E = E·A = A. Тооны үржвэрийн 1-тэй адил.", params: four,
    draw: (v) => ({ svg: grid(A(v), 80, 90, "A") + grid([[1, 0], [0, 1]], 260, 90, "E") + grid(A(v), 440, 90, "AE", () => true), facts: F(["AE", list(A(v))], ["A²", list(mul(A(v), A(v)))]) }),
    task(v) { const i = rnd(0, 1), j = rnd(0, 1); return num(`A = ${list(A(v))}. A·E-ийн ${i + 1}-р мөр ${j + 1}-р баганын элемент?`, A(v)[i][j]); } };
  if (c.mode === "det") return { hint: "|A| = ad − bc. Энэ нь хоёр баганын вектор дээр байгуулсан параллелограммын чиглэлт талбай.", params: four,
    draw(v) { const q = view(-21, 21, -12, 12); return { svg: q.s + poly([[0, 0], [v.a, v.c], [v.a + v.b, v.c + v.d], [v.b, v.d]].map(([x, y]) => [q.x(x), q.y(y)]), "rgba(124,58,237,.25)"), facts: F(["|A|", `${par(v.a)}·${par(v.d)} − ${par(v.b)}·${par(v.c)} = ${show(det(v))}`]) }; },
    task: (v) => num(`A = ${list(A(v))} матрицын тодорхойлогч?`, det(v)) };
  if (c.mode === "inverse") return { hint: "|A| ≠ 0 бол A⁻¹ = (1/|A|)·(d, −b; −c, a). A·A⁻¹ = E.", params: four,
    draw(v) { const D = det(v); return { svg: grid(A(v), 120, 100, "A") + (D ? grid([[v.d, -v.b], [-v.c, v.a]], 400, 100, `1/${par(D)} ×`) : text(440, 150, "|A| = 0: урвуугүй")) + text(320, 270, `|A| = ${show(D)}`), facts: F(["|A|", show(D)], ["A⁻¹", D ? `(${frac(v.d, D)}, ${frac(-v.b, D)}; ${frac(-v.c, D)}, ${frac(v.a, D)})` : "оршихгүй"]) }; },
    task(v) { const D = det(v); return D ? { q: `A = ${list(A(v))}. A⁻¹-ийн 1-р мөр 1-р баганын элемент? (бутархайгаар)`, a: v.d / D, tol: .006 } : yesNo(`A = ${list(A(v))} матриц урвуутай юу?`, false); } };
  return { hint: "(x′; y′) = M·(x; y). Матрицын баганууд нь (1; 0) ба (0; 1) цэгийн дүр.", params: [P("a", "a", -2, 2, 0), P("b", "b", -2, 2, -1), P("c", "c", -2, 2, 1), P("d", "d", -2, 2, 0)],
    draw(v) { const shape = [[1, 1], [4, 1], [1, 3]], image = shape.map(([x, y]) => [v.a * x + v.b * y, v.c * x + v.d * y]), q = view(-17.5, 17.5, -10, 10), draw = (p, f, s) => poly(p.map(([x, y]) => [q.x(x), q.y(y)]), f, s); return { svg: q.s + draw(shape, "rgba(124,58,237,.3)", "#7c3aed") + draw(image, "rgba(234,88,12,.3)", "#ea580c"), facts: F(["Дүрийн оройнууд", image.map((p) => `(${show(p[0])}; ${show(p[1])})`).join(", ")], ["Талбайн коэффициент |det|", Math.abs(det(v))]) }; },
    task(v) { const x = rnd(1, 4), y = rnd(1, 4), i = rnd(0, 1); return num(`M = ${list(A(v))}. (${x}; ${y}) цэгийн дүрийн ${i ? "y" : "x"} координат?`, i ? v.c * x + v.d * y : v.a * x + v.b * y); } };
};

LABS.data = (c) => {
  const freq = [1, 2, 3, 4].map((i) => P(`f${i}`, `[${(i - 1) * 10}; ${i * 10}) давтамж`, 1, 12, [3, 8, 6, 3][i - 1]));
  const F4 = (v) => [v.f1, v.f2, v.f3, v.f4], N = (v) => F4(v).reduce((t, x) => t + x, 0), mean = (v) => F4(v).reduce((t, f, i) => t + f * (i * 10 + 5), 0) / N(v);
  const labels = ["0–10", "10–20", "20–30", "30–40"];
  if (c.mode === "grouped") return { hint: "Бүлэглэсэн өгөгдлийн дундаж: x̄ ≈ Σf·x / Σf, энд x нь завсрын дундаж. Моод завсар: хамгийн их давтамжтай.", params: freq,
    draw: (v) => ({ svg: bars(F4(v), labels, 12), facts: F(["N", N(v)], ["Дундаж", show(mean(v), 3)], ["Моод завсар", labels[F4(v).indexOf(Math.max(...F4(v)))]], ["Медианы байр (N+1)/2", show((N(v) + 1) / 2)]) }),
    task: (v) => ({ q: `[0;10): ${v.f1}, [10;20): ${v.f2}, [20;30): ${v.f3}, [30;40): ${v.f4}. Дундаж? (1 орноор)`, a: mean(v), tol: .11 }) };
  if (c.mode === "density") return { hint: "Гистограммын өндөр = давтамжийн нягт = давтамж : завсрын урт. Баганын талбай = давтамж.", params: [P("f1", "[0; 5) давтамж", 1, 20, 5), P("f2", "[5; 15) давтамж", 1, 40, 20), P("f3", "[15; 30) давтамж", 1, 45, 15)],
    draw(v) { const d = [v.f1 / 5, v.f2 / 10, v.f3 / 15], q = view(0, 32, 0, 5); let s = q.s; [[0, 5], [5, 15], [15, 30]].forEach(([a, b], i) => s += rect(q.x(a), q.y(d[i]), q.x(b) - q.x(a), q.y(0) - q.y(d[i]), COLORS[i], "#17233c", 'fill-opacity=".7"')); return { svg: s, facts: F(["Нягтууд", d.map((x) => show(x, 2)).join(", ")], ["Нийт давтамж", v.f1 + v.f2 + v.f3]) }; },
    task(v) { const i = rnd(1, 3), w = [5, 10, 15][i - 1]; return { q: `${w} урттай завсрын давтамж ${v[`f${i}`]}. Нягт? (2 орноор)`, a: v[`f${i}`] / w, tol: .011 }; } };
  if (c.mode === "cumulative") return { hint: "Хуримтлагдсан давтамж Fₖ = f₁ + … + fₖ. N/2 түвшинд харгалзах утга нь медианы үнэлгээ.", params: freq,
    draw(v) { const acc = [0]; F4(v).forEach((f) => acc.push(acc[acc.length - 1] + f)); const q = view(0, 42, 0, 50), n = N(v), i = acc.findIndex((x) => x >= n / 2), med = (i - 1) * 10 + (n / 2 - acc[i - 1]) / F4(v)[i - 1] * 10; let s = q.s; for (let k = 1; k < acc.length; k++) s += q.seg((k - 1) * 10, acc[k - 1], k * 10, acc[k], "#7c3aed") + q.mark(k * 10, acc[k], "#7c3aed"); return { svg: s + q.seg(0, n / 2, med, n / 2, "#ea580c", 'stroke-dasharray="6 4"') + q.seg(med, 0, med, n / 2, "#ea580c", 'stroke-dasharray="6 4"'), facts: F(["F", acc.slice(1).join(", ")], ["Медианы үнэлгээ", show(med, 2)]) }; },
    task(v) { const k = rnd(2, 4); return num(`Давтамжууд ${F4(v).join(", ")}. Эхний ${k} завсрын хуримтлагдсан давтамж?`, F4(v).slice(0, k).reduce((t, x) => t + x, 0)); } };
  const five = [1, 2, 3, 4, 5, 6, 7].map((i) => P(`x${i}`, `${i}-р утга`, 0, 40, [4, 7, 9, 15, 18, 22, 31][i - 1]));
  const sorted = (v) => [1, 2, 3, 4, 5, 6, 7].map((i) => v[`x${i}`]).sort((a, b) => a - b);
  if (c.mode === "quartile") return { hint: "Эрэмбэлсэн 7 утганд: Q₁ = 2-р, Q₂ (медиан) = 4-р, Q₃ = 6-р утга. Квартил хоорондын далайц Q₃ − Q₁.", params: five,
    draw(v) { const s = sorted(v), n = axisLine(0, 40, 260, 5); return { svg: n.s + line(n.x(s[0]), 150, n.x(s[1]), 150, "#17233c", 3) + line(n.x(s[5]), 150, n.x(s[6]), 150, "#17233c", 3) + rect(n.x(s[1]), 110, n.x(s[5]) - n.x(s[1]), 80, "#c4b5fd", "#5b21b6") + line(n.x(s[3]), 110, n.x(s[3]), 190, "#db2777", 4) + s.map((x) => dot(n.x(x), 225, "#ea580c", 5)).join(""), facts: F(["Эрэмбэлсэн", s.join(", ")], ["Q₁, Q₂, Q₃", `${s[1]}, ${s[3]}, ${s[5]}`], ["Q₃ − Q₁", s[5] - s[1]], ["Далайц", s[6] - s[0]]) }; },
    task(v) { const s = sorted(v), raw = [1, 2, 3, 4, 5, 6, 7].map((i) => v[`x${i}`]).join(", "); return pick([num(`${raw}: квартил хоорондын далайц?`, s[5] - s[1]), num(`${raw}: медиан?`, s[3]), num(`${raw}: доод квартил Q₁?`, s[1])]); } };
  const stat = (v) => { const a = sorted(v), m = a.reduce((t, x) => t + x, 0) / 7; return { a, m, sd: Math.sqrt(a.reduce((t, x) => t + (x - m) ** 2, 0) / 7) }; };
  return { hint: "Стандарт хазайлт C.X = √(Σ(x − x̄)²/n). Утгууд дунджаасаа хол тархах тусам их болно.", params: five,
    draw(v) { const s = stat(v), n = axisLine(0, 40, 260, 5); return { svg: n.s + rect(n.x(Math.max(0, s.m - s.sd)), 90, n.x(Math.min(40, s.m + s.sd)) - n.x(Math.max(0, s.m - s.sd)), 150, "rgba(124,58,237,.18)", "none") + line(n.x(s.m), 80, n.x(s.m), 260, "#db2777", 3) + s.a.map((x, i) => dot(n.x(x), 220 - i * 18, "#ea580c", 7)).join(""), facts: F(["Дундаж", show(s.m, 3)], ["Стандарт хазайлт", show(s.sd, 3)], ["Дисперс", show(s.sd ** 2, 3)], ["Далайц", s.a[6] - s.a[0]]) }; },
    task(v) { const s = stat(v), raw = [1, 2, 3, 4, 5, 6, 7].map((i) => v[`x${i}`]).join(", "); return { q: `${raw}: стандарт хазайлт? (1 орноор)`, a: s.sd, tol: .11 }; } };
};

LABS.comb = (c) => {
  if (c.mode === "factorial") return { hint: "n! = n·(n−1)·…·1. n ширхэг зүйлийг n! янзаар эрэмбэлнэ.", params: [P("n", "n", 0, 8, 4)],
    draw(v) { let s = ""; for (let i = 0; i < v.n; i++) s += rect(320 - v.n * 35 + i * 70, 110, 60, 80, "#c4b5fd", "#5b21b6", 'rx="8"') + text(350 - v.n * 35 + i * 70, 158, v.n - i); return { svg: s + text(320, 60, `${v.n}!`) + text(320, 260, `= ${fact(v.n)}`), facts: F(["Задаргаа", v.n ? `${Array.from({ length: v.n }, (_, i) => v.n - i).join("·")} = ${fact(v.n)}` : "0! = 1"], ["(n+1)!/n!", v.n + 1]) }; },
    task: (v) => pick([num(`${v.n}! = ?`, fact(v.n)), num(`${v.n + 3}! / ${v.n + 1}! = ?`, (v.n + 3) * (v.n + 2))]) };
  return { hint: "Сэлгэмэл A(n, m) = n!/(n−m)!: дараалал чухал. Хэсэглэл C(n, m) = n!/(m!(n−m)!): дараалал чухал биш.", params: [P("n", "n", 2, 8, 5), P("m", "m", 1, 8, 2)],
    draw(v) { const m = Math.min(v.m, v.n); let s = ""; for (let i = 0; i < v.n; i++) s += dot(320 - v.n * 30 + i * 60 + 30, 90, i < m ? "#db2777" : "#c4b5fd", 22) + text(350 - v.n * 30 + i * 60, 96, i + 1); return { svg: s + text(320, 200, `A(${v.n}, ${m}) = ${fact(v.n) / fact(v.n - m)}`) + text(320, 270, `C(${v.n}, ${m}) = ${comb(v.n, m)}`), facts: F(["A(n, m)", fact(v.n) / fact(v.n - m)], ["C(n, m)", comb(v.n, m)], ["A = C · m!", `${comb(v.n, m)} · ${fact(m)}`]) }; },
    task(v) { const m = Math.min(v.m, v.n); return pick([num(`${v.n} сурагчаас ${m} сурагчийг (дараалал хамаагүй) хэдэн янзаар сонгох вэ?`, comb(v.n, m)), num(`${v.n} сурагчаас ${m} өөр албанд хэдэн янзаар томилох вэ?`, fact(v.n) / fact(v.n - m))]); } };
};

LABS.measure = (c) => {
  if (c.mode === "sector") return { hint: "Нумын урт s = πrθ/180, секторын талбай S = πr²θ/360, сегмент = сектор − гурвалжин.", params: [P("R", "r", 2, 12, 6), P("a", "θ өнцөг", 30, 330, 90, 15)],
    draw(v) { const k = 11, p = (a) => `${320 + v.R * k * Math.cos(rad(a))},${185 - v.R * k * Math.sin(rad(a))}`; return { svg: circle(320, 185, v.R * k, "none", "#94a3b8") + path(`M320,185 L${p(0)} A${v.R * k},${v.R * k} 0 ${v.a > 180 ? 1 : 0} 0 ${p(v.a)} Z`, "#7c3aed", "#c4b5fd") + path(`M${p(0)} L${p(v.a)}`, "#ea580c") + text(320, 350, `r = ${v.R}, θ = ${v.a}°`), facts: F(["Нумын урт", show(Math.PI * v.R * v.a / 180, 3)], ["Секторын талбай", show(Math.PI * v.R ** 2 * v.a / 360, 3)], ["Сегментийн талбай", show(Math.PI * v.R ** 2 * v.a / 360 - v.R ** 2 * Math.sin(rad(v.a)) / 2, 3)]) }; },
    task: (v) => pick([{ q: `r = ${v.R}, θ = ${v.a}°. Нумын урт? (1 орноор)`, a: Math.PI * v.R * v.a / 180, tol: .11 }, { q: `r = ${v.R}, θ = ${v.a}°. Секторын талбай? (1 орноор)`, a: Math.PI * v.R ** 2 * v.a / 360, tol: .11 }]) };
  if (c.mode === "round") return { hint: "Конус: V = πr²h/3. Бөмбөрцөг: V = 4πR³/3, S = 4πR². Цилиндр: V = πr²h.", params: [P("t", "1 конус, 2 бөмбөрцөг, 3 цилиндр", 1, 3, 1), P("R", "r", 1, 8, 3), P("h", "h", 2, 12, 4)],
    draw(v) { const u = 15, w = v.R * u, h = v.h * 18, ell = (y, f) => `<ellipse cx="320" cy="${y}" rx="${w}" ry="${w * .28}" fill="${f}" stroke="#7c3aed" stroke-width="2"/>`; const V = [Math.PI * v.R ** 2 * v.h / 3, 4 * Math.PI * v.R ** 3 / 3, Math.PI * v.R ** 2 * v.h][v.t - 1], l = Math.hypot(v.R, v.h); const svg = v.t === 1 ? ell(290, "#c4b5fd") + path(`M${320 - w},290 L320,${290 - h} L${320 + w},290`, "#7c3aed", "rgba(196,181,253,.6)") : v.t === 2 ? circle(320, 170, w, "#ddd6fe", "#7c3aed", 3) + ell(170, "none") : rect(320 - w, 290 - h, 2 * w, h, "#c4b5fd", "#7c3aed") + ell(290, "#c4b5fd") + ell(290 - h, "#ddd6fe"); return { svg: svg + text(320, 350, v.t === 2 ? `R = ${v.R}` : `r = ${v.R}, h = ${v.h}`), facts: F(["Эзлэхүүн", show(V, 3)], ["Гадаргуу", show([Math.PI * v.R * (v.R + l), 4 * Math.PI * v.R ** 2, 2 * Math.PI * v.R * (v.R + v.h)][v.t - 1], 3)]) }; },
    task(v) { const V = [Math.PI * v.R ** 2 * v.h / 3, 4 * Math.PI * v.R ** 3 / 3, Math.PI * v.R ** 2 * v.h][v.t - 1]; return { q: `${["Конус", "Бөмбөрцөг", "Цилиндр"][v.t - 1]}: r = ${v.R}${v.t === 2 ? "" : `, h = ${v.h}`}. Эзлэхүүн? (бүхлээр)`, a: V, tol: .6 }; } };
  return { hint: "Бөмбөрцгийг төвөөс d зайд хавтгайгаар огтлоход r = √(R² − d²) радиустай дугуй гарна.", params: [P("R", "R", 3, 13, 10), P("d", "d", 0, 12, 6)],
    draw(v) { const d = Math.min(v.d, v.R - 1), k = 12, rr = Math.sqrt(v.R ** 2 - d * d); return { svg: circle(320, 180, v.R * k, "#ede9fe", "#7c3aed", 3) + `<ellipse cx="320" cy="${180 - d * k}" rx="${rr * k}" ry="${rr * k * .25}" fill="rgba(234,88,12,.45)" stroke="#c2410c" stroke-width="2"/>` + line(320, 180, 320, 180 - d * k) + line(320, 180, 320 + rr * k, 180 - d * k, "#16a34a", 3) + dot(320, 180) + text(320, 355, `R = ${v.R}, d = ${d}`), facts: F(["Огтлолын радиус", show(rr, 3)], ["Огтлолын талбай", `π·${show(rr ** 2)}`]) }; },
    task(v) { const d = Math.min(v.d, v.R - 1); return { q: `R = ${v.R}, d = ${d}. Огтлолын дугуйн радиус? (2 орноор)`, a: Math.sqrt(v.R ** 2 - d * d), tol: .011 }; } };
};

LABS.prog = () => ({ hint: "Геометр прогресс: bₙ = b₁·qⁿ⁻¹, Sₙ = b₁(qⁿ − 1)/(q − 1).", params: [P("b", "b₁", 1, 6, 2), P("q", "q (1 ба 0 биш)", -3, 3, 2), P("n", "n", 2, 7, 5)],
  draw(v) { const q = v.q === 0 || v.q === 1 ? 2 : v.q, list = Array.from({ length: v.n }, (_, i) => v.b * q ** i), top = Math.max(...list.map(Math.abs)), w = 560 / v.n; return { svg: line(40, 190, 620, 190) + list.map((x, i) => rect(48 + i * w, x >= 0 ? 190 - x / top * 140 : 190, w - 16, Math.abs(x) / top * 140, COLORS[i % 6], "none") + text(40 + i * w + w / 2, x >= 0 ? 180 - x / top * 140 : 210 + Math.abs(x) / top * 140, show(x))).join(""), facts: F([`b${v.n}`, show(list[v.n - 1])], [`S${v.n}`, show(list.reduce((t, x) => t + x, 0))]) }; },
  task(v) { const q = v.q === 0 || v.q === 1 ? 2 : v.q; return pick([num(`b₁ = ${v.b}, q = ${show(q)}. b${sup(v.n + 1)} буюу ${v.n + 1}-р гишүүн?`, v.b * q ** v.n), num(`b₁ = ${v.b}, q = ${show(q)}. Эхний ${v.n} гишүүний нийлбэр?`, v.b * (q ** v.n - 1) / (q - 1))]); } });

// Функц, шүргэгч, уламжлал
function derivativeLab(hint, params, make) {
  return { hint, params,
    draw(v) { const m = make(v), q = view(...m.box), x = m.x, y = m.f(x), k = slope(m.f, x); const gap = (m.cut || []).reduce((list, c) => { const last = list.pop(); return [...list, [last[0], c - .03], [c + .03, last[1]]]; }, [[m.domain?.[0] ?? m.box[0], m.domain?.[1] ?? m.box[1]]]); return { svg: q.s + gap.map(([a, b]) => q.graph(m.f, "#7c3aed", a, b)).join("") + q.graph((t) => y + k * (t - x), "#ea580c") + q.mark(x, y), facts: F(["Функц", m.name], ["Уламжлал", m.dname], [`f(${show(x)})`, show(y, 3)], [`f′(${show(x)}) (шүргэгчийн налалт)`, show(k, 3)]) }; },
    task(v) { const m = make(v); return { q: `${m.name}. f′(${m.xname ?? show(m.x)}) = ? (2 орноор)`, a: slope(m.f, m.x), tol: .015 }; } };
}

LABS.calc = (c) => {
  if (c.mode === "secant") { const make = (v) => ({ f: (x) => v.t === 1 ? x * x : v.t === 2 ? x ** 3 / 4 : 8 / x, name: ["y = x²", "y = x³/4", "y = 8/x"][v.t - 1] });
    return { hint: "Огтлогчийн налалт Δy/Δx. Δx → 0 үед огтлогч шүргэгч болж, налалт нь уламжлал руу тэмүүлнэ.", params: [P("t", "1) x²  2) x³/4  3) 8/x", 1, 3, 1), P("x", "x₀", 1, 3, 1), P("h", "Δx", .1, 3, 2, .1)],
      draw(v) { const m = make(v), q = view(-1, 7, -3, 20), k = (m.f(v.x + v.h) - m.f(v.x)) / v.h, t = slope(m.f, v.x); return { svg: q.s + q.graph(m.f, "#7c3aed", v.t === 3 ? .1 : -1, 7) + q.graph((x) => m.f(v.x) + k * (x - v.x), "#ea580c") + q.graph((x) => m.f(v.x) + t * (x - v.x), "#16a34a") + q.mark(v.x, m.f(v.x)) + q.mark(v.x + v.h, m.f(v.x + v.h), "#ea580c"), facts: F(["Огтлогчийн налалт", show(k, 4)], ["Шүргэгчийн налалт", show(t, 4)], ["Ялгаа", show(Math.abs(k - t), 4)]) }; },
      task(v) { const m = make(v); return { q: `${m.name}, x₀ = ${v.x}, Δx = ${show(v.h)}. Δy/Δx = ? (2 орноор)`, a: (m.f(v.x + v.h) - m.f(v.x)) / v.h, tol: .011 }; } }; }
  if (c.mode === "power") return derivativeLab("(xⁿ)′ = n·xⁿ⁻¹. n сөрөг, бутархай байсан ч мөн адил.", [P("t", "n: 1) 2  2) 3  3) 4  4) 1/2  5) −1", 1, 5, 1), P("x", "x₀", 1, 3, 2)], (v) => { const n = [2, 3, 4, .5, -1][v.t - 1]; return { f: (x) => x ** n, x: v.x, name: `y = ${["x²", "x³", "x⁴", "√x", "1/x"][v.t - 1]}`, dname: ["2x", "3x²", "4x³", "1/(2√x)", "−1/x²"][v.t - 1], box: [-.5, 4.5, -4, v.t === 3 ? 90 : v.t === 2 ? 30 : 10], domain: [v.t > 3 ? .05 : -.5, 4.5] }; });
  if (c.mode === "poly" || c.mode === "tangent" || c.mode === "motion" || c.mode === "extremum" || c.mode === "sketch") {
    if (c.mode === "poly") return derivativeLab("(f ± g)′ = f′ ± g′, (cf)′ = c·f′, тогтмолын уламжлал 0.", [P("a", "a", -3, 3, 1), P("b", "b", -4, 4, -2), P("c", "c", -5, 5, 1), P("x", "x₀", -3, 3, 2)], (v) => ({ f: (x) => v.a * x * x + v.b * x + v.c, x: v.x, name: `f(x) = ${poly2(v.a, v.b, v.c)}`, dname: `${show(2 * v.a)}x ${sign(v.b)}`, box: [-5, 5, -20, 25] }));
    if (c.mode === "tangent") return { hint: "Шүргэгч: y − y₀ = f′(x₀)(x − x₀). Нормал: налалт нь −1/f′(x₀).", params: [P("x", "x₀", -3, 3, 1), P("b", "f(x) = x² + b: b", -4, 4, -2)],
      draw(v) { const f = (x) => x * x + v.b, y = f(v.x), k = 2 * v.x, q = view(-10.5, 10.5, -6, 12); return { svg: q.s + q.graph(f) + q.graph((x) => y + k * (x - v.x), "#ea580c") + (k ? q.graph((x) => y - (x - v.x) / k, "#16a34a") : q.seg(v.x, -6, v.x, 12, "#16a34a")) + q.mark(v.x, y), facts: F(["Шүргэгч", `y = ${show(k)}x ${sign(y - k * v.x)}`], ["Нормал", k ? `y = ${frac(-1, k)}·(x ${sign(-v.x)}) ${sign(y)}` : `x = ${show(v.x)}`]) }; },
      task: (v) => num(`f(x) = x² ${sign(v.b)}, x₀ = ${show(v.x)} цэгт татсан шүргэгч y = kx + c-ийн c = ?`, v.b - v.x * v.x) };
    if (c.mode === "motion") return { hint: "f′ > 0 бол өснө, f′ < 0 бол буурна. Хурд v = s′(t), хурдатгал a = v′(t).", params: [P("a", "s(t) = t³ − at²: a", 1, 6, 3), P("t", "t", 0, 6, 3)],
      draw(v) { const s = (t) => t ** 3 - v.a * t * t, q = view(0, 6.5, -35, 90); return { svg: q.s + q.graph(s, "#7c3aed", 0, 6.5) + q.graph((t) => 3 * t * t - 2 * v.a * t, "#ea580c", 0, 6.5) + q.mark(v.t, s(v.t)), facts: F(["s(t)", show(s(v.t))], ["v(t) = s′", show(3 * v.t ** 2 - 2 * v.a * v.t)], ["a(t) = v′", show(6 * v.t - 2 * v.a)], ["s буурах завсар", `0 < t < ${frac(2 * v.a, 3)}`]) }; },
      task: (v) => pick([num(`s(t) = t³ − ${v.a}t². t = ${v.t} үеийн хурд?`, 3 * v.t ** 2 - 2 * v.a * v.t), num(`s(t) = t³ − ${v.a}t². t = ${v.t} үеийн хурдатгал?`, 6 * v.t - 2 * v.a)]) };
    const cubic = (v) => { const p = v.p, q = v.p + v.w; return { p, q, f: (x) => x ** 3 - 1.5 * (p + q) * x * x + 3 * p * q * x + v.d, df: `3(x ${sign(-p)})(x ${sign(-q)})` }; };
    return { hint: c.mode === "sketch" ? "График байгуулах: f′ = 0 цэгүүд, тэмдэг, экстремум, тэнхлэгтэй огтлолцлыг олно." : "f′(x₀) = 0 цэгт f′ тэмдэг + → − бол максимум, − → + бол минимум.", params: [P("p", "1-р критик цэг", -3, 1, -1), P("w", "Критик цэгүүдийн зай", 1, 4, 3), P("d", "f(0)", -4, 4, 1)],
      draw(v) { const m = cubic(v), q = view(-5, 7, -30, 30); return { svg: q.s + q.graph(m.f) + q.graph((x) => 3 * (x - m.p) * (x - m.q), "#94a3b8") + q.mark(m.p, m.f(m.p), "#16a34a", "max") + q.mark(m.q, m.f(m.q), "#ea580c", "min"), facts: F(["f′(x)", m.df], ["Максимум", `x = ${show(m.p)}, y = ${show(m.f(m.p))}`], ["Минимум", `x = ${show(m.q)}, y = ${show(m.f(m.q))}`], ["Буурах завсар", `${show(m.p)} < x < ${show(m.q)}`], ["y тэнхлэгтэй огтлолцол", show(v.d)]) }; },
      task(v) { const m = cubic(v); return c.mode === "sketch" ? pick([num(`f′(x) = ${m.df}. Функцийн буурах завсрын урт?`, m.q - m.p), num(`f′(x) = ${m.df}, f(0) = ${show(v.d)}. График y тэнхлэгийг ямар ординатт огтлох вэ?`, v.d)]) : pick([num(`f′(x) = ${m.df}. Максимумын цэгийн x = ?`, m.p), num(`f′(x) = ${m.df}. Минимумын цэгийн x = ?`, m.q)]); } };
  }
  if (c.mode === "chain") return derivativeLab("(g(x)ⁿ)′ = n·g(x)ⁿ⁻¹·g′(x). Дотоод функцийн уламжлалаар үржүүлэхээ бүү март.", [P("a", "a", -3, 3, 2), P("b", "b", -3, 3, 1), P("n", "n", 2, 4, 3), P("x", "x₀", -1, 1, 1)], (v) => ({ f: (x) => (v.a * x + v.b) ** v.n, x: v.x, name: `f(x) = (${show(v.a)}x ${sign(v.b)})${sup(v.n)}`, dname: `${v.n}·${par(v.a)}·(${show(v.a)}x ${sign(v.b)})${sup(v.n - 1)}`, box: [-3, 3, -100, 130] }));
  const fx = {
    exp: ["(eˣ)′ = eˣ. Шүргэгчийн налалт тухайн цэгийн функцийн утгатай тэнцүү.", [P("a", "f(x) = a·eˣ: a", 1, 5, 1), P("x", "x₀", -2, 2, 1)], (v) => ({ f: (x) => v.a * Math.exp(x), x: v.x, name: `f(x) = ${v.a}eˣ`, dname: `${v.a}eˣ`, box: [-3, 3, -4, 40] })],
    ln: ["(ln x)′ = 1/x, x > 0.", [P("a", "f(x) = a·ln x: a", 1, 6, 1), P("x", "x₀", 1, 8, 2)], (v) => ({ f: (x) => v.a * Math.log(x), x: v.x, name: `f(x) = ${v.a}·ln x`, dname: `${v.a}/x`, box: [0, 10, -8, 16], domain: [.05, 10] })],
    sin: ["(sin x)′ = cos x, (cos x)′ = −sin x. x радианаар.", [P("t", "1 sin x, 2 cos x", 1, 2, 1), P("x", "x₀ (π/6-ийн тоо)", -6, 6, 2)], (v) => ({ f: v.t === 1 ? Math.sin : Math.cos, x: v.x * Math.PI / 6, xname: `${show(v.x)}π/6`, name: `f(x) = ${v.t === 1 ? "sin" : "cos"} x`, dname: v.t === 1 ? "cos x" : "−sin x", box: [-7, 7, -2, 2] })],
    tan: ["(tg x)′ = 1/cos²x. x = ±π/2 цэгт тодорхойлогдохгүй.", [P("x", "x₀ (π/12-ийн тоо)", -5, 5, 3)], (v) => ({ f: Math.tan, x: v.x * Math.PI / 12, xname: `${show(v.x)}π/12`, name: "f(x) = tg x", dname: "1/cos²x", box: [-4.6, 4.6, -6, 6], cut: [-Math.PI / 2, Math.PI / 2] })],
    product: ["(uv)′ = u′v + uv′.", [P("a", "u = x + a: a", -3, 3, 1), P("x", "x₀", -2, 2, 1)], (v) => ({ f: (x) => (x + v.a) * Math.exp(x), x: v.x, name: `f(x) = (x ${sign(v.a)})eˣ`, dname: `(x ${sign(v.a + 1)})eˣ`, box: [-5, 3, -8, 25] })],
    quotient: ["(u/v)′ = (u′v − uv′)/v².", [P("a", "u = x + a: a", -4, 4, 3), P("b", "v = x + b: b", -4, 4, 1), P("x", "x₀", -3, 3, 2)], (v) => { const b = v.b === v.a ? v.a - 1 : v.b, x = v.x === -b ? v.x + 1 : v.x; return { f: (t) => (t + v.a) / (t + b), x, name: `f(x) = (x ${sign(v.a)})/(x ${sign(b)})`, dname: `${show(b - v.a)}/(x ${sign(b)})²`, box: [-8, 8, -10, 10], cut: [-b] }; }],
    sinchain: ["(sin(kx + b))′ = k·cos(kx + b).", [P("k", "k", 1, 4, 2), P("b", "b", -3, 3, 0), P("x", "x₀", -3, 3, 1)], (v) => ({ f: (x) => Math.sin(v.k * x + v.b), x: v.x, name: `f(x) = sin(${v.k}x ${sign(v.b)})`, dname: `${v.k}cos(${v.k}x ${sign(v.b)})`, box: [-5, 5, -3, 3] })]
  };
  return derivativeLab(...fx[c.mode]);
};

LABS.integ = (c) => {
  const area = (f, a, b, box, extra = []) => { const q = view(...box); return { q, svg: q.s + q.shade(f, a, b) + q.graph(f) + extra.join("") }; };
  if (c.mode === "family" || c.mode === "through") return { hint: c.mode === "through" ? "y = F(x) + C муруй (x₀; y₀) цэгийг дайрвал C = y₀ − F(x₀)." : "F′(x) = f(x) бол ∫f(x)dx = F(x) + C. C өөрчлөгдөхөд график босоогоор зөөгдөнө.", params: [P("a", "f(x) = 2ax + b: a", -2, 2, 1), P("b", "b", -4, 4, -1), P("x", "x₀", -3, 3, 2), P("y", "y₀", -6, 8, 3)],
    draw(v) { const F0 = (x) => v.a * x * x + v.b * x, C0 = v.y - F0(v.x), q = view(-5, 5, -20, 25); return { svg: q.s + [-8, 0, 8].map((k) => q.graph((x) => F0(x) + k, "#c4b5fd")).join("") + q.graph((x) => F0(x) + C0) + q.mark(v.x, v.y), facts: F(["f(x)", `${show(2 * v.a)}x ${sign(v.b)}`], ["F(x) + C", `${poly2(v.a, v.b, 0)} + C`], [`(${show(v.x)}; ${show(v.y)}) цэгийг дайрвал C`, show(C0)]) }; },
    task(v) { return num(`F′(x) = ${show(2 * v.a)}x ${sign(v.b)}, F(${show(v.x)}) = ${show(v.y)}. F(0) = ?`, v.y - v.a * v.x * v.x - v.b * v.x); } };
  const definite = (spec) => ({ hint: spec.hint, params: spec.params,
    draw(v) { const m = spec.make(v), p = area(m.f, m.a, m.b, m.box); return { svg: p.svg + p.q.mark(m.a, m.f(m.a), "#16a34a") + p.q.mark(m.b, m.f(m.b), "#ea580c"), facts: F(["Функц", m.name], ["Эх функц", m.anti], ["Интеграл", `∫[${show(m.a)} → ${show(m.b)}] = ${show(integral(m.f, m.a, m.b), 4)}`]) }; },
    task(v) { const m = spec.make(v); return { q: `${m.name}. x = ${show(m.a)}-ээс ${show(m.b)} хүртэлх тодорхой интеграл? (2 орноор)`, a: integral(m.f, m.a, m.b), tol: .015 }; } });
  const ends = [P("a", "Доод хязгаар", 0, 2, 0), P("w", "Завсрын урт", 1, 3, 2)];
  if (c.mode === "power") return definite({ hint: "∫xⁿdx = xⁿ⁺¹/(n+1) + C (n ≠ −1).", params: [P("n", "n", 0, 4, 2), ...ends], make: (v) => ({ f: (x) => x ** v.n, a: v.a, b: v.a + v.w, name: `f(x) = x${sup(v.n)}`, anti: `x${sup(v.n + 1)}/${v.n + 1}`, box: [-.5, 5.5, -.2 * (v.a + v.w) ** v.n - .5, 1.15 * (v.a + v.w) ** v.n + 1] }) });
  if (c.mode === "linear") return definite({ hint: "∫(ax + b)ⁿdx = (ax + b)ⁿ⁺¹/(a(n+1)) + C.", params: [P("k", "a", 1, 3, 2), P("m", "b", 0, 3, 1), P("n", "n", 1, 3, 2), ...ends], make: (v) => { const f = (x) => (v.k * x + v.m) ** v.n; return { f, a: v.a, b: v.a + v.w, name: `f(x) = (${v.k}x + ${v.m})${sup(v.n)}`, anti: `(${v.k}x + ${v.m})${sup(v.n + 1)}/${v.k * (v.n + 1)}`, box: [-.5, 5.5, -.2 * f(v.a + v.w) - .5, 1.15 * f(v.a + v.w) + 1] }; } });
  if (c.mode === "sum") return definite({ hint: "∫(kf + g) = k∫f + ∫g: гишүүн тус бүрээр интегралчилна.", params: [P("k", "k", 1, 4, 3), P("m", "m", 0, 6, 2), ...ends], make: (v) => { const f = (x) => v.k * x * x + v.m; return { f, a: v.a, b: v.a + v.w, name: `f(x) = ${v.k}x² + ${v.m}`, anti: `${v.k}x³/3 + ${v.m}x`, box: [-.5, 5.5, -5, 1.15 * f(v.a + v.w) + 1] }; } });
  if (c.mode === "elementary") return definite({ hint: "∫eˣdx = eˣ + C, ∫cos x dx = sin x + C, ∫dx/x = ln|x| + C.", params: [P("t", "1) eˣ  2) cos x  3) 1/x", 1, 3, 1), P("a", "Доод хязгаар", 1, 2, 1), P("w", "Завсрын урт", 1, 2, 1)], make: (v) => ({ f: [Math.exp, Math.cos, (x) => 1 / x][v.t - 1], a: v.a, b: v.a + v.w, name: `f(x) = ${["eˣ", "cos x", "1/x"][v.t - 1]}`, anti: ["eˣ", "sin x", "ln|x|"][v.t - 1], box: v.t === 1 ? [0, 4.5, -5, 60] : [0.2, 4.5, -1.5, v.t === 2 ? 1.5 : 3] }) });
  if (c.mode === "rational") return definite({ hint: "∫dx/(x − a) = ln|x − a| + C. ∫dx/(x² + a²) = (1/a)·arctg(x/a) + C.", params: [P("t", "1) 1/(x − k)  2) 1/(x² + k²)", 1, 2, 1), P("k", "k", 1, 3, 1), P("a", "Доод хязгаар", 4, 5, 4), P("w", "Завсрын урт", 1, 4, 2)], make: (v) => ({ f: v.t === 1 ? (x) => 1 / (x - v.k) : (x) => 1 / (x * x + v.k * v.k), a: v.a, b: v.a + v.w, name: v.t === 1 ? `f(x) = 1/(x − ${v.k})` : `f(x) = 1/(x² + ${v.k ** 2})`, anti: v.t === 1 ? `ln|x − ${v.k}|` : `(1/${v.k})arctg(x/${v.k})`, box: v.t === 1 ? [3.5, 10, -.2, 1.2] : [0, 10, -.01, .08] }) });
  if (c.mode === "logarithmic") return definite({ hint: "∫f′(x)/f(x) dx = ln|f(x)| + C.", params: [P("k", "f(x) = x² + k: k", 1, 6, 1), ...ends], make: (v) => ({ f: (x) => 2 * x / (x * x + v.k), a: v.a, b: v.a + v.w, name: `y = 2x/(x² + ${v.k})`, anti: `ln(x² + ${v.k})`, box: [-.5, 5.5, -.3, 1.8] }) });
  if (c.mode === "substitution") return definite({ hint: "u = g(x) орлуулга: ∫f(g(x))g′(x)dx = ∫f(u)du. Хязгаарыг u-гийн хувьд солино.", params: [P("k", "u = x² + k: k", 0, 3, 1), P("n", "n", 1, 2, 2), ...ends.map((p) => p.key === "w" ? P("w", "Завсрын урт", 1, 2, 1) : p)], make: (v) => { const f = (x) => 2 * x * (x * x + v.k) ** v.n; return { f, a: v.a, b: v.a + v.w, name: `y = 2x(x² + ${v.k})${sup(v.n)}`, anti: `u${sup(v.n + 1)}/${v.n + 1}, u = x² + ${v.k}`, box: [-.5, 4.5, -.2 * f(v.a + v.w) - 1, 1.15 * f(v.a + v.w) + 1] }; } });
  if (c.mode === "riemann" || c.mode === "trapezoid") { const f = (x) => x * x / 4 + 1; const approx = (b, n) => { const h = b / n; let s = 0; for (let i = 0; i < n; i++) s += c.mode === "trapezoid" ? (f(i * h) + f((i + 1) * h)) * h / 2 : f((i + .5) * h) * h; return s; };
    return { hint: c.mode === "trapezoid" ? "Трапецын арга: Tₙ = (h/2)[y₀ + 2(y₁ + … + yₙ₋₁) + yₙ], h = (b − a)/n." : "Тодорхой интеграл нь нарийсаж буй тэгш өнцөгтүүдийн талбайн нийлбэрийн хязгаар.", params: [P("b", "Дээд хязгаар b", 2, 6, 4), P("n", "Хуваалтын тоо n", 1, 30, 4)],
      draw(v) { const h = v.b / v.n, q = view(-.5, 6.5, -1, 11); let s = q.s; for (let i = 0; i < v.n; i++) { const pts = c.mode === "trapezoid" ? [[i * h, 0], [i * h, f(i * h)], [(i + 1) * h, f((i + 1) * h)], [(i + 1) * h, 0]] : [[i * h, 0], [i * h, f((i + .5) * h)], [(i + 1) * h, f((i + .5) * h)], [(i + 1) * h, 0]]; s += poly(pts.map(([x, y]) => [r(q.x(x)), r(q.y(y))]), "rgba(124,58,237,.25)"); } const exact = v.b ** 3 / 12 + v.b; return { svg: s + q.graph(f, "#ea580c"), facts: F(["y", "x²/4 + 1"], ["Ойролцоо утга", show(approx(v.b, v.n), 4)], ["Яг утга", show(exact, 4)], ["Алдаа", show(Math.abs(exact - approx(v.b, v.n)), 4)]) }; },
      task(v) { return c.mode === "trapezoid" ? { q: `y = x²/4 + 1, [0; ${v.b}], n = 2. Трапецын аргаар T₂ = ? (2 орноор)`, a: approx(v.b, 2), tol: .011 } : { q: `∫[0 → ${v.b}] (x²/4 + 1)dx = ? (2 орноор)`, a: v.b ** 3 / 12 + v.b, tol: .011 }; } }; }
  return { hint: "Хоёр муруйн хоорондох талбай S = ∫(f − g)dx, огтлолцлын цэгүүдийн хооронд.", params: [P("k", "Шулуун y = kx + m: k", -2, 3, 1), P("m", "m", 1, 6, 2)],
    draw(v) { const f = (x) => v.k * x + v.m, g = (x) => x * x, D = Math.sqrt(v.k * v.k + 4 * v.m), a = (v.k - D) / 2, b = (v.k + D) / 2, q = view(-5, 6, -3, 22); return { svg: q.s + q.shade(f, a, b, g) + q.graph(g) + q.graph(f, "#ea580c") + q.mark(a, g(a), "#16a34a") + q.mark(b, g(b), "#16a34a"), facts: F(["Огтлолцол", `x = ${show(a, 3)}, ${show(b, 3)}`], ["Талбай", show(D ** 3 / 6, 3)]) }; },
    task: (v) => ({ q: `y = x² ба y = ${show(v.k)}x + ${v.m} муруйгаар хашигдсан талбай? (1 орноор)`, a: Math.sqrt(v.k * v.k + 4 * v.m) ** 3 / 6, tol: .11 }) };
};

LABS.absval = (c) => {
  if (c.mode === "modulus") return { hint: "|x| = x (x ≥ 0), −x (x < 0). |x − a| нь x ба a цэгийн хоорондын зай.", params: [P("a", "a", -8, 8, 3), P("x", "x", -9, 9, -4)],
    draw(v) { const n = axisLine(-10, 10, 220, 2); return { svg: n.s + dot(n.x(v.a), 220, "#ea580c", 9) + text(n.x(v.a), 260, "a") + dot(n.x(v.x), 220, "#7c3aed", 9) + text(n.x(v.x), 190, "x") + line(n.x(v.a), 140, n.x(v.x), 140, "#16a34a", 6) + text((n.x(v.a) + n.x(v.x)) / 2, 115, `|x − a| = ${Math.abs(v.x - v.a)}`), facts: F(["|x|", Math.abs(v.x)], ["|x − a|", Math.abs(v.x - v.a)]) }; },
    task: (v) => num(`|${show(v.x)} − ${par(v.a)}| = ?`, Math.abs(v.x - v.a)) };
  if (c.mode === "equation") return { hint: "|x − a| = b (b > 0) бол x = a − b эсвэл x = a + b. b < 0 бол шийдгүй.", params: [P("a", "a", -5, 5, 2), P("b", "b", -2, 7, 3)],
    draw(v) { const q = view(-14, 14, -4, 10), f = (x) => Math.abs(x - v.a); return { svg: q.s + q.graph(f) + q.graph(() => v.b, "#ea580c") + (v.b >= 0 ? q.mark(v.a - v.b, v.b, "#16a34a") + q.mark(v.a + v.b, v.b, "#16a34a") : ""), facts: F(["Тэгшитгэл", `|x ${sign(-v.a)}| = ${show(v.b)}`], ["Шийд", v.b < 0 ? "шийдгүй" : v.b === 0 ? `x = ${show(v.a)}` : `x = ${show(v.a - v.b)}, ${show(v.a + v.b)}`]) }; },
    task: (v) => v.b > 0 ? num(`|x ${sign(-v.a)}| = ${v.b} тэгшитгэлийн ИХ язгуур?`, v.a + v.b) : num(`|x ${sign(-v.a)}| = ${show(v.b)} тэгшитгэл хэдэн шийдтэй вэ?`, v.b === 0 ? 1 : 0) };
  return { hint: "|x − a| < b ⇔ a − b < x < a + b. |x − a| > b бол энэ завсрын гадна.", params: [P("a", "a", -5, 5, 1), P("b", "b", 1, 5, 3), P("t", "1 бол <, 2 бол >", 1, 2, 1)],
    draw(v) { const n = axisLine(-12, 12, 220, 2), l = v.a - v.b, h = v.a + v.b; return { svg: n.s + (v.t === 1 ? line(n.x(l), 190, n.x(h), 190, "#16a34a", 8) : line(20, 190, n.x(l), 190, "#16a34a", 8) + line(n.x(h), 190, 620, 190, "#16a34a", 8)) + circle(n.x(l), 190, 9, "#fff", "#16a34a", 3) + circle(n.x(h), 190, 9, "#fff", "#16a34a", 3), facts: F(["Тэнцэтгэл биш", `|x ${sign(-v.a)}| ${v.t === 1 ? "<" : ">"} ${v.b}`], ["Шийд", v.t === 1 ? `${show(l)} < x < ${show(h)}` : `x < ${show(l)} эсвэл x > ${show(h)}`]) }; },
    task: (v) => v.t === 1 ? num(`|x ${sign(-v.a)}| < ${v.b} тэнцэтгэл бишийн бүхэл шийд хэд вэ?`, 2 * v.b - 1) : yesNo(`x = ${show(v.a)} нь |x ${sign(-v.a)}| > ${v.b} тэнцэтгэл бишийн шийд мөн үү?`, false) };
};

LABS.polyn = (c) => {
  if (c.mode === "basics") { const m = (v) => ({ f: (x) => v.a * (x - v.p) * (x - v.q) * (x - v.s) });
    return { hint: "P(r) = 0 бол (x − r) нь P(x)-ийн үржигдэхүүн. Куб олон гишүүнтийн графикийг язгуураар нь хар.", params: [P("a", "Ахлах коэффициент: −1 эсвэл 1", -1, 1, 1, 2), P("p", "1-р язгуур", -4, 4, -2), P("q", "2-р язгуур", -4, 4, 1), P("s", "3-р язгуур", -4, 4, 3)],
      draw(v) { const f = m(v).f, q = view(-5, 5, -30, 30); return { svg: q.s + q.graph(f) + [v.p, v.q, v.s].map((x) => q.mark(x, 0, "#16a34a")).join(""), facts: F(["P(x)", `${v.a < 0 ? "−" : ""}(x ${sign(-v.p)})(x ${sign(-v.q)})(x ${sign(-v.s)})`], ["Сул гишүүн P(0)", show(f(0))], ["x²-ийн коэффициент", show(-v.a * (v.p + v.q + v.s))]) }; },
      task(v) { const f = m(v).f, x = pick([0, 2, -1]); return num(`P(x) = ${v.a < 0 ? "−" : ""}(x ${sign(-v.p)})(x ${sign(-v.q)})(x ${sign(-v.s)}). P(${show(x)}) = ?`, f(x)); } }; }
  const P0 = (v) => poly2(1, v.b, v.c), rem = (v) => v.r * v.r + v.b * v.r + v.c;
  const params = [P("b", "P(x) = x² + bx + c: b", -6, 6, 3), P("c", "c", -9, 9, -4), P("r", "x − r: r", -4, 4, 2)];
  if (c.mode === "division") return { hint: "P(x) = (x − r)·Q(x) + R. Хуваалтыг алхмаар хий.", params,
    draw: (v) => ({ svg: rows([`P(x) = ${P0(v)}`, `хуваагч: x ${sign(-v.r)}`, `Q(x) = x ${sign(v.b + v.r)}`, `R = ${show(rem(v))}`, `P(x) = (x ${sign(-v.r)})(x ${sign(v.b + v.r)}) ${sign(rem(v))}`], 60, 60), facts: F(["Ноогдвор", `x ${sign(v.b + v.r)}`], ["Үлдэгдэл", show(rem(v))]) }),
    task: (v) => pick([num(`(${P0(v)}) : (x ${sign(-v.r)}) хуваалтын үлдэгдэл?`, rem(v)), num(`(${P0(v)}) : (x ${sign(-v.r)}) хуваалтын ноогдвор x + k бол k = ?`, v.b + v.r)]) };
  if (c.mode === "bezout") return { hint: "Безугийн теорем: P(x)-ийг x − r-д хуваах үлдэгдэл P(r)-тэй тэнцүү. P(r) = 0 бол бүтэн хуваагдана.", params,
    draw(v) { const f = (x) => x * x + v.b * x + v.c, q = view(-8, 8, -30, 40); return { svg: q.s + q.graph(f) + q.seg(v.r, 0, v.r, Math.max(-30, Math.min(40, rem(v))), "#ea580c") + q.mark(v.r, rem(v)), facts: F(["P(r)", show(rem(v))], ["x − r үржигдэхүүн эсэх", rem(v) ? "үгүй" : "тийм"]) }; },
    task: (v) => num(`P(x) = ${P0(v)}-ийг x ${sign(-v.r)}-д хуваах үлдэгдэл?`, rem(v)) };
  return { hint: "(px + q)/((x − a)(x − b)) = B/(x − a) + C/(x − b). B-г x = a орлуулж ол.", params: [P("B", "B", -5, 6, 2), P("C", "C", -5, 6, 3), P("a", "a", -4, 2, 1), P("w", "b − a", 1, 4, 2)],
    draw(v) { const b = v.a + v.w, p = v.B + v.C, q = -(v.B * b + v.C * v.a); return { svg: rows([`(${show(p)}x ${sign(q)}) / ((x ${sign(-v.a)})(x ${sign(-b)}))`, `= B/(x ${sign(-v.a)}) + C/(x ${sign(-b)})`, `B = ${show(v.B)},  C = ${show(v.C)}`], 100, 80), facts: F(["B", show(v.B)], ["C", show(v.C)]) }; },
    task(v) { const b = v.a + v.w, p = v.B + v.C, q = -(v.B * b + v.C * v.a), first = rnd(0, 1); return num(`(${show(p)}x ${sign(q)})/((x ${sign(-v.a)})(x ${sign(-b)})) = B/(x ${sign(-v.a)}) + C/(x ${sign(-b)}). ${first ? "B" : "C"} = ?`, first ? v.B : v.C); } };
};

LABS.logs = (c) => {
  if (c.mode === "definition") return { hint: "logₐb = c ⇔ aᶜ = b. Логарифм бол илтгэгчийг олох үйлдэл.", params: [P("a", "Суурь a", 2, 5, 2), P("c", "c", -3, 4, 3)],
    draw(v) { const b = v.a ** v.c, q = view(-4, 5, -b * .1 - 1, Math.max(8, b * 1.3)); return { svg: q.s + q.graph((x) => v.a ** x) + q.mark(v.c, b), facts: F(["Зэрэг", `${v.a}${sup(v.c)} = ${v.c < 0 ? `1/${v.a ** -v.c}` : b}`], ["Логарифм", `log(суурь ${v.a}) ${v.c < 0 ? `1/${v.a ** -v.c}` : b} = ${show(v.c)}`]) }; },
    task: (v) => num(`${v.a} суурьтай ${v.c < 0 ? `1/${v.a ** -v.c}` : v.a ** v.c}-ийн логарифм = ?`, v.c) };
  if (c.mode === "laws") return { hint: "logₐ(xy) = logₐx + logₐy, logₐ(x/y) = logₐx − logₐy, logₐ(xʳ) = r·logₐx.", params: [P("a", "Суурь a", 2, 3, 2), P("m", "x = aᵐ: m", 1, 5, 4), P("n", "y = aⁿ: n", 1, 5, 2), P("k", "r", 2, 4, 3)],
    draw: (v) => ({ svg: rows([`x = ${v.a ** v.m},  y = ${v.a ** v.n}  (суурь ${v.a})`, `log xy = ${v.m} + ${v.n} = ${v.m + v.n}`, `log x/y = ${v.m} − ${v.n} = ${show(v.m - v.n)}`, `log x${sup(v.k)} = ${v.k} · ${v.m} = ${v.k * v.m}`], 80, 66), facts: F(["log x", v.m], ["log y", v.n]) }),
    task: (v) => pick([num(`Суурь ${v.a}: log ${v.a ** v.m} + log ${v.a ** v.n} = ?`, v.m + v.n), num(`Суурь ${v.a}: log ${v.a ** v.m} − log ${v.a ** v.n} = ?`, v.m - v.n), num(`Суурь ${v.a}: log (${v.a ** v.m})${sup(v.k)} = ?`, v.k * v.m)]) };
  if (c.mode === "function") return { hint: "y = logₐx функц y = aˣ-ийн урвуу: графикууд нь y = x шулууны хувьд тэгш хэмтэй. x > 0.", params: [P("a", "Суурь a", 2, 4, 2), P("c", "log x = c: c", -1, 2, 2)],
    draw(v) { const x = v.a ** v.c, q = view(-7, 17, -5, 8.7); return { svg: q.s + q.graph((t) => t, "#94a3b8") + q.graph((t) => v.a ** t, "#ea580c") + q.graph((t) => Math.log(t) / Math.log(v.a), "#7c3aed", .005, 17) + q.mark(x, v.c), facts: F(["Цэг", `(${show(x, 3)}; ${show(v.c)})`], ["Тодорхойлогдох муж", "x > 0"], ["(1; 0) цэг", "ямагт дайрна"]) }; },
    task: (v) => ({ q: `y = log(суурь ${v.a}) x = ${show(v.c)} бол x = ? (бутархайгаар бичиж болно)`, a: v.a ** v.c, tol: 1e-4 }) };
  if (c.mode === "natural") return { hint: "e ≈ 2.718. ln(eˣ) = x, e^(ln x) = x.", params: [P("x", "x", -2, 3, 1)],
    draw(v) { const q = view(-6, 14, -4, 7.4); return { svg: q.s + q.graph((t) => t, "#94a3b8") + q.graph(Math.exp, "#ea580c") + q.graph(Math.log, "#7c3aed", .005, 14) + q.mark(v.x, Math.exp(v.x), "#ea580c") + q.mark(Math.exp(v.x), v.x, "#7c3aed"), facts: F([`e^${show(v.x)}`, show(Math.exp(v.x), 4)], [`ln(e^${show(v.x)})`, show(v.x)]) }; },
    task: (v) => pick([num(`ln(e^${show(v.x)}) = ?`, v.x), { q: `e^${show(v.x)} ≈ ? (2 орноор)`, a: Math.exp(v.x), tol: .011 }]) };
  return { hint: "180° = π радиан. y = A·sin(kx): далайц A, үе 2π/k.", params: [P("A", "Далайц A", 1, 4, 2), P("k", "k", 1, 4, 1), P("d", "Өнцөг (градус)", 0, 360, 90, 15)],
    draw(v) { const q = view(0, 6.5, -4.5, 4.5), x = rad(v.d); return { svg: q.s + q.graph((t) => v.A * Math.sin(v.k * t)) + q.mark(x, v.A * Math.sin(v.k * x)), facts: F(["Радиан", `${v.d}° = ${frac(v.d, 180)}π`], ["Үе", `2π/${v.k}`], ["y", show(v.A * Math.sin(v.k * x), 3)]) }; },
    task: (v) => pick([{ q: `${v.d}° хэдэн радиан вэ? π-ийн өмнөх коэффициентыг бич (бутархайгаар).`, a: v.d / 180, tol: 1e-3 }, num(`y = ${v.A}sin ${v.k}x функцийн хамгийн их утга?`, v.A)]) };
};

LABS.prob = (c) => {
  const dist = (v) => Array.from({ length: v.n + 1 }, (_, k) => comb(v.n, k) * (v.p / 10) ** k * (1 - v.p / 10) ** (v.n - k));
  const params = [P("n", "Туршилтын тоо n", 1, 10, 4), P("p", "Амжилтын магадлал (аравны)", 1, 9, 5), P("k", "k", 0, 10, 2)];
  const hint = { discrete: "Дискрет санамсаргүй хувьсагчийн магадлалуудын нийлбэр 1. Бином: P(X = k) = C(n, k)pᵏ(1−p)ⁿ⁻ᵏ.", mean: "Математик дундаж E(X) = Σxᵢpᵢ. Бином тархалтад E(X) = np.", variance: "Дисперс Var(X) = Σ(x − μ)²p. Бином тархалтад np(1 − p), стандарт хазайлт σ = √Var." }[c.mode];
  return { hint, params,
    draw(v) { const d = dist(v), p = v.p / 10, k = Math.min(v.k, v.n), w = 560 / d.length, top = Math.max(...d); return { svg: line(40, 310, 620, 310) + d.map((x, i) => rect(46 + i * w, 310 - x / top * 250, w - 12, x / top * 250, i === k ? "#db2777" : "#a78bfa", "none") + text(40 + i * w + w / 2, 334, i)).join("") + (c.mode === "discrete" ? "" : line(40 + (v.n * p + .5) * w, 40, 40 + (v.n * p + .5) * w, 310, "#16a34a", 3, 'stroke-dasharray="6 4"')), facts: F([`P(X = ${k})`, show(d[k], 4)], ["Σp", show(d.reduce((t, x) => t + x, 0), 4)], ["E(X) = np", show(v.n * p, 3)], ["Var(X)", show(v.n * p * (1 - p), 3)], ["σ", show(Math.sqrt(v.n * p * (1 - p)), 3)]) }; },
    task(v) { const p = v.p / 10, k = Math.min(v.k, v.n), head = `n = ${v.n}, p = ${show(p)}. `; return c.mode === "mean" ? num(`${head}E(X) = ?`, v.n * p) : c.mode === "variance" ? num(`${head}Var(X) = ?`, v.n * p * (1 - p)) : { q: `${head}P(X = ${k}) = ? (3 орноор)`, a: dist(v)[k], tol: .0015 }; } };
};

LABS.cplx = (c) => {
  const plane3 = (points, R = 8) => { const q = view(-R * 1.75, R * 1.75, -R, R); return q.s + points.map(([re, im, color, name]) => q.seg(0, 0, re, im, color) + q.mark(re, im, color, name)).join(""); };
  const one = [P("a", "a", -5, 5, 3), P("b", "b", -5, 5, 4)];
  const two = [...one, P("c", "c", -5, 5, 1), P("d", "d", -5, 5, -2)];
  const part = (re, im, q) => { const i = rnd(0, 1); return num(`${q} үр дүнгийн ${i ? "хуурмаг" : "бодит"} хэсэг?`, i ? im : re); };
  if (c.mode === "number") return { hint: "z = a + bi, i² = −1. Re z = a, Im z = b.", params: one,
    draw: (v) => ({ svg: plane3([[v.a, v.b, "#7c3aed", "z"]]), facts: F(["z", C(v.a, v.b)], ["Re z", show(v.a)], ["Im z", show(v.b)], ["Төрөл", v.b === 0 ? "бодит тоо" : v.a === 0 ? "цэвэр хуурмаг" : "комплекс"]) }),
    task: (v) => part(v.a, v.b, `z = ${C(v.a, v.b)}.`) };
  if (c.mode === "add") return { hint: "Бодит хэсгүүдийг тусад нь, хуурмаг хэсгүүдийг тусад нь нэмнэ. Вектор нэмэхтэй адил.", params: two,
    draw: (v) => ({ svg: plane3([[v.a, v.b, "#7c3aed", "z₁"], [v.c, v.d, "#ea580c", "z₂"], [v.a + v.c, v.b + v.d, "#16a34a", "z₁+z₂"]], 11), facts: F(["z₁ + z₂", C(v.a + v.c, v.b + v.d)], ["z₁ − z₂", C(v.a - v.c, v.b - v.d)]) }),
    task: (v) => part(v.a + v.c, v.b + v.d, `(${C(v.a, v.b)}) + (${C(v.c, v.d)})`) };
  const prod = (v) => [v.a * v.c - v.b * v.d, v.a * v.d + v.b * v.c];
  if (c.mode === "multiply") return { hint: "(a + bi)(c + di) = (ac − bd) + (ad + bc)i. Модулиуд үржиж, аргументууд нэмэгдэнэ.", params: two,
    draw: (v) => ({ svg: plane3([[v.a, v.b, "#7c3aed", "z₁"], [v.c, v.d, "#ea580c", "z₂"], [...prod(v), "#16a34a", "z₁z₂"]], 51), facts: F(["z₁·z₂", C(...prod(v))]) }),
    task: (v) => part(...prod(v), `(${C(v.a, v.b)})·(${C(v.c, v.d)})`) };
  if (c.mode === "equality") return { hint: "a + bi = c + di ⇔ a = c ба b = d.", params: [P("x", "x", -5, 5, 2), P("y", "y", -5, 5, 1), P("c", "Баруун талын бодит хэсэг", -9, 9, 5), P("d", "Баруун талын хуурмаг хэсэг", -9, 9, 3)],
    draw: (v) => ({ svg: plane3([[v.x + 1, 2 * v.y, "#7c3aed", "(x+1)+2yi"], [v.c, v.d, "#ea580c", "c+di"]], 11), facts: F(["Зүүн тал", C(v.x + 1, 2 * v.y)], ["Баруун тал", C(v.c, v.d)], ["Тэнцүү эсэх", v.x + 1 === v.c && 2 * v.y === v.d ? "тийм" : "үгүй"]) }),
    task: (v) => pick([num(`(x + 1) + 2yi = ${C(v.x + 1, 2 * v.y)} бол x = ?`, v.x), num(`(x + 1) + 2yi = ${C(v.x + 1, 2 * v.y)} бол y = ?`, v.y)]) };
  if (c.mode === "divide") return { hint: "Хуваарийн хосмогоор хүртвэр, хуваарийг үржүүлнэ.", params: [P("a", "a", -6, 6, 4), P("b", "b", -6, 6, 2), P("c", "c", -3, 3, 1), P("d", "d", -3, 3, 1)],
    draw(v) { const c0 = v.c === 0 && v.d === 0 ? 1 : v.c, n = c0 * c0 + v.d * v.d, re = v.a * c0 + v.b * v.d, im = v.b * c0 - v.a * v.d; return { svg: plane3([[v.a, v.b, "#7c3aed", "z₁"], [c0, v.d, "#ea580c", "z₂"], [re / n, im / n, "#16a34a", "z₁/z₂"]]), facts: F(["Хүртвэр", C(re, im)], ["Хуваарь", n], ["z₁/z₂", `${frac(re, n)} + (${frac(im, n)})i`]) }; },
    task(v) { const c0 = v.c === 0 && v.d === 0 ? 1 : v.c, n = c0 * c0 + v.d * v.d, i = rnd(0, 1); return { q: `(${C(v.a, v.b)}) / (${C(c0, v.d)}) -ийн ${i ? "хуурмаг" : "бодит"} хэсэг? (бутархайгаар)`, a: (i ? v.b * c0 - v.a * v.d : v.a * c0 + v.b * v.d) / n, tol: .006 }; } };
  if (c.mode === "conjugate") return { hint: "Хосмог z̄ = a − bi (бодит тэнхлэгийн хувьд тэгш хэм). |z| = √(a² + b²), z·z̄ = |z|².", params: one,
    draw: (v) => ({ svg: plane3([[v.a, v.b, "#7c3aed", "z"], [v.a, -v.b, "#ea580c", "z̄"]]), facts: F(["z̄", C(v.a, -v.b)], ["|z|", show(Math.hypot(v.a, v.b), 3)], ["z·z̄", v.a * v.a + v.b * v.b]) }),
    task: (v) => pick([{ q: `|${C(v.a, v.b)}| = ? (2 орноор)`, a: Math.hypot(v.a, v.b), tol: .011 }, num(`z = ${C(v.a, v.b)}. z·z̄ = ?`, v.a * v.a + v.b * v.b)]) };
  if (c.mode === "quadratic") return { hint: "D < 0 бол x = (−b ± i√(−D))/(2a): язгуурууд хосмог.", params: [P("m", "Язгуурын бодит хэсэг", -4, 4, -1), P("n", "Хуурмаг хэсэг", 1, 6, 2)],
    draw(v) { const b = -2 * v.m, cc = v.m * v.m + v.n * v.n; return { svg: plane3([[v.m, v.n, "#7c3aed", "x₁"], [v.m, -v.n, "#ea580c", "x₂"]]), facts: F(["Тэгшитгэл", `${poly2(1, b, cc)} = 0`], ["D", b * b - 4 * cc], ["Язгуурууд", `${show(v.m)} ± ${v.n}i`]) }; },
    task(v) { const e = poly2(1, -2 * v.m, v.m * v.m + v.n * v.n); return pick([num(`${e} = 0 тэгшитгэлийн язгуурын бодит хэсэг?`, v.m), num(`${e} = 0 тэгшитгэлийн дискриминант?`, -4 * v.n * v.n)]); } };
  return { hint: "z = r(cos θ + i sin θ). zⁿ = rⁿ(cos nθ + i sin nθ): эргэлт n дахин.", params: [P("R", "r", 1, 2, 2), P("a", "θ", 0, 330, 30, 15), P("n", "n", 1, 4, 3)],
    draw(v) { const pt = (k) => [v.R ** k * Math.cos(rad(k * v.a)), v.R ** k * Math.sin(rad(k * v.a))]; return { svg: plane3([[...pt(1), "#7c3aed", "z"], [...pt(v.n), "#16a34a", "zⁿ"]], v.R ** v.n * 1.15 + .5), facts: F(["z", C(r(pt(1)[0]), r(pt(1)[1]))], ["|zⁿ|", v.R ** v.n], ["arg zⁿ", `${(v.n * v.a) % 360}°`]) }; },
    task: (v) => pick([num(`r = ${v.R}, θ = ${v.a}°. |z${sup(v.n)}| = ?`, v.R ** v.n), num(`r = ${v.R}, θ = ${v.a}°. z${sup(v.n)}-ийн аргумент (0°–359°)?`, (v.n * v.a) % 360)]) };
};
