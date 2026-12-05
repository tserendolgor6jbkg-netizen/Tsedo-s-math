// Энгийн бичвэрээр хадгалсан математикийг сурах бичгийн бичиглэлээр (KaTeX) харуулна.
// Өгөгдөл болон хариу шалгалт өөрчлөгдөхгүй: зөвхөн дэлгэц дээрх харагдац.
(() => {
  "use strict";

  const CYR = "А-Яа-яЁёӨөҮү";
  const SUP = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "-", "⁼": "=", "⁽": "(", "⁾": ")",
    "ⁿ": "n", "ˣ": "x", "ᵃ": "a", "ᵇ": "b", "ᵏ": "k", "ᵐ": "m", "ᵖ": "p", "ᵗ": "t", "ʸ": "y", "ⁱ": "i", "ᶜ": "c", "ᵈ": "d", "ʳ": "r", "ˢ": "s", "ᵘ": "u", "ᵛ": "v", "ᶻ": "z", "ᵉ": "e", "ᶠ": "f", "ᵍ": "g" };
  const SUB = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9", "₊": "+", "₋": "-", "₌": "=", "₍": "(", "₎": ")",
    "ₐ": "a", "ₑ": "e", "ₒ": "o", "ₓ": "x", "ₕ": "h", "ₖ": "k", "ₗ": "l", "ₘ": "m", "ₙ": "n", "ₚ": "p", "ₛ": "s", "ₜ": "t", "ᵢ": "i", "ⱼ": "j", "ᵣ": "r", "ᵤ": "u", "ᵥ": "v" };
  const SYMBOLS = {
    "−": "-", "-": "-", "+": "+", "=": "=", "<": "<", ">": ">", "·": "\\cdot ", "⋅": "\\cdot ", "*": "\\cdot ", "×": "\\times ", "÷": "\\div ", "≤": "\\le ", "≥": "\\ge ",
    "≠": "\\ne ", "≈": "\\approx ", "≡": "\\equiv ", "∞": "\\infty ", "→": "\\to ", "←": "\\leftarrow ", "↔": "\\leftrightarrow ", "⇒": "\\Rightarrow ", "⇐": "\\Leftarrow ",
    "⇔": "\\Leftrightarrow ", "∈": "\\in ", "∉": "\\notin ", "∋": "\\ni ", "⊂": "\\subset ", "⊄": "\\not\\subset ", "⊆": "\\subseteq ", "⊃": "\\supset ", "∪": "\\cup ", "∩": "\\cap ",
    "∅": "\\varnothing ", "±": "\\pm ", "∓": "\\mp ", "…": "\\ldots ", "△": "\\triangle ", "∆": "\\Delta ", "▵": "\\triangle ", "∠": "\\angle ", "⊥": "\\perp ", "∥": "\\parallel ",
    "∼": "\\sim ", "~": "\\sim ", "≅": "\\cong ", "∀": "\\forall ", "∃": "\\exists ", "ℕ": "\\mathbb{N}", "ℤ": "\\mathbb{Z}", "ℚ": "\\mathbb{Q}", "ℝ": "\\mathbb{R}", "ℂ": "\\mathbb{C}",
    "α": "\\alpha ", "β": "\\beta ", "γ": "\\gamma ", "δ": "\\delta ", "ε": "\\varepsilon ", "θ": "\\theta ", "λ": "\\lambda ", "μ": "\\mu ", "π": "\\pi ", "ρ": "\\rho ", "σ": "\\sigma ",
    "τ": "\\tau ", "φ": "\\varphi ", "ϕ": "\\phi ", "ω": "\\omega ", "η": "\\eta ", "ξ": "\\xi ", "χ": "\\chi ", "ψ": "\\psi ", "ν": "\\nu ", "κ": "\\kappa ",
    "Δ": "\\Delta ", "Ω": "\\Omega ", "Φ": "\\Phi ", "Γ": "\\Gamma ", "Λ": "\\Lambda ", "Π": "\\Pi ", "Θ": "\\Theta ",
    "Σ": "\\sum ", "∑": "\\sum ", "∫": "\\int ", "∏": "\\prod ",
    ",": ",", ";": ";\\,", ":": ":", ".": ".", "?": "?", "%": "\\%", "#": "\\#", "&": "\\&", "$": "\\$", "✓": "\\checkmark ", "∎": "\\blacksquare ", "○": "\\circ ", "∘": "\\circ ", "□": "\\square ", "■": "\\blacksquare "
  };
  const VULGAR = { "½": "12", "⅓": "13", "⅔": "23", "¼": "14", "¾": "34", "⅕": "15", "⅖": "25", "⅗": "35", "⅘": "45", "⅙": "16", "⅚": "56", "⅛": "18", "⅜": "38", "⅝": "58", "⅞": "78" };
  const FUNCTIONS = ["arcsin", "arccos", "arctan", "arctg", "sin", "cos", "tan", "cot", "ctg", "tg", "log", "ln", "lg", "lim", "max", "min", "gcd", "mod"];
  const FUNCTION_TEX = { arctg: "\\operatorname{arctg}", ctg: "\\operatorname{ctg}", tg: "\\operatorname{tg}", mod: "\\bmod " };
  const UNITS = /^(km|m|cm|mm|dm|s|h|min|kg|g)$/;

  // ===== Үгчлэх =====
  function tokenize(source) {
    const tokens = [];
    const pattern = new RegExp(`(?<=[A-Za-z)\\]}²³ⁿ₀-₉])-[${CYR}]+|\\d+(?:\\.\\d+)?|sqrt|[A-Za-z]+|[${CYR}]+|[${Object.keys(SUP).join("")}]+|[${Object.keys(SUB).join("")}]+(?:\\/[${Object.keys(SUB).join("")}]+)?|\\s+|<=|>=|!=|->|=>|\\.\\.\\.|[\\s\\S]`, "g");
    for (const [value] of source.matchAll(pattern)) {
      if (/^\d/.test(value)) tokens.push({ kind: "num", value });
      else if (value === "sqrt") tokens.push({ kind: "root", value });
      else if (/^[A-Za-z]/.test(value)) {
        // "sinx", "2cosA" мэт залгаа бичлэгээс функцийн нэрийг салгана.
        const name = FUNCTIONS.find((item) => value.startsWith(item));
        if (name) {
          tokens.push({ kind: "func", value: name });
          if (value.length > name.length) tokens.push({ kind: "letters", value: value.slice(name.length) });
        } else tokens.push({ kind: "letters", value });
      } else if (new RegExp(`^-?[${CYR}]`).test(value)) tokens.push({ kind: "word", value });
      else if (SUP[value[0]]) tokens.push({ kind: "sup", value: [...value].map((c) => SUP[c]).join("") });
      else if (SUB[value[0]]) {
        const [top, bottom] = value.split("/").map((part) => [...part].map((c) => SUB[c]).join(""));
        tokens.push({ kind: "sub", value: bottom ? `\\frac{${top}}{${bottom}}` : top });
      }
      else if (/^\s/.test(value)) tokens.push({ kind: "space", value: " " });
      else if (value === "√") tokens.push({ kind: "root", value });
      else tokens.push({ kind: "sym", value });
    }
    return tokens;
  }

  const OPERATOR_TEX = { "<=": "\\le ", ">=": "\\ge ", "!=": "\\ne ", "->": "\\to ", "=>": "\\Rightarrow ", "...": "\\ldots " };
  const CLOSERS = [")", "]", "}"];

  // ===== Задлах: атомуудын жагсаалт (term=true бол бутархайн хүртвэр, хуваарьт орно) =====
  function parser(tokens) {
    let at = 0;
    const peek = (offset = 0) => tokens[at + offset];
    const isSym = (token, value) => token?.kind === "sym" && token.value === value;

    function sequence(stop) {
      const atoms = [];
      while (at < tokens.length) {
        const token = peek();
        if (stop && token.kind === "sym" && stop.includes(token.value)) {
          if (token.value !== "|" || (atoms.length && !atoms[atoms.length - 1].space)) break;
        }
        const atom = primary(atoms);
        if (atom) atoms.push(atom);
      }
      return atoms;
    }

    function group(open, stop) {
      const start = at;
      at += 1;
      const inner = sequence(stop);
      const close = peek();
      if (close && close.kind === "sym" && stop.includes(close.value) && (open !== "|" || inner.length)) {
        at += 1;
        return { term: true, group: { open, close: close.value, inner } };
      }
      at = start + 1;
      return null;
    }

    function literal(value) {
      const map = { "{": "\\{", "}": "\\}", "|": "\\,|\\,", "(": "(", ")": ")", "[": "[", "]": "]" };
      return { term: false, tex: map[value] };
    }

    // ^ ба _ тэмдгийн дараах аргумент
    function argument() {
      const token = peek();
      if (!token) return null;
      if (isSym(token, "(") || isSym(token, "{") || isSym(token, "[")) {
        const found = group(token.value, token.value === "{" ? ["}"] : [")", "]"]);
        return found ? emit(found.group.inner, true) : null;
      }
      let sign = "";
      if (isSym(token, "-") || isSym(token, "−") || isSym(token, "+")) { sign = token.value === "+" ? "+" : "-"; at += 1; }
      const next = peek();
      if (!next) return sign || null;
      at += 1;
      if (next.kind === "word") return `${sign}\\text{${next.value}}`;
      if (next.kind === "letters") return sign + (next.value.length > 2 ? `\\text{${next.value}}` : next.value);
      if (next.kind === "num") return sign + next.value;
      if (next.kind === "func") return `${sign}\\text{${next.value}}`;
      if (SYMBOLS[next.value]) return sign + SYMBOLS[next.value];
      at -= 1;
      return sign || null;
    }

    function script(atoms, mark, value) {
      let target = atoms[atoms.length - 1];
      if (!target || target.space) { target = { term: true, tex: "{}" }; atoms.push(target); }
      if (mark === "^") target.sup = (target.sup || "") + value;
      else target.sub = (target.sub || "") + value;
    }

    function root(index) {
      const token = peek();
      if (!token) return { term: false, tex: "\\surd " };
      let body = null;
      if (isSym(token, "(") || isSym(token, "[") || isSym(token, "{")) {
        const found = group(token.value, token.value === "{" ? ["}"] : [")", "]"]);
        if (found) body = [{ ...found, group: null, tex: emit(found.group.inner, true) }];
      } else {
        const inner = [];
        const first = primary(inner);
        if (first && first.term) {
          body = [first];
          while (peek() && (peek().kind === "sup" || peek().kind === "sub" || isSym(peek(), "^") || isSym(peek(), "_"))) primary(body);
        } else if (first) return { term: true, tex: `\\surd ${emit([first], true)}` };
      }
      if (!body) return { term: false, tex: "\\surd " };
      return { term: true, tex: `\\sqrt${index ? `[${index}]` : ""}{${emit(body, true)}}` };
    }

    // Дараагийн нэг атомыг уншина; зэрэг, индекс бол өмнөх атомд залгаад null буцаана.
    function primary(atoms) {
      const token = peek();
      if (!token) return null;
      if (token.kind === "space") { at += 1; return { space: true }; }
      if (token.kind === "num") { at += 1; return { term: true, tex: token.value, number: true }; }
      if (token.kind === "letters") { at += 1; return { term: true, tex: token.value, letters: token.value }; }
      if (token.kind === "word") { at += 1; return { term: true, tex: `\\text{${token.value}}` }; }
      if (token.kind === "func") {
        at += 1;
        return { term: true, tex: `${FUNCTION_TEX[token.value] || `\\${token.value}`} `, func: token.value };
      }
      if (token.kind === "root") { at += 1; return root(""); }
      if (token.kind === "sup") {
        at += 1;
        if (peek()?.kind === "root") { at += 1; return root(token.value); }
        script(atoms, "^", token.value);
        return null;
      }
      if (token.kind === "sub") { at += 1; script(atoms, "_", token.value); return null; }
      const value = token.value;
      if (value === "^" || value === "_") {
        at += 1;
        const arg = argument();
        if (arg === null) return { term: false, tex: value === "^" ? "\\hat{}" : "\\_" };
        script(atoms, value, arg);
        return null;
      }
      if (value === "(" || value === "[") return group(value, [")", "]"]) || literal(value);
      if (value === "{") return group(value, ["}"]) || literal(value);
      if (value === "|") return group(value, ["|"]) || literal(value);
      if (CLOSERS.includes(value)) { at += 1; return literal(value); }
      at += 1;
      if (value === "∫" && isSym(peek(), "[")) {
        // ∫[a→b] гэсэн бичлэгийн хязгаарыг интегралын доор, дээр байрлуулна.
        const back = at;
        const found = group("[", ["]"]);
        const limits = found && splitAtoms(found.group.inner, SYMBOLS["→"]);
        if (limits?.length === 2) return { term: false, tex: `\\int_{${emit(limits[0], true)}}^{${emit(limits[1], true)}}` };
        at = back;
      }
      if (value === "/") return { slash: true };
      if (VULGAR[value]) return { term: true, fraction: true, numeric: true, tex: `\\tfrac{${VULGAR[value][0]}}{${VULGAR[value][1]}}` };
      if (value === "∛" || value === "∜") return root(value === "∛" ? "3" : "4");
      if (value === "⌒") return { term: false, tex: "\\frown " };
      if (value === "'" || value === "′" || value === "’") { script(atoms, "^", "\\prime "); return null; }
      if (value === "!") { const target = atoms[atoms.length - 1]; if (target?.term) { target.after = `${target.after || ""}!`; return null; } return { term: false, tex: "!" }; }
      if (value === "°") { script(atoms, "^", "\\circ "); return null; }
      if (value === "̄" || value === "̅" || value === "⃗") {
        const target = atoms[atoms.length - 1];
        if (target?.term) { target.tex = `\\${value === "⃗" ? "vec" : "bar"}{${atomTex({ ...target, sup: "", sub: "" }, true)}}`; target.group = null; }
        return null;
      }
      if (OPERATOR_TEX[value]) return { term: false, tex: OPERATOR_TEX[value] };
      if ("ΔΩπθαβγφλμσ∞∅ℕℤℚℝℂΣ".includes(value)) return { term: true, tex: SYMBOLS[value] };
      return { term: false, tex: SYMBOLS[value] || (value === "\\" ? "\\backslash " : `\\text{${value}}`) };
    }

    return { all: () => sequence(null) };
  }

  // ===== TeX болгох =====
  const hasTall = (atoms) => atoms.some((atom) => atom.slash || atom.fraction || (atom.group && hasTall(atom.group.inner)));

  function splitAtoms(atoms, mark) {
    const parts = [[]];
    atoms.forEach((atom) => { if (atom.tex === mark) parts.push([]); else parts[parts.length - 1].push(atom); });
    return parts;
  }

  function groupTex(group, nested) {
    const { open, close, inner } = group;
    if (open === "{") {
      const rows = splitAtoms(inner, SYMBOLS[";"]);
      const relation = (row) => row.some((atom) => /^(=|<|>|\\le |\\ge )$/.test(atom.tex || ""));
      if (rows.length > 1 && rows.every(relation)) return `\\begin{cases}${rows.map((row) => emit(row, nested)).join("\\\\")}\\end{cases}`;
      return `\\{${emit(inner, nested)}\\}`;
    }
    if (open === "[") {
      const rows = inner.filter((atom) => !atom.space && atom.tex !== ",");
      if (rows.length > 1 && rows.every((atom) => atom.group?.open === "[" && !atom.sup && !atom.sub)) {
        return `\\begin{pmatrix}${rows.map((row) => splitAtoms(row.group.inner, ",").map((cell) => emit(cell, true)).join("&")).join("\\\\")}\\end{pmatrix}`;
      }
    }
    const body = emit(inner, nested);
    if (open === "|") return `\\left|${body}\\right|`;
    return hasTall(inner) ? `\\left${open}${body}\\right${close}` : `${open}${body}${close}`;
  }

  function atomTex(atom, nested) {
    let tex = atom.group ? groupTex(atom.group, nested) : atom.tex;
    if (atom.after) tex += atom.after;
    if (atom.sub) tex = `${tex}_{${atom.sub}}`;
    if (atom.sup) tex = `${tex}^{${atom.sup}}`;
    return tex;
  }

  // "sin x", "log_2 8" зэргийг бутархай дотор салгахгүй нэг гишүүн болгоно.
  function joinFunctions(atoms) {
    const result = [];
    for (let index = atoms.length - 1; index >= 0; index -= 1) {
      const atom = atoms[index];
      if (atom.func && atom.func !== "lim" && result.length) {
        const skip = result[0].space ? 1 : 0;
        const next = result[skip];
        if (next?.term) {
          result.splice(0, skip + 1, { term: true, tex: `${atomTex(atom, true)}{${atomTex(next, true)}}`, pieces: [atom, next] });
          continue;
        }
      }
      result.unshift(atom);
    }
    return result;
  }

  function fractions(atoms, nested) {
    const list = joinFunctions(atoms);
    for (let index = 0; index < list.length; index += 1) {
      if (!list[index].slash) continue;
      let start = index;
      while (start > 0 && list[start - 1].term) start -= 1;
      let end = index + 1;
      while (end < list.length && list[end].term) end += 1;
      const top = list.slice(start, index);
      const bottom = list.slice(index + 1, end);
      const unit = (side) => side.length === 1 && UNITS.test(side[0].letters || "");
      if (!top.length || !bottom.length || (unit(top) && unit(bottom))) { list[index] = { term: false, tex: "/" }; continue; }
      const strip = (side) => side.length === 1 && side[0].group?.open === "(" && !side[0].sup && !side[0].sub && !side[0].after
        ? emit(side[0].group.inner, true) : side.map((atom) => atomTex(atom, true)).join("");
      const fraction = { term: true, fraction: true, tex: `${nested ? "\\frac" : "\\dfrac"}{${strip(top)}}{${strip(bottom)}}`, numeric: top.every((a) => a.number) && bottom.every((a) => a.number) };
      list.splice(start, end - start, fraction);
      index = start;
    }
    return list;
  }

  function emit(atoms, nested) {
    const list = fractions(atoms, nested);
    let tex = "";
    list.forEach((atom, index) => {
      if (!atom.space) { tex += atomTex(atom, nested); return; }
      const before = list[index - 1];
      const after = list[index + 1];
      if (!before || !after) return;
      if (before.number && after.fraction && after.numeric) return; // холимог тоо: 1 9/16
      if (before.number && after.number) tex += "\\ ";
      else if (before.term && after.term) tex += "\\ ";
    });
    return tex;
  }

  function toTex(source) {
    return emit(parser(tokenize(source)).all(), false);
  }

  // ===== Өгүүлбэрээс математик хэсгийг ялгах =====
  const TEXT_RUN = new RegExp(`(?<![_${CYR}])(?<!_\\{[^}]{0,40})[${CYR}]+`, "g");
  const SPLIT = /\s*(?:[,;:]\s|\.(?=\s|$)|\?(?=\s|$)|\s[–—]\s|[«»“”"\n])\s*/g;
  const INTERVAL = /[\][][^\][(){}]{0,24};[^\][(){}]{0,24}[\][]/g;

  // Тусгаарлагчаар хуваана, гэхдээ хаалт, завсар доторх хэсгийг салгахгүй.
  function split(value) {
    const intervals = [...value.matchAll(INTERVAL)].map((match) => [match.index, match.index + match[0].length]);
    const pieces = [];
    let depth = 0;
    let scanned = 0;
    let start = 0;
    for (const match of value.matchAll(SPLIT)) {
      for (; scanned < match.index; scanned += 1) {
        if ("([{".includes(value[scanned])) depth += 1;
        else if (")]}".includes(value[scanned])) depth = Math.max(0, depth - 1);
      }
      if (depth || intervals.some(([from, to]) => match.index > from && match.index < to)) continue;
      pieces.push(value.slice(start, match.index), match[0]);
      start = match.index + match[0].length;
    }
    pieces.push(value.slice(start));
    return pieces;
  }
  const MARKS = /[=<>≤≥≠≈√∛½⅓⅔¼¾∫Σ∑^²³¹⁰⁴-⁹ⁿˣ⁻⁺₀-₉ₙₖₘ·×÷∞∪∩∈∉⊂⊆π±∓→⇒⇔°△∠⊥∥∅ℕℤℚℝℂαβγθλμσφωΔ|]|sqrt|\d\s?\/\s?[\dA-Za-z(√π]|[A-Za-z)²³ⁿ]\/|[A-Za-z0-9)\]]\s?[+−*]\s?[A-Za-z0-9(√]|[A-Za-z]\(|_[A-Za-z{А-Яа-яӨөҮү]|^[−-]?\(?[a-zA-Z]\)?$|\d[a-z]\b/;

  function isMath(part) {
    if (!MARKS.test(part)) return false;
    if (/https?:|www\.|@|\/\/|\.(pdf|pptx?|docx?|mp4|png|jpg)\b/i.test(part)) return false;
    if (/^[IVXLC]+([.\-–]\d+)*$/.test(part)) return false; // бүлгийн ром дугаар
    const words = part.match(/[A-Za-z]{4,}/g) || [];
    return words.every((word) => FUNCTIONS.some((name) => word.startsWith(name)) || word === "sqrt" || /^[A-Z]{4,6}$/.test(word));
  }

  // [{ text }] эсвэл [{ math, tex }] хэсгүүд
  const SCORE = /^\d+\/\d+$/;

  function segments(text) {
    const parts = [];
    const push = (value) => { if (value) parts.push({ text: value }); };
    let next = 0; // дараагийн кирилл үгийн байрлал
    function chunk(value, followedByWord) {
      const pieces = split(value);
      pieces.forEach((piece, index) => {
        if (index % 2) return push(piece);
        let lead = piece.match(/^\s*(?:[–—]\s*|[-.,;:!?]+(?=\s)\s*|\d{1,2}\)\s+)?/)[0];
        let core = piece.slice(lead.length);
        let tail = core.match(/(?:\s*[–—.,;:?!]+|\s+)?$/)[0];
        if (/^!+$/.test(tail)) tail = "";
        if (followedByWord && index === pieces.length - 1 && /-$/.test(core)) tail = "-";
        core = core.slice(0, core.length - tail.length);
        // "-ийн дараах" мэт залгаврын зураас математикт орохгүй.
        if (/^-/.test(core) && index === 0 && parts.length && lead === "" && !/^-\s*[\d(a-zA-Z√]/.test(core)) { lead = "-"; core = core.slice(1); }
        push(lead);
        const score = SCORE.test(core) && (/[Оо]ноо:?\s*$/.test(parts[parts.length - 1]?.text || "") || (followedByWord && index === pieces.length - 1 && /^\s*(оноо|зөв|сэдэв)/.test(text.slice(next))));
        if (core && !score && isMath(core)) parts.push({ math: core, tex: toTex(core) });
        else push(core);
        push(tail);
      });
    }
    let last = 0;
    for (const match of text.matchAll(TEXT_RUN)) {
      next = match.index;
      chunk(text.slice(last, match.index), true);
      push(match[0]);
      last = match.index + match[0].length;
    }
    chunk(text.slice(last), false);
    return parts;
  }

  // Томьёоны талбар бүхэлдээ математик: доторх цөөн монгол үгийг томьёоны бичвэр болгоно.
  function wholeFormula(text) {
    const words = text.match(new RegExp(`[${CYR}]{2,}`, "g")) || [];
    return words.length <= 4 && text.length <= 90 && isMath(text) ? [{ math: text, tex: toTex(text) }] : segments(text);
  }

  const cache = new Map();
  function renderTex(tex) {
    if (!cache.has(tex)) {
      let html = null;
      try { html = window.katex.renderToString(tex, { throwOnError: true, strict: "ignore" }); } catch { html = null; }
      cache.set(tex, html);
    }
    return cache.get(tex);
  }

  function fragment(text, formula) {
    const parts = formula ? wholeFormula(text) : segments(text);
    if (!parts.some((part) => part.math)) return null;
    const result = document.createDocumentFragment();
    let plain = "";
    let found = false;
    for (const part of parts) {
      const html = part.math ? renderTex(part.tex) : null;
      if (!html) { plain += part.math ?? part.text; continue; }
      if (plain) result.append(plain);
      plain = "";
      const span = document.createElement("span");
      span.className = "math";
      span.dataset.source = part.math;
      span.innerHTML = html;
      result.append(span);
      found = true;
    }
    if (plain) result.append(plain);
    return found ? result : null;
  }

  if (typeof module !== "undefined" && module.exports) { module.exports = { toTex, segments, wholeFormula }; return; }

  // ===== Дэлгэц дээр гарсан агуулгыг хөрвүүлэх =====
  // Зөвхөн хичээл, бодлогын агуулга: явц, онооны "3/5" мэт тоог бутархай болгохгүй.
  const SCOPE = ".formula-card, .glossary-card, .theory-topic, .lesson-article, .exercise-card, .chapter-game-card, .game-prompt, #gameResult, .chapter-game-question, .chapter-game-feedback, .daily-card, .test-question, .answer-review, .learning-error, .math-text";
  const SKIP = "svg, button, input, textarea, select, option, script, style, .math, .katex, .lesson-media-section, .lesson-media-item, .teacher-note, .lesson-source, .math-keys, .quiz-feedback > strong, .chapter-game-intro, .exercise-meta, .feature-kicker, .theory-index, .lesson-progress-pill, form.lesson-media-upload, table.criteria-table, #criteriaTable, [data-no-math]";

  // Хаалттай, нуугдсан хэсгийг нээх үед нь хөрвүүлнэ (хуудас удаашрахгүй).
  function hidden(element) {
    if (element.classList.contains("section-hidden")) return true;
    if (element.classList.contains("chapter-detail") && !element.closest(".chapter-card.expanded")) return true;
    return element.parentElement?.tagName === "DETAILS" && !element.parentElement.open && element.tagName !== "SUMMARY";
  }

  function decorate(root) {
    if (!root.isConnected || root.closest(SKIP)) return;
    for (let node = root; node && node !== document.body; node = node.parentElement) if (hidden(node)) return;
    const texts = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.ELEMENT_NODE) return node.matches(SKIP) || hidden(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.nodeValue.trim() && node.parentElement.closest(SCOPE)) texts.push(node);
    }
    for (const node of texts) {
      const replacement = fragment(node.nodeValue, node.parentElement.hasAttribute("data-formula"));
      if (!replacement) continue;
      const parent = node.parentElement;
      // flex, grid эцэгт хэсгүүд тусдаа багана болохоос сэргийлж нэг span дотор хийнэ.
      if (/flex|grid/.test(getComputedStyle(parent).display)) {
        const wrapper = document.createElement("span");
        wrapper.append(replacement);
        node.replaceWith(wrapper);
      } else node.replaceWith(replacement);
    }
  }

  const queue = new Set();
  let scheduled = false;
  function schedule(element) {
    queue.add(element);
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      const items = [...queue];
      queue.clear();
      items.forEach(decorate);
    });
  }

  function start() {
    if (!window.katex) return;
    new MutationObserver((records) => {
      for (const record of records) {
        const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
        if (target && !target.closest(".math")) schedule(target);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "open"] });
    schedule(document.body);
  }

  // Бичиж буй хариугаа сурах бичгийн бичиглэлээр урьдчилан харна.
  const preview = document.createElement("div");
  preview.className = "math-preview";
  preview.setAttribute("data-no-math", "");
  preview.setAttribute("aria-live", "polite");
  function showPreview(input) {
    const value = input.value.trim();
    const html = value && window.katex ? renderTex(toTex(value)) : null;
    if (!html || !MARKS.test(value)) { preview.remove(); return; }
    preview.innerHTML = `<span>Таны бичсэн:</span> ${html}`;
    const anchor = input.closest("label") || input;
    if (preview.previousElementSibling !== anchor) anchor.after(preview);
  }
  ["input", "focusin"].forEach((type) => document.addEventListener(type, (event) => {
    if (event.target.matches?.("input[data-math]")) showPreview(event.target);
  }));

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
