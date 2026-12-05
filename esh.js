/* Файлаас импортолсон ЭЕШ-ын шалгалт: жинхэнэ шалгалт, дасгал, үр дүн, багшийн шалгах хуудас.
   Нийтлэг туслахуудыг app.js-ээс window.tsedo-оор авна. */
(() => {
  "use strict";

  const { api, post, escapeHtml: esc, showToast } = window.tsedo;
  const section = document.querySelector("#eesh");
  const stage = document.querySelector("#eshStage");
  const STATUS_NAMES = { correct: "Зөв", partial: "Дутуу зөв", wrong: "Буруу", blank: "Хариулаагүй" };
  let state = null;   // нээлттэй дэлгэц: { view, ... }
  let timer = 0;
  let owner = "";
  let importOpen = false;

  const $ = (selector) => stage.querySelector(selector);
  const minutes = (seconds) => `${Math.floor(seconds / 60)} мин ${seconds % 60} сек`;
  const clock = (seconds) => {
    const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60, s = seconds % 60;
    return `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };
  const taskName = (task) => task.part === 1 ? `${task.id}-р асуулт` : `${task.id} асуулт`;
  const images = (urls, alt) => urls.map((url) => `<img class="esh-question-image" src="${esc(url)}" alt="${esc(alt)}">`).join("");
  const formulas = (urls) => urls.length ? `<details class="esh-formulas"><summary>📐 Томьёоны хуудас</summary>${images(urls, "Томьёоны хуудас")}</details>` : "";
  const storeKey = (id) => `eshx:${id}`;
  const stored = (id) => { try { return JSON.parse(localStorage.getItem(storeKey(id))); } catch { return null; } };
  const quizById = (id) => window.tsedo.eeshQuizzes().find((quiz) => quiz.id === id);

  function open(next) {
    window.clearInterval(timer);
    window.clearTimeout(state?.saveTimer);
    state = next;
    owner = window.tsedo.userId();
    section.classList.add("esh-open");
    if (window.location.hash !== "#eesh") window.location.hash = "#eesh";
  }

  function close(reload = true) {
    window.clearInterval(timer);
    window.clearTimeout(state?.saveTimer);
    state = null;
    stage.innerHTML = "";
    section.classList.remove("esh-open");
    if (reload) window.tsedo.reloadEesh();
  }

  function show(html) {
    stage.innerHTML = html;
    window.scrollTo({ top: 0 });
  }

  // ================================================================ жагсаалтын карт

  function card(quiz, teacher) {
    const parts = `${quiz.duration_minutes} минут – ${quiz.question_count} асуулт – ${quiz.max_points} оноо`;
    const button = (action, label, style = "filter-button") => `<button class="${style}${style === "primary-button" ? " action-button" : ""}" type="button" data-esh="${action}" data-id="${esc(quiz.id)}">${label}</button>`;
    const result = quiz.result;
    const score = result ? `<span class="eesh-done">Сүүлийн дүн: ${result.points_earned}/${result.max_points} – ${result.approximate ? "≈ " : ""}${result.scaled} / 800</span>` : "";
    let actions = "";
    if (teacher) {
      const badge = quiz.published ? `<b class="esh-badge on">Нийтэлсэн</b>` : `<b class="esh-badge off">Нийтлээгүй – сурагчид харагдахгүй</b>`;
      const warn = quiz.problem_count ? `<b class="esh-badge warn">${quiz.problem_count} асуудал шалгах</b>` : "";
      actions = `${badge}${warn}
        <span class="view-only esh-actions">${button("intro", "Туршиж үзэх: шалгалт")}${button("practice", "Туршиж үзэх: дасгал")}${result ? button("result", "Миний туршилтын дүн") : ""}</span>
        <span class="manage-only esh-actions">${button("review", "Шалгах, засах", "primary-button")}${quiz.can_delete ? button(quiz.published ? "unpublish" : "publish", quiz.published ? "Сурагчаас нуух" : "Нийтлэх") : ""}
          ${quiz.can_delete ? `<label class="esh-limit">Шалгалт өгөх удаа<select data-esh-limit="${esc(quiz.id)}">${[1, 2, 3, 5, 10].concat([1, 2, 3, 5, 10].includes(quiz.attempt_limit) ? [] : [quiz.attempt_limit]).map((n) => `<option value="${n}"${n === quiz.attempt_limit ? " selected" : ""}>${n}</option>`).join("")}</select></label>` : ""}
          <button class="filter-button" type="button" data-eesh-results="${esc(quiz.id)}">Нэгдсэн дүн харах</button><a class="filter-button" href="/api/teacher/eesh/pdf-quizzes/${esc(quiz.id)}/results.xlsx">Дүн татах (.xlsx)</a>
          ${quiz.can_delete ? `<button class="filter-button lesson-media-delete" type="button" data-eesh-delete="${esc(quiz.id)}">Устгах</button>` : ""}</span>`;
    } else {
      const exam = quiz.status === "in_progress" ? button("start", "⏱ Шалгалтаа үргэлжлүүлэх", "primary-button")
        : quiz.status === "expired" ? button("finish", "Үр дүн гаргах", "primary-button")
        : quiz.can_start ? button("intro", quiz.status === "done" ? "📝 Дахин шалгалт өгөх" : "📝 Жинхэнэ ЭЕШ", "primary-button")
        : `<span class="eesh-expired">Шалгалт өгөх эрх дууссан</span>`;
      actions = `${score}${exam}${quiz.status === "in_progress" || quiz.status === "expired" ? "" : button("practice", "✏️ Дасгал")}${result ? button("result", "Үр дүн, алдаагаа харах") : ""}`;
    }
    return `<article class="eesh-pdf-card esh-card"><div><strong>${esc(quiz.variant)} хувилбар</strong><span>${parts}</span><small>${esc(quiz.source)}</small></div><div class="eesh-pdf-actions">${actions}</div></article>`;
  }

  // ================================================================ зааварчилгаа

  function intro(quiz) {
    open({ view: "intro", quiz });
    const left = Math.max(0, quiz.attempt_limit - quiz.attempts_used);
    show(`<div class="platform-card esh-intro"><button class="filter-button" type="button" data-esh="close">← Жагсаалт</button>
      <h3>ЭЕШ ${quiz.year} – ${esc(quiz.variant)} хувилбар: жинхэнэ шалгалт</h3>
      <div class="esh-facts"><div><span>Хугацаа</span><strong>${quiz.duration_minutes} минут</strong></div><div><span>Асуулт</span><strong>${quiz.question_count}</strong></div><div><span>Нийт оноо</span><strong>${quiz.max_points}</strong></div>${window.tsedo.isTeacher() ? "" : `<div><span>Үлдсэн эрх</span><strong>${left} удаа</strong></div>`}</div>
      <div class="table-wrap"><table><thead><tr><th>Хэсэг</th><th>Асуулт</th><th>Оноо</th></tr></thead><tbody>${quiz.parts.map((p) => `<tr><td>${esc(p.name)}</td><td>${p.questions}</td><td>${p.points}</td></tr>`).join("")}</tbody></table></div>
      <ul class="esh-rules"><li>“Эхлэх” дармагц хугацаа явж эхэлнэ. Зогсоох боломжгүй, хуудсаа хаасан ч үргэлжилнэ.</li>
        <li>Асуултуудын хооронд чөлөөтэй шилжинэ. Эргэлзсэнээ “Дараа шалгах” гэж тэмдэглэнэ.</li>
        <li>Хариулт бүр автоматаар хадгалагдана. Интернэт тасарвал энэ төхөөрөмж дээр хадгалаад, холбогдмогц илгээнэ.</li>
        <li>Хугацаа дуусахад шалгалт өөрөө илгээгдэнэ. Зөв хариу, оноо зөвхөн дууссаны дараа харагдана.</li>
        <li>II хэсгийн нүд бүрт нэг цифр эсвэл “-” тэмдэг сонгоно. Бүлэг нүд бүгд зөв байвал оноо өгнө.</li></ul>
      <button class="primary-button action-button esh-start" type="button" data-esh="start" data-id="${esc(quiz.id)}">Эхлэх ▶</button><small>${esc(quiz.source)}</small></div>`);
  }

  // ================================================================ асуулт ба самбар (шалгалт, дасгал)

  const filled = (task) => task.cells.filter((label) => state.answers[label]).length;

  function boardClass(task) {
    if (state.view === "practice") {
      const done = state.checked[task.id];
      if (done) return done.status === "correct" ? "right" : "wrong";
    } else if (state.flags.has(task.id)) return "flagged";
    const count = filled(task);
    return count === task.cells.length ? "answered" : count ? "partial" : "";
  }

  function board() {
    const group = (part, name) => {
      const mine = state.paper.tasks.filter((task) => task.part === part);
      return mine.length ? `<h5>${name}</h5><div class="esh-grid part-${part}">${mine.map((task) => {
        const index = state.paper.tasks.indexOf(task);
        return `<button type="button" class="${boardClass(task)}${index === state.index ? " current" : ""}" data-esh-go="${index}" aria-label="${esc(taskName(task))}">${esc(task.id)}</button>`;
      }).join("")}</div>` : "";
    };
    const legend = state.view === "practice"
      ? `<span class="right">Зөв</span><span class="wrong">Алдсан</span><span class="answered">Сонгосон</span><span>Бодоогүй</span>`
      : `<span class="answered">Хариулсан</span><span class="partial">Дутуу</span><span class="flagged">Дараа шалгах</span><span>Хариулаагүй</span>`;
    return `${group(1, "I хэсэг")}${group(2, "II хэсэг")}<div class="esh-legend">${legend}</div>`;
  }

  function controls(task) {
    const feedback = state.view === "practice" ? state.checked[task.id] : null;
    const locked = Boolean(feedback) || state.locked;
    if (task.part === 1) {
      const label = task.cells[0];
      const expected = feedback?.cells[0].expected;
      return `<div class="esh-choices" role="group" aria-label="Хариултын сонголт">${state.paper.choices.map((choice) => {
        const picked = state.answers[label] === choice;
        const mark = !feedback ? "" : choice === expected ? " right" : picked ? " wrong" : "";
        return `<button type="button" class="${picked ? "picked" : ""}${mark}" aria-pressed="${picked}" data-esh-choice="${choice}"${locked ? " disabled" : ""}>${choice}</button>`;
      }).join("")}</div>`;
    }
    return `<div class="esh-cells">${task.cells.map((label, index) => {
      const letter = label.slice(task.id.length);
      const result = feedback?.cells[index];
      const options = ["", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "-"];
      return `<label class="${result ? (result.correct ? "right" : "wrong") : ""}"><span>${esc(letter)}</span><select data-esh-cell="${esc(label)}" aria-label="${esc(task.id)} асуултын ${esc(letter)} нүд"${locked ? " disabled" : ""}>${options.map((value) => `<option value="${value}"${(state.answers[label] || "") === value ? " selected" : ""}>${value || "–"}</option>`).join("")}</select>${result && !result.correct ? `<small>зөв: ${esc(result.expected)}</small>` : ""}</label>`;
    }).join("")}</div><small class="esh-hint">Нүд бүрт нэг цифр эсвэл “-” тэмдэг сонгоно.</small>`;
  }

  function feedbackBox(task) {
    const feedback = state.checked[task.id];
    if (!feedback) return `<button class="primary-button action-button" type="button" data-esh="check"${filled(task) ? "" : " disabled"}>Шалгах ✓</button>`;
    const expected = task.part === 1 ? `Зөв хариу: <b>${esc(feedback.cells[0].expected)}</b>` : `Зөв хариу: <b>${feedback.cells.map((c) => `${esc(c.label.slice(task.id.length))}=${esc(c.expected)}`).join(", ")}</b>`;
    const why = feedback.cells.map((c) => c.explanation).filter(Boolean).join(" ");
    return `<div class="esh-feedback ${feedback.status === "correct" ? "right" : "wrong"}" role="status"><strong>${STATUS_NAMES[feedback.status]} – ${feedback.points_earned}/${feedback.points_max} оноо</strong><p>${expected}</p>${why ? `<p>${esc(why)}</p>` : ""}</div>`;
  }

  function renderQuestion(scroll = false) {
    const task = state.paper.tasks[state.index];
    const exam = state.view === "exam";
    $("#eshQuestion").innerHTML = `<div class="esh-question-head"><h4>${esc(taskName(task))} <small>${task.points} оноо</small></h4>${exam ? `<label class="esh-flag"><input type="checkbox" data-esh-flag${state.flags.has(task.id) ? " checked" : ""}${state.locked ? " disabled" : ""}> 🚩 Дараа шалгах</label>` : ""}</div>
      <div class="esh-paper-image">${images(task.images, taskName(task))}</div><span class="esh-zoom-hint">Зургийг томруулахын тулд дарна уу.</span>
      ${controls(task)}
      ${exam ? "" : feedbackBox(task)}
      <div class="esh-nav"><button class="filter-button" type="button" data-esh-go="${state.index - 1}"${state.index ? "" : " disabled"}>← Өмнөх</button><span>${state.index + 1} / ${state.paper.tasks.length}</span><button class="filter-button" type="button" data-esh-go="${state.index + 1}"${state.index < state.paper.tasks.length - 1 ? "" : " disabled"}>Дараах →</button></div>`;
    renderBoard();
    if (scroll) $("#eshQuestion").scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function renderBoard() {
    $("#eshBoard").innerHTML = board();
    const summary = $("#eshSummary");
    if (!summary) return;
    if (state.view === "exam") {
      const done = state.paper.tasks.filter((task) => filled(task) === task.cells.length).length;
      summary.textContent = `Хариулсан ${done} / ${state.paper.tasks.length}`;
    } else {
      const done = Object.values(state.checked);
      const earned = done.reduce((sum, item) => sum + item.points_earned, 0);
      const possible = done.reduce((sum, item) => sum + item.points_max, 0);
      summary.textContent = `Шалгасан ${done.length} / ${state.paper.tasks.length} – ${earned} / ${possible} оноо`;
    }
  }

  function workLayout(bar) {
    show(`<div class="esh-work">${bar}<div class="esh-banner" id="eshBanner" role="alert" hidden></div>
      <div class="esh-columns"><div class="platform-card" id="eshQuestion"></div>
      <aside class="platform-card esh-side"><div id="eshBoard"></div>${formulas(state.paper.formulas)}</aside></div>
      <small class="esh-source">${esc(state.paper.source)}</small></div>`);
    renderQuestion();
  }

  function preload(paper) {
    // Интернэт тасарсан ч асуултууд харагдах боломж олгоно
    [...paper.tasks.flatMap((task) => task.images), ...paper.formulas].forEach((url) => { new Image().src = url; });
  }

  function go(index) {
    if (index < 0 || index >= state.paper.tasks.length) return;
    state.index = index;
    renderQuestion(window.innerWidth < 900);
  }

  function answer(label, value) {
    if (value) state.answers[label] = value;
    else delete state.answers[label];
    if (state.view === "exam") changed();
  }

  // ================================================================ жинхэнэ шалгалт

  async function startExam(id) {
    try {
      beginExam(await post(`/api/eesh/pdf-quizzes/${id}/start`, {}));
    } catch (error) {
      showToast(error.message);
      close();
    }
  }

  function beginExam(paper) {
    const local = stored(paper.attempt_id);
    const answers = local?.dirty ? local.answers : paper.answers;
    const flags = local?.dirty ? local.flags : paper.flags;
    open({ view: "exam", paper, answers: { ...answers }, flags: new Set(flags), index: 0, rev: 0, dirty: Boolean(local?.dirty),
      offset: Date.parse(paper.server_now) - Date.now(), end: Date.parse(paper.expires_at), warned: new Set(), locked: false });
    workLayout(`<div class="esh-bar"><strong class="esh-bar-title">${esc(paper.title)}</strong><div class="esh-timer" id="eshTimer" role="timer" aria-label="Үлдсэн хугацаа">--:--</div><span id="eshSummary"></span><span class="esh-save" id="eshSave" aria-live="polite">Хадгалагдсан ✓</span><button class="primary-button action-button" type="button" data-esh="submit">Илгээх</button></div>`);
    preload(paper);
    if (state.dirty) save();
    tick();
    if (!state.locked) timer = window.setInterval(tick, 500);
  }

  const remaining = () => Math.max(0, Math.ceil((state.end - (Date.now() + state.offset)) / 1000));

  function banner(text, level = "warn") {
    const box = $("#eshBanner");
    if (!box) return;
    box.hidden = false;
    box.className = `esh-banner ${level}`;
    box.textContent = text;
  }

  function tick() {
    if (state?.view !== "exam") return;
    const seconds = remaining();
    const box = $("#eshTimer");
    box.textContent = clock(seconds);
    box.classList.toggle("low", seconds <= 600);
    box.classList.toggle("critical", seconds <= 60);
    const total = state.paper.duration_minutes * 60;
    for (const [limit, text] of [[600, "10 минут үлдлээ."], [60, "1 минут үлдлээ! Хариултаа шалгаарай."]]) {
      if (seconds > 0 && seconds <= limit && total >= limit && !state.warned.has(limit)) {
        state.warned.add(limit);
        // 1 минутын дотор орвол 10 минутын сануулгыг давхар харуулахгүй
        if (limit === 600 && seconds <= 60) continue;
        banner(`⏰ ${text}`, limit === 60 ? "critical" : "warn");
        showToast(text);
      }
    }
    if (!seconds) {
      window.clearInterval(timer);
      state.locked = true;
      renderQuestion();
      banner("Хугацаа дууслаа. Хариултыг автоматаар илгээж байна…", "critical");
      submit(true);
    }
  }

  function keep() {
    localStorage.setItem(storeKey(state.paper.attempt_id), JSON.stringify({ answers: state.answers, flags: [...state.flags], dirty: state.dirty }));
  }

  function changed() {
    state.rev += 1;
    state.dirty = true;
    keep();
    $("#eshSave").textContent = "Хадгалж байна…";
    window.clearTimeout(state.saveTimer);
    state.saveTimer = window.setTimeout(save, 600);
  }

  async function save() {
    const current = state;
    if (current?.view !== "exam" || current.locked || !current.dirty) return;
    if (current.saving) {
      current.saveTimer = window.setTimeout(save, 600);
      return;
    }
    current.saving = true;
    const rev = current.rev;
    try {
      await post(`/api/eesh/pdf-attempts/${current.paper.attempt_id}/save`, { answers: current.answers, flags: [...current.flags] });
      if (state !== current) return;
      current.dirty = current.rev !== rev;
      keep();
      $("#eshSave").textContent = current.dirty ? "Хадгалж байна…" : "Хадгалагдсан ✓";
      $("#eshSave").classList.remove("offline");
      if (current.dirty) current.saveTimer = window.setTimeout(save, 600);
    } catch (error) {
      if (state !== current) return;
      if (/дууссан/.test(error.message)) {
        showResult(current.paper.attempt_id);
        return;
      }
      $("#eshSave").textContent = "⚠ Холболтгүй – энэ төхөөрөмжид хадгалсан";
      $("#eshSave").classList.add("offline");
      current.saveTimer = window.setTimeout(save, 5000);
    } finally {
      current.saving = false;
    }
  }

  async function submit(auto) {
    const current = state;
    if (current?.view !== "exam" || current.submitting) return;
    if (!auto) {
      const missing = current.paper.tasks.filter((task) => filled(task) < task.cells.length).length;
      const marked = current.flags.size ? `\n“Дараа шалгах” тэмдэглэсэн ${current.flags.size} асуулт байна.` : "";
      const question = missing ? `Хариулаагүй ${missing} асуулт байна. Илгээх үү?` : "Бүх асуултад хариулсан байна. Илгээх үү?";
      if (!window.confirm(`${question}${marked}`)) return;
    }
    current.submitting = true;
    window.clearTimeout(current.saveTimer);
    try {
      await post(`/api/eesh/pdf-attempts/${current.paper.attempt_id}/submit`, { answers: current.answers });
      localStorage.removeItem(storeKey(current.paper.attempt_id));
      showToast(auto ? "Хугацаа дууссан тул шалгалт автоматаар илгээгдлээ." : "Шалгалт илгээгдлээ.");
      if (state === current) showResult(current.paper.attempt_id);
    } catch (error) {
      current.submitting = false;
      if (state !== current) return;
      current.dirty = true;
      keep();
      if (current.locked) {
        banner("Хугацаа дууслаа. Илгээж чадсангүй: хариулт энэ төхөөрөмж дээр хадгалагдсан, холбогдмогц автоматаар илгээнэ. Хуудсаа бүү хаа.", "critical");
        current.saveTimer = window.setTimeout(() => submit(true), 5000);
      } else {
        showToast(`Илгээж чадсангүй: ${error.message} Дахин оролдоно уу.`);
        current.saveTimer = window.setTimeout(save, 5000);
      }
    }
  }

  async function finishExpired(id) {
    try {
      const paper = await post(`/api/eesh/pdf-quizzes/${id}/start`, {});
      const local = stored(paper.attempt_id);
      await post(`/api/eesh/pdf-attempts/${paper.attempt_id}/submit`, local?.dirty ? { answers: local.answers } : {});
      localStorage.removeItem(storeKey(paper.attempt_id));
      showResult(paper.attempt_id);
    } catch (error) {
      showToast(error.message);
      window.tsedo.reloadEesh();
    }
  }

  // ================================================================ дасгал

  async function practice(id, reset = false) {
    try {
      const paper = await post(`/api/eesh/pdf-quizzes/${id}/practice`, reset ? { reset: true } : {});
      const first = paper.tasks.findIndex((task) => !paper.checked[task.id]);
      open({ view: "practice", paper, answers: { ...paper.answers }, checked: paper.checked, flags: new Set(), index: Math.max(0, first), locked: false });
      workLayout(`<div class="esh-bar practice"><button class="filter-button" type="button" data-esh="close">← Жагсаалт</button><strong class="esh-bar-title">${esc(paper.title)} – дасгал (хугацаагүй)</strong><span id="eshSummary"></span><button class="filter-button" type="button" data-esh="reset" data-id="${esc(paper.quiz_id)}">Шинээр эхлэх ↻</button></div>`);
    } catch (error) {
      showToast(error.message);
    }
  }

  async function check() {
    const current = state;
    const task = current.paper.tasks[current.index];
    const answers = Object.fromEntries(task.cells.filter((label) => current.answers[label]).map((label) => [label, current.answers[label]]));
    try {
      const result = await post(`/api/eesh/practice/${current.paper.practice_id}/check`, { task: task.id, answers });
      if (state !== current) return;
      current.checked[task.id] = result.task;
      renderQuestion();
    } catch (error) {
      showToast(error.message);
    }
  }

  // ================================================================ үр дүн

  function scaleLine(value) {
    const at = (score) => `${(score - 200) / 6}%`;
    return `<div class="esh-scale-line" role="img" aria-label="200-аас 800 хүртэлх хэмжээс дээр таны оноо ${value}, дундаж орчим 500"><div class="esh-scale-track"></div>
      <i class="mid" style="left:${at(500)}"><span>≈ 500</span></i><i class="me" style="left:${at(value)}"><span>Та: ${value}</span></i>
      <div class="esh-scale-ends"><span>200</span><span>800</span></div></div>`;
  }

  function resultQuestion(question, quiz) {
    const missed = question.status !== "correct";
    const list = (field) => question.part === 1 ? esc(question.cells[0][field] || "—")
      : question.cells.map((c) => `${esc(c.label.slice(question.id.length))}=${esc(c[field] || "—")}`).join(", ");
    const why = question.cells.map((c) => c.explanation).filter(Boolean).join(" ");
    return `<details class="esh-review ${question.status}" data-status="${question.status}" data-task="${esc(question.id)}"><summary><b>${esc(question.id)}</b><span>${STATUS_NAMES[question.status]}</span><small>${question.points_earned}/${question.points_max} оноо</small></summary>
      <div class="esh-review-body"><div class="esh-paper-image">${question.images.map((url) => `<img class="esh-question-image" loading="lazy" src="${esc(url)}" alt="${esc(question.id)} асуулт">`).join("")}</div>
      <div class="esh-answer"><p>Таны хариулт: <b>${list("answer")}</b></p><p>Зөв хариулт: <b class="esh-expected">${list("expected")}</b></p>${why ? `<p>Тайлбар: ${esc(why)}</p>` : ""}</div>
      ${missed ? `<button class="filter-button" type="button" data-esh="redo" data-task="${esc(question.id)}">🔁 Дахин бодох</button><div class="esh-redo"></div>` : ""}</div></details>`;
  }

  async function showResult(id) {
    window.clearInterval(timer);
    try {
      const data = await api(`/api/eesh/pdf-attempts/${id}/result`);
      localStorage.removeItem(storeKey(id));
      open({ view: "result", data });
      const missed = data.questions.filter((q) => q.status !== "correct").length;
      const topics = data.topics.length
        ? `<div class="table-wrap"><table><thead><tr><th>Сэдэв</th><th>Зөв</th><th>Алдсан, хоосон</th><th>Оноо</th></tr></thead><tbody>${data.topics.map((t) => `<tr><td>${esc(t.topic)}</td><td>${t.correct}</td><td>${t.wrong}</td><td>${t.points_earned} / ${t.points_max}</td></tr>`).join("")}</tbody></table></div>`
        : `<p class="class-meta">Энэ хувилбарын асуултуудад сэдэв заагаагүй байна.</p>`;
      show(`<div class="esh-result"><button class="filter-button" type="button" data-esh="close">← Жагсаалт</button>
        <div class="platform-card"><h3>${esc(data.title)} – үр дүн</h3>
          <div class="esh-scores"><div class="esh-raw"><span>Анхны оноо</span><strong>${data.points_earned} / ${data.points_possible}</strong><small>${data.percentage}% – ${esc(data.level)} түвшин (${esc(data.level_label)})</small></div>
          <div class="esh-big"><span>Хэмжээст оноо (200–800)</span><strong>${data.approximate ? "≈ " : ""}${data.scaled}</strong><small>Зарцуулсан хугацаа: ${minutes(data.seconds_spent)}</small></div></div>
          ${scaleLine(data.scaled)}
          <p class="esh-basis"><b>${esc(data.scale_source)}</b></p><p class="class-meta">${esc(data.scale_note)}</p></div>
        <div class="platform-card"><h3>Хэсэг, сэдвээр</h3><div class="table-wrap"><table><thead><tr><th>Хэсэг</th><th>Авсан оноо</th><th>Нийт оноо</th></tr></thead><tbody>${data.parts.map((p) => `<tr><td>${esc(p.name)}</td><td>${p.earned}</td><td>${p.points}</td></tr>`).join("")}</tbody></table></div>${topics}</div>
        <div class="platform-card"><h3>Асуулт бүрээр</h3><div class="esh-filter-row"><button class="filter-button active" type="button" data-esh="filter" data-show="missed">Алдсан, хоосон (${missed})</button><button class="filter-button" type="button" data-esh="filter" data-show="all">Бүх асуулт (${data.questions.length})</button></div>
          <p class="class-meta">Асуултын мөрийг дарж зураг, өөрийн хариулт, зөв хариултыг харна. “Дахин бодох” нь дүнд нөлөөлөхгүй.</p>
          ${formulas(data.formulas)}<div id="eshReviewList" data-show="missed">${data.questions.map((q) => resultQuestion(q, data)).join("")}</div>${missed ? "" : `<p class="empty-state">Алдсан асуулт алга. Маш сайн!</p>`}</div>
        <small class="esh-source">${esc(data.source)}</small></div>`);
    } catch (error) {
      showToast(error.message);
      close();
    }
  }

  // Алдсан асуултыг хариуг нь нуугаад дахин бодуулна (юу ч хадгалахгүй)
  function redo(button) {
    const question = state.data.questions.find((q) => q.id === button.dataset.task);
    const holder = button.closest(".esh-review-body");
    holder.querySelector(".esh-answer").hidden = true;
    button.hidden = true;
    const box = holder.querySelector(".esh-redo");
    const control = question.part === 1
      ? `<div class="esh-choices">${state.data.choices.map((choice) => `<button type="button" data-esh="redo-pick" data-task="${esc(question.id)}" data-value="${choice}">${choice}</button>`).join("")}</div>`
      : `<div class="esh-cells">${question.cells.map((c) => `<label><span>${esc(c.label.slice(question.id.length))}</span><input maxlength="1" autocomplete="off" data-redo="${esc(c.label)}"></label>`).join("")}</div><button class="primary-button action-button" type="button" data-esh="redo-check" data-task="${esc(question.id)}">Шалгах ✓</button>`;
    box.innerHTML = `${control}<p class="esh-redo-note" role="status"></p><button class="inline-button" type="button" data-esh="redo-show">Зөв хариуг харах</button>`;
  }

  function redoVerdict(button, right) {
    const holder = button.closest(".esh-review-body");
    const note = holder.querySelector(".esh-redo-note");
    note.textContent = right ? "✅ Одоо зөв боллоо!" : "❌ Буруу байна. Дахин оролдоорой.";
    note.className = `esh-redo-note ${right ? "right" : "wrong"}`;
    if (right) holder.querySelector(".esh-answer").hidden = false;
  }

  // ================================================================ багш: импорт, шалгах, нийтлэх

  async function importPanel() {
    const host = document.querySelector("#eshImports");
    if (!host || !window.tsedo.isTeacher()) return;
    try {
      const list = (await api("/api/teacher/eesh/imports")).imports;
      if (!host.isConnected) return;
      const tools = `<div class="platform-card esh-tools"><button class="primary-button action-button" type="button" data-esh="report">📊 ЭЕШ-ын тайлан</button><button class="filter-button" type="button" data-esh="config">⚙️ 200–800 хөрвүүлэлтийн тохиргоо</button></div>`;
      if (!list.length) { host.innerHTML = tools; return; }
      const waiting = list.filter((item) => !item.uploaded && !item.quiz_id).length;
      const years = [...new Set(list.map((item) => item.year))].sort((a, b) => b - a);
      host.innerHTML = `${tools}<details class="platform-card create-class-box"${importOpen ? " open" : ""}><summary>📥 Файлаас бэлтгэсэн ЭЕШ-ын хувилбарууд (${list.filter((i) => i.quiz_id).length} / ${list.length} оруулсан)</summary>
        <p class="class-meta">“Оруулах” дарахад хувилбар нийтлэгдээгүй байдлаар орно. Шалгаад “Нийтлэх” дарсны дараа л сурагчид харна. Дахин оруулахад давхардахгүй, гараар зассан утга хэвээр үлдэнэ.</p>
        ${waiting ? `<button class="filter-button" type="button" data-esh="import-all">Үлдсэн ${waiting} хувилбарыг бүгдийг оруулах</button>` : ""}
        ${years.map((year) => `<div class="esh-import-year"><b>${year}</b>${list.filter((i) => i.year === year).map((item) => item.uploaded
          ? `<span class="esh-import">${item.variant}: PDF-ээр оруулсан (хэвээр)</span>`
          : `<span class="esh-import">${item.variant}: ${item.total} оноо${item.issues ? `, <em>${item.issues} тэмдэглэл</em>` : ""} <button class="filter-button" type="button" data-esh="import" data-year="${year}" data-variant="${item.variant}">${item.quiz_id ? "Дахин оруулах" : "Оруулах"}</button></span>`).join("")}</div>`).join("")}</details>`;
      host.querySelector("details").addEventListener("toggle", (event) => { importOpen = event.target.open; });
    } catch (error) {
      host.innerHTML = `<p class="empty-state">${esc(error.message)}</p>`;
    }
  }

  async function importVariant(button) {
    button.disabled = true;
    try {
      const result = await post("/api/teacher/eesh/import", { year: Number(button.dataset.year), variant: button.dataset.variant });
      showToast(`${button.dataset.year} ${button.dataset.variant}: ${result.question_count} асуулт, ${result.max_points} оноо.${result.problem_count ? ` ${result.problem_count} асуудал шалгах хэрэгтэй.` : " Асуудалгүй. Шалгаад нийтэлнэ үү."}`);
      window.tsedo.reloadEesh();
    } catch (error) {
      button.disabled = false;
      showToast(error.message);
    }
  }

  async function importAll(button) {
    button.disabled = true;
    try {
      const waiting = (await api("/api/teacher/eesh/imports")).imports.filter((item) => !item.uploaded && !item.quiz_id);
      let flagged = 0;
      for (const [index, item] of waiting.entries()) {
        button.textContent = `Оруулж байна… ${index + 1} / ${waiting.length}`;
        const result = await post("/api/teacher/eesh/import", { year: item.year, variant: item.variant });
        if (result.problem_count) flagged += 1;
      }
      showToast(`${waiting.length} хувилбар орлоо.${flagged ? ` ${flagged} хувилбарт шалгах асуудал бий.` : ""} Бүгд нийтлэгдээгүй байна.`);
    } catch (error) {
      showToast(error.message);
    }
    window.tsedo.reloadEesh();
  }

  // ================================================================ багш: тайлан

  const localDate = (value) => new Date(value).toLocaleString("mn-MN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const spent = (seconds) => seconds > 6 * 3600 ? "олон цаг" : `${Math.max(1, Math.round(seconds / 60))} мин`;
  const dash = (value, suffix = "") => value == null ? "—" : `${value}${suffix}`;
  const table = (head, rows, empty) => rows.length
    ? `<div class="table-wrap eesh-table"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`
    : `<p class="empty-state">${empty}</p>`;

  // Нэг сурагчийн хэмжээст онооны явц. Тэнхлэг бүх сурагчид ижил: 200–800, тасархай шугам 500.
  function sparkline(points) {
    const x = (i) => points.length === 1 ? 80 : 6 + i * 148 / (points.length - 1);
    const y = (score) => 6 + (800 - score) * 32 / 600;
    return `<svg class="esh-spark" viewBox="0 0 160 44" width="160" height="44" role="img" aria-label="Хэмжээст онооны явц: ${esc(points.map((p) => p.scaled).join(", "))}">
      <line class="mid" x1="0" x2="160" y1="${y(500)}" y2="${y(500)}"></line>
      ${points.length > 1 ? `<polyline points="${points.map((p, i) => `${x(i)},${y(p.scaled)}`).join(" ")}"></polyline>` : ""}
      ${points.map((p, i) => `<g><circle class="hit" cx="${x(i)}" cy="${y(p.scaled)}" r="9"></circle><circle class="dot" cx="${x(i)}" cy="${y(p.scaled)}" r="${i === points.length - 1 ? 4 : 2.5}"></circle><title>${esc(p.title)}: ${p.scaled} (${esc(localDate(p.date))})</title></g>`).join("")}</svg>`;
  }

  async function report(filters = {}) {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
    try {
      const data = await api(`/api/teacher/eesh/report${query ? `?${query}` : ""}`);
      const scroll = state?.view === "report" ? window.scrollY : 0;
      open({ view: "report", filters: data.filters });
      const option = (value, label, current) => `<option value="${esc(value)}"${value === current ? " selected" : ""}>${esc(label)}</option>`;
      const select = (name, label, all, items) => `<label>${label}<select data-esh-report="${name}">${option("", all, data.filters[name])}${items.map((item) => option(item.id, item.name || item.title, data.filters[name])).join("")}</select></label>`;
      const s = data.summary;
      const metric = (label, value) => `<div class="student-metric"><span>${label}</span><strong>${value}</strong></div>`;
      show(`<div class="esh-report"><div class="esh-bar practice"><button class="filter-button" type="button" data-esh="close">← Жагсаалт</button><strong class="esh-bar-title">ЭЕШ-ын тайлан</strong><a class="primary-button action-button" href="/api/teacher/eesh/report.xlsx${query ? `?${esc(query)}` : ""}">Excel татах ↓</a></div>
        <div class="platform-card"><div class="eesh-filter">${select("class_id", "Анги", "Бүх анги", data.options.classes)}${select("student_id", "Сурагч", "Бүх сурагч", data.options.students)}${select("quiz_id", "Он – хувилбар", "Бүгд", data.options.quizzes)}${select("mode", "Горим", "Хоёр горим", [{ id: "exam", name: "Жинхэнэ ЭЕШ" }, { id: "practice", name: "Дасгал" }])}</div>
          <div class="student-dashboard">${metric("Шалгалт өгсөн / сурагч", `${s.tested} / ${s.students}`)}${metric("Дундаж хэмжээст оноо", dash(s.average_scaled))}${metric("Дундаж гүйцэтгэл", dash(s.average_percent, "%"))}${metric("Дасгалын бүртгэл", s.practices)}</div>
          <p class="class-meta">Дундажид сурагч бүрийн хувилбар тус бүрийн хамгийн сүүлийн жинхэнэ шалгалтыг тооцно. Дасгалын дүнг хэмжээст оноонд хөрвүүлэхгүй.</p></div>
        <div class="platform-card"><h3>Ангийн дундаж</h3>${table(["Анги", "Он – хувилбар", "Өгсөн / сурагч", "Дундаж гүйцэтгэл", "Дундаж хэмжээст оноо"],
          [...data.classes.map((c) => ({ ...c, title: "Бүгд" })), ...data.class_quizzes].map((c) => `<tr><td>${esc(c.class_name)}</td><td>${esc(c.title)}</td><td>${c.tested} / ${c.students}</td><td>${dash(c.average_percent, "%")}</td><td><b>${dash(c.average_scaled)}</b></td></tr>`), "Ангид сурагч алга.")}</div>
        <div class="platform-card"><h3>Сурагчийн хэмжээст онооны явц</h3>${table(["Анги", "Сурагч", "Явц (200–800, тасархай шугам 500)", "Шалгалт", "Сүүлийн", "Хамгийн өндөр"],
          data.progress.map((p) => `<tr><td>${esc(p.classes)}</td><td>${esc(p.name)}</td><td>${sparkline(p.points)}</td><td>${p.count}</td><td><b>${p.latest}</b></td><td>${p.best}</td></tr>`), "Жинхэнэ шалгалтын дүн алга.")}</div>
        <div class="platform-card"><h3>Хамгийн их алдсан асуултууд</h3>${data.missed.length ? `<div class="esh-missed">${data.missed.map((m) => `<details class="esh-review wrong"><summary><b>${esc(m.title)}, ${esc(m.task)}</b><span>${m.missed} / ${m.students} сурагч алдсан</span><small>${m.percent}%</small></summary><div class="esh-review-body">${m.images.map((url) => `<div class="esh-paper-image"><img class="esh-question-image" loading="lazy" src="${esc(url)}" alt="${esc(m.title)}, ${esc(m.task)} асуулт"></div>`).join("") || `<p>Энэ хувилбар PDF-ээр орсон тул асуултын зураг тусдаа алга.</p>`}<p class="esh-answer">Зөв хариу: <b class="esh-expected">${esc(m.expected)}</b></p></div></details>`).join("")}</div>` : `<p class="empty-state">Алдсан асуултын мэдээлэл алга.</p>`}</div>
        <div class="platform-card"><h3>Оролдлогууд (${data.rows.length})</h3>${table(["Огноо", "Анги", "Сурагч", "Он – хувилбар", "Горим", "Анхны оноо", "800-аас", "Хугацаа"],
          data.rows.slice(0, 200).map((r) => `<tr><td>${esc(localDate(r.date))}</td><td>${esc(r.classes)}</td><td>${esc(r.name)}</td><td>${esc(r.title)}</td><td>${esc(r.mode_name)}</td><td>${r.earned} / ${r.possible}${r.questions ? ` (${r.questions} асуулт)` : ""}</td><td>${r.scaled == null ? "—" : `<b>${r.approximate ? "≈ " : ""}${r.scaled}</b>`}</td><td>${spent(r.seconds)}</td></tr>`), "Одоогоор бүртгэл алга.")}${data.rows.length > 200 ? `<p class="class-meta">Эхний 200 мөрийг харууллаа. Бүгдийг Excel-ээр татна.</p>` : ""}</div></div>`);
      if (scroll) window.scrollTo({ top: scroll });
    } catch (error) {
      showToast(error.message);
      close();
    }
  }

  // ================================================================ багш: хөрвүүлэлтийн тохиргоо

  function renderConfig(data) {
    open({ view: "config" });
    const number = (year, field, value) => `<input inputmode="decimal" data-config="${field}" data-year="${year}" value="${value ?? ""}">`;
    show(`<div class="esh-config"><div class="esh-bar practice"><button class="filter-button" type="button" data-esh="close">← Жагсаалт</button><strong class="esh-bar-title">200–800 хөрвүүлэлтийн тохиргоо</strong><button class="primary-button action-button" type="button" data-esh="save-config">Хадгалах</button></div>
      <div class="platform-card"><p>Тухайн оны анхны онооны <b>дундаж, медиан</b>-ыг бичвэл тооцооны үзүүлэлтийг (mu, sigma) өөрөө бодно. Албан ёсны <b>хөрвүүлэх хүснэгт</b> байвал CSV файл сонгох эсвэл мөр бүрт <code>анхны оноо,хэмжээст оноо</code> гэж бичнэ; хүснэгт давуу эрхтэй.</p>
        <p class="class-meta">Мэдээлэлгүй онд: ${esc(data.default.basis)} (mu ${data.default.mu}, sigma ${data.default.sigma}). Хадгалмагц өмнөх дүнгүүдийн хэмжээст оноо шинэ тохиргоогоор харагдана.</p>
        ${data.custom_quizzes.length ? `<p class="eesh-warning-text">${esc(data.custom_quizzes.join(", "))} хувилбарт тусдаа хүснэгт оруулсан тул тэнд энэ тохиргоо үйлчлэхгүй.</p>` : ""}</div>
      ${data.years.map((y) => `<article class="platform-card esh-config-year" data-config-year="${y.year}"><h4>${y.year} он</h4>
        <div class="esh-fields"><label>Дундаж${number(y.year, "rawMean", y.rawMean)}</label><label>Медиан${number(y.year, "rawMedian", y.rawMedian)}</label><span class="class-meta">mu: ${y.mu ?? "—"}, sigma: ${y.sigma ?? "—"}</span></div>
        <details${y.table ? " open" : ""}><summary>Хөрвүүлэх хүснэгт (CSV)${y.table ? " – оруулсан" : ""}</summary><input type="file" accept=".csv,.txt,text/csv" data-config-file="${y.year}" aria-label="${y.year} оны CSV файл"><label class="esh-wide">Хүснэгт<textarea rows="6" data-config="table" data-year="${y.year}" placeholder="0,200&#10;24,500&#10;100,800">${esc(y.table)}</textarea></label></details>
        <p><b>${esc(y.source)}</b></p><p class="class-meta">Жишээ: ${data.examples.map((raw, i) => `${raw} оноо → ${y.examples[i]}`).join(", ")}</p></article>`).join("")}</div>`);
  }

  async function config() {
    try {
      renderConfig(await api("/api/teacher/eesh/scale-config"));
    } catch (error) {
      showToast(error.message);
      close();
    }
  }

  function configChanges() {
    const years = {};
    stage.querySelectorAll("[data-config-year]").forEach((card) => {
      const inputs = [...card.querySelectorAll("[data-config]")];
      if (inputs.some((input) => input.value.trim() !== input.defaultValue.trim())) {
        years[card.dataset.configYear] = Object.fromEntries(inputs.map((input) => [input.dataset.config, input.value.trim()]));
      }
    });
    return years;
  }

  async function saveConfig() {
    const years = configChanges();
    if (!Object.keys(years).length) return showToast("Өөрчлөлт алга.");
    try {
      const data = await post("/api/teacher/eesh/scale-config", { years });
      const scroll = window.scrollY;
      renderConfig(data);
      window.scrollTo({ top: scroll });
      showToast("Хадгаллаа. Дүнгүүд шинэ тохиргоогоор тооцогдоно.");
    } catch (error) {
      showToast(error.message);
    }
  }

  async function settings(id, values) {
    try {
      const result = await post(`/api/teacher/eesh/pdf-quizzes/${id}/settings`, values);
      showToast("published" in values ? (result.published ? "Нийтэллээ. Сурагчдад харагдана." : "Сурагчдаас нуулаа.") : `Шалгалт өгөх удаа: ${result.attempt_limit}.`);
      if (state?.view === "review") await review(id);
      else window.tsedo.reloadEesh();
    } catch (error) {
      showToast(error.message);
      if (!state) window.tsedo.reloadEesh();
    }
  }

  function reviewTask(task, data) {
    const found = [task.id, ...task.cells.map((c) => c.label)].flatMap((name) => (data.problems.labels[name] || []).map((text) => `${name}: ${text}`));
    const doubt = found.some((text) => text.includes("Эргэлзээтэй"));
    const answerField = (cell) => task.part === 1
      ? `<label>Зөв хариу<select data-field="answers" data-label="${esc(cell.label)}"><option value="">— хоосон —</option>${data.choices.map((c) => `<option${c === cell.answer ? " selected" : ""}>${c}</option>`).join("")}</select></label>
         <label>Оноо<input type="number" min="0" max="10" data-field="points" data-label="${esc(cell.label)}" value="${cell.points}"></label>`
      : `<label>${esc(cell.label.slice(task.id.length))}<input maxlength="1" data-field="answers" data-label="${esc(cell.label)}" value="${esc(cell.answer)}" class="${cell.answer ? "" : "missing"}"></label>`;
    const first = task.cells[0];
    return `<article class="platform-card esh-check${found.length ? " has-problem" : ""}" data-task="${esc(task.id)}"><h4>${esc(taskName(task))} <small>${task.points} оноо</small></h4>
      ${found.length ? `<ul class="esh-problems">${found.map((text) => `<li>${esc(text)}</li>`).join("")}</ul>` : ""}
      <div class="esh-paper-image">${task.images.map((url) => `<img class="esh-question-image" loading="lazy" src="${esc(url)}" alt="${esc(taskName(task))}">`).join("")}</div>
      <div class="esh-fields ${task.part === 2 ? "cells" : ""}">${task.cells.map(answerField).join("")}</div>
      ${task.part === 2 ? `<label class="esh-wide">Дэд асуултын нүд ба оноо (жишээ: abc:3, de:2, fg:2)<input data-field="groups" data-label="${esc(task.id)}" value="${esc(task.groups)}"></label>` : ""}
      <label class="esh-wide">Тайлбар (заавал биш, сурагчид үр дүн дээр харагдана)<textarea rows="2" maxlength="2000" data-field="explanations" data-label="${esc(first.label)}">${esc(first.explanation)}</textarea></label>
      ${doubt ? `<label class="esh-confirm"><input type="checkbox" data-confirm="${found.filter((t) => t.includes("Эргэлзээтэй")).map((t) => t.split(": ")[0]).join(" ")}"> Шалгаж үзлээ, хариу зөв байна</label>` : ""}</article>`;
  }

  async function review(id, showAll = state?.view === "review" && state.showAll) {
    try {
      const data = await api(`/api/teacher/eesh/pdf-quizzes/${id}/review`);
      const count = Object.keys(data.problems.labels).length + data.problems.general.length;
      const flagged = data.tasks.filter((task) => [task.id, ...task.cells.map((c) => c.label)].some((name) => data.problems.labels[name]));
      const all = showAll || !flagged.length;
      const scroll = state?.view === "review" ? window.scrollY : 0;
      open({ view: "review", id, data, showAll: all });
      const fields = (all ? data.tasks : flagged).map((task) => reviewTask(task, data)).join("");
      show(`<div class="esh-review-page"><div class="esh-bar practice"><button class="filter-button" type="button" data-esh="close">← Жагсаалт</button><strong class="esh-bar-title">${esc(data.title)} – шалгах</strong><span>${data.total} / 100 оноо</span>
          <button class="primary-button action-button" type="button" data-esh="save-key">Засварыг хадгалах</button>
          <button class="filter-button" type="button" data-esh="${data.published ? "unpublish" : "publish"}" data-id="${esc(id)}"${!data.published && count ? " disabled" : ""}>${data.published ? "Сурагчаас нуух" : "Нийтлэх"}</button></div>
        <div class="platform-card">${count ? `<p class="eesh-warning-text"><strong>${count} асуудал байна.</strong> Бүгдийг шийдсэний дараа “Нийтлэх” идэвхжинэ.</p>${data.problems.general.map((t) => `<p>${esc(t)}</p>`).join("")}` : `<p><strong>Асуудал илрээгүй.</strong> ${data.published ? "Сурагчдад харагдаж байна." : "Асуултуудаа нүдээр шалгаад “Нийтлэх” дарна уу."}</p>`}
          <div class="esh-filter-row"><button class="filter-button${all ? "" : " active"}" type="button" data-esh="review-show" data-all=""${flagged.length ? "" : " disabled"}>Зөвхөн асуудалтай (${flagged.length})</button><button class="filter-button${all ? " active" : ""}" type="button" data-esh="review-show" data-all="1">Бүх асуулт (${data.tasks.length})</button></div>${formulas(data.formulas)}</div>
        ${fields}</div>`);
      if (scroll) window.scrollTo({ top: scroll });
    } catch (error) {
      showToast(error.message);
      close();
    }
  }

  function pendingEdits() {
    const payload = { answers: {}, points: {}, groups: {}, explanations: {}, confirmed: [] };
    stage.querySelectorAll("[data-field]").forEach((input) => {
      const initial = input.tagName === "SELECT"
        ? ([...input.options].find((option) => option.defaultSelected)?.value ?? "")
        : input.defaultValue;
      if (input.value !== initial) payload[input.dataset.field][input.dataset.label] = input.value;
    });
    stage.querySelectorAll("[data-confirm]:checked").forEach((box) => payload.confirmed.push(...box.dataset.confirm.split(" ")));
    const total = payload.confirmed.length + ["answers", "points", "groups", "explanations"].reduce((sum, name) => sum + Object.keys(payload[name]).length, 0);
    return { payload, total };
  }

  async function saveKey() {
    const { payload, total } = pendingEdits();
    if (!total) return showToast("Өөрчлөлт алга.");
    try {
      const result = await post(`/api/teacher/eesh/pdf-quizzes/${state.id}/key`, payload);
      showToast(`Хадгаллаа.${result.regraded ? ` Өмнө илгээсэн ${result.regraded} дүнг дахин бодлоо.` : ""}`);
      await review(state.id);
    } catch (error) {
      showToast(error.message);
    }
  }

  function leave() {
    const unsaved = (state?.view === "review" && pendingEdits().total) || (state?.view === "config" && Object.keys(configChanges()).length);
    if (unsaved && !window.confirm("Хадгалаагүй засвар байна. Гарах уу?")) return;
    close();
  }

  // ================================================================ үйлдлүүд

  const actions = {
    close: leave,
    intro: (el) => { const quiz = quizById(el.dataset.id); if (quiz) intro(quiz); },
    start: (el) => startExam(el.dataset.id),
    finish: (el) => finishExpired(el.dataset.id),
    submit: () => submit(false),
    practice: (el) => practice(el.dataset.id),
    reset: (el) => { if (window.confirm("Дасгалын хариултуудыг цэвэрлээд шинээр эхлэх үү?")) practice(el.dataset.id, true); },
    check,
    result: (el) => showResult(quizById(el.dataset.id).result.attempt_id),
    redo,
    "redo-pick": (el) => {
      const question = state.data.questions.find((q) => q.id === el.dataset.task);
      const right = el.dataset.value === question.cells[0].expected;
      el.parentElement.querySelectorAll("button").forEach((b) => b.classList.remove("picked", "right", "wrong"));
      el.classList.add(right ? "right" : "wrong");
      redoVerdict(el, right);
    },
    "redo-check": (el) => {
      const question = state.data.questions.find((q) => q.id === el.dataset.task);
      const inputs = [...el.closest(".esh-redo").querySelectorAll("[data-redo]")];
      let all = true;
      inputs.forEach((input, index) => {
        const right = input.value.trim().replace(/[−–]/g, "-") === question.cells[index].expected;
        input.parentElement.className = right ? "right" : "wrong";
        all = all && right;
      });
      redoVerdict(el, all);
    },
    "redo-show": (el) => {
      const holder = el.closest(".esh-review-body");
      holder.querySelector(".esh-answer").hidden = false;
      holder.querySelector(".esh-redo").innerHTML = "";
      holder.querySelector('[data-esh="redo"]').hidden = false;
    },
    filter: (el) => {
      stage.querySelectorAll('[data-esh="filter"]').forEach((b) => b.classList.toggle("active", b === el));
      $("#eshReviewList").dataset.show = el.dataset.show;
    },
    import: importVariant,
    "import-all": importAll,
    report: () => report(),
    config,
    "save-config": saveConfig,
    review: (el) => review(el.dataset.id, false),
    "review-show": (el) => {
      if (pendingEdits().total && !window.confirm("Хадгалаагүй засвар алга болно. Үргэлжлүүлэх үү?")) return;
      review(state.id, Boolean(el.dataset.all));
    },
    "save-key": saveKey,
    publish: (el) => {
      if (state?.view === "review" && pendingEdits().total) return showToast("Эхлээд засвараа хадгална уу.");
      if (window.confirm("Энэ хувилбарыг сурагчдад нийтлэх үү?")) settings(el.dataset.id, { published: true });
    },
    unpublish: (el) => settings(el.dataset.id, { published: false })
  };

  document.addEventListener("click", (event) => {
    const action = event.target.closest("[data-esh]");
    if (action) { actions[action.dataset.esh]?.(action); return; }
    if (!state || !stage.contains(event.target)) return;
    if (event.target.matches(".esh-question-image")) { event.target.classList.toggle("zoomed"); return; }
    const jump = event.target.closest("[data-esh-go]");
    if (jump) { go(Number(jump.dataset.eshGo)); return; }
    const choice = event.target.closest("[data-esh-choice]");
    if (choice) {
      const label = state.paper.tasks[state.index].cells[0];
      answer(label, state.answers[label] === choice.dataset.eshChoice ? "" : choice.dataset.eshChoice);
      renderQuestion();
    }
  });
  document.addEventListener("change", async (event) => {
    const target = event.target;
    if (target.dataset.eshReport) {
      const filters = { ...state.filters, [target.dataset.eshReport]: target.value };
      if (target.dataset.eshReport === "class_id") filters.student_id = "";
      report(filters);
      return;
    }
    if (target.dataset.configFile) {
      const file = target.files[0];
      if (!file) return;
      if (file.size > 30000) return showToast("CSV файл хэт том байна.");
      target.closest("details").querySelector("textarea").value = (await file.text()).trim();
      showToast("Файлыг уншлаа. “Хадгалах” дарна уу.");
      return;
    }
    if (target.dataset.eshLimit) { settings(target.dataset.eshLimit, { attempt_limit: Number(target.value) }); return; }
    if (!state || !stage.contains(target)) return;
    if (target.dataset.eshCell) {
      answer(target.dataset.eshCell, target.value);
      if (state.view === "practice") renderQuestion();
      else renderBoard();
    } else if (target.matches("[data-esh-flag]")) {
      const id = state.paper.tasks[state.index].id;
      if (target.checked) state.flags.add(id);
      else state.flags.delete(id);
      changed();
      renderBoard();
    }
  });
  window.addEventListener("online", () => {
    if (state?.view !== "exam") return;
    window.clearTimeout(state.saveTimer);
    if (state.locked) submit(true);
    else save();
  });
  // Гарах, хэрэглэгч солих, "Сурагчаар харах" үед дэлгэцийг хаана
  window.setInterval(() => {
    if (state && owner !== window.tsedo.userId()) close();
  }, 1000);

  window.eshExam = { card, importPanel };
  window.tsedo.reloadEesh();
})();
