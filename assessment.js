/* Багшийн "Үнэлгээний төв" ("Миний анги" хуудасны таб). Нийтлэг туслахуудыг app.js-ээс window.tsedo-оор авна. */
(() => {
  "use strict";

  const { api, post, escapeHtml, showToast, plainTitle } = window.tsedo;
  const LEVELS = [["good", "Сайн 80%+"], ["ok", "Хангалттай 60–79%"], ["developing", "Хөгжиж буй 40–59%"], ["attention", "Анхаарах 40%-иас доош"]];
  const TYPES = [["all", "Бүгд (дасгал, шалгалт)"], ["exercise", "Дасгал, мини сорил"], ["test", "Нэгжийн шалгалт"], ["eesh", "ЭЕШ-ын сорил"]];
  const PARTS = [["chapters", "Бүлэг бүрийн дүн"], ["objectives", "Зорилт бүрийн гүйцэтгэл"], ["change", "Ахицын өөрчлөлт"], ["items", "Асуултын шинжилгээ"]];
  const PAGE_ROWS = 10;

  const filters = { class_id: "", chapter_id: "", type: "all", period: "" };
  const report = { scope: "class", student_id: "", parts: new Set(["chapters", "objectives", "change"]) };
  let host = null;
  let actions = {};
  let view = null;
  let showAll = false;
  let request = 0;
  let userId = "";

  const query = (values) => new URLSearchParams(Object.entries(values).filter(([, value]) => value)).toString();
  const levelCode = (value) => value >= 80 ? "good" : value >= 60 ? "ok" : value >= 40 ? "developing" : "attention";
  const levelName = (value) => value == null ? "—" : LEVELS.find(([code]) => code === levelCode(value))[1].replace(/ \d.*$/, "");
  const percent = (value) => value == null ? "—" : `${value}%`;
  const option = (value, label, selected, disabled = false) => `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}${disabled ? " disabled" : ""}>${escapeHtml(label)}</option>`;
  const pill = (value, label = percent(value)) => value == null ? `<span class="level-cell level-none">—</span>` : `<span class="level-cell level-${levelCode(value)}">${label}</span>`;

  function change(value, unit = "%") {
    if (value == null) return `<span class="change">—</span>`;
    if (!value) return `<span class="change">0${unit}</span>`;
    return `<span class="change ${value > 0 ? "up" : "down"}">${value > 0 ? "▲" : "▼"} ${Math.abs(value)}${unit}</span>`;
  }

  async function load() {
    const current = ++request;
    try {
      const result = await api(`/api/teacher/assessment?${query(filters)}`);
      if (current !== request || !host?.isConnected) return;
      view = result;
      const selected = view.result?.class.id || "";
      if (selected !== filters.class_id) report.student_id = "";
      Object.assign(filters, { class_id: selected, chapter_id: view.filters.chapter_id, period: view.filters.period });
      if (selected) actions.pickClass(selected);
      render();
    } catch (error) {
      if (current !== request || !host?.isConnected) return;
      host.innerHTML = `<p class="empty-state">Үнэлгээний төвийг ачаалж чадсангүй: ${escapeHtml(error.message)} Сервер хуучин хувилбараар ажиллаж байвал <b>SERVER_ASAAH.bat</b>-аар дахин асаана уу.</p>`;
    }
  }

  function filterBar() {
    const result = view.result;
    const eesh = filters.type === "eesh";
    return `<div class="center-filters platform-card">
      <label>Анги<select data-filter="class_id">${view.classes.map((item) => option(item.id, `${item.name} – ${item.student_count} сурагч`, result.class.id)).join("")}</select></label>
      <label>Бүлэг<select data-filter="chapter_id"${eesh ? " disabled" : ""}>${option("", "Бүх бүлэг", filters.chapter_id)}${view.all_chapters.map((item) => option(item.id, `${item.number} – ${item.title}`, filters.chapter_id)).join("")}</select></label>
      <label>Үнэлгээний төрөл<select data-filter="type">${TYPES.filter(([key]) => key !== "eesh" || result.class.grade === "12").map(([key, label]) => option(key, label, filters.type)).join("")}${option("simulation", "Симуляци – мэдээлэл алга", "", true)}</select></label>
      <label>Хугацаа<select data-filter="period">${view.periods.map((item) => option(item.id, item.label, filters.period)).join("")}</select></label>
    </div>`;
  }

  function settingsBox() {
    const { school_name: school, quarters } = view.settings;
    const names = ["I улирал", "II улирал", "III улирал", "IV улирал"];
    const configured = quarters.some((item) => item.start && item.end);
    return `<details class="platform-card center-details"><summary>Сургуулийн нэр, улирлын огноо${configured ? "" : " – улирал тохируулаагүй"}</summary>
      <form class="form-stack" data-center-form="settings"><label>Сургуулийн нэр (тайлангийн толгойд)<input name="school_name" maxlength="120" value="${escapeHtml(school)}"></label>
      <div class="quarter-grid">${names.map((name, index) => `<fieldset><legend>${name}</legend><label>Эхлэх<input type="date" name="start${index}" value="${escapeHtml(quarters[index].start)}"></label><label>Дуусах<input type="date" name="end${index}" value="${escapeHtml(quarters[index].end)}"></label></fieldset>`).join("")}</div>
      <button class="filter-button" type="submit">Тохиргоо хадгалах</button></form></details>`;
  }

  function cards() {
    const { summary } = view.result;
    const eesh = filters.type === "eesh";
    const previous = view.filters.previous_label;
    const note = summary.change != null ? `${change(summary.change)} <span>${escapeHtml(previous)}тай харьцуулахад</span>`
      : previous ? `<span>${escapeHtml(previous)}: харьцуулах өгөгдөл алга</span>`
        : `<span>Өөрчлөлт харахын тулд хугацаа сонгоно уу</span>`;
    return `<div class="center-kpis">
      <article class="center-kpi"><span>Ангийн дундаж гүйцэтгэл</span><strong>${percent(summary.average)}</strong><small>${note}</small></article>
      <article class="center-kpi"><span>Хангалттай ба сайн түвшин</span><strong>${summary.with_data ? summary.passing : "—"} <em>/ ${summary.total} сурагч</em></strong><small>60%-иас дээш${summary.total - summary.with_data ? ` – ${summary.total - summary.with_data} сурагч өгөгдөлгүй` : ""}</small></article>
      <article class="center-kpi${summary.at_risk ? " alert" : ""}"><span>Анхаарах сурагч</span><strong>${summary.with_data || summary.at_risk ? summary.at_risk : "—"}</strong><small>40%-иас доош эсвэл дараалан буурсан</small></article>
      <article class="center-kpi"><span>Шалгах хариулт</span><strong>${eesh ? "—" : summary.pending_review}</strong><small>${!eesh && summary.pending_review ? `<button class="inline-button" type="button" data-center="review">Шалгаж эхлэх</button>` : "Буруу гарсан, багш үзээгүй хариулт"}</small></article>
    </div>`;
  }

  function legend() {
    return `<p class="center-legend">${LEVELS.map(([code, label]) => `<span class="level-key level-${code}">${label}</span>`).join("")}</p>`;
  }

  function moreRows(total) {
    return total > PAGE_ROWS ? `<button class="filter-button" type="button" data-center="rows">${showAll ? `Эхний ${PAGE_ROWS} сурагч` : `Бүх ${total} сурагчийг харах`}</button>` : "";
  }

  function chapterTable() {
    const { students, chapters, chapter_averages: averages, summary } = view.result;
    if (!students.length) return `<div class="platform-card"><p class="empty-state">Энэ ангид сурагч элсээгүй байна. “Ангиуд” табаас сурагч нэмнэ үү.</p></div>`;
    const visible = showAll ? students : students.slice(0, PAGE_ROWS);
    const empty = chapters.filter((chapter) => averages[chapter.id] == null).map((chapter) => chapter.number);
    return `<div class="platform-card center-table-card"><h3>Сурагч – бүлгийн гүйцэтгэл</h3><p>Нүдэн дээр дарахад тухайн бүлгийн зорилт бүрийн дүн нээгдэнэ. Дундаж нь авсан бүх оноог боломжит оноонд харьцуулсан хувь.</p>${legend()}
      <div class="table-wrap center-scroll"><table class="center-table"><thead><tr><th>№</th><th class="student-col">Сурагч</th>${chapters.map((chapter) => `<th title="${escapeHtml(chapter.title)}">${escapeHtml(chapter.number)}</th>`).join("")}<th>Дундаж</th><th>Түвшин</th><th>Өөрчлөлт</th></tr></thead>
      <tbody>${visible.map((student, index) => `<tr><td>${index + 1}</td><th scope="row" class="student-col">${escapeHtml(student.name)}</th>${chapters.map((chapter) => {
        const value = student.chapters[chapter.id];
        return `<td>${value == null ? pill(null) : `<button type="button" class="level-cell level-${levelCode(value)}" data-cell-student="${escapeHtml(student.id)}" data-cell-chapter="${escapeHtml(chapter.id)}" aria-label="${escapeHtml(`${student.name}, ${chapter.number} бүлэг ${value}% ${levelName(value)}`)}">${value}%</button>`}</td>`;
      }).join("")}<td><strong>${percent(student.average)}</strong></td><td>${levelName(student.average)}</td><td>${change(student.change)}</td></tr>`).join("")}</tbody>
      <tfoot><tr><td></td><th scope="row" class="student-col">Ангийн дундаж</th>${chapters.map((chapter) => `<td>${percent(averages[chapter.id])}</td>`).join("")}<td>${percent(summary.average)}</td><td>${levelName(summary.average)}</td><td>${change(summary.change)}</td></tr></tfoot></table></div>
      <div class="center-table-foot"><span>${students.length} сурагчаас ${visible.length}-ыг харуулж байна.${empty.length ? ` Мэдээлэл алга бүлэг: ${escapeHtml(empty.join(", "))}.` : ""}</span>${moreRows(students.length)}</div></div>`;
  }

  function eeshTable() {
    const { eesh, students } = view.result;
    if (!eesh.quizzes.length) {
      return filters.type === "eesh" ? `<div class="platform-card"><h3>ЭЕШ-ын сорил</h3><p class="empty-state">Сонгосон хугацаанд энэ ангийн сурагчид ЭЕШ-ын сорил өгөөгүй байна.</p></div>` : "";
    }
    const rows = filters.type === "eesh" && !showAll ? eesh.rows.slice(0, PAGE_ROWS) : eesh.rows;
    return `<div class="platform-card center-table-card"><h3>Сурагч – ЭЕШ-ын сорил</h3><p>ЭЕШ-ын сорил бүлэгт хуваагддаггүй тул тусад нь харуулна. Сорил бүрийн сүүлийн дүн.</p>${legend()}
      <div class="table-wrap center-scroll"><table class="center-table"><thead><tr><th>№</th><th class="student-col">Сурагч</th>${eesh.quizzes.map((quiz) => `<th>${escapeHtml(plainTitle(quiz.title))}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((row, index) => `<tr><td>${index + 1}</td><th scope="row" class="student-col">${escapeHtml(row.name)}</th>${eesh.quizzes.map((quiz) => `<td>${pill(row.scores[quiz.id])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      ${filters.type === "eesh" ? `<div class="center-table-foot"><span>${students.length} сурагчаас ${rows.length}-ыг харуулж байна.</span>${moreRows(eesh.rows.length)}</div>` : ""}</div>`;
  }

  function riskBox() {
    const { risk, summary } = view.result;
    return `<div class="platform-card center-risk"><h3>Анхаарах сурагчид – ${risk.length}</h3>${risk.length ? risk.map((item) => `<article class="risk-item${item.falling_only ? " falling" : ""}"><div><strong>${escapeHtml(item.name)}</strong>${item.reasons.map((reason) => `<span>${escapeHtml(reason)}</span>`).join("")}${item.weak_chapter ? `<span>Хамгийн сул: ${escapeHtml(item.weak_chapter.number)} бүлэг ${item.weak_chapter.percent}%</span>` : ""}</div>${view.all_chapters.length ? `<button class="filter-button" type="button" data-assign-student="${escapeHtml(item.id)}">Даалгавар өгөх</button>` : ""}</article>`).join("")
      : `<p class="empty-state">${summary.with_data ? "Сонгосон шүүлтүүрээр анхаарах сурагч алга." : "Үнэлэх мэдээлэл одоохондоо алга."}</p>`}</div>`;
  }

  function reportBox() {
    const { students, class: classroom } = view.result;
    if (!students.some((item) => item.id === report.student_id)) report.student_id = students[0]?.id || "";
    if (report.scope === "student" && !report.student_id) report.scope = "class";
    const scope = (value, label, disabled = false) => `<label class="scope-choice"><input type="radio" name="scope" value="${value}"${report.scope === value ? " checked" : ""}${disabled ? " disabled" : ""}><span>${escapeHtml(label)}</span></label>`;
    return `<div class="platform-card center-report" id="centerReport"><h3>Тайлан татах</h3>
      <fieldset><legend>Хамрах хүрээ</legend>${scope("all", "Бүх анги")}${scope("class", `${classroom.name} анги`)}${scope("student", "Нэг сурагч", !students.length)}</fieldset>
      <label class="report-student${report.scope === "student" ? "" : " hidden"}">Сурагч<select data-report="student_id">${students.map((item) => option(item.id, item.name, report.student_id)).join("")}</select></label>
      <fieldset class="report-parts"><legend>Тайланд орох зүйл</legend>${PARTS.map(([key, label]) => `<label><input type="checkbox" name="part" value="${key}"${report.parts.has(key) ? " checked" : ""}>${label}</label>`).join("")}</fieldset>
      <div class="report-buttons"><a class="primary-button action-button" data-center="excel" href="#">Excel (.xlsx) татах</a><button class="filter-button" type="button" data-center="pdf">PDF – батлах мөртэй</button></div>
      <small>Дээр сонгосон төрөл, хугацаагаар гарна.${report.scope === "all" ? "" : " Бүлгийн шүүлтүүр мөн үйлчилнэ."} Excel-д эхний хуудас нэгдсэн дүн, дараа нь бүлэг бүр тусдаа хуудас. PDF гаргахдаа хэвлэх цонхноос “PDF болгож хадгалах”-ыг сонгоно.</small></div>`;
  }

  function reportQuery() {
    return query({
      scope: report.scope, class_id: report.scope === "all" ? "" : filters.class_id,
      student_id: report.scope === "student" ? report.student_id : "",
      chapter_id: report.scope === "all" ? "" : filters.chapter_id,
      type: filters.type, period: filters.period, parts: [...report.parts].join(",")
    });
  }

  function updateLink() {
    const link = host.querySelector('[data-center="excel"]');
    if (link) link.href = `/api/teacher/assessment/report.xlsx?${reportQuery()}`;
  }

  function render() {
    if (!view.result) {
      host.innerHTML = `<p class="empty-state">Эхлээд “Ангиуд” табаас анги үүсгэж, сурагчдаа нэмнэ үү.</p>`;
      return;
    }
    const classroom = view.result.class;
    const openDetails = [...host.querySelectorAll("details[open]")].map((item) => item.dataset.box);
    host.innerHTML = `<div class="center-head"><div><div class="eyebrow muted-eyebrow">ҮНЭЛГЭЭНИЙ ТӨВ</div><h3>${escapeHtml(classroom.name)} анги – сурагчдын гүйцэтгэл</h3><p>Бүлэг бүрийн дүн, ахицыг нэг дороос харж, тайлангаа татаж авна.</p></div><button class="primary-button action-button" type="button" data-center="jump">Тайлан татах</button></div>
      ${filterBar()}${settingsBox()}${cards()}${filters.type === "eesh" ? "" : chapterTable()}${eeshTable()}
      <div class="center-bottom">${riskBox()}${reportBox()}</div>
      <details class="platform-card center-details"><summary>Дэлгэрэнгүй тайлан – бүлэг, сэдвээр, хариулт бүрээр</summary>${actions.detailMarkup(classroom)}</details>
      <details class="platform-card center-details"><summary>Дүнг хэрхэн тооцдог вэ</summary><ul><li>Дасгал: бодлого бүрийн шилдэг оноо (багш засварласан бол багшийн оноо). Мини сорилд хичээл бүрийн шилдэг оролдлого.</li><li>Нэгжийн шалгалт: шалгалт бүрийн хамгийн сүүлд илгээсэн дүн.</li><li>“Бүгд”: хоёрын оноог нийлүүлнэ. ЭЕШ-ын сорил тусдаа.</li><li>Анхаарах: дундаж 40%-иас доош, эсвэл дараалсан 3 долоо хоногийн дүн 2 удаа дараалан буурсан.</li><li>Өөрчлөлт: өмнөх улирал эсвэл өмнөх ижил урттай хугацаатай харьцуулсан зөрүү. Өгөгдөл байхгүй бол “—”.</li></ul></details>`;
    host.querySelectorAll("details").forEach((item, index) => {
      item.dataset.box = String(index);
      item.open = openDetails.includes(String(index));
    });
    actions.bindDetail(host);
    updateLink();
  }

  function dialog() {
    let box = document.querySelector("#centerDialog");
    if (box) return box;
    box = document.createElement("dialog");
    box.id = "centerDialog";
    box.className = "profile-dialog center-dialog";
    box.innerHTML = `<div class="dialog-card"><button class="dialog-close" type="button" aria-label="Хаах">×</button><div id="centerDialogBody"></div></div>`;
    document.body.append(box);
    box.querySelector(".dialog-close").addEventListener("click", () => box.close());
    return box;
  }

  async function openCell(studentId, chapterId) {
    try {
      const detail = await api(`/api/teacher/assessment/cell?${query({ ...filters, chapter_id: chapterId, student_id: studentId })}`);
      const box = dialog();
      box.querySelector("#centerDialogBody").innerHTML = `<div class="eyebrow muted-eyebrow">${escapeHtml(detail.chapter.number)} бүлэг – ${escapeHtml(detail.chapter.title)}</div><h2>${escapeHtml(detail.student.name)}</h2><p>Бүлгийн дүн: ${pill(detail.percent)} ${levelName(detail.percent)}</p>
        <ul class="objective-results">${detail.objectives.map((item) => `<li><div><strong>${escapeHtml(item.code)}</strong><span>${escapeHtml(item.text)}</span></div>${pill(item.percent)}<small>${item.possible ? `${item.earned} / ${item.possible} оноо` : "Мэдээлэл алга"}</small></li>`).join("") || "<li>Энэ бүлэгт зорилт бүртгээгүй.</li>"}</ul>`;
      box.showModal();
    } catch (error) {
      showToast(error.message);
    }
  }

  async function openAssign(studentId) {
    const student = view.result.risk.find((item) => item.id === studentId);
    const classroom = view.result.class;
    const first = student.weak_chapter?.id || filters.chapter_id || view.all_chapters[0].id;
    const box = dialog();
    box.querySelector("#centerDialogBody").innerHTML = `<div class="eyebrow muted-eyebrow">ДААЛГАВАР ӨГӨХ</div><h2>${escapeHtml(student.name)}</h2><p>Даалгавар зөвхөн энэ сурагчид харагдана.</p>
      <form class="form-stack" id="centerAssignForm"><label>Бүлэг<select name="chapter">${view.all_chapters.map((item) => option(item.id, `${item.number} – ${item.title}`, first)).join("")}</select></label>
      <label>Дасгал<select name="exercise_id" required></select></label><label>Дуусах өдөр (заавал биш)<input type="date" name="due"></label>
      <button class="primary-button dialog-save" type="submit">Даалгах</button></form>`;
    const form = box.querySelector("#centerAssignForm");
    const fill = async () => {
      form.exercise_id.innerHTML = "";
      try {
        const { exercises } = await api(`/api/exercises?${query({ grade: classroom.grade, chapter_id: form.chapter.value })}`);
        form.exercise_id.innerHTML = exercises.map((item) => option(item.id, `${item.topic} – ${{ basic: "Суурь", standard: "Стандарт", advanced: "Ахисан" }[item.level]} – ${item.prompt.slice(0, 60)}`, "")).join("") || `<option value="">Энэ бүлэгт дасгал алга</option>`;
      } catch (error) {
        showToast(error.message);
      }
    };
    form.chapter.addEventListener("change", fill);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!form.exercise_id.value) return;
      try {
        const due = form.due.value;
        await post(`/api/classes/${encodeURIComponent(classroom.id)}/assignments`, { exercise_id: form.exercise_id.value, student_id: studentId, due_at: due ? `${due}T23:59:00+08:00` : null });
        box.close();
        showToast(`${student.name} сурагчид даалгавар өглөө.`);
      } catch (error) {
        showToast(error.message);
      }
    });
    box.showModal();
    await fill();
  }

  // ---------- PDF: хөтчийн хэвлэх цонхоор ----------
  function printTable(headers, rows) {
    return `<table><thead><tr>${headers.map((value) => `<th>${escapeHtml(value)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
  }

  const printCell = (value) => value == null ? "<td>—</td>" : `<td class="level-${levelCode(value)}">${value}%</td>`;
  const signed = (value) => value == null ? "—" : value > 0 ? `+${value}` : String(value);

  function printClass(entry, data) {
    const has = (part) => data.parts.includes(part);
    const chapters = has("chapters") ? entry.chapters : [];
    const withChange = has("change");
    const row = (number, name, cells, average, delta) => `<tr><td>${number}</td><td>${escapeHtml(name)}</td>${cells.map(printCell).join("")}${printCell(average)}<td>${levelName(average)}</td>${withChange ? `<td>${signed(delta)}</td>` : ""}</tr>`;
    const rows = entry.students.map((student, index) => row(index + 1, student.name, chapters.map((chapter) => student.chapters[chapter.id]), student.average, student.change));
    if (data.scope !== "student") rows.push(row("", "Ангийн дундаж", chapters.map((chapter) => entry.chapter_averages[chapter.id]), entry.summary.average, entry.summary.change));
    let html = `<h2>${escapeHtml(entry.class.name)} анги</h2>${entry.students.length ? printTable(["№", "Овог нэр", ...chapters.map((chapter) => chapter.number), "Дундаж", "Түвшин", ...(withChange ? ["Өөрчлөлт"] : [])], rows) : "<p>Сурагч алга.</p>"}`;
    (entry.objectives || []).forEach((detail) => {
      const chapter = entry.chapters.find((item) => item.id === detail.chapter_id);
      if (!detail.list.some((item) => item.percent != null)) return;
      html += `<h3>${escapeHtml(chapter.number)} бүлэг – ${escapeHtml(chapter.title)}: зорилт бүрийн гүйцэтгэл</h3>${printTable(["№", "Овог нэр", ...detail.list.map((item) => item.code)], [
        ...entry.students.map((student, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(student.name)}</td>${detail.list.map((item) => printCell(detail.students[student.id][item.code])).join("")}</tr>`),
        ...(data.scope === "student" ? [] : [`<tr><td></td><td>Ангийн дүн</td>${detail.list.map((item) => printCell(item.percent)).join("")}</tr>`])
      ])}<p class="print-note">${detail.list.map((item) => `<b>${escapeHtml(item.code)}</b> ${escapeHtml(item.text)}`).join("<br>")}</p>`;
    });
    if (entry.items) {
      const numbers = new Map(entry.chapters.map((chapter) => [chapter.id, chapter.number]));
      html += `<h3>Асуултын шинжилгээ</h3>${entry.items.length ? printTable(["Бүлэг", "Бодлого", "Оролдсон", "Бүтэн оноо", "Зөв"], entry.items.map((item) => `<tr><td>${escapeHtml(numbers.get(item.chapter_id) || "—")}</td><td>${escapeHtml(item.prompt)}</td><td>${item.tried}</td><td>${item.correct}</td>${printCell(item.percent)}</tr>`)) : "<p>Энэ хугацаанд бодсон бодлого алга.</p>"}`;
    }
    if (entry.eesh.quizzes.length) {
      html += `<h3>ЭЕШ-ын сорил</h3>${printTable(["№", "Овог нэр", ...entry.eesh.quizzes.map((quiz) => plainTitle(quiz.title))], entry.eesh.rows.map((item, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(item.name)}</td>${entry.eesh.quizzes.map((quiz) => printCell(item.scores[quiz.id])).join("")}</tr>`))}`;
    }
    return html;
  }

  async function printReport() {
    try {
      const data = await api(`/api/teacher/assessment/report?${reportQuery()}`);
      const target = document.querySelector("#printReport");
      const classes = data.scope === "all" ? "Бүх анги" : data.classes.map((item) => item.class.name).join(", ");
      target.innerHTML = `<style>@page { size: A4 landscape; margin: 12mm; }</style><div class="center-print">
        <h1>Үнэлгээний тайлан</h1>
        <p class="print-head"><span>Сургууль: <b>${escapeHtml(data.school_name || "................................")}</b></span><span>Анги: <b>${escapeHtml(classes)}</b></span><span>Багш: <b>${escapeHtml(data.teacher)}</b></span><span>Огноо: <b>${escapeHtml(data.date)}</b></span></p>
        <p>Төрөл: ${escapeHtml(data.type_label)}. Хугацаа: ${escapeHtml(data.period_label)}.${data.previous_label ? ` Өөрчлөлт: ${escapeHtml(data.previous_label)}тай харьцуулсан зөрүү.` : ""} Түвшин: ${LEVELS.map(([, label]) => label).join(", ")}.</p>
        ${data.classes.map((entry) => printClass(entry, data)).join("")}
        <p class="print-approve">БАТЛАВ: Сургалтын менежер ........................................</p></div>`;
      document.body.classList.add("print-report");
      window.addEventListener("afterprint", () => {
        document.body.classList.remove("print-report");
        target.innerHTML = "";
      }, { once: true });
      window.print();
    } catch (error) {
      showToast(error.message);
    }
  }

  async function saveSettings(form) {
    const data = new FormData(form);
    const quarters = [0, 1, 2, 3].map((index) => ({ start: data.get(`start${index}`), end: data.get(`end${index}`) }));
    try {
      await post("/api/teacher/assessment/settings", { school_name: data.get("school_name"), quarters });
      showToast("Тохиргоо хадгалагдлаа.");
      filters.period = "";
      await load();
    } catch (error) {
      showToast(error.message);
    }
  }

  function bind(element) {
    element.addEventListener("change", (event) => {
      const target = event.target;
      if (target.dataset.filter) {
        filters[target.dataset.filter] = target.value;
        if (target.dataset.filter === "class_id") {
          filters.chapter_id = "";
          filters.type = "all";
          showAll = false;
        }
        load();
      } else if (target.name === "scope") {
        report.scope = target.value;
        element.querySelector("#centerReport").outerHTML = reportBox();
        updateLink();
      } else if (target.name === "part") {
        if (target.checked) report.parts.add(target.value);
        else report.parts.delete(target.value);
        updateLink();
      } else if (target.dataset.report) {
        report.student_id = target.value;
        updateLink();
      }
    });
    element.addEventListener("click", (event) => {
      const cell = event.target.closest("[data-cell-student]");
      if (cell) return openCell(cell.dataset.cellStudent, cell.dataset.cellChapter);
      const assign = event.target.closest("[data-assign-student]");
      if (assign) return openAssign(assign.dataset.assignStudent);
      const action = event.target.closest("[data-center]")?.dataset.center;
      if (!action) return;
      if ((action === "excel" || action === "pdf") && !report.parts.size) {
        event.preventDefault();
        return showToast("Тайланд орох дор хаяж нэг зүйл сонгоно уу.");
      }
      if (action === "pdf") printReport();
      else if (action === "jump") element.querySelector("#centerReport").scrollIntoView({ behavior: "smooth", block: "center" });
      else if (action === "review") actions.review(filters.class_id);
      else if (action === "rows") {
        showAll = !showAll;
        render();
      }
    });
    element.addEventListener("submit", (event) => {
      if (event.target.dataset.centerForm !== "settings") return;
      event.preventDefault();
      saveSettings(event.target);
    });
  }

  window.assessmentCenter = {
    mount(element, handlers) {
      if (handlers.userId !== userId) {
        userId = handlers.userId;
        view = null;
        Object.assign(filters, { class_id: "", chapter_id: "", type: "all", period: "" });
      }
      if (handlers.classId && handlers.classId !== filters.class_id) {
        view = null;
        Object.assign(filters, { class_id: handlers.classId, chapter_id: "", type: "all" });
      }
      host = element;
      actions = handlers;
      bind(element);
      element.innerHTML = `<p class="empty-state">Үнэлгээг тооцож байна.</p>`;
      if (view) render();
      load();
    }
  };
})();
