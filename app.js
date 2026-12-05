(() => {
  "use strict";

  let chapters = window.curriculum.chapters;
  const $ = (selector) => document.querySelector(selector);
  const chapterGrid = $("#chapterGrid");
  const dialog = $("#authDialog");
  let homeData = null;
  let previewStudent = false;
  let defaultsApplied = "";
  const isTeacherView = () => currentUser?.role === "teacher" && !previewStudent;
  let homeRequest = 0;
  let homeTimer;
  let progressRequest = 0;
  let progressTimer;
  let progressStudentId = "";
  let progressClassId = "";
  let treeOpen = false;
  let exerciseMode = readStored("tsedo-exercise-mode") === "list" ? "list" : "one";
  let exerciseCurrentId = null;
  let assessmentItems = [];
  const pageTab = {};
  let referenceEntries = { formula: [], glossary: [] };
  const referenceChapter = { formula: null, glossary: null };
  const referenceModes = { formula: { favorites: false, recall: false, compact: false }, glossary: { favorites: false, recall: false, compact: false } };
  const CONFIDENCE_NAMES = { sure: "Итгэлтэй", unsure: "Эргэлзэж байна", guess: "Таамаглаж байна" };
  // Өгөгдлийн файл дахь гарчгийн цэг тусгаарлагчийг харуулахдаа зураас болгоно (файлыг өөрчлөхгүй).
  const plainTitle = (value) => String(value ?? "").replace(/ [·•●] /g, " – ");
  let filterStarred = false;
  let currentUser = null;
  let pendingUser = null; // бүртгүүлсэн ч багшийн зөвшөөрөл хүлээж буй: дэлгэц зочны эрхээр ажиллана
  let simulations = [];
  let simulationEditId = null;
  let simulationFilter = null; // null: одоо үзэж буй бүлгээр; "" бол бүх бүлэг
  let exercises = [];
  let learningCatalog = { chapters: [], lessons: [] };
  let learningState = { lessons: [], attempts: [], errors: [] };
  let activeLessonId = null;
  let selectedLearningChapter = null;
  let selectedLearningTopic = null;
  let dailyQuiz = null;
  let dailyResult = null;
  let eeshMaterials = [];
  let eeshQuizzes = [];
  let activeEeshMaterial = null;
  let eeshMaterialResponses = {};
  let activeEeshSlide = 1;
  let eeshPresentationMode = false;
  let eeshGame = null;
  const learningQuizResults = new Map();
  const chapterGames = new Map();
  let assessmentTimer;
  let eeshQuizTimer;
  let toastTimer;
  let startedAt;
  let newJoinCode = "";
  let gradeCatalog = { grades: [], subjects: [], content: [] };
  function readStored(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function writeStored(key, value) {
    try { localStorage.setItem(key, value); } catch (error) { console.error("Сонголтыг хадгалж чадсангүй.", error); }
  }
  let selectedStudy = { grade: readStored("tsedo-grade") || "12", subject: readStored("tsedo-subject") || "mathematics" };

  // ===== Нүүрний ангийн баннер: зөвхөн сонгосон ангийн SVG-г ачаална =====
  const GRADE_BANNERS = {
    default: ["Tsedo's math", "Тооноор харсан математик"],
    6: ["6-р анги – Бутархай, хувь", "Бүхлийг тэнцүү хэсэгт хувааж, хэсгийг нь тоолъё."],
    7: ["7-р анги – Рационал тоо", "Эерэг, сөрөг тоог тоон шулуун дээр байрлуулъя."],
    8: ["8-р анги – Тэгшитгэл", "Жинлүүрийн хоёр талыг тэнцүү байлгаж x-ийг олъё."],
    9: ["9-р анги – Пифагорын теорем", "Тэгш өнцөгт гурвалжны талуудын холбоог нээе."],
    10: ["10-р анги – Функц, график", "x өөрчлөгдөхөд y хэрхэн өөрчлөгдөхийг графикаас уншъя."],
    11: ["11-р анги – Тригонометр", "Нэгж тойргоос синус, косинусыг харъя."],
    12: ["12-р анги – Уламжлал, интеграл", "Магадлал, ЭЕШ-ын бэлтгэлээ нэг дор."]
  };
  const gradeBannerElement = document.querySelector("#gradeBanner");
  const bannerMotion = window.bannerMotion(gradeBannerElement, document.querySelector("#bannerPause"));
  const bannerFiles = new Map();
  let bannerShown = "";
  let bannerRequest = 0;

  function bannerKey() {
    const saved = readStored("tsedo-grade");
    return saved && Object.hasOwn(GRADE_BANNERS, saved) ? saved : "default";
  }

  function illustration(name) {
    if (!bannerFiles.has(name)) {
      // Хувилбарын дугаар: зураг өөрчлөгдөхөд хөтөч, Cloudflare хуучин зургийг өгөхгүй.
      const version = document.querySelector('meta[name="art-version"]')?.content || "0";
      const request = fetch(`assets/illustrations/${name}.svg?v=${version}`).then((response) => {
        if (!response.ok) throw new Error(`Зураг олдсонгүй: ${name} (${response.status}).`);
        return response.text();
      });
      request.catch(() => bannerFiles.delete(name));
      bannerFiles.set(name, request);
    }
    return bannerFiles.get(name);
  }

  // data-icon="нэр" гэсэн хоосон газруудад ангийн дүрсийг оруулна.
  function fillIcons(root) {
    root.querySelectorAll("[data-icon]:empty").forEach(async (slot) => {
      try {
        slot.innerHTML = await illustration(`icon-${slot.dataset.icon}`);
      } catch (error) {
        console.error("Дүрсийг ачаалж чадсангүй.", error);
      }
    });
  }
  // Тарвага маскот: "mascot" (үндсэн), "mascot-happy" (баярласан), "mascot-thinking" (бодож буй).
  const mascotSlot = (state = "mascot") => `<span class="sim-icon mascot" data-icon="${state}" aria-hidden="true"></span>`;
  const emptyMascot = (message, state) => `<div class="empty-state empty-mascot">${mascotSlot(state)}<p>${message}</p></div>`;
  // Дэлгэц дахин зурагдах бүрд шинээр гарсан маскотын зайг дүүргэнэ.
  let mascotQueued = false;
  new MutationObserver(() => {
    if (mascotQueued) return;
    mascotQueued = true;
    requestAnimationFrame(() => {
      mascotQueued = false;
      document.querySelectorAll(".mascot:empty").forEach((slot) => fillIcons(slot.parentElement));
    });
  }).observe(document.body, { childList: true, subtree: true });
  requestAnimationFrame(() => fillIcons($("#emptyState")));
  // Зөв бол баярласан, буруу бол бодож буй тарвага.
  const cheerMarkup = (correct, label = correct ? "Зөв!" : "Дахиад оролдоорой!") =>
    `<div class="cheer ${correct ? "cheer-ok" : "cheer-try"}">${mascotSlot(correct ? "mascot-happy" : "mascot-thinking")}<strong>${label}</strong></div>`;
  const AWARD_ICONS = ["trophy", "medal", "star"];
  const GRADE_ICONS = { 6: "fraction", 7: "numberline", 8: "balance", 9: "pythagoras", 10: "graph", 11: "unitcircle", 12: "integral" };

  async function updateGradeBanner(key = bannerKey()) {
    document.querySelectorAll("[data-grade-card]").forEach((card) => card.setAttribute("aria-pressed", String(card.dataset.gradeCard === key)));
    if (key === bannerShown) return;
    const request = ++bannerRequest;
    let markup;
    try {
      markup = await illustration(`banner-${key}`);
    } catch (error) {
      console.error("Ангийн баннерыг ачаалж чадсангүй.", error);
      if (key !== "default") return updateGradeBanner("default");
      return;
    }
    const art = gradeBannerElement.querySelector("#gradeBannerArt");
    if (bannerShown && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      art.classList.add("fading");
      await new Promise((resolve) => window.setTimeout(resolve, 350));
    }
    if (request !== bannerRequest) return; // энэ хооронд өөр анги сонгосон
    gradeBannerElement.querySelector("#gradeBannerTitle").textContent = GRADE_BANNERS[key][0];
    gradeBannerElement.querySelector("#gradeBannerSubtitle").textContent = GRADE_BANNERS[key][1];
    art.innerHTML = markup;
    gradeBannerElement.dataset.banner = key;
    bannerMotion.show(key, art.querySelector("svg"));
    // Утсан дээр анги сонгох эгнээ гүйдэг тул сонгосон ангийг харагдахаар гүйлгэнэ.
    const strip = document.querySelector("#gradeCards"), chosen = strip.querySelector('[aria-pressed="true"]');
    if (chosen) strip.scrollLeft = chosen.offsetLeft - strip.offsetLeft - (strip.clientWidth - chosen.offsetWidth) / 2;
    art.classList.remove("fading");
    bannerShown = key;
  }

  function selectedContent() {
    return gradeCatalog.content.find((item) => item.grade === selectedStudy.grade && item.subject === selectedStudy.subject);
  }

  function renderStudyPicker() {
    const gradeSelect = $("#gradeSelect");
    const subjectSelect = $("#subjectSelect");
    if (!gradeSelect || !subjectSelect || !gradeCatalog.grades.length) return;
    gradeSelect.innerHTML = gradeCatalog.grades.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.label)}</option>`).join("");
    const mathSubjects = gradeCatalog.subjects.filter((item) => item.id === "mathematics");
    subjectSelect.innerHTML = mathSubjects.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.label)}</option>`).join("");
    selectedStudy.subject = "mathematics";
    writeStored("tsedo-subject", "mathematics");
    gradeSelect.value = selectedStudy.grade;
    subjectSelect.value = selectedStudy.subject;
    const grade = gradeCatalog.grades.find((item) => item.id === selectedStudy.grade);
    const subject = gradeCatalog.subjects.find((item) => item.id === selectedStudy.subject);
    const content = selectedContent();
    chapters = content?.curriculum || window.curriculum.chapters;
    const gradeLabel = grade?.label || `${selectedStudy.grade}-р анги`;
    const subjectLabel = subject?.label || "Математик";
    const studyLabel = `${gradeLabel} – ${subjectLabel}`;
    const brandLabel = $("#brandStudyLabel");
    if (brandLabel) brandLabel.textContent = studyLabel;
    updateGradeBanner();
    const exerciseChapter = $("#exerciseChapter");
    if (exerciseChapter) {
      exerciseChapter.innerHTML = chapters.map((chapter) => `<option value="${escapeHtml(chapter.id)}">${escapeHtml(chapter.number)} – ${escapeHtml(chapter.title)}</option>`).join("");
    }
    const hideEesh = ["6", "7", "8", "9", "10", "11"].includes(selectedStudy.grade);
    document.querySelector('.nav-link[href="#eesh"]')?.classList.toggle("hidden", hideEesh);
    if (hideEesh && window.location.hash === "#eesh") window.location.hash = "#home";
    $("#studyPickerMessage").innerHTML = content?.status === "ready"
      ? `<strong>Контент бэлэн.</strong> ${content.lesson_count} сэдэв – ${content.exercise_count || "PDF-д байгаа"} дасгал – ${content.assessment_count || "сэдэвчилсэн"} шалгалт. ${content.source_url ? `<a href="${escapeHtml(content.source_url)}" target="_blank" rel="noopener noreferrer">Сурах бичгийн PDF нээх ↗</a>` : ""}`
      : content?.status === "source_uploaded" || content?.status === "partial"
        ? `<strong>Эх файл хүлээн авсан.</strong> Бүлэг, сэдвийн бүтэц бэлэн; дасгал, шалгалтын интерактив хувилбарыг боловсруулах шатанд байна. ${content.source_url ? `<a href="${escapeHtml(content.source_url)}" target="_blank" rel="noopener noreferrer">PDF нээх ↗</a>` : ""}`
        : `<strong>Энэ сонголтын бүтэц бэлэн.</strong> Бүлгийн PDF файл нэмэгдэхэд хичээл, дасгал, шалгалт энд автоматаар холбогдоно.`;
    if (typeof renderStats === "function") renderStats();
    if (typeof renderChapters === "function") renderChapters();
    if (typeof renderCriteria === "function") renderCriteria();
    if (typeof renderLearning === "function") renderLearning();
    if (typeof renderExercises === "function") renderExercises();
    if (typeof loadSimulations === "function") loadSimulations().catch((error) => showToast(error.message));
    if (typeof loadTextbooks === "function") loadTextbooks().catch((error) => showToast(error.message));
    updateSectionView();
  }

  async function loadGradeCatalog() {
    gradeCatalog = await api("/api/catalog");
    renderStudyPicker();
  }

  async function api(path, options = {}) {
    if (previewStudent && options.method && options.method !== "GET" && !path.startsWith("/api/auth/")) {
      throw new Error("Урьдчилан харах горим: юу ч хадгалагдахгүй. Багшийн горимд буцаарай.");
    }
    const response = await fetch(path, {
      credentials: "same-origin",
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers
      }
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Хүсэлтийг гүйцэтгэж чадсангүй.");
    return result;
  }

  async function post(path, body = {}) {
    return api(path, { method: "POST", body: JSON.stringify(body) });
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("show"), 3200);
  }

  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.body.classList.toggle("dark-mode", isDark);
    const button = $("#themeToggle");
    button.setAttribute("aria-label", isDark ? "Цайвар горим асаах" : "Харанхуй горим асаах");
    button.title = isDark ? "Цайвар горим" : "Харанхуй горим";
    button.innerHTML = `<i data-lucide="${isDark ? "sun" : "moon"}" aria-hidden="true"></i>`;
    if (window.lucide) window.lucide.createIcons({ attrs: { "stroke-width": 1.8 } });
  }

  function requireEeshViewerAccess() {
    if (currentUser?.role === "student" || currentUser?.role === "teacher") return true;
    requireLogin();
    return false;
  }

  function requireLogin() {
    if (currentUser) return true;
    openAuth();
    showToast("Энэ үйлдлийг хийхийн тулд бүртгүүлж эсвэл нэвтэрнэ үү.");
    return false;
  }

  function requireStudent() {
    if (currentUser?.role === "student") return true;
    if (currentUser) showToast("Энэ сорилыг сурагчийн эрхээр ажиллуулна.");
    else requireLogin();
    return false;
  }

  function updateSectionView() {
    const requested = window.location.hash.replace(/^#/, "") || "home";
    const target = document.getElementById(requested);
    const activeSection = target?.closest(".content-section") || (target?.classList.contains("content-section") ? target : null);
    const isHome = requested === "home" || !activeSection;
    $("#homeBoard").classList.toggle("section-hidden", !isHome);
    document.body.classList.toggle("on-home", isHome);
    if (isHome || requested === "curriculum" || requested === "tests") scheduleHome();
    if (requested === "progress") renderProgress();
    document.querySelectorAll("main > .content-section").forEach((section) => {
      section.classList.toggle("section-hidden", isHome || section !== activeSection);
    });
    const currentId = document.querySelector(`.nav-link[href="#${CSS.escape(requested)}"]`) ? requested : (isHome ? "home" : activeSection.id);
    document.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", link.getAttribute("href") === `#${currentId}`));
    updateBreadcrumb(isHome ? "home" : currentId, activeSection);
  }

  // Бүх хуудсанд ижил: “Нүүр / <цэсний нэр>”
  function updateBreadcrumb(id, section) {
    const label = $("#breadcrumbCurrent");
    if (!label) return;
    const link = document.querySelector(`.nav-link[href="#${CSS.escape(id)}"]`);
    const linkText = link ? [...link.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent).join("").trim() : "";
    label.textContent = id === "home" ? "Өнөөдрийн самбар" : linkText || section?.querySelector("h2")?.textContent || "";
  }

  function renderStats() {
    const criteria = chapters.reduce((sum, chapter) => sum + chapter.criteria.length, 0);
    $("#criterionSummary").textContent = `${criteria} шалгуур – ${chapters.length} бүлэг`;
  }

  // ===== Өнөөдрийн самбар (нүүр хуудас) =====
  const STATE_NAMES = { new: "Эхлээгүй", practicing: "Дадлага хийж байна", mastered: "Эзэмшсэн" };
  const BADGE_NAMES = { first_win: "Анхны зөв хариулт", five_wins: "5 зөв хариулт", score_50: "50 онооны медаль", score_100: "100 онооны медаль" };
  const NO_DATA = "Одоохондоо мэдээлэл алга – эхний дасгалаа хийгээрэй.";

  function lessonState(progress) {
    return progress?.completed_at ? "mastered" : progress?.viewed_at || progress?.quiz_attempts ? "practicing" : "new";
  }

  function formatDay(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("sv-SE", { timeZone: "Asia/Ulaanbaatar" });
  }

  function dueAt(selector) {
    const value = $(selector)?.value;
    return value ? `${value}T23:59:00+08:00` : null;
  }

  function daysText(days) {
    return days === 0 ? "Өнөөдөр" : days === 1 ? "Маргааш" : `${days} хоногийн дараа`;
  }

  function scheduleHome() {
    window.clearTimeout(homeTimer);
    homeTimer = window.setTimeout(loadHome, 60);
  }

  async function loadHome() {
    const request = ++homeRequest;
    try {
      const result = await api(`/api/home?grade=${encodeURIComponent(selectedStudy.grade)}${previewStudent ? "&preview=1" : ""}`);
      if (request !== homeRequest) return;
      homeData = result;
      renderHome();
    } catch (error) {
      if (request !== homeRequest) return;
      console.error("Өнөөдрийн самбарыг ачаалж чадсангүй.", error);
      $("#homeContent").innerHTML = `<div class="home-card"><p class="home-empty">Самбарыг ачаалж чадсангүй. Холболтоо шалгаад дахин оролдоорой.</p><button class="filter-button home-button" type="button" data-home="reload">Дахин оролдох</button></div>`;
    }
  }

  // Нэг баннерын зүүн тал: хөрөг, мэндчилгээ, цуваа, зураг солих товчнууд.
  let siteCover = "";

  // Багш, зочинд багшийн (нүүрний) зураг; сурагчид өөрийн зураг. Аль нь ч байхгүй бол нэрний эхний үсэг.
  function heroPortrait() {
    const own = currentUser?.profile_image;
    const image = currentUser?.role === "student" ? own : siteCover || own;
    return image
      ? `<img class="hero-portrait" src="${escapeHtml(image)}" alt="">`
      : `<span class="hero-portrait" aria-hidden="true">${escapeHtml((currentUser?.display_name || "∑").slice(0, 1).toLocaleUpperCase("mn"))}</span>`;
  }

  function renderHero(data) {
    const name = currentUser?.display_name;
    const facts = data.role === "student"
      ? `<span class="home-fact">${data.streak ? `${data.streak} өдөр дараалан` : "Цуваа эхлээгүй"}</span><span class="home-fact" title="Дараагийн түвшин хүртэл ${data.points_to_next_level} тоглоомын оноо">Түвшин ${data.level}</span>`
      : `<span class="home-fact">${data.role === "teacher" ? "Багш" : "Зочин"}</span>`;
    const school = `<img class="home-school-logo" src="${escapeHtml(schoolLogo || "school-logo.png")}" alt="Сургуулийн лого">`;
    $("#heroGreet").innerHTML = `<div class="hero-greet">${heroPortrait()}<div><p class="hero-hello">Сайн байна уу${name ? `, ${escapeHtml(name)}` : ""}!</p><div class="home-facts">${school}${facts}</div></div></div>`;
    renderHeroEdit(data.role);
  }

  // Нэг "Засах" товчны цэс: профайл зураг бүх хэрэглэгчид, нүүр зураг ба лого зөвхөн багшид.
  // Зочин болон "Сурагчаар харах" горимд товч огт байхгүй.
  function renderHeroEdit(role) {
    const item = (action, label, hint) => `<button type="button" data-home="${action}"><strong>${label}</strong><small>${hint}</small></button>`;
    $("#heroTools").innerHTML = currentUser && !previewStudent
      ? `<div class="hero-edit"><button class="hero-edit-toggle" type="button" aria-expanded="false" aria-controls="heroEditMenu"><span aria-hidden="true">✎</span> Засах</button><div class="hero-edit-menu" id="heroEditMenu" hidden>${role === "teacher" ? `${item("cover", "Нүүр зураг солих", "4 MB хүртэл, бүгдэд харагдана")}${item("schoollogo", "Лого солих", "Сургуулийн лого, 4 MB хүртэл")}` : ""}${item("photo", "Миний зураг солих", "2 MB хүртэл")}</div></div>`
      : "";
  }

  function setHeroMenu(open) {
    const toggle = $("#heroTools .hero-edit-toggle");
    if (!toggle) return;
    toggle.setAttribute("aria-expanded", String(open));
    $("#heroEditMenu").hidden = !open;
  }

  document.addEventListener("click", (event) => {
    const toggle = event.target.closest(".hero-edit-toggle");
    setHeroMenu(Boolean(toggle) && toggle.getAttribute("aria-expanded") !== "true");
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || $("#heroEditMenu")?.hidden !== false) return;
    setHeroMenu(false);
    $("#heroTools .hero-edit-toggle").focus();
  });

  function homeToday(data) {
    if (data.role === "guest") {
      return `<section class="home-card home-today"><div class="home-card-head"><h2>Өнөөдрийн зорилго</h2></div><p class="home-empty">Нэвтэрвэл таны ахицад тохирсон өнөөдрийн даалгавар энд гарна.</p><div class="home-start"><button class="primary-button home-primary" type="button" data-home="login">Нэвтрэх</button></div></section>`;
    }
    if (!data.today.length) {
      return `<section class="home-card home-today"><div class="home-card-head"><h2>Өнөөдрийн зорилго</h2></div><p class="home-empty">Энэ ангийн хичээл, дасгал хараахан бэлэн болоогүй байна. Дээрх сонголтоос өөр анги сонгоорой.</p></section>`;
    }
    const done = data.today.filter((task) => task.done).length;
    const next = data.today.findIndex((task) => !task.done);
    const tasks = data.today.map((task, index) => `<li><button class="home-task${task.done ? " done" : ""}${index === next ? " next" : ""}" type="button" data-home="task" data-index="${index}"><span class="home-check" aria-hidden="true">${task.done ? "✓" : index + 1}</span><span><strong>${escapeHtml(task.title)}</strong><small>${escapeHtml(task.detail)}</small></span><em>${task.done ? "Биелсэн" : "›"}</em></button></li>`).join("");
    return `<section class="home-card home-today"><div class="home-card-head"><div><h2>Өнөөдрийн зорилго</h2><p>${next < 0 ? "Өнөөдрийн зорилгоо биелүүллээ!" : `${data.today.length - done} даалгавар үлдлээ.`}</p></div>
      <div class="home-ring" style="--done:${Math.round(done / data.today.length * 100)}" role="img" aria-label="${data.today.length} даалгавраас ${done} биелсэн"><span>${done}/${data.today.length}</span></div></div>
      ${data.stats.has_activity ? "" : `<p class="home-empty">${NO_DATA}</p>`}
      <ul class="home-tasks">${tasks}</ul>
      <div class="home-start"><button class="primary-button home-primary" type="button" data-home="${next < 0 ? "more" : "task"}" data-index="${next}">${next < 0 ? "Нэмж дасгал хийх" : "Эхлэх"}</button></div></section>`;
  }

  function homeJourney(data) {
    if (!data.journey.some((chapter) => chapter.topics.length)) return "";
    let number = 0;
    const road = data.journey.map((chapter) => `<div class="journey-chapter"><span class="journey-label">${escapeHtml(chapter.number)} – ${escapeHtml(chapter.title)}</span><ol>${chapter.topics.map((topic) => {
      number += 1;
      return `<li class="state-${topic.state}"><button type="button" class="journey-stop" data-home="topic" data-chapter="${escapeHtml(chapter.chapter_id)}" data-lesson="${escapeHtml(topic.lesson_id || "")}" aria-label="${escapeHtml(topic.title)}: ${STATE_NAMES[topic.state]}"><span class="journey-mark" aria-hidden="true">${topic.state === "mastered" ? "✓" : number}</span><span class="journey-title">${escapeHtml(topic.title)}</span></button></li>`;
    }).join("")}</ol></div>`).join("");
    return `<section class="home-card home-journey"><div class="home-card-head"><div><h2>Миний аялал</h2><p>Сэдэв дээр дарж орно. Хажуу тийш гүйлгээрэй.</p></div></div>
      <div class="state-legend">${Object.entries(STATE_NAMES).map(([key, label]) => `<span class="state-key state-${key}">${label}</span>`).join("")}</div>
      <div class="journey-road">${road}</div></section>`;
  }

  // ===== Өнөөдрийн картууд =====
  function dayCard(kind, title, body, note = "") {
    return `<section class="home-card day-card day-${kind}"><div class="home-card-head"><h2>${title}</h2>${note ? `<span class="day-note">${note}</span>` : ""}</div>${body}</section>`;
  }

  function dueText(task) {
    if (!task.due_at) return "Хугацаагүй";
    return task.days_left == null ? "Хугацаа өнгөрсөн" : `${daysText(task.days_left)}, ${escapeHtml(formatDay(task.due_at))}`;
  }

  function lessonCard(data) {
    const index = data.today.findIndex((task) => task.kind === "lesson");
    const task = data.today[index];
    const body = task
      ? `<p class="day-topic">${escapeHtml(task.detail)}</p><button class="filter-button home-button" type="button" data-home="task" data-index="${index}">Цахим хичээл нээх</button>`
      : `<p class="home-empty">${data.role === "student" ? "Энэ ангид үзэх хичээл алга." : "Нэвтэрвэл таны дараагийн хичээл энд гарна."}</p><a class="filter-button home-button" href="#learning">Цахим хичээл</a>`;
    return dayCard("lesson", "Өнөөдрийн хичээл", body, task?.done ? "Өнөөдөр үзсэн" : "");
  }

  function tasksCard(data) {
    const rows = data.tasks.map((task) => {
      const target = task.kind === "test" ? `data-home="test" data-assessment="${escapeHtml(task.assessment_id)}"` : `data-home="exercise" data-exercise="${escapeHtml(task.exercise_id)}" data-chapter="${escapeHtml(task.chapter_id)}"`;
      const late = task.due_at && task.days_left == null;
      return `<li><button type="button" class="day-row" ${target}><strong>${escapeHtml(task.title)}</strong><small>${task.kind === "test" ? "Шалгалт" : "Дасгал"}, ${escapeHtml(task.class_name)}</small><small class="day-due${late ? " late" : ""}">${dueText(task)}</small></button></li>`;
    }).join("");
    const rest = data.tasks_total - data.tasks.length;
    return dayCard("tasks", "Хийх даалгавар", rows ? `<ul class="day-list">${rows}</ul>${rest > 0 ? `<a class="day-more" href="#classroom">Бусад ${rest} даалгавар</a>` : ""}` : `<p class="home-empty">Хийх даалгавар алга.</p>`);
  }

  // ЭЕШ-ын долоо хоногийн шилдэг 5 (нэг ангийн жагсаалт).
  function eeshRanking(top) {
    return `<ol class="top-list">${top.map((row, index) => `<li${row.me ? ` class="me"` : ""}><b>${index + 1}</b><span>${escapeHtml(row.name)}${row.me ? " <em>Та</em>" : ""}</span><strong>${row.percent}%</strong></li>`).join("")}</ol>`;
  }

  function eeshCard(data) {
    const eesh = data.weekly_eesh;
    if (!eesh) return "";
    const date = eesh.date ? `<p class="day-topic">${daysText(eesh.days_left)}, ${escapeHtml(eesh.date)}</p>` : `<p class="home-empty">Сорилын өдрийг багш хараахан оруулаагүй.</p>`;
    const groups = eesh.classes.map((item) => `<div class="day-top"><span class="award-icon" data-icon="trophy" aria-hidden="true"></span><div><small>Энэ долоо хоногийн шилдэг 5</small><strong>${escapeHtml(item.name)}</strong></div></div>${item.top.length ? eeshRanking(item.top) : `<p class="home-empty">Энэ долоо хоногт сорил өгсөн сурагч алга.</p>`}`).join("");
    const top = eesh.joined
      ? `${groups}<p class="day-hint">Жагсаалт зөвхөн нэг ангийн сурагчдад харагдана.</p>`
      : `<p class="home-empty">Ангид элсвэл долоо хоногийн шилдэг 5 сурагч энд гарна.</p>`;
    return dayCard("eesh", "Долоо хоногийн ЭЕШ сорил", `${date}${top}<a class="filter-button home-button" href="#eesh">Сорил үзэх</a>`);
  }

  // Сүүлийн долоо хоногуудын дундаж гүйцэтгэл. Ажиллаагүй долоо хоногт цэг зурахгүй, шугам тасарна.
  function sparkline(weeks) {
    const x = (i) => 10 + i * (260 / Math.max(weeks.length - 1, 1)), y = (percent) => 72 - percent * 0.62;
    const lines = weeks.slice(1).map((week, i) => week.percent == null || weeks[i].percent == null ? "" : `<path d="M${x(i)} ${y(weeks[i].percent)}L${x(i + 1)} ${y(week.percent)}"/>`).join("");
    const points = weeks.map((week, i) => week.percent == null ? "" : `<circle cx="${x(i)}" cy="${y(week.percent)}" r="4.5"><title>${escapeHtml(week.start)}-нд эхэлсэн долоо хоног: ${week.percent}%</title></circle>`).join("");
    const summary = weeks.filter((week) => week.percent != null).map((week) => `${week.start}: ${week.percent}%`).join(", ");
    return `<svg class="spark" viewBox="0 0 280 82" role="img" aria-label="Долоо хоногийн дундаж гүйцэтгэл. ${escapeHtml(summary)}"><path class="spark-grid" d="M10 10H270M10 41H270M10 72H270"/><g class="spark-line">${lines}</g><g class="spark-points">${points}</g></svg>
      <div class="spark-axis"><span>${weeks.length} долоо хоногийн өмнөөс</span><span>энэ долоо хоног</span></div>`;
  }

  function growthCard(data) {
    const known = data.weeks.filter((week) => week.percent != null);
    const body = known.length
      ? `<p class="day-figure"><strong>${known[known.length - 1].percent}%</strong><span>сүүлд ажилласан долоо хоногийн дундаж</span></p>${sparkline(data.weeks)}<a class="day-more" href="#progress">Дэлгэрэнгүй ахиц</a>`
      : `<p class="home-empty">${data.role === "student" ? NO_DATA : "Нэвтэрвэл таны долоо хоногийн ахиц энд гарна."}</p><a class="filter-button home-button" href="#progress">Миний ахиц</a>`;
    return dayCard("growth", "Миний ахиц", body);
  }

  function linksCard() {
    const link = (hash, icon, label) => `<a class="day-link" href="#${hash}"><span aria-hidden="true">${icon}</span>${label}</a>`;
    return dayCard("links", "Шуурхай холбоос", `<div class="day-links">${link("simulations", "◈", "Симуляци")}${link("formulaReference", "∑", "Томьёоны лавлах")}${link("ai", "✦", "AI туслах")}</div>`);
  }

  function studentCards(data) {
    return `<div class="today-grid">${lessonCard(data)}${data.role === "student" ? tasksCard(data) : ""}${eeshCard(data)}${growthCard(data)}${linksCard()}</div>`;
  }

  function teacherCards(data) {
    const pending = data.classes.reduce((sum, item) => sum + item.pending_review, 0);
    const students = data.classes.reduce((sum, item) => sum + item.student_count, 0);
    const sorted = [...data.classes].sort((a, b) => b.pending_review - a.pending_review);
    const waiting = sorted.filter((item) => item.pending_review > 0).slice(0, 3)
      .map((item) => `<li><button type="button" class="day-row day-pair" data-home="assess" data-class="${escapeHtml(item.id)}"><strong>${escapeHtml(item.name)}</strong><span>${item.pending_review} хариулт</span></button></li>`).join("");
    const review = dayCard("tasks", "Шалгах ажил", `<p class="day-figure"><strong>${pending}</strong><span>${data.classes.length ? `хариулт. ${data.classes.length} анги, ${students} сурагч` : "Одоогоор анги үүсгээгүй байна"}</span></p>${waiting ? `<ul class="day-list">${waiting}</ul>` : ""}<div class="home-start"><button class="primary-button home-primary" type="button" data-home="classroom">${data.classes.length ? "Миний анги нээх" : "Анги үүсгэх"}</button></div>`);
    const averages = [...data.classes].sort((a, b) => String(a.grade).localeCompare(String(b.grade), "mn", { numeric: true }) || a.name.localeCompare(b.name, "mn"))
      .map((item) => `<li class="day-average"><span>${escapeHtml(item.name)}</span><span class="day-bar" aria-hidden="true"><i style="width:${item.average_percent ?? 0}%"></i></span><strong>${item.average_percent == null ? "—" : `${Math.round(item.average_percent)}%`}</strong></li>`).join("");
    const average = dayCard("growth", "Ангийн дундаж оноо", averages ? `<ul class="day-list day-averages">${averages}</ul><p class="day-hint">Дасгалын хариултын дундаж</p>` : `<p class="home-empty">Анги үүсгэсний дараа энд гарна.</p>`);
    const rows = data.messages.map((item) => `<li><button type="button" class="day-row" data-home="message" data-contact="${escapeHtml(item.sender_id)}"><strong>${escapeHtml(item.name)}${item.unread ? ` <em>Шинэ</em>` : ""}</strong><span class="day-body">${escapeHtml(item.body)}</span><small>${escapeHtml(chatTime(item.created_at))}</small></button></li>`).join("");
    const messages = dayCard("eesh", "Сүүлийн мессежүүд", rows ? `<ul class="day-list">${rows}</ul><a class="day-more" href="#chat">Бүх чат</a>` : `<p class="home-empty">Сурагчаас ирсэн мессеж алга.</p><a class="filter-button home-button" href="#chat">Чат нээх</a>`);
    return `<div class="today-grid">${review}${average}${messages}</div>`;
  }

  function goalBar(classroom) {
    if (!classroom.goal) return `<p class="home-empty">Энэ долоо хоногт анги нийт ${classroom.progress} дасгал зөв бодсон. Багш зорилт тавиагүй байна.</p>`;
    const percent = Math.min(100, Math.round(classroom.progress / classroom.goal * 100));
    return `<div class="goal-line"><span>Долоо хоногийн ангийн зорилт</span><strong>${classroom.progress} / ${classroom.goal}</strong></div><div class="goal-track${percent >= 100 ? " reached" : ""}" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><span style="width:${percent}%"></span></div><small class="goal-note">${percent >= 100 ? "Зорилт биеллээ!" : "Зөв бодсон дасгалаар тоолно."}</small>`;
  }

  function homeClass(data) {
    if (data.role !== "student") return `<section class="home-card"><div class="home-card-head"><h2>Анги ба амжилт</h2></div><p class="home-empty">Нэвтэрч ангидаа элсвэл ангийн зорилт, таны тэмдэг энд харагдана.</p></section>`;
    const classes = data.classes.length
      ? data.classes.map((item) => `<div class="home-class"><h3>${escapeHtml(item.name)}</h3>${goalBar(item)}</div>`).join("")
      : `<p class="home-empty">Та энэ түвшний ангид элсээгүй байна.</p><a class="filter-button home-button" href="#classroom">Ангид элсэх</a>`;
    const badges = data.badges.length
      ? `<div class="badge-list">${data.badges.map((badge) => `<span class="badge-pill"><span class="award-icon" data-icon="medal" aria-hidden="true"></span>${escapeHtml(BADGE_NAMES[badge.badge_code] || badge.badge_code)}</span>`).join("")}</div>`
      : `<p class="home-empty">Энэ долоо хоногт тэмдэг аваагүй байна.</p>`;
    return `<section class="home-card"><div class="home-card-head"><h2>Анги ба амжилт</h2></div>${classes}<h3 class="home-sub">Энэ долоо хоногийн тэмдэг</h3>${badges}</section>`;
  }

  function homeStats(data) {
    const stats = data.stats;
    if (!stats) return "";
    if (!stats.has_activity) return `<section class="home-card"><div class="home-card-head"><h2>Миний үзүүлэлт</h2></div><p class="home-empty">${NO_DATA}</p></section>`;
    const items = [
      ["Дуусгасан дасгал", stats.solved_exercises, `${stats.total_exercises} дасгалаас зөв бодсон`],
      ["Эзэмшсэн сэдэв", stats.mastered_topics, `${stats.total_topics} сэдвээс`],
      ["Энэ долоо хоногт", `${stats.week_days} өдөр`, "хичээллэсэн"],
      ["Дундаж гүйцэтгэл", stats.average_percent == null ? "–" : `${stats.average_percent}%`, stats.average_percent == null ? "Хариулт илгээгээгүй байна" : "дасгал, сорил, шалгалт"]
    ];
    return `<section class="home-stats" aria-label="Миний үзүүлэлт">${items.map(([label, value, note]) => `<article class="home-stat"><span>${label}</span><strong>${value}</strong><small>${note}</small></article>`).join("")}</section>`;
  }

  // Нүүрний "Ангиуд": анги бүр ижил бүтэцтэй карт.
  function teacherClassCard(item) {
    const id = escapeHtml(item.id);
    const button = (action, label) => `<button class="filter-button home-button" type="button" data-home="${action}" data-class="${id}">${label}</button>`;
    const stat = (label, value, alert = false) => `<div${alert ? ` class="alert"` : ""}><dt>${label}</dt><dd>${value}</dd></div>`;
    const body = item.student_count
      ? `<dl class="class-stats">${stat("Дасгалын дундаж", item.average_percent == null ? "—" : `${item.average_percent}%`)}${stat("7 хоногт зөв бодсон", item.progress)}${stat("Шалгах хариулт", item.pending_review, item.pending_review > 0)}</dl>
        <div class="class-goal">${item.goal ? goalBar(item) : `<p>Долоо хоногийн зорилт тавиагүй.</p>`}${item.grade === "12" ? `<p>ЭЕШ-ын сорил: <b>${item.eesh_days_left == null ? "өдөр оруулаагүй" : daysText(item.eesh_days_left)}</b></p>` : ""}</div>
        ${item.grade === "12" ? `<div class="class-top"><h4>ЭЕШ: энэ долоо хоногийн шилдэг 5</h4>${item.eesh_top.length ? eeshRanking(item.eesh_top) : `<p>Энэ долоо хоногт сорил өгсөн сурагч алга.</p>`}</div>` : ""}
        <div class="class-actions">${button("assess", "Үнэлгээ харах")}${button("goals", "Зорилт тавих")}</div>`
      : `<p class="class-none">Сурагч элсээгүй байна.</p><div class="class-actions">${button("students", "Сурагч нэмэх")}</div>`;
    const symbol = GRADE_ICONS[item.grade] ? `<span class="class-icon" data-icon="${GRADE_ICONS[item.grade]}" aria-hidden="true"></span>` : "";
    return `<article class="teacher-class"><header>${symbol}<h3>${escapeHtml(item.name)}</h3><span>${escapeHtml(item.grade)}-р анги</span><span>${item.student_count} сурагч</span></header>${body}</article>`;
  }

  function homeTeacher(data) {
    const classes = [...data.classes]
      .sort((a, b) => String(a.grade).localeCompare(String(b.grade)) || a.name.localeCompare(b.name, "mn"))
      .map(teacherClassCard).join("");
    const waiting = data.pending_registrations
      ? `<section class="home-card"><div class="home-card-head"><div><h2>Шинэ бүртгэл</h2><p>${data.pending_registrations} сурагч таны зөвшөөрлийг хүлээж байна.</p></div><button class="primary-button home-button" type="button" data-home="registrations">Харах</button></div></section>`
      : "";
    return `${waiting}${teacherCards(data)}
      ${classes ? `<section class="home-card"><div class="home-card-head"><h2>Ангиуд</h2></div><div class="home-class-grid">${classes}</div></section>` : ""}`;
  }

  function renderHome() {
    const data = homeData;
    if (!data) return;
    const host = $("#homeContent");
    renderHero(data);
    host.innerHTML = (data.role === "teacher"
      ? homeTeacher(data)
      : `${studentCards(data)}${homeToday(data)}${homeJourney(data)}${homeClass(data)}${homeStats(data)}`);
    fillIcons(host);
    // Аяллын замыг сурагчийн одоогийн сэдэв рүү гүйлгэнэ.
    const road = host.querySelector(".journey-road");
    const current = road?.querySelector(".state-practicing") || (road?.querySelector(".state-mastered") && road.querySelector(".state-new"));
    if (current) road.scrollLeft += current.getBoundingClientRect().left - road.getBoundingClientRect().left - road.clientWidth / 3;
    applyCurrentChapter();
    renderLearning();
    paintChapterMastery();
    renderAssessmentList();
  }

  function showSection(hash, selector) {
    window.location.hash = hash;
    updateSectionView();
    window.setTimeout(() => {
      const target = selector ? document.querySelector(selector) : null;
      if (target) target.scrollIntoView({ block: "start" });
      else window.scrollTo({ top: 0 });
    }, 80);
  }

  async function openHomeLesson(lessonId) {
    if (!learningCatalog.lessons.some((item) => item.id === lessonId)) await loadLearning();
    showSection("learning", ".lesson-article");
    await openLesson(lessonId);
  }

  // Бодлого руу шилжих бүх товч (нүүр, даалгавар, алдаа давтах) энэ нэг замаар явна.
  async function openExercise(exerciseId, chapterId) {
    try {
      const chapterSelect = $("#exerciseChapter");
      $("#exerciseLevel").value = "";
      if (chapterId && [...chapterSelect.options].some((option) => option.value === chapterId)) chapterSelect.value = chapterId;
      exerciseCurrentId = exerciseId || null;
      await refreshData();
      const selector = exerciseId ? `.exercise-card[data-exercise="${CSS.escape(exerciseId)}"]` : null;
      showSection("exercises", exerciseMode === "list" ? selector : null);
      if (selector) window.setTimeout(() => document.querySelector(`#exerciseList ${selector} input[name="answer"]`)?.focus({ preventScroll: true }), 150);
    } catch (error) {
      showToast(error.message);
    }
  }

  async function runHomeAction(button) {
    const action = button.dataset.home;
    if (action === "reload") return loadHome();
    if (action === "login") return openAuth();
    if (action === "cover") return $("#coverImageInput").click();
    if (action === "photo") return $("#profilePhotoInput").click();
    if (action === "schoollogo") return $("#schoolLogoInput").click();
    if (action === "classroom") return showSection("classroom");
    if (action === "registrations") {
      classroomView = "classes";
      showSection("classroom");
      await refreshClassroom();
      return $("#registrationBox")?.scrollIntoView({ block: "start" });
    }
    if (action === "more") return showSection("exercises");
    if (["goals", "students", "assess"].includes(action)) {
      teacherClassId = button.dataset.class;
      teacherTab = action === "goals" ? "assign" : "students";
      classroomView = action === "assess" ? "center" : "classes";
      showSection("classroom");
      await refreshClassroom();
      const target = { goals: "#classGoalForm", students: "#addStudentForm" }[action];
      return target ? $(target)?.scrollIntoView({ block: "center" }) : null;
    }
    if (action === "exercise") return openExercise(button.dataset.exercise, button.dataset.chapter);
    if (action === "message") {
      chatActive = button.dataset.contact;
      return showSection("chat");
    }
    if (action === "test") {
      await refreshAssessments();
      $("#assessmentSelect").value = button.dataset.assessment;
      return showSection("tests");
    }
    if (action === "topic") {
      return button.dataset.lesson ? openHomeLesson(button.dataset.lesson) : openExercise(null, button.dataset.chapter);
    }
    const task = homeData?.today[Number(button.dataset.index)];
    if (!task) return;
    if (task.kind === "lesson") return openHomeLesson(task.lesson_id);
    if (task.kind === "errors") return task.exercise_id ? openExercise(task.exercise_id, task.chapter_id) : showSection("progress");
    if (!dailyQuiz) await loadLearning();
    return showSection("learning", "#dailyChallenge");
  }

  $("#homeBoard").addEventListener("click", (event) => {
    const button = event.target.closest("[data-home]");
    if (button) runHomeAction(button).catch((error) => showToast(error.message));
  });

  function classGoalForm(classroom) {
    return `<form class="platform-card form-stack" id="classGoalForm" data-class="${escapeHtml(classroom.id)}"><h3>Нүүр хуудасны зорилт</h3><label for="goalWeekly">Долоо хоногт ангиараа зөв бодох дасгалын тоо</label><input id="goalWeekly" type="number" min="1" max="10000" inputmode="numeric" value="${classroom.weekly_goal ?? ""}" placeholder="Жишээ: 100">${classroom.grade === "12" ? `<label for="goalEesh">ЭЕШ-ын сорилын өдөр</label><input id="goalEesh" type="date" value="${escapeHtml(classroom.eesh_date || "")}">` : ""}<button class="primary-button action-button">Зорилт хадгалах</button></form>`;
  }

  async function saveClassGoals(event) {
    event.preventDefault();
    const form = event.target;
    try {
      await post(`/api/classes/${encodeURIComponent(form.dataset.class)}/goals`, { weekly_goal: $("#goalWeekly").value, eesh_date: $("#goalEesh")?.value || "" });
      showToast("Ангийн зорилт хадгалагдлаа.");
      await refreshClassroom();
    } catch (error) {
      showToast(error.message);
    }
  }

  // ===== Одоо үзэж буй бүлэг: хоосон дэлгэцийн оронд автоматаар нээнэ =====
  function currentPosition() {
    const journey = homeData?.journey || [];
    const lessonTask = homeData?.today?.find((task) => task.kind === "lesson");
    const lesson = learningCatalog.lessons.find((item) => item.id === lessonTask?.lesson_id);
    if (lesson) return { chapterId: lesson.chapter_id, lessonId: lesson.id };
    const chapter = journey.find((item) => item.topics.some((topic) => topic.state === "practicing"))
      || journey.find((item) => item.topics.some((topic) => topic.state !== "mastered"))
      || journey[0];
    return { chapterId: chapter?.chapter_id || chapters[0]?.id || null, lessonId: null };
  }

  // Хэрэглэгч, анги солигдох бүрт нэг л удаа; дараа нь хэрэглэгчийн сонголтыг өөрчлөхгүй.
  function applyCurrentChapter() {
    const key = `${currentUser?.id || ""}/${selectedStudy.grade}/${previewStudent}`;
    if (!homeData || homeData.grade !== selectedStudy.grade || defaultsApplied === key) return;
    const { chapterId, lessonId } = currentPosition();
    if (!chapterId || !chapters.some((item) => item.id === chapterId)) return;
    defaultsApplied = key;
    selectedLearningChapter = chapterId;
    activeLessonId = lessonId;
    const exerciseChapter = $("#exerciseChapter");
    if (exerciseChapter && exerciseChapter.value !== chapterId) {
      exerciseChapter.value = chapterId;
      refreshData().catch((error) => console.error("Дасгалыг ачаалж чадсангүй.", error));
    }
    renderChapters();
    selectCurrentTest();
  }

  function selectCurrentTest() {
    const select = $("#assessmentSelect");
    if (!select || select.value || !selectedLearningChapter) return;
    const value = `${selectedLearningChapter}-unit-test`;
    if ([...select.options].some((option) => option.value === value)) select.value = value;
  }

  // ===== Хуудасны табууд. Засах, нэмэх, устгах хэрэгсэл зөвхөн багшийн "Удирдах" дотор =====
  const PAGE_TABS = {
    eesh: [["take", "Сорил өгөх"], ["game", "Тоглоомон дасгал"], ["materials", "Эх материал"], ["manage", "Удирдах"]]
  };
  const MANAGE_HINTS = {
    learning: "Хичээлээ сонгоод файл, видео, холбоос нэмэх эсвэл устгана.",
    simulations: "Симуляци нэмэх, засах, устгах.",
    textbooks: "Сурах бичгийн холбоос нэмэх эсвэл устгана.",
    contact: "Холбоо барих мэдээллээ оруулж, засна.",
    eesh: "Сорил нэмэх, нэгдсэн дүн харах, татах."
  };

  function renderManageTabs() {
    const teacher = isTeacherView();
    document.querySelectorAll("section[data-manage]").forEach((section) => {
      const options = PAGE_TABS[section.id] || [["view", "Үзэх"], ["manage", "Удирдах"]];
      let tabs = section.querySelector(":scope > .page-tabs");
      if (!tabs) {
        tabs = document.createElement("div");
        tabs.className = "page-tabs";
        tabs.setAttribute("role", "tablist");
        tabs.innerHTML = `${options.map(([key, label]) => `<button type="button" role="tab" data-manage-tab="${key}">${label}</button>`).join("")}<p class="manage-hint manage-only"></p>`;
        section.querySelector(":scope > .section-heading").after(tabs);
        tabs.querySelector(".manage-hint").textContent = MANAGE_HINTS[section.id] || "";
        tabs.addEventListener("click", (event) => {
          const tab = event.target.closest("[data-manage-tab]");
          if (!tab) return;
          pageTab[section.id] = tab.dataset.manageTab;
          renderManageTabs();
        });
      }
      let active = pageTab[section.id] || options[0][0];
      if (active === "manage" && !teacher) active = options[0][0];
      section.dataset.tab = active;
      section.classList.toggle("managing", active === "manage");
      tabs.classList.toggle("hidden", !teacher && !PAGE_TABS[section.id]);
      tabs.querySelectorAll("[data-manage-tab]").forEach((tab) => {
        const selected = tab.dataset.manageTab === active;
        tab.classList.toggle("hidden", tab.dataset.manageTab === "manage" && !teacher);
        tab.classList.toggle("active", selected);
        tab.setAttribute("aria-selected", String(selected));
      });
    });
  }

  // ===== Багшийн "Сурагчаар харах" =====
  function setPreview(on) {
    previewStudent = on && currentUser?.role === "teacher";
    defaultsApplied = "";
    renderProfile();
    renderProgress();
    renderLearning();
    renderDailyQuiz();
    loadSimulations().catch((error) => showToast(error.message));
    if (currentUser && !eeshPdfExam) loadEeshPdf();
    refreshClassroom().catch((error) => showToast(error.message));
    updateSectionView();
    window.scrollTo({ top: 0 });
  }

  $("#previewToggle").addEventListener("click", () => setPreview(!previewStudent));
  $("#previewExit").addEventListener("click", () => setPreview(false));

  function renderObjective(objective) {
    const starred = objective.code.includes("*");
    return `<div class="objective-row"><span class="objective-code${starred ? " starred" : ""}">${escapeHtml(objective.code.replace("*", ""))}${starred ? " ✦" : ""}</span><p>${escapeHtml(objective.text)}</p></div>`;
  }

  const chapterGameTitles = {
    absolute: "Модулийн марафон",
    polynomials: "Олон гишүүнтийн код тайлагч",
    functions: "Функцийн эрэлд",
    derivatives: "Уламжлалын хурдны сорил",
    integrals: "Интегралын эрдэнэс",
    probability: "Магадлалын сорил",
    complex: "Комплекс тооны портал"
  };

  function chapterGameMarkup(chapter, game) {
    const title = chapterGameTitles[chapter.id] || `${chapter.title} – сорил`;
    if (!game) {
      return `<div class="chapter-game-card"><div class="chapter-game-intro"><span class="chapter-game-icon">🎮</span><div><strong>${escapeHtml(title)}</strong><span>3 бодлого – зөв хариултад оноо, хурдан бодвол бонус</span></div></div><button class="filter-button chapter-game-start" type="button" data-start-chapter-game="${escapeHtml(chapter.id)}">Тоглож эхлэх <span aria-hidden="true">→</span></button><div class="chapter-game-area" id="chapter-game-${escapeHtml(chapter.id)}" aria-live="polite"></div></div>`;
    }

    if (game.completed) {
      return `<div class="chapter-game-card"><div class="chapter-game-intro"><span class="chapter-game-icon">🏆</span><div><strong>${escapeHtml(title)}</strong><span>${game.correctCount}/3 зөв – нийт ${game.score} оноо</span></div></div><button class="filter-button chapter-game-start" type="button" data-start-chapter-game="${escapeHtml(chapter.id)}">Дахин тоглох ↻</button></div>`;
    }

    const exercise = game.questions[game.index];
    const feedback = game.feedback
      ? `${cheerMarkup(game.feedback.correct)}<div class="chapter-game-feedback ${game.feedback.correct ? "correct" : "incorrect"}">${game.feedback.correct ? `Зөв! +${game.feedback.points_earned} оноо${game.feedback.bonus_points ? ` – хурдны бонус +${game.feedback.bonus_points}` : ""}` : "Одоохондоо оноо нэмэгдсэнгүй. Дараагийн бодлогоо оролдоорой."}</div><button class="filter-button chapter-game-next" type="button" data-next-chapter-game="${escapeHtml(chapter.id)}">${game.index === game.questions.length - 1 ? "Дүн харах" : "Дараагийн бодлого →"}</button>`
      : `<form class="chapter-game-form" data-chapter-game="${escapeHtml(chapter.id)}">${exercise.choices?.length ? choiceField("answer", exercise.choices) : `<label for="game-answer-${escapeHtml(chapter.id)}">Хариулт<input id="game-answer-${escapeHtml(chapter.id)}" name="answer" required maxlength="1000" autocomplete="off" data-math></label>`}<button class="primary-button action-button" type="submit">Шалгах ✨</button></form>`;

    return `<div class="chapter-game-card"><div class="chapter-game-intro"><span class="chapter-game-icon">🎯</span><div><strong>${escapeHtml(title)} – ${game.index + 1}/3</strong><span>${escapeHtml(exercise.topic)} – Оноо: ${game.score}</span></div></div><div class="chapter-game-progress" role="progressbar" aria-label="Тоглоомын явц" aria-valuemin="0" aria-valuemax="3" aria-valuenow="${game.index + (game.feedback ? 1 : 0)}"><span style="width:${((game.index + (game.feedback ? 1 : 0)) / 3) * 100}%"></span></div><h4 class="chapter-game-question">${escapeHtml(exercise.prompt)}</h4><div class="chapter-game-area" id="chapter-game-${escapeHtml(chapter.id)}">${feedback}</div></div>`;
  }

  // Сэдэв бүрт симуляцитай ангиуд (labs/simulations.json)
  const LAB_GRADES = new Set(["6", "7", "8", "9", "10", "11", "12"]);

  async function openLab(lessonId) {
    showSection("simulations");
    await loadSimulations();
    const id = `builtin-lab-${lessonId}`;
    const item = simulations.find((entry) => entry.id === id);
    if (!item) return showToast("Энэ сэдвийн симуляци олдсонгүй.");
    simulationFilter = simulationChapter(item);
    renderSimulations();
    playSimulation(id);
  }

  function chapterLesson(chapterId, topic) {
    return learningCatalog.lessons.find((lesson) => lesson.chapter_id === chapterId && lesson.topic === topic);
  }

  function lessonSearchText(lesson) {
    return lesson ? [lesson.intro, ...lesson.theory, ...lesson.formulas.flatMap((item) => [item.name, item.formula, item.meaning])].join(" ").toLocaleLowerCase("mn") : "";
  }

  // Сэдэв бүрийн онол: цахим хичээлийн өөрийн агуулгаас товчилж харуулна.
  function theoryListMarkup(chapter, openIds = new Set()) {
    const query = $("#searchInput").value.trim().toLocaleLowerCase("mn");
    return chapter.topics.map((topic, index) => {
      const number = `${escapeHtml(chapter.number)}.${index + 1}`;
      const lesson = chapterLesson(chapter.id, topic);
      if (!lesson) return `<div class="theory-topic theory-empty"><span class="theory-index">${number}</span><span class="theory-name">${escapeHtml(topic)}</span></div>`;
      const state = currentUser?.role === "student" ? lessonState(lessonProgress(lesson.id)) : "";
      const open = openIds.has(lesson.id) || (query && `${topic.toLocaleLowerCase("mn")} ${lessonSearchText(lesson)}`.includes(query));
      const example = lesson.worked_examples[0];
      return `<details class="theory-topic" data-theory="${escapeHtml(lesson.id)}"${open ? " open" : ""}>
        <summary><span class="theory-index">${number}</span><span class="theory-name">${escapeHtml(topic)}${state ? `<small class="theory-state">${STATE_NAMES[state]}</small>` : ""}</span></summary>
        <div class="theory-body">
          <p class="theory-intro">${escapeHtml(lesson.intro)}</p>
          <div class="theory-sheet">
            <section class="theory-step"><h5>Үндсэн санаа</h5><ul class="theory-points">${lesson.theory.map((paragraph) => `<li>${escapeHtml(paragraph)}</li>`).join("")}</ul></section>
            ${lesson.formulas.length ? `<section class="theory-step"><h5>Томьёо, дүрэм</h5><div class="theory-formulas">${lesson.formulas.map((item) => `<div class="theory-formula"><span>${escapeHtml(item.name)}</span><strong data-formula>${escapeHtml(item.formula)}</strong><small>${escapeHtml(item.meaning)}</small></div>`).join("")}</div></section>` : ""}
            ${example ? `<section class="theory-step"><h5>Жишээ</h5>${exampleMarkup(example, 1)}</section>` : ""}
            ${lesson.recap.length ? `<section class="theory-step"><h5>Анхаарах зүйл, дүгнэлт</h5><div class="theory-note"><ul>${lesson.recap.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></div></section>` : ""}
          </div>
          <button class="primary-button action-button" type="button" data-theory-lesson="${escapeHtml(lesson.id)}">Бүтэн хичээл, сорил руу →</button>${currentUser && LAB_GRADES.has(selectedStudy.grade) ? ` <button class="filter-button" type="button" data-theory-lab="${escapeHtml(lesson.id)}">Симуляци тоглох ▶</button>` : ""}
        </div></details>`;
    }).join("");
  }

  // Сурах бичгийн хэлбэр: бодлого, зураасаар тусгаарласан алхмууд, хүрээтэй хариу.
  function exampleMarkup(example, number) {
    return `<div class="solved"><p class="solved-prompt"><b>${number ? `Жишээ ${number}. ` : ""}</b>${escapeHtml(example.prompt)}</p><div class="solved-steps">${example.steps.map((step) => `<p>${escapeHtml(step)}</p>`).join("")}<p class="solved-answer"><span>Хариу:</span> <span class="solved-value">${escapeHtml(example.answer)}</span></p></div>${numberLine(example.answer)}</div>`;
  }

  // "-2<x<4", "x≤-3 эсвэл x≥1" хэлбэрийн хариуг тоон шулуун дээр зурна; бусад хариунд юу ч гаргахгүй.
  function parseInequality(answer) {
    const text = String(answer).replace(/−/g, "-").replace(/<=/g, "≤").replace(/>=/g, "≥").replace(/[\s.]+$/, "");
    const number = "(-?\\d+(?:\\.\\d+)?(?:/\\d+)?)";
    const between = new RegExp(`^\\s*${number}\\s*([<≤])\\s*x\\s*([<≤])\\s*${number}\\s*$`);
    const ray = new RegExp(`^\\s*x\\s*([<>≤≥])\\s*${number}\\s*$`);
    const value = (label) => { const [top, bottom] = label.split("/"); return Number(top) / Number(bottom || 1); };
    const point = (label, sign) => ({ label, value: value(label), closed: sign === "≤" || sign === "≥" });
    const parts = text.split(/\s*(?:эсвэл| or |∨|∪)\s*/).map((part) => {
      let found = part.match(between);
      if (found) return { from: point(found[1], found[2]), to: point(found[4], found[3]) };
      found = part.match(ray);
      if (!found) return null;
      return "<≤".includes(found[1]) ? { from: null, to: point(found[2], found[1]) } : { from: point(found[2], found[1]), to: null };
    });
    const valid = parts.length <= 3 && parts.every((part) => part && [part.from, part.to].every((end) => !end || Number.isFinite(end.value))
      && (!part.from || !part.to || part.from.value < part.to.value));
    return valid ? parts : null;
  }

  function numberLine(answer) {
    const parts = parseInequality(answer);
    if (!parts) return "";
    const ends = parts.flatMap((part) => [part.from, part.to]).filter(Boolean);
    const low = Math.min(...ends.map((end) => end.value));
    const high = Math.max(...ends.map((end) => end.value));
    const pad = (high - low || 4) * 0.4;
    const x = (value) => 20 + ((value - low + pad) / (high - low + 2 * pad)) * 380;
    const bands = parts.map((part) => `<line class="line-band" x1="${part.from ? x(part.from.value) : 14}" y1="30" x2="${part.to ? x(part.to.value) : 406}" y2="30"/>`).join("");
    const dots = ends.map((end) => `<circle class="line-dot${end.closed ? " closed" : ""}" cx="${x(end.value)}" cy="30" r="6"/><text x="${x(end.value)}" y="56" text-anchor="middle">${escapeHtml(end.label.replace("-", "−"))}</text>`).join("");
    return `<svg class="number-line" viewBox="0 0 440 62" role="img" aria-label="Шийдийг тоон шулуун дээр дүрслэв: ${escapeHtml(answer)}"><line class="line-axis" x1="10" y1="30" x2="422" y2="30"/><path class="line-arrow" d="M432 30l-12-6v12z"/>${bands}${dots}<text x="430" y="18" text-anchor="middle">x</text></svg>`;
  }

  // Хичээл дараа нь ачаалагдахад нээсэн карт, сэдвийг хаалгүйгээр онолыг шинэчилнэ.
  function paintTheory() {
    chapterGrid.querySelectorAll(".chapter-card").forEach((card) => {
      const chapter = chapters.find((item) => item.id === card.dataset.chapter);
      const list = card.querySelector(".theory-list");
      if (!chapter || !list) return;
      const openIds = new Set([...list.querySelectorAll("details[data-theory][open]")].map((item) => item.dataset.theory));
      list.innerHTML = theoryListMarkup(chapter, openIds);
    });
  }

  function chapterCard(chapter) {
    return `<article class="chapter-card" data-chapter="${escapeHtml(chapter.id)}">
      <button class="chapter-summary" type="button" aria-expanded="false" aria-controls="detail-${escapeHtml(chapter.id)}">
        <span class="chapter-number">${escapeHtml(chapter.number)}</span>
        <span class="chapter-main"><strong>${escapeHtml(chapter.title)}</strong><span class="chapter-meta"><span>${chapter.topics.length} дэд сэдэв</span><span>${chapter.criteria.length} шалгуур</span>${chapter.hours ? `<span>${chapter.hours} цаг</span>` : ""}</span><span class="chapter-mastery"></span></span>
        <span class="chapter-arrow" aria-hidden="true">›</span>
      </button>
      <div class="chapter-detail" id="detail-${escapeHtml(chapter.id)}">
        <div class="detail-block"><span class="detail-label">Бүлгийн зорилго</span><p>${escapeHtml(chapter.goal)}</p></div>
        <div class="detail-block"><span class="detail-label">Онолын агуулга – сэдэв дээр дарж онолыг нь уншина</span><div class="theory-list">${theoryListMarkup(chapter)}</div></div>
        <div class="detail-block"><span class="detail-label">Тоглоомон дасгал</span>${chapterGameMarkup(chapter, chapterGames.get(chapter.id))}</div>
        <details class="program-detail"${filterStarred ? " open" : ""}><summary>Хөтөлбөрийн мэдээлэл: зорилт, үр дүн, шалгуур, цагийн төлөвлөлт</summary>
        <div class="detail-block"><span class="detail-label">Суралцахуйн зорилт – ${chapter.objectives.length}</span><div class="objective-list">${chapter.objectives.map(renderObjective).join("")}</div></div>
        <div class="detail-block"><span class="detail-label">Суралцахуйн үр дүн</span>${chapter.outcomes.map((outcome) => `<p>${escapeHtml(outcome)}</p>`).join("")}</div>
        <div class="detail-block"><span class="detail-label">Үнэлгээний шалгуур</span><div class="criteria-pills">${chapter.criteria.map((criterion) => `<span class="criterion-pill">${escapeHtml(criterion.id)}</span>`).join("")}</div></div>
        <div class="detail-block"><span class="detail-label">Нэгжийн цагийн төлөвлөлтийн нэрс</span><div class="lesson-list">${chapter.sourceLessons.map((lesson) => `<span class="lesson-chip">${escapeHtml(plainTitle(lesson))}</span>`).join("")}</div></div>
        </details>
        <a class="chapter-progress-button" href="#exercises">Энэ платформд байгаа дасгалуудыг үзэх</a>
      </div>
    </article>`;
  }

  function masteryParts(topics) {
    const mastered = topics.filter((topic) => topic.state === "mastered").length;
    const practicing = topics.filter((topic) => topic.state === "practicing").length;
    return { total: topics.length, mastered, practicing, percent: Math.round(mastered * 100 / topics.length) };
  }

  function masteryTrack(parts) {
    return `<span class="mastery-track" aria-hidden="true"><span class="mastery-fill state-mastered" style="width:${parts.mastered * 100 / parts.total}%"></span><span class="mastery-fill state-practicing" style="width:${parts.practicing * 100 / parts.total}%"></span></span>`;
  }

  function masteryText(parts) {
    return `Эзэмшил ${parts.percent}% – ${parts.mastered} / ${parts.total} сэдэв${parts.practicing ? `, ${parts.practicing} дадлагад` : ""}`;
  }

  // Сурагчид л бүлэг бүрийн эзэмшил, "Одоо энд" тэмдэг харагдана; бусдад тоо бичихгүй.
  function paintChapterMastery() {
    const journey = homeData?.role === "student" && homeData.grade === selectedStudy.grade ? homeData.journey : [];
    const here = journey.length ? currentPosition().chapterId : null;
    chapterGrid.querySelectorAll(".chapter-card").forEach((card) => {
      const topics = journey.find((item) => item.chapter_id === card.dataset.chapter)?.topics;
      const current = card.dataset.chapter === here;
      card.classList.toggle("current-chapter", current);
      card.querySelector(".chapter-mastery").innerHTML = topics?.length
        ? `${masteryTrack(masteryParts(topics))}<span class="mastery-value">${masteryText(masteryParts(topics))}</span>${current ? `<span class="here-badge">Одоо энд</span>` : ""}`
        : "";
    });
  }

  function renderChapterGame(chapterId, scroll = false) {
    renderChapters();
    const card = document.querySelector(`[data-chapter="${CSS.escape(chapterId)}"]`);
    if (!card) return;
    card.classList.add("expanded");
    card.querySelector(".chapter-summary").setAttribute("aria-expanded", "true");
    if (scroll) card.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function startChapterGame(chapterId) {
    if (!requireStudent()) return;
    const chapter = chapters.find((item) => item.id === chapterId);
    if (!chapter) return;
    try {
      const { exercises: chapterExercises } = await api(
        `/api/exercises?grade=${encodeURIComponent(selectedStudy.grade)}&chapter_id=${encodeURIComponent(chapterId)}`
      );
      if (!chapterExercises.length) {
        showToast("Энэ бүлгийн тоглоомон дасгал одоогоор бэлэн биш байна.");
        return;
      }
      const shuffled = [...chapterExercises];
      for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
      }
      const questions = [];
      const usedTopics = new Set();
      for (const exercise of shuffled) {
        if (!usedTopics.has(exercise.topic)) {
          questions.push(exercise);
          usedTopics.add(exercise.topic);
        }
        if (questions.length === 3) break;
      }
      for (const exercise of shuffled) {
        if (questions.length === 3) break;
        if (!questions.some((item) => item.id === exercise.id)) questions.push(exercise);
      }
      chapterGames.set(chapterId, {
        questions,
        index: 0,
        score: 0,
        correctCount: 0,
        startedAt: Date.now(),
        feedback: null,
        completed: false
      });
      renderChapterGame(chapterId, true);
    } catch (error) {
      showToast(error.message);
    }
  }

  async function submitChapterGame(event) {
    event.preventDefault();
    if (!requireStudent()) return;
    const form = event.target;
    const chapterId = form.dataset.chapterGame;
    const game = chapterGames.get(chapterId);
    if (!game || game.feedback || game.completed) return;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const exercise = game.questions[game.index];
      const result = await post("/api/games/quiz", {
        exercise_id: exercise.id,
        answer: new FormData(form).get("answer"),
        elapsed_seconds: Math.floor((Date.now() - game.startedAt) / 1000)
      });
      game.feedback = result;
      game.score += result.points_earned;
      if (result.correct) game.correctCount += 1;
      renderChapterGame(chapterId);
      renderProgress();
      if ($("#leaderboard")) await refreshLeaderboard();
    } catch (error) {
      button.disabled = false;
      showToast(error.message);
    }
  }

  function advanceChapterGame(chapterId) {
    const game = chapterGames.get(chapterId);
    if (!game || !game.feedback) return;
    if (game.index === game.questions.length - 1) {
      game.completed = true;
    } else {
      game.index += 1;
      game.startedAt = Date.now();
      game.feedback = null;
    }
    renderChapterGame(chapterId, true);
  }

  function renderChapters() {
    const query = $("#searchInput").value.trim().toLocaleLowerCase("mn");
    const visible = chapters.filter((chapter) => {
      if (filterStarred && !chapter.objectives.some((objective) => objective.code.includes("*"))) return false;
      const text = [
        chapter.title, chapter.goal, ...chapter.topics,
        ...chapter.objectives.flatMap((objective) => [objective.code, objective.text]),
        ...chapter.criteria.flatMap((criterion) => [criterion.id, criterion.text]),
        ...chapter.topics.map((topic) => lessonSearchText(chapterLesson(chapter.id, topic)))
      ].join(" ").toLocaleLowerCase("mn");
      return !query || text.includes(query);
    });
    chapterGrid.innerHTML = visible.map(chapterCard).join("");
    fillIcons(chapterGrid);
    const currentCard = !query && !filterStarred ? chapterGrid.querySelector(`[data-chapter="${CSS.escape(currentPosition().chapterId || "")}"]`) : null;
    currentCard?.classList.add("expanded");
    currentCard?.querySelector(".chapter-summary").setAttribute("aria-expanded", "true");
    if (query) chapterGrid.querySelectorAll(".chapter-card").forEach((card) => {
      if (!card.querySelector(".theory-topic[open]")) return;
      card.classList.add("expanded");
      card.querySelector(".chapter-summary").setAttribute("aria-expanded", "true");
    });
    $("#emptyState").classList.toggle("hidden", visible.length > 0);
    if (filterStarred) {
      document.querySelectorAll(".chapter-card").forEach((card) => card.classList.add("expanded"));
      document.querySelectorAll(".chapter-summary").forEach((button) => button.setAttribute("aria-expanded", "true"));
    }
    paintChapterMastery();
  }

  function renderCriteria() {
    $("#criteriaTable").innerHTML = chapters.flatMap((chapter) => chapter.criteria.map((criterion) => `
      <tr><td>${escapeHtml(chapter.number)} бүлэг – ${escapeHtml(chapter.title)}</td><td>${escapeHtml(criterion.id)}</td>
      <td>${escapeHtml(criterion.text)}</td><td>${criterion.objectives.map((code) => `<span class="objective-code${code.includes("*") ? " starred" : ""}">${escapeHtml(code.replace("*", ""))}${code.includes("*") ? " ✦" : ""}</span>`).join(" ")}</td></tr>`)).join("");
  }

  // ===== Миний ахиц: сурагч өөрийнхөө, багш өөрийн ангийн сурагчийн ахицыг харна =====
  function renderProgress() {
    window.clearTimeout(progressTimer);
    progressTimer = window.setTimeout(() => loadProgress().catch((error) => showToast(error.message)), 60);
  }

  async function loadProgress() {
    const request = ++progressRequest;
    const teacher = isTeacherView();
    let report = null;
    let classes = [];
    let students = [];
    if (currentUser?.role === "student") report = await api("/api/student/progress");
    else if (teacher) {
      const result = await api("/api/teacher/students");
      classes = result.classes;
      // Эхлээд анги, дараа нь зөвхөн тэр ангийн сурагчид. Анх нь сурагчтай эхний ангийг сонгоно.
      if (!classes.some((item) => item.id === progressClassId)) {
        progressClassId = (classes.find((item) => result.students.some((student) => student.class_id === item.id)) || classes[0])?.id || "";
      }
      students = result.students.filter((item) => item.class_id === progressClassId)
        .sort((first, second) => first.name.localeCompare(second.name, "mn"));
      if (!students.some((item) => item.id === progressStudentId)) progressStudentId = students[0]?.id || "";
      if (progressStudentId) report = await api(`/api/teacher/students/${encodeURIComponent(progressStudentId)}/progress`);
    }
    if (request === progressRequest) paintProgress(report, classes, students, teacher);
  }

  function shortDay(value) {
    return value.slice(5).replace("-", "/");
  }

  function weekChart(title, weeks, key, unit, fixedTop) {
    const values = weeks.map((week) => week[key]).filter((value) => value != null);
    const peak = Math.max(0, ...values);
    const top = fixedTop || Math.max(4, Math.ceil(peak / 4) * 4);
    const peakIndex = weeks.findIndex((week) => week[key] === peak);
    const columns = weeks.map((week, index) => {
      const value = week[key];
      const tip = `${shortDay(week.start)}-нд эхэлсэн долоо хоног: ${value == null ? "ажиллаагүй" : `${value}${unit}`}`;
      const labelled = value != null && (index === peakIndex || index === weeks.length - 1);
      return `<div class="chart-col" tabindex="0" aria-label="${tip}" data-tip="${tip}"><div class="chart-plot">${value == null ? "" : `<span class="chart-bar" style="height:${value * 100 / top}%">${labelled ? `<b>${value}${unit}</b>` : ""}</span>`}</div><small>${shortDay(week.start)}</small></div>`;
    }).join("");
    return `<figure class="week-chart"><figcaption>${title}</figcaption><div class="chart-area"><div class="chart-scale" aria-hidden="true"><span>${top}</span><span>${top / 2}</span><span>0</span></div><div class="chart-cols">${columns}</div></div></figure>`;
  }

  function growthMarkup(weeks) {
    if (!weeks.some((week) => week.solved != null)) {
      return `<h3>Долоо хоногийн өсөлт</h3><p class="empty-state">Сүүлийн ${weeks.length} долоо хоногт ажилласан бүртгэл алга.</p>`;
    }
    const cell = (value, unit) => value == null ? "—" : `${value}${unit}`;
    return `<h3>Долоо хоногийн өсөлт – сүүлийн ${weeks.length} долоо хоног</h3><div class="chart-pair">${weekChart("Зөв бодсон дасгал", weeks, "solved", "")}${weekChart("Дундаж гүйцэтгэл (дасгал, сорил, шалгалт)", weeks, "percent", "%", 100)}</div>
      <details class="chart-table"><summary>Хүснэгтээр харах</summary><div class="table-wrap"><table><thead><tr><th>Долоо хоног</th><th>Зөв бодсон дасгал</th><th>Дундаж гүйцэтгэл</th></tr></thead><tbody>${weeks.map((week) => `<tr><td>${escapeHtml(week.start)}</td><td>${cell(week.solved, "")}</td><td>${cell(week.percent, "%")}</td></tr>`).join("")}</tbody></table></div></details>`;
  }

  function badgeMarkup(badges) {
    const hints = {
      first_win: "Тоглоомон сорилд анх удаа зөв хариулах",
      five_wins: "Тоглоомон сорилд 5 удаа зөв хариулах",
      score_50: "Тоглоомоор 50 оноо цуглуулах",
      score_100: "Тоглоомоор 100 оноо цуглуулах"
    };
    const earned = new Map(badges.map((badge) => [badge.badge_code, badge.awarded_at]));
    return `<h3>Тэмдгүүд – ${earned.size} / ${Object.keys(BADGE_NAMES).length}</h3><ul class="badge-grid">${Object.entries(BADGE_NAMES).map(([code, name]) =>
      `<li class="badge-card${earned.has(code) ? " earned" : ""}"><strong>${escapeHtml(name)}</strong><span>${earned.has(code) ? `Авсан ${escapeHtml(formatDay(earned.get(code)))}` : escapeHtml(hints[code])}</span></li>`).join("")}</ul>`;
  }

  function paintProgress(report, classes, students, teacher) {
    const options = (items, selected) => items.map((item) => `<option value="${escapeHtml(item.id)}"${item.id === selected ? " selected" : ""}>${escapeHtml(item.name)}</option>`).join("");
    $("#progressPicker").innerHTML = classes.length
      ? `<div class="progress-picker"><label class="student-picker">Анги сонгох<select id="progressClass">${options(classes, progressClassId)}</select></label><label class="student-picker">Сурагч сонгох – ${students.length}<select id="progressStudent"${students.length ? "" : " disabled"}>${students.length ? options(students, progressStudentId) : "<option>Сурагч алга</option>"}</select></label></div>`
      : "";
    $("#progressIntro").textContent = teacher ? "Өөрийн ангийн сурагчийг сонгож ахицыг нь харна." : "Бүлэг бүрийн эзэмшил, долоо хоногийн өсөлт, тэмдгүүд.";
    $("#progressBody").classList.toggle("hidden", !report);
    $("#progressEmpty").classList.toggle("hidden", Boolean(report));
    if (!report) {
      $("#progressLabel").textContent = "—";
      $("#progressEmpty").textContent = teacher ? (classes.length ? "Энэ ангид сурагч алга. “Миний анги” хуудаснаас сурагч нэмнэ үү." : "Танд анги алга. “Миний анги” хуудаснаас анги үүсгэнэ үү.")
        : previewStudent ? "Урьдчилан харах горим: сурагч өөрийн ахицыг энд харна. Хувийн мэдээлэл хоосон."
          : "Ахицаа харахын тулд сурагчийн эрхээр нэвтэрнэ үү.";
      ["#studentDashboard", "#progressChapters", "#progressGrowth", "#progressBadges", "#errorList", "#assessmentHistory", "#myAssessmentGrades"]
        .forEach((selector) => { $(selector).innerHTML = ""; });
      return;
    }
    const { stats, dashboard, journey, weeks } = report;
    const summary = dashboard.summary;
    const percent = stats.total_topics ? Math.round(stats.mastered_topics * 100 / stats.total_topics) : 0;
    $("#progressLabel").textContent = `${stats.mastered_topics} / ${stats.total_topics} сэдэв эзэмшсэн`;
    $("#progressPercent").textContent = `${percent}%`;
    $("#progressBar").style.width = `${percent}%`;
    const metric = (label, value) => `<div class="student-metric"><span>${label}</span><strong>${value}</strong></div>`;
    $("#studentDashboard").innerHTML = (stats.has_activity ? "" : `<p class="empty-state progress-note">${teacher ? "Энэ сурагчийн ажилласан мэдээлэл одоохондоо алга." : NO_DATA}</p>`)
      + metric("Дундаж гүйцэтгэл", stats.average_percent == null ? "—" : `${stats.average_percent}%`)
      + metric("Зөв бодсон дасгал", `${stats.solved_exercises} / ${stats.total_exercises}`)
      + metric("Тоглоомын оноо", summary.game_points)
      + metric("Түвшин", `${summary.level} <small>дараагийнх хүртэл ${summary.points_to_next_level} оноо</small>`);
    const work = new Map(dashboard.chapters.map((chapter) => [chapter.id, chapter]));
    $("#progressChapters").innerHTML = journey.filter((chapter) => chapter.topics.length).map((chapter) => {
      const parts = masteryParts(chapter.topics);
      const item = work.get(chapter.chapter_id);
      return `<li class="mastery-row"><strong>${escapeHtml(chapter.number)} – ${escapeHtml(chapter.title)}</strong>${masteryTrack(parts)}<span class="mastery-value">${masteryText(parts)}${item?.available_exercises ? ` – дасгал ${item.attempted_exercises} / ${item.available_exercises} ажилласан` : ""}</span></li>`;
    }).join("");
    $("#progressGrowth").innerHTML = growthMarkup(weeks);
    $("#progressBadges").innerHTML = badgeMarkup(dashboard.badges);
    $("#errorList").innerHTML = `<h3>${teacher ? "Буруу хариултууд" : "Дахин ажиллах буруу хариултууд"} – ${dashboard.errors.length}</h3>${dashboard.errors.length ? dashboard.errors.map((error) =>
      `<div class="error-item"><strong>${escapeHtml(error.topic)}: ${escapeHtml(error.prompt)}</strong>${teacher ? `<span>Хариулт: ${escapeHtml(error.answer)}</span>` : `<button class="filter-button retry-error" type="button" data-exercise="${escapeHtml(error.exercise_id)}" data-chapter="${escapeHtml(error.chapter_id)}">Дахин бодох</button>`}</div>`
    ).join("") : `${emptyMascot(`Буруу хариултын түүх алга.`, "mascot-happy")}`}`;
    const history = (title) => `<h3>${title}</h3>${dashboard.assessments.length ? dashboard.assessments.map((item) =>
      `<div class="class-row"><span>${escapeHtml(item.title)}</span><strong>${item.points_earned}/${item.max_points} – ${item.percentage}% <span class="grade-pill g-${escapeHtml(item.grade)}">${escapeHtml(item.grade)}</span></strong></div>`
    ).join("") : `${emptyMascot(`Шалгалтын үр дүн хараахан байхгүй.`)}`}`;
    $("#assessmentHistory").innerHTML = history(teacher ? "Шалгалтын үнэлгээ" : "Миний шалгалтын үнэлгээ");
    $("#myAssessmentGrades").innerHTML = teacher ? "" : history("Миний шалгалтын үнэлгээ");
  }

  function renderProfile() {
    const name = currentUser?.display_name || pendingUser?.display_name || "Зочин";
    const role = currentUser?.role === "teacher" ? "Багшийн хэсэг" : currentUser ? "Сурагчийн хэсэг" : pendingUser ? "Зөвшөөрөл хүлээж байна" : "Нэвтрээгүй";
    $("#profileName").textContent = name;
    $("#profileRole").textContent = role;
    const avatar = $("#profileAvatar");
    if (currentUser?.profile_image) {
      avatar.innerHTML = `<img src="${escapeHtml(currentUser.profile_image)}" alt="">`;
      avatar.classList.add("has-photo");
    } else {
      avatar.textContent = name.slice(0, 1).toLocaleUpperCase("mn");
      avatar.classList.remove("has-photo");
    }
    $("#loginButton").innerHTML = currentUser ? "<span>↪</span> Гарах" : pendingUser ? "<span>⏳</span> Бүртгэлийн төлөв" : "<span>↪</span> Нэвтрэх";
    if (currentUser?.role !== "teacher") previewStudent = false;
    const isTeacher = isTeacherView();
    $("#previewToggle").classList.toggle("hidden", currentUser?.role !== "teacher");
    $("#previewToggle").textContent = previewStudent ? "Багшийн горим" : "Сурагчаар харах";
    $("#previewBanner").classList.toggle("hidden", !previewStudent);
    renderManageTabs();
    document.body.classList.toggle("is-teacher", isTeacher);
    document.querySelectorAll(".teacher-only").forEach((element) => element.classList.toggle("hidden", !isTeacher));
    if (previewStudent) $("#heroTools").innerHTML = "";
    if (isTeacher) checkServer();
    $("#classroom").classList.toggle("hidden", !currentUser);
    $("#changeLogoButton").classList.toggle("hidden", !isTeacherView());
    scheduleHome();
  }

  // ===== Серверийн холболтын цэг (зөвхөн багшид): ногоон холбогдсон, улаан тасарсан =====
  let serverChecking = false;

  function showServerState(state) {
    const text = state === "ok" ? "Сервертэй холбогдсон" : "Серверийн холболт тасарсан";
    const element = $("#serverState");
    element.dataset.state = state;
    element.setAttribute("aria-label", text);
    element.querySelector(".server-tip").textContent = text;
  }

  async function checkServer() {
    if (serverChecking || document.hidden) return;
    serverChecking = true;
    const abort = new AbortController();
    const timer = window.setTimeout(() => abort.abort(), 8000);
    try {
      const response = await fetch("/api/health", { cache: "no-store", signal: abort.signal });
      showServerState(response.ok && (await response.json()).status === "ok" ? "ok" : "down");
    } catch {
      showServerState("down");
    } finally {
      window.clearTimeout(timer);
      serverChecking = false;
    }
  }

  window.setInterval(() => { if (isTeacherView()) checkServer(); }, 15000);
  window.addEventListener("offline", () => showServerState("down"));
  window.addEventListener("online", () => { if (isTeacherView()) checkServer(); });
  document.addEventListener("visibilitychange", () => { if (isTeacherView()) checkServer(); });
  $("#serverState").addEventListener("click", checkServer);

  function applySiteCover(coverImage) {
    if (coverImage && !/^\/media\/cover\/cover-[a-f0-9]{32}\.(?:png|jpg|webp)$/.test(coverImage)) {
      throw new Error("Нүүр зургийн холбоос буруу байна.");
    }
    siteCover = coverImage || "";
    if (homeData) renderHero(homeData);
  }

  async function loadSiteCover() {
    const result = await api("/api/site/cover");
    applySiteCover(result.cover_image);
  }

  // Өнөөдрийн самбарын сургуулийн лого. Багш солиогүй бол үндсэн лого.
  let schoolLogo = "";

  function applySchoolLogo(image) {
    if (image && !/^\/media\/cover\/school-[a-f0-9]{32}\.(?:png|jpg|webp)$/.test(image)) {
      throw new Error("Сургуулийн логоны холбоос буруу байна.");
    }
    schoolLogo = image || "";
    const element = $(".home-school-logo");
    if (element) element.src = schoolLogo || "school-logo.png";
  }

  async function loadSchoolLogo() {
    applySchoolLogo((await api("/api/site/school-logo")).school_logo);
  }

  async function loadSiteLogo() {
    const result = await api("/api/site/logo");
    const logoImage = $("#brandLogoImage");
    if (result.logo_image) {
      logoImage.src = result.logo_image;
      logoImage.classList.remove("hidden");
      $("#brandMarkFallback").classList.add("hidden");
    } else {
      logoImage.removeAttribute("src");
      logoImage.classList.add("hidden");
      $("#brandMarkFallback").classList.remove("hidden");
    }
  }

  function openPending() {
    $("#pendingName").textContent = pendingUser.display_name;
    if (!$("#pendingDialog").open) $("#pendingDialog").showModal();
  }

  function openAuth(register = false) {
    if (pendingUser) return openPending();
    setAuthMode(register);
    dialog.showModal();
  }

  function setAuthMode(register) {
    $("#authTitle").textContent = register ? "Бүртгүүлэх" : "Нэвтрэх";
    $("#authDescription").textContent = register ? "Хэрэглэгчийн төрлөө сонгож бүртгэл үүсгэнэ үү." : "Имэйл болон нууц үгээ оруулна уу.";
    $("#authSubmit").innerHTML = register ? "Бүртгэл үүсгэх <span>→</span>" : "Нэвтрэх <span>→</span>";
    $("#registerFields").classList.toggle("hidden", !register);
    $("#authPassword").autocomplete = register ? "new-password" : "current-password";
    $("#authPasswordHint").classList.toggle("hidden", !register);
    $("#resetForm").classList.add("hidden");
    $("#authForm").classList.remove("hidden");
    $("#toggleRegister").textContent = register ? "Нэвтрэх хэсэг рүү буцах" : "Шинээр бүртгүүлэх";
  }

  async function refreshAssessments() {
    const result = await api(`/api/assessments?grade=${encodeURIComponent(selectedStudy.grade)}`);
    assessmentItems = result.assessments;
    $("#assessmentSelect").innerHTML = `<option value="">Шалгалт сонгоно уу</option>${assessmentItems.map((item) =>
      `<option value="${escapeHtml(item.id)}">${escapeHtml(item.title)} – ${item.duration_minutes} минут</option>`).join("")}`;
    selectCurrentTest();
    renderAssessmentList();
    const work = $("#assessmentWork");
    if (work.querySelector(":scope > .empty-state")) work.innerHTML = "";
  }

  function assessmentStatus(item) {
    if (item.status === "done") return [item.percentage >= 80 ? "state-mastered" : "state-practicing", `Өгсөн – ${item.points_earned}/${item.max_points} оноо – ${item.percentage}%`];
    if (item.status === "closed") return ["state-new", "Хаагдсан"];
    return ["state-open", "Нээлттэй"];
  }

  function renderAssessmentList() {
    const host = $("#assessmentList");
    if (!host) return;
    if (!currentUser || !assessmentItems.length) {
      host.innerHTML = currentUser ? `${emptyMascot(`Энэ ангид нэгжийн шалгалт одоогоор алга.`)}` : "";
      return;
    }
    const teacher = currentUser.role === "teacher";
    const here = teacher || homeData?.role !== "student" ? null : currentPosition().chapterId;
    const waiting = (item) => item.status !== "done";
    const main = assessmentItems.find((item) => item.chapter_id === here && waiting(item))
      || assessmentItems.find((item) => item.assigned && item.status === "open")
      || assessmentItems.find((item) => item.assigned && waiting(item));
    host.innerHTML = assessmentItems.map((item) => {
      const chapter = chapters.find((entry) => entry.id === item.chapter_id);
      const [state, label] = item.status ? assessmentStatus(item) : [];
      const action = item.in_progress ? "Үргэлжлүүлэх" : item.status === "done" ? "Дахин өгөх" : item.status === "closed" ? "Хоцорч өгөх" : teacher ? "Нээж үзэх" : "Шалгалт эхлүүлэх";
      const notes = [`${item.question_count} асуулт`, `${item.duration_minutes} минут`, item.due_at ? `Дуусах ${formatDay(item.due_at)}` : item.assigned ? "Багш оноосон" : ""].filter(Boolean).join(" – ");
      return `<article class="test-card${item.chapter_id === here ? " current-chapter" : ""}">
        <div class="test-card-main"><span class="card-kicker">${chapter ? `${escapeHtml(chapter.number)} бүлэг` : "Бүлэг"}${item.chapter_id === here ? ` <span class="here-badge">Одоо энд</span>` : ""}</span><strong>${escapeHtml(plainTitle(item.title))}</strong><span>${escapeHtml(notes)}</span></div>
        ${label ? `<span class="status-pill ${state}">${label}</span>` : ""}
        <button class="${item === main ? "primary-button action-button" : "filter-button"}" type="button" data-start-assessment="${escapeHtml(item.id)}">${action}</button>
      </article>`;
    }).join("");
  }

  // ===== Багшийн "Миний анги": анги сонгосон үед л дэлгэрэнгүй хэсгүүд харагдана =====
  let teacherData = null;
  let teacherClassId = null;
  let teacherTab = "students";
  let classroomView = "classes";
  const TEACHER_TABS = [
    ["students", "Сурагчид"],
    ["assign", "Даалгах, шалгалт оноох"],
    ["learning", "Цахим хичээлийн явц"],
    ["answers", "Сурагчдын хариулт"],
    ["exams", "Шалгалтын гүйцэтгэл"],
    ["errors", "Сорилын алдаа"]
  ];

  async function loadTeacherClassroom(host) {
    const [report, assessmentResult, learningReport, registrationResult] = await Promise.all([
      api("/api/teacher/dashboard"),
      api("/api/assessments"),
      api("/api/teacher/learning"),
      api("/api/teacher/registrations")
    ]);
    teacherData = { report, assessments: assessmentResult.assessments, learning: learningReport, registrations: registrationResult.registrations };
    if (teacherClassId && !(report.classes || []).some((item) => item.id === teacherClassId)) teacherClassId = null;
    if (!teacherClassId && (report.classes || []).length) teacherClassId = report.classes[0].id;
    renderTeacherClassroom(host);
  }

  function teacherTable(headers, rows, emptyText) {
    return rows.length
      ? `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`
      : `<p class="empty-state">${emptyText}</p>`;
  }

  function renderTeacherClassroom(host) {
    const { report, assessments, learning } = teacherData;
    const classes = report.classes || [];
    const selected = classes.find((item) => item.id === teacherClassId) || null;
    const gradeBadge = (item) => item.grade ? `<span class="grade-pill g-${escapeHtml(item.grade)}">${escapeHtml(item.grade)}</span>` : "";
    const picker = classes.length
      ? `<div class="class-picker">${classes.map((item) => `<button type="button" class="class-card${item.id === teacherClassId ? " active" : ""}" data-pick-class="${escapeHtml(item.id)}"><strong>${escapeHtml(item.name)}</strong><span>${item.student_count} сурагч – дундаж ${item.average_percent == null ? "—" : `${item.average_percent}%`}</span>${item.pending_review ? `<em>${item.pending_review} шалгах хариулт</em>` : ""}</button>`).join("")}</div>`
      : `<p class="empty-state">Одоогоор анги үүсгээгүй байна. Доорх “Шинэ анги үүсгэх” хэсгээс эхлээрэй.</p>`;
    const viewTabs = `<div class="class-tabs classroom-views" role="tablist">${[["classes", "Ангиуд"], ["center", "Үнэлгээний төв"]].map(([key, label]) => `<button type="button" role="tab" class="class-tab${key === classroomView ? " active" : ""}" data-classroom-view="${key}" aria-selected="${key === classroomView}">${label}</button>`).join("")}</div>`;
    if (classroomView === "center") {
      host.innerHTML = `${viewTabs}<div id="assessmentCenter"></div>`;
      bindTeacherView(host);
      window.assessmentCenter.mount($("#assessmentCenter"), {
        userId: currentUser.id,
        classId: teacherClassId,
        pickClass: (classId) => { teacherClassId = classId; },
        review: (classId) => {
          classroomView = "classes";
          teacherClassId = classId;
          teacherTab = "answers";
          renderTeacherClassroom(host);
          host.querySelector(".class-detail")?.scrollIntoView({ block: "start" });
        },
        detailMarkup: (classroom) => `${classReportBox(classroom)}<div class="detail-actions"><a class="filter-button action-button" href="/api/teacher/report.xlsx">Бүх ангийн дасгал, шалгалтын Excel</a><button class="filter-button" id="printTeacherReport" type="button">Бүх ангийн дэлгэрэнгүйг PDF болгох / хэвлэх</button></div>`,
        bindDetail: (element) => {
          bindClassReport(element);
          element.querySelector("#printTeacherReport")?.addEventListener("click", () => printTeacherReport(teacherData.report));
        }
      });
      return;
    }
    const top = `${viewTabs}${registrationBox(teacherData.registrations)}${newJoinCode ? `<div class="join-code-notice"><strong>Шинэ ангийн код: ${escapeHtml(newJoinCode)}</strong><span>Кодыг одоо сурагчидтай хуваалцаарай. Аюулгүй байдлын үүднээс дараа дахин харуулахгүй.</span></div>` : ""}
      <h3 class="class-step">1. Анги сонгох</h3>${picker}
      <details class="platform-card create-class-box"${classes.length ? "" : " open"}><summary>＋ Шинэ анги үүсгэх</summary><form class="form-stack" id="createClassForm"><label for="newClassGrade">Ангийн түвшин</label><select id="newClassGrade" required><option value="6">6-р анги</option><option value="7">7-р анги</option><option value="8">8-р анги</option><option value="9">9-р анги</option><option value="10">10-р анги</option><option value="11">11-р анги</option><option value="12">12-р анги</option></select><label for="newClassName">Ангийн нэр</label><input id="newClassName" required maxlength="80" placeholder="Жишээ: 11А"><button class="primary-button action-button">Анги үүсгэх</button></form></details>`;
    if (!selected) {
      host.innerHTML = `${top}${classes.length ? `<div class="class-empty-hint">Дээрээс ангиа сонгоно уу. Сонгосны дараа тухайн ангийн сурагч, цахим хичээлийн явц, хариулт, шалгалтын гүйцэтгэл харагдана.</div>` : ""}`;
      bindTeacherView(host);
      return;
    }
    const students = learning.students.filter((item) => item.class_id === selected.id);
    const ids = new Set(students.map((item) => item.student_id));
    const reportStudents = report.students.filter((item) => item.class_id === selected.id);
    const attempts = report.attempts.filter((item) => ids.has(item.user_id));
    const examRows = report.assessments.filter((item) => ids.has(item.user_id));
    const errorRows = learning.errors.filter((item) => item.class_id ? item.class_id === selected.id : item.class_name === selected.name);
    const reportById = new Map(reportStudents.map((item) => [item.student_id, item]));
    const panels = {
      students: `<form class="platform-card form-stack" id="addStudentForm"><h3>Сурагч нэмэх</h3><p>Сурагчийн бүртгэлтэй имэйл эсвэл утасны дугаарыг оруулна.</p><label for="studentClass">Анги</label><select id="studentClass" required><option value="${escapeHtml(selected.id)}">${escapeHtml(selected.name)}</option></select><label for="studentEmail">Имэйл эсвэл утасны дугаар</label><input id="studentEmail" type="text" inputmode="email" required maxlength="254" autocomplete="off"><button class="primary-button action-button">Сурагчийг ангид нэмэх</button></form>
      ${teacherTable(["Сурагч", "Дасгалын оролдлого", "Оноо", "Алдсан бодлого", "Багшийн үнэлгээ", "Үйлдэл"],
        students.map((item) => { const extra = reportById.get(item.student_id) || {}; return `<tr><td>${escapeHtml(item.display_name)}</td><td>${extra.attempts ?? 0}</td><td>${extra.points ?? 0}</td><td>${extra.error_questions ?? 0}</td><td>${extra.teacher_reviews ?? 0}</td><td><button class="filter-button remove-class-student" type="button" data-class="${escapeHtml(item.class_id)}" data-student="${escapeHtml(item.student_id)}">Ангиас хасах</button></td></tr>`; }),
        "Энэ ангид сурагч элсээгүй байна. Дээрх “Сурагч нэмэх” хэсгээс нэмэх эсвэл ангийн кодоор элсүүлнэ үү.")}`,
      assign: `<div class="classroom-grid">
        <form class="platform-card form-stack" id="assignForm"><h3>Дасгал даалгах</h3><label for="assignClass">Анги</label><select id="assignClass" required><option value="${escapeHtml(selected.id)}">${escapeHtml(selected.name)}</option></select><label for="assignExercise">Дасгал</label><select id="assignExercise" required>${exercises.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.topic)} – ${escapeHtml(item.level)} – ${escapeHtml(item.id)}</option>`).join("")}</select><label for="assignDue">Дуусах өдөр (заавал биш)</label><input id="assignDue" type="date"><button class="primary-button action-button" ${!exercises.length ? "disabled" : ""}>Даалгах</button></form>
        <form class="platform-card form-stack" id="assignAssessmentForm"><h3>Шалгалт оноох</h3><label for="assessmentClass">Анги</label><select id="assessmentClass" required><option value="${escapeHtml(selected.id)}">${escapeHtml(selected.name)}</option></select><label for="assessmentToAssign">Шалгалт</label><select id="assessmentToAssign" required>${assessments.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.title)} – ${item.duration_minutes} минут</option>`).join("")}</select><label for="assessmentDue">Шалгалтын өдөр (заавал биш)</label><input id="assessmentDue" type="date"><button class="primary-button action-button" ${!assessments.length ? "disabled" : ""}>Шалгалт оноох</button></form>${classGoalForm(selected)}</div>
        <p class="class-meta">Энэ ангид оноосон: ${selected.assignment_count} дасгал – ${selected.assessment_assignment_count} шалгалт.</p>`,
      learning: teacherTable(["Сурагч", "Үзсэн хичээл", "Дуусгасан хичээл", "Мини/өдрийн сорил", "Сорилын алдаа", "Сүүлчийн сорил"],
        students.map((item) => `<tr><td>${escapeHtml(item.display_name)}</td><td>${item.viewed_lessons}</td><td>${item.completed_lessons}</td><td>${item.quiz_attempts}</td><td>${item.quiz_errors}</td><td>${escapeHtml(item.last_quiz_at || "—")}</td></tr>`),
        "Энэ ангид бүртгэлтэй сурагч байхгүй байна."),
      answers: teacherTable(["Сурагч", "Сэдэв", "Түвшин", "Хариулт", "Оноо – багшийн үнэлгээ"],
        attempts.map((item) => `<tr class="attempt-row" data-student-name="${escapeHtml(item.display_name)}" data-student-id="${escapeHtml(item.user_id)}"><td>${escapeHtml(item.display_name)}</td><td>${escapeHtml(item.topic)}</td><td>${escapeHtml(item.level)}</td><td>${escapeHtml(item.answer)}${item.confidence ? `<small class="confidence-tag">Итгэл: ${escapeHtml(CONFIDENCE_NAMES[item.confidence] || item.confidence)}</small>` : ""}</td><td><form class="review-form" data-attempt="${escapeHtml(item.id)}"><input type="number" min="0" max="${item.points}" value="${item.reviewed_points ?? item.points_earned}" aria-label="Багшийн оноо"><button class="filter-button">Хадгалах</button></form></td></tr>`),
        "Энэ ангийн сурагчдын хариулт хараахан бүртгэгдээгүй байна."),
      exams: teacherTable(["Сурагч", "Шалгалт", "Оноо", "Хувь", "Үнэлгээ", "Илгээсэн"],
        examRows.map((item) => `<tr><td>${escapeHtml(item.display_name)}</td><td>${escapeHtml(item.title)}</td><td>${item.points_earned ?? "—"} / ${item.max_points}</td><td>${item.submitted_at ? `${item.percentage}%` : "—"}</td><td>${item.submitted_at ? `${gradeBadge(item)} ${escapeHtml(item.grade_label)}` : "—"}</td><td>${escapeHtml(item.submitted_at || "Үргэлжилж байна")}</td></tr>`),
        "Энэ ангид шалгалтын оролдлого бүртгэгдээгүй байна."),
      errors: teacherTable(["Сурагч", "Хичээлийн ID", "Асуулт", "Хариулт", "Зөв хариу", "Огноо"],
        errorRows.map((item) => `<tr><td>${escapeHtml(item.display_name)}</td><td>${escapeHtml(item.lesson_id)}</td><td>${escapeHtml(item.prompt)}</td><td>${escapeHtml(item.answer || "(хоосон)")}</td><td>${escapeHtml(item.expected_answer)}</td><td>${escapeHtml(item.submitted_at)}</td></tr>`),
        "Энэ ангийн сорилын алдаа бүртгэгдээгүй байна.")
    };
    const counts = { students: students.length, answers: attempts.length, exams: examRows.length, errors: errorRows.length };
    host.innerHTML = `${top}
      <div class="class-detail"><div class="class-detail-head"><div><h3 class="class-step">2. ${escapeHtml(selected.name)} – ${selected.student_count} сурагч</h3><span class="class-meta">Доорх цэсүүд зөвхөн энэ ангийн мэдээллийг харуулна.</span></div><button class="filter-button" type="button" data-class-back>← Бүх анги</button></div>
      <p class="class-meta">Тайлан, бүлгийн дүн: <button class="inline-button" type="button" data-classroom-view="center">Үнэлгээний төв нээх</button></p>
      <div class="class-tabs" role="tablist">${TEACHER_TABS.map(([key, label]) => `<button type="button" role="tab" class="class-tab${key === teacherTab ? " active" : ""}" data-class-tab="${key}" aria-selected="${key === teacherTab}">${label}${counts[key] != null ? ` <b>${counts[key]}</b>` : ""}</button>`).join("")}</div>
      ${TEACHER_TABS.map(([key]) => `<div class="class-panel" data-class-panel="${key}"${key === teacherTab ? "" : " hidden"}>${panels[key]}</div>`).join("")}</div>`;
    bindTeacherView(host, { report, attempts });
  }

  // Шинээр бүртгүүлсэн сурагчид: зөвшөөрөх хүртэл зөвхөн зочны эрхтэй.
  function registrationBox(items) {
    if (!items.length) return "";
    const button = (action, id, label) => `<button type="button" class="filter-button" data-registration="${action}" data-id="${escapeHtml(id)}">${label}</button>`;
    return `<div class="platform-card registration-box" id="registrationBox"><div class="registration-head"><h3>Зөвшөөрөл хүлээж буй бүртгэл (${items.length})</h3><button type="button" class="primary-button action-button" data-registration="approve-all">Бүгдийг зөвшөөрөх</button></div>
      <p class="class-meta">Танихгүй хүн байвал “Татгалзах” дарна. Татгалзсан бүртгэл устна.</p>
      <ul>${items.map((item) => `<li><span><strong>${escapeHtml(item.display_name)}</strong><small>${escapeHtml(item.phone || item.email || "")} – ${escapeHtml(item.selected_grade)}-р анги – ${escapeHtml(formatDay(item.created_at))}</small></span><span class="registration-actions">${button("approve", item.id, "Зөвшөөрөх")}${button("reject", item.id, "Татгалзах")}</span></li>`).join("")}</ul></div>`;
  }

  async function decideRegistration(button, host) {
    const kind = button.dataset.registration;
    const all = kind === "approve-all";
    const ids = all ? teacherData.registrations.map((item) => item.id) : [button.dataset.id];
    const name = teacherData.registrations.find((item) => item.id === button.dataset.id)?.display_name;
    if (all && !window.confirm(`${ids.length} бүртгэлийг бүгдийг зөвшөөрөх үү?`)) return;
    if (kind === "reject" && !window.confirm(`${name} гэсэн бүртгэлээс татгалзаж, устгах уу?`)) return;
    try {
      button.disabled = true;
      const result = await post("/api/teacher/registrations", { ids, action: kind === "reject" ? "reject" : "approve" });
      showToast(kind === "reject" ? "Бүртгэлээс татгалзлаа." : `${result.changed} бүртгэлийг зөвшөөрлөө.`);
      await loadTeacherClassroom(host);
      scheduleHome();
    } catch (error) {
      button.disabled = false;
      showToast(error.message);
    }
  }

  // ===== Холбоо барих =====
  function renderContact(contact) {
    const link = (href, text, extra = "") => `<a href="${escapeHtml(href)}"${extra}>${escapeHtml(text)}</a>`;
    const rows = [
      ["Нэр", contact.name && escapeHtml(contact.name)],
      ["Утас", contact.phone && link(`tel:${contact.phone.replace(/[ -]/g, "")}`, contact.phone)],
      ["Имэйл", contact.email && link(`mailto:${contact.email}`, contact.email)],
      ["Facebook", contact.facebook && link(contact.facebook, "Facebook хуудас нээх ↗", ' target="_blank" rel="noopener noreferrer"')],
      ["Хаяг", contact.address && escapeHtml(contact.address)],
      ["Нэмэлт", contact.note && escapeHtml(contact.note)]
    ].filter(([, value]) => value);
    $("#contactCard").innerHTML = rows.length
      ? `<dl class="platform-card contact-list">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`
      : `${emptyMascot(`Холбоо барих мэдээлэл хараахан оруулаагүй байна.${isTeacherView() ? " “Удирдах” табаас оруулна уу." : ""}`)}`;
  }

  async function loadContact() {
    const { contact } = await api("/api/site/contact");
    renderContact(contact);
    Object.entries(contact).forEach(([key, value]) => { $("#contactForm").elements[key].value = value; });
  }

  $("#contactForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const { contact } = await post("/api/site/contact", Object.fromEntries(new FormData(event.target)));
      renderContact(contact);
      showToast("Холбоо барих мэдээллийг хадгаллаа.");
    } catch (error) {
      showToast(error.message);
    }
  });

  // ===== Сурах бичиг: эх сурвалжийн холбоосууд (файлыг сайтад хуулахгүй) =====
  let textbookRequest = 0;

  async function loadTextbooks() {
    const request = ++textbookRequest;
    const grade = selectedStudy.grade;
    const { textbooks } = await api(`/api/textbooks?grade=${encodeURIComponent(grade)}`);
    if (request !== textbookRequest) return; // анги дахин солигдсон бол хуучин хариуг хаяна
    $("#textbookScope").textContent = `${grade}-р анги`;
    $("#textbookList").innerHTML = textbooks.length
      ? textbooks.map((item) => `<article class="textbook-card"><div><h3>${escapeHtml(item.title)}</h3><small>${escapeHtml(item.host)}</small></div><div class="textbook-actions"><a class="primary-button action-button" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Нээж унших ↗</a>${item.can_delete ? `<button type="button" class="filter-button manage-only" data-textbook-delete="${escapeHtml(item.id)}">Устгах</button>` : ""}</div></article>`).join("")
      : `${emptyMascot(`${escapeHtml(grade)}-р ангийн сурах бичиг хараахан нэмэгдээгүй байна.${isTeacherView() ? " “Удирдах” табаас холбоос нэмнэ үү." : ""}`)}`;
  }

  $("#textbookForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await post("/api/textbooks", { grade: selectedStudy.grade, title: $("#textbookTitle").value, url: $("#textbookUrl").value });
      event.target.reset();
      await loadTextbooks();
      showToast("Сурах бичгийн холбоос нэмэгдлээ.");
    } catch (error) {
      showToast(error.message);
    }
  });
  $("#textbookList").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-textbook-delete]");
    if (!button || !window.confirm("Энэ холбоосыг устгах уу?")) return;
    try {
      await api(`/api/textbooks/${encodeURIComponent(button.dataset.textbookDelete)}`, { method: "DELETE", body: "{}" });
      await loadTextbooks();
      showToast("Холбоосыг устгалаа.");
    } catch (error) {
      showToast(error.message);
    }
  });

  function classReportBox(classroom) {
    const base = `/api/teacher/report.xlsx?class_id=${encodeURIComponent(classroom.id)}`;
    return `<div class="platform-card class-report" data-report-base="${escapeHtml(base)}" data-report-grade="${escapeHtml(classroom.grade || "12")}">
      <h4>${escapeHtml(classroom.name)} ангийн тайлан татах (дасгал, сорил, нэгжийн шалгалт)</h4>
      <div class="class-report-row"><label>Бүлэг<select data-report-chapter><option value="">Бүх бүлэг (бүлэг бүр тусдаа хуудас)</option></select></label>
      <label>Сэдэв<select data-report-topic disabled><option value="">Бүх сэдэв</option></select></label>
      <a class="primary-button action-button" data-report-link href="${escapeHtml(base)}">Excel татах</a></div></div>`;
  }

  async function bindClassReport(host) {
    const box = host.querySelector(".class-report");
    if (!box) return;
    const chapterSelect = box.querySelector("[data-report-chapter]");
    const topicSelect = box.querySelector("[data-report-topic]");
    const grade = box.dataset.reportGrade;
    let chapters = [];
    try {
      chapters = (await api(`/api/teacher/report-chapters?grade=${encodeURIComponent(grade)}`)).chapters;
    } catch (error) {
      // Хуучин сервер ангийг ялгахгүй, бүх ангийг холиод өгдөг тул татах товчийг гаргахгүй.
      box.innerHTML = `<p class="eesh-warning-text"><strong>Ангийн тайлан одоогоор татагдахгүй.</strong> Сервер хуучин хувилбараар ажиллаж байгаа бололтой. Төслийн хавтсан дахь <b>SERVER_ASAAH.bat</b>-ыг хоёр дарж серверийг дахин асаагаад Ctrl+F5 дарна уу. (${escapeHtml(error.message)})</p>`;
      return;
    }
    chapterSelect.insertAdjacentHTML("beforeend", chapters.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.number)} – ${escapeHtml(c.title)}</option>`).join(""));
    const update = () => {
      const query = new URLSearchParams();
      if (chapterSelect.value) query.set("chapter_id", chapterSelect.value);
      if (topicSelect.value) query.set("topic", topicSelect.value);
      box.querySelector("[data-report-link]").href = `${box.dataset.reportBase}${query.toString() ? `&${query}` : ""}`;
    };
    chapterSelect.addEventListener("change", () => {
      const chapter = chapters.find((c) => c.id === chapterSelect.value);
      topicSelect.innerHTML = `<option value="">Бүх сэдэв</option>${(chapter?.topics || []).map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("")}`;
      topicSelect.disabled = !chapter;
      update();
    });
    topicSelect.addEventListener("change", update);
  }

  function bindTeacherView(host, context = {}) {
    if (!host.dataset.teacherBound) {
      host.dataset.teacherBound = "1";
      host.addEventListener("click", (event) => {
        const decision = event.target.closest("[data-registration]");
        if (decision) { decideRegistration(decision, host); return; }
        const pick = event.target.closest("[data-pick-class]");
        if (pick) { teacherClassId = pick.dataset.pickClass; teacherTab = "students"; renderTeacherClassroom(host); return; }
        if (event.target.closest("[data-class-back]")) { teacherClassId = null; renderTeacherClassroom(host); return; }
        const view = event.target.closest("[data-classroom-view]");
        if (view) { classroomView = view.dataset.classroomView; renderTeacherClassroom(host); return; }
        const tab = event.target.closest("[data-class-tab]");
        if (tab) {
          teacherTab = tab.dataset.classTab;
          host.querySelectorAll("[data-class-tab]").forEach((button) => { const on = button.dataset.classTab === teacherTab; button.classList.toggle("active", on); button.setAttribute("aria-selected", String(on)); });
          host.querySelectorAll("[data-class-panel]").forEach((panel) => { panel.hidden = panel.dataset.classPanel !== teacherTab; });
        }
      });
    }
    $("#createClassForm")?.addEventListener("submit", createClass);
    $("#addStudentForm")?.addEventListener("submit", addStudentToClass);
    $("#assignForm")?.addEventListener("submit", createAssignment);
    $("#assignAssessmentForm")?.addEventListener("submit", assignAssessment);
    $("#classGoalForm")?.addEventListener("submit", saveClassGoals);
    host.querySelectorAll(".review-form").forEach((form) => form.addEventListener("submit", reviewStudentAttempt));
    host.querySelectorAll(".remove-class-student").forEach((button) => button.addEventListener("click", removeStudentFromClass));
    // Нэг сурагчийн хариултуудыг товчлуураар нээж/хаана
    const rowsByStudent = new Map();
    host.querySelectorAll("tr.attempt-row").forEach((row) => {
      const key = row.dataset.studentId;
      const group = rowsByStudent.get(key) || { name: row.dataset.studentName, rows: [], firstRow: row };
      group.rows.push(row);
      rowsByStudent.set(key, group);
    });
    rowsByStudent.forEach((group) => {
      group.rows.forEach((row) => { row.classList.add("student-answer-detail"); row.hidden = true; });
      const summary = document.createElement("tr");
      summary.className = "student-answer-summary";
      summary.innerHTML = `<td colspan="5"><button class="student-answer-toggle" type="button" aria-expanded="false">${escapeHtml(group.name)} – ${group.rows.length} хариулт</button><span class="student-answer-hint">Хариултуудыг харах</span></td>`;
      group.firstRow.parentElement.insertBefore(summary, group.firstRow);
      summary.querySelector(".student-answer-toggle").addEventListener("click", () => {
        const toggle = summary.querySelector(".student-answer-toggle");
        const expanded = toggle.getAttribute("aria-expanded") === "true";
        toggle.setAttribute("aria-expanded", String(!expanded));
        summary.querySelector(".student-answer-hint").textContent = expanded ? "Хариултуудыг харах" : "Хариултуудыг нуух";
        group.rows.forEach((row) => { row.hidden = expanded; });
      });
    });
  }


  async function refreshClassroom() {
    const host = $("#classroomContent");
    if (!currentUser) return;
    if (previewStudent) {
      host.innerHTML = `<p class="empty-state">Сурагч энд ангийн кодоор элсэж, оноосон даалгавар, шалгалтаа харна. Урьдчилан харах горимд хувийн мэдээлэл хоосон.</p>`;
      return;
    }
    if (currentUser.role === "teacher") {
      await loadTeacherClassroom(host);
    } else {
      const [result, assignmentResult, assessmentAssignmentResult] = await Promise.all([
        api("/api/classes/my"),
        api("/api/assignments"),
        api("/api/assessment-assignments")
      ]);
      host.innerHTML = `<form class="platform-card form-stack" id="joinClassForm"><h3>Багшийн ангидаа элсэх</h3><label for="joinCode">Ангийн 8 тэмдэгт код</label><input id="joinCode" maxlength="8" required autocomplete="off"><button class="primary-button action-button">Ангид элсэх</button></form>
        <div class="platform-card"><h3>Миний даалгавар</h3>${assignmentResult.assignments.length ? assignmentResult.assignments.map((item) => `<div class="class-row"><span><strong>${escapeHtml(item.topic)}</strong> – ${escapeHtml(item.class_name)} – ${escapeHtml(item.level)}${item.due_at ? ` – Дуусах ${escapeHtml(formatDay(item.due_at))}` : ""}</span><button class="filter-button assignment-go" type="button" data-assignment-exercise="${escapeHtml(item.exercise_id)}" data-assignment-chapter="${escapeHtml(item.chapter_id)}">${item.attempts ? "Дахин ажиллах" : "Ажиллах"}</button></div>`).join("") : "<p>Оноосон даалгавар байхгүй байна.</p>"}</div>
        <div class="platform-card"><h3>Оноосон шалгалтууд</h3>${assessmentAssignmentResult.assignments.length ? assessmentAssignmentResult.assignments.map((item) => `<div class="class-row"><span><strong>${escapeHtml(item.title)}</strong> – ${escapeHtml(item.class_name)} – ${item.duration_minutes} минут${item.due_at ? ` – Дуусах ${escapeHtml(formatDay(item.due_at))}` : ""}</span><button class="filter-button assigned-test" type="button" data-assessment="${escapeHtml(item.assessment_id)}">${item.submitted_attempts ? "Дахин өгөх" : "Шалгалт эхлүүлэх"}</button></div>`).join("") : "<p>Оноосон шалгалт байхгүй байна.</p>"}</div>
        <div class="platform-card"><h3>Миний ангиуд</h3>${result.classes.length ? result.classes.map((item) => `<div class="class-row"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.teacher_name || "")}</span></div>`).join("") : "<p>Код ашиглан ангид элсээрэй.</p>"}</div>
        <div class="platform-card"><h3>Математикийн сорил</h3><p>Зөв хариултаар оноо цуглуулж, онооны жагсаалтад ороорой.</p><div class="game-controls"><select id="gameExercise" aria-label="Сорилын бодлого">${exercises.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.topic)} – ${escapeHtml(item.level)}</option>`).join("")}</select><button class="filter-button" id="startGame" type="button">Сорил эхлүүлэх</button></div><div id="gameArea"></div><div id="leaderboard"></div></div>`;
      $("#joinClassForm").addEventListener("submit", joinClass);
      document.querySelectorAll(".assigned-test").forEach((button) => button.addEventListener("click", () => {
        $("#assessmentSelect").value = button.dataset.assessment;
        showSection("tests");
        startAssessment();
      }));
      document.querySelectorAll(".assignment-go").forEach((button) => button.addEventListener("click", () => {
        openExercise(button.dataset.assignmentExercise, button.dataset.assignmentChapter);
      }));
      $("#startGame").addEventListener("click", startGame);
      refreshLeaderboard();
    }
  }

  async function refreshData() {
    loadSimulations().catch((error) => showToast(error.message));
    if (!currentUser && selectedStudy.grade === "11" && selectedStudy.subject === "mathematics") {
      const level = $("#exerciseLevel").value;
      const chapter = $("#exerciseChapter").value;
      try {
        const result = await api(`/api/exercises?grade=${encodeURIComponent(selectedStudy.grade)}&chapter_id=${encodeURIComponent(chapter)}${level ? `&level=${encodeURIComponent(level)}` : ""}`);
        exercises = result.exercises;
        renderExercises();
      } catch (error) {
        exercises = [];
        $("#exerciseList").innerHTML = `<p class="empty-state">Дасгалын санг ачаалж чадсангүй: ${escapeHtml(error.message)}</p>`;
      }
      renderProgress();
      renderIndependentPractice();
      return;
    }
    if (!currentUser) {
      exercises = [];
      $("#exerciseList").innerHTML = `<p class="empty-state">Дасгал ажиллаж, оноогоо хадгалахын тулд <button class="inline-button" id="openLoginFromExercises" type="button">нэвтэрнэ үү</button>.</p>`;
      $("#openLoginFromExercises").addEventListener("click", () => openAuth());
      $("#assessmentWork").innerHTML = `<p class="empty-state">Шалгалт өгөхийн тулд нэвтэрнэ үү.</p>`;
      assessmentItems = [];
      renderAssessmentList();
      $("#classroomContent").innerHTML = `<p class="empty-state">Анги болон сорил нэвтэрсний дараа боломжтой.</p>`;
      renderProgress();
      renderIndependentPractice();
      return;
    }
    const level = $("#exerciseLevel").value;
    const chapter = $("#exerciseChapter").value;
    const exerciseResult = await api(`/api/exercises?grade=${encodeURIComponent(selectedStudy.grade)}&chapter_id=${encodeURIComponent(chapter)}${level ? `&level=${encodeURIComponent(level)}` : ""}`);
    exercises = exerciseResult.exercises;
    renderExercises();
    renderIndependentPractice();
    renderProgress();
    if ($("#assessmentForm")) $("#assessmentWork").innerHTML = "";
    await Promise.all([refreshAssessments(), refreshClassroom()]);
  }

  function learningGrade() {
    return ["6", "7", "8", "9", "10", "11"].includes(selectedStudy.grade) ? selectedStudy.grade : "12";
  }

  async function loadLearning() {
    const lessonGrade = learningGrade();
    const [catalog, daily] = await Promise.all([
      api(`/api/learning/lessons?grade=${lessonGrade}`),
      api(`/api/learning/quizzes/daily?grade=${lessonGrade}`)
    ]);
    learningCatalog = catalog;
    dailyQuiz = daily;
    renderLearning();
    renderDailyQuiz();
    if (currentUser?.role === "student") await refreshLearningState();
  }

  async function loadEeshQuizzes() {
    try {
      const [quizResult, materialResult] = await Promise.all([
        api("/api/eesh/quizzes"),
        api("/api/eesh/materials")
      ]);
      eeshQuizzes = quizResult.quizzes;
      eeshMaterials = materialResult.materials;
      renderEeshQuizCatalog(quizResult.quizzes, eeshMaterials);
    } catch (error) {
      console.error("ЭЕШ сорилыг ачаалж чадсангүй.", error);
      $("#eeshQuizContent").innerHTML = `<p class="empty-state">ЭЕШ сорилыг ачаалж чадсангүй. Холболтоо шалгаад хуудсаа дахин ачаална уу.</p>`;
    }
  }

  function renderEeshQuizCatalog(quizzes, materials) {
    const host = $("#eeshQuizContent");
    const eesh2018 = quizzes.find((quiz) => quiz.year === 2018);
    const quizSection = ""; // 3 асуулттай хуучин жишиг сорилыг нуусан: бүрэн сорил нь дээрх PDF сорил
    // АШИГЛАГДАХГҮЙ (2026-12 шалгалт): legacyQuizSection хаана ч харуулагдахгүй. CLEANUP_NOTES.md-г үз.
    const legacyQuizSection = quizzes.length
      ? `<div class="platform-card"><div class="test-controls"><label for="eeshQuizSelect">Он – хувилбар</label><select id="eeshQuizSelect" aria-label="ЭЕШ сорил сонгох"><option value="">Сорил сонгоно уу</option>${quizzes.map((quiz) =>
        `<option value="${escapeHtml(quiz.id)}">${escapeHtml(quiz.year)} – ${escapeHtml(quiz.variant)} хувилбар – ${quiz.duration_minutes} минут</option>`).join("")}</select><button class="filter-button" id="startEeshQuiz" type="button">Сорил эхлүүлэх</button></div><div class="assessment-work" id="eeshQuizWork"><p class="empty-state">Оны сорилоо сонгоод эхлүүлнэ үү.</p></div></div>`
      : `<div class="platform-card"><h3>Интерактив сорил</h3><p class="empty-state">Одоогоор интерактив асуулт нэмээгүй. Шалгасан бодлого, зөв хариу, тайлбарыг <code>data/eesh_quizzes.json</code>-д оруулсны дараа хугацаатай сорил энд гарна.</p></div>`;
    const materialSection = materials.length
      ? `<div class="platform-card"><h3>ЭЕШ-ийн эх материал – ${materials.length}</h3><p>Слайдыг апп дотроо үзэж, хариулт эсвэл тэмдэглэлээ хадгална. Эх PPTX-үүдэд бодолт, зөв хариу харагддаг тул энэ нь бэлтгэлийн горим бөгөөд автоматаар оноо тавихгүй.</p><div class="eesh-material-list">${materials.map((material) =>
        `<article class="eesh-material-card"><strong>${escapeHtml(plainTitle(material.title))}</strong><button class="filter-button" type="button" data-start-eesh-material="${escapeHtml(material.id)}">Апп дотор нээж бөглөх</button><a class="filter-button" href="${escapeHtml(material.download_url)}" download>PowerPoint татах</a></article>`).join("")}</div></div>`
      : `${emptyMascot(`ЭЕШ-ийн эх материал хараахан бүртгээгүй байна.`)}`;
    const gameSection = eesh2018?.game_questions?.length
      ? `<div class="platform-card eesh-game-card"><div class="test-heading"><h3>🎮 ЭЕШ-2018 – Тоглоомон дасгал</h3><strong>3 бодлого</strong></div><p>2018 оны сэдвүүдээс сонгосон богино бодлогуудыг дарааллаар бодож, зөв хариулт бүрээр оноо цуглуулна.</p><div id="eeshGameWork"><button class="primary-button action-button" type="button" data-start-eesh-game>Тоглоом эхлүүлэх ✨</button></div></div>`
      : "";
    host.innerHTML = `${quizSection}<div data-pane="game">${gameSection || `${emptyMascot(`Тоглоомон дасгал одоогоор алга.`)}`}</div><div data-pane="materials">${materialSection}<div id="eeshMaterialWork"></div></div>`;
  }

  function renderEeshGame() {
    const host = $("#eeshGameWork");
    if (!host || !eeshGame) return;
    if (eeshGame.completed) {
      host.innerHTML = `<div class="chapter-game-feedback correct">Дууслаа! ${eeshGame.correctCount}/${eeshGame.questions.length} зөв – ${eeshGame.score} оноо</div><button class="filter-button" type="button" data-start-eesh-game>Дахин тоглох ↻</button>`;
      return;
    }
    const question = eeshGame.questions[eeshGame.index];
    const feedback = eeshGame.feedback
      ? `${cheerMarkup(eeshGame.feedback.correct)}<div class="chapter-game-feedback ${eeshGame.feedback.correct ? "correct" : "incorrect"}">${eeshGame.feedback.correct ? `Зөв! +${question.points} оноо` : `Буруу. Зөв хариу: ${escapeHtml(question.answer)}`}<p>${escapeHtml(question.explanation)}</p></div><button class="filter-button" type="button" data-next-eesh-game>${eeshGame.index === eeshGame.questions.length - 1 ? "Дүн харах" : "Дараагийн бодлого →"}</button>`
      : `<form class="chapter-game-form" id="eeshGameForm"><label for="eeshGameAnswer">Хариулт<input id="eeshGameAnswer" name="answer" required maxlength="1000" autocomplete="off" data-math></label><button class="primary-button action-button" type="submit">Шалгах</button></form>`;
    queueMicrotask(() => fillIcons(host));
    host.innerHTML = `<div class="chapter-game-intro"><span class="chapter-game-icon">🎯</span><div><strong>${escapeHtml(question.topic)} – ${eeshGame.index + 1}/${eeshGame.questions.length}</strong><span>Оноо: ${eeshGame.score}</span></div></div><div class="chapter-game-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${eeshGame.questions.length}" aria-valuenow="${eeshGame.index + (eeshGame.feedback ? 1 : 0)}"><span style="width:${((eeshGame.index + (eeshGame.feedback ? 1 : 0)) / eeshGame.questions.length) * 100}%"></span></div><h4 class="chapter-game-question">${escapeHtml(question.prompt)}</h4>${feedback}`;
  }

  function startEeshGame() {
    if (!requireStudent()) return;
    const quiz = eeshQuizzes.find((item) => item.year === 2018);
    if (!quiz?.game_questions?.length) return showToast("2018 оны тоглоомон дасгал олдсонгүй.");
    eeshGame = { questions: quiz.game_questions, index: 0, score: 0, correctCount: 0, feedback: null, completed: false };
    renderEeshGame();
  }

  function submitEeshGame(event) {
    event.preventDefault();
    if (!eeshGame || eeshGame.feedback || eeshGame.completed) return;
    const question = eeshGame.questions[eeshGame.index];
    const answer = String(new FormData(event.currentTarget).get("answer") || "").trim().replace(/\s+/g, "");
    const expected = String(question.answer).trim().replace(/\s+/g, "");
    const correct = answer.toLocaleLowerCase("mn") === expected.toLocaleLowerCase("mn");
    eeshGame.feedback = { correct };
    if (correct) { eeshGame.score += question.points; eeshGame.correctCount += 1; }
    renderEeshGame();
  }

  function nextEeshGame() {
    if (!eeshGame?.feedback) return;
    if (eeshGame.index === eeshGame.questions.length - 1) eeshGame.completed = true;
    else { eeshGame.index += 1; eeshGame.feedback = null; }
    renderEeshGame();
  }

  async function startEeshMaterialPractice(materialId) {
    if (!requireEeshViewerAccess()) return;
    if (activeEeshMaterial && !await persistEeshMaterialResponse()) return;
    const material = eeshMaterials.find((item) => item.id === materialId);
    if (!material) return showToast("ЭЕШ материал олдсонгүй.");
    try {
      const result = await api(`/api/eesh/materials/${encodeURIComponent(materialId)}/responses`);
      activeEeshMaterial = material;
      eeshMaterialResponses = result.responses;
      activeEeshSlide = 1;
      eeshPresentationMode = false;
      renderEeshMaterialViewer();
    } catch (error) {
      showToast(error.message);
    }
  }

  function renderEeshMaterialViewer() {
    const host = $("#eeshMaterialWork");
    if (!host || !activeEeshMaterial) return;
    const material = activeEeshMaterial;
    const slideNumber = activeEeshSlide;
    host.innerHTML = `<section class="eesh-viewer platform-card${eeshPresentationMode ? " eesh-presentation-mode" : ""}" aria-label="${escapeHtml(plainTitle(material.title))}">
      <div class="test-heading"><h3>${escapeHtml(plainTitle(material.title))}</h3><strong>Слайд ${slideNumber} / ${material.slide_count}</strong></div>
      <div class="eesh-slide-navigation"><button class="filter-button" type="button" data-eesh-step="-1" ${slideNumber <= 1 ? "disabled" : ""}>Өмнөх</button><button class="primary-button action-button" type="button" data-eesh-step="1" ${slideNumber >= material.slide_count ? "disabled" : ""}>Дараагийн алхам</button><button class="filter-button" type="button" data-toggle-eesh-presentation>${eeshPresentationMode ? "Энгийн харагдац" : "Танилцуулга mode"}</button><button class="filter-button" type="button" data-eesh-fullscreen>Бүтэн дэлгэц</button><button class="filter-button" type="button" data-close-eesh-viewer>Жагсаалт руу буцах</button></div>
      ${eeshPresentationMode ? `<p class="eesh-step-hint"><span>Алхам ${slideNumber}</span> Сумны товчлуур эсвэл “Дараагийн алхам”-аар бодолтыг үргэлжлүүлнэ.</p>` : ""}
      <div class="eesh-slide-stage"><img class="eesh-slide-image" src="/api/eesh/materials/${encodeURIComponent(material.id)}/slides/${slideNumber}" alt="${escapeHtml(plainTitle(material.title))} – слайд ${slideNumber}"></div>
      <form class="eesh-response-form" id="eeshResponseForm" data-slide-number="${slideNumber}">
        <label for="eeshSlideResponse">Энэ слайдын хариу эсвэл тэмдэглэл</label>
        <textarea id="eeshSlideResponse" name="answer" maxlength="5000" rows="4">${escapeHtml(eeshMaterialResponses[String(slideNumber)] || "")}</textarea>
        <div class="eesh-response-actions"><button class="primary-button action-button" type="submit">Хариулт хадгалах</button><span class="eesh-save-status" aria-live="polite"></span></div>
      </form>
    </section>`;
    $("#eeshResponseForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      await persistEeshMaterialResponse(true);
    });
  }

  async function persistEeshMaterialResponse(showSuccess = false) {
    if (currentUser?.role === "teacher") return true;
    const form = $("#eeshResponseForm");
    if (!form || !activeEeshMaterial) return true;
    const button = form.querySelector('button[type="submit"]');
    const status = form.querySelector(".eesh-save-status");
    const slideNumber = Number(form.dataset.slideNumber);
    const answer = form.elements.answer.value;
    button.disabled = true;
    status.textContent = "Хадгалж байна…";
    try {
      await post(`/api/eesh/materials/${encodeURIComponent(activeEeshMaterial.id)}/responses`, {
        slide_number: slideNumber,
        answer
      });
      eeshMaterialResponses[String(slideNumber)] = answer;
      status.textContent = "Хадгалагдлаа";
      if (showSuccess) showToast("Хариулт хадгалагдлаа.");
      return true;
    } catch (error) {
      status.textContent = "Хадгалж чадсангүй";
      showToast(error.message);
      return false;
    } finally {
      button.disabled = false;
    }
  }

  async function startEeshQuiz() {
    if (!requireStudent()) return;
    const quizId = $("#eeshQuizSelect")?.value;
    if (!quizId) return showToast("ЭЕШ сорилоо сонгоно уу.");
    try {
      const attempt = await post(`/api/eesh/quizzes/${encodeURIComponent(quizId)}/start`, {});
      const result = await api(`/api/eesh/quizzes/${encodeURIComponent(quizId)}`);
      renderEeshQuiz(result.quiz, attempt);
    } catch (error) {
      showToast(error.message);
    }
  }

  function renderEeshQuiz(quiz, attempt) {
    window.clearInterval(eeshQuizTimer);
    const host = $("#eeshQuizWork");
    const end = new Date(attempt.expires_at).getTime();
    const renderTimer = () => {
      const seconds = Math.max(0, Math.floor((end - Date.now()) / 1000));
      $("#eeshQuizTimer").textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
      if (!seconds) {
        window.clearInterval(eeshQuizTimer);
        $("#eeshQuizSubmit").disabled = true;
        host.querySelectorAll("input").forEach((input) => { input.disabled = true; });
        showToast("ЭЕШ сорилын хугацаа дууслаа. Хариултыг илгээх боломжгүй.");
      }
    };
    host.innerHTML = `<div class="test-heading"><h3>${escapeHtml(quiz.year)} оны ЭЕШ – ${escapeHtml(quiz.variant)} хувилбар</h3><strong id="eeshQuizTimer"></strong></div>
      <form id="eeshQuizForm" data-attempt-id="${escapeHtml(attempt.attempt_id)}">${quiz.questions.map((question, index) => `<div class="test-question"><strong>${index + 1}. ${escapeHtml(question.prompt)} (${question.points} оноо)</strong>${(attempt.choices?.[question.id] || []).length ? `<div class="test-choices">${attempt.choices[question.id].map((choice, i) => `<label class="test-choice"><input type="radio" name="${escapeHtml(question.id)}" value="${escapeHtml(choice)}" required><b>${"ABCD"[i]}.</b><span>${escapeHtml(prettyMath(choice))}</span></label>`).join("")}</div>` : `<input name="${escapeHtml(question.id)}" maxlength="1000" autocomplete="off" required data-math>`}</div>`).join("")}
      <button class="primary-button action-button" id="eeshQuizSubmit">Сорил дуусгах, илгээх</button></form><div id="eeshQuizResult" aria-live="polite"></div>`;
    renderTimer();
    if (end > Date.now()) eeshQuizTimer = window.setInterval(renderTimer, 1000);
    $("#eeshQuizForm").addEventListener("submit", submitEeshQuiz);
  }

  async function submitEeshQuiz(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const answers = Object.fromEntries(new FormData(form).entries());
    const button = $("#eeshQuizSubmit");
    button.disabled = true;
    window.clearInterval(eeshQuizTimer);
    try {
      const result = await post(`/api/eesh/attempts/${encodeURIComponent(form.dataset.attemptId)}/submit`, { answers });
      const selectedQuiz = $("#eeshQuizSelect").value;
      const quiz = (await api(`/api/eesh/quizzes/${encodeURIComponent(selectedQuiz)}`)).quiz;
      const questions = new Map(quiz.questions.map((question) => [question.id, question]));
      $("#eeshQuizResult").innerHTML = `<div class="platform-card"><h3>Үр дүн: ${result.points_earned}/${result.points_possible} оноо – ${result.percentage}%</h3>${Object.entries(result.answers).map(([id, answer]) => {
        const question = questions.get(id);
        return `<div class="answer-review"><strong class="${answer.correct ? "correct" : "incorrect"}">${answer.correct ? "Зөв" : "Буруу"} – ${answer.points} оноо</strong><span>${escapeHtml(question?.prompt || id)}</span><p>Зөв хариу: ${escapeHtml(answer.expected_answer)}</p><p>${escapeHtml(answer.explanation)}</p></div>`;
      }).join("")}</div>`;
      form.remove();
      showToast("ЭЕШ сорилын үр дүн хадгалагдлаа.");
    } catch (error) {
      button.disabled = false;
      showToast(error.message);
    }
  }

  async function refreshLearningState() {
    if (currentUser?.role !== "student") {
      learningState = { lessons: [], attempts: [], errors: [] };
      renderLearning();
      renderDailyQuiz();
      return;
    }
    learningState = await api("/api/student/learning");
    renderLearning();
    renderDailyQuiz();
  }

  function lessonProgress(lessonId) {
    return learningState.lessons.find((item) => item.lesson_id === lessonId);
  }

  async function grade11MediaDigest(topic) {
    const bytes = new TextEncoder().encode(topic);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, "0")).join("").slice(0, 16);
  }

  async function renderGrade11Media(chapterId, topic) {
    const host = $("#grade11Media");
    if (!host) return;
    try {
      const result = await api(`/api/learning/grade11/media?chapter_id=${encodeURIComponent(chapterId)}&topic=${encodeURIComponent(topic)}`);
      const cards = result.media.map((media) => `<article class="lesson-media-item"><div class="lesson-media-meta"><strong>${escapeHtml(media.title)}</strong><span>${escapeHtml(media.original_name)} – ${Math.max(1, Math.ceil(media.size_bytes / (1024 * 1024)))} MB</span></div><a class="lesson-media-link" href="${escapeHtml(media.url)}" ${media.media_type === "video" ? "target=\"_blank\" rel=\"noopener noreferrer\"" : "download"}>Материал үзэх / татах ↓</a>${media.can_delete && isTeacherView() ? `<button class="filter-button lesson-media-delete manage-only" type="button" data-delete-lesson-media="${escapeHtml(media.id)}">Устгах</button>` : ""}</article>`).join("");
      host.innerHTML = `${cards || `<p class="empty-state">Энэ дэд сэдэвт нэмэлт файл хичээл одоогоор алга.</p>`}${isTeacherView() ? `<form class="lesson-media-upload manage-only" data-grade11-media="true" data-grade11-chapter="${escapeHtml(chapterId)}" data-grade11-topic="${escapeHtml(topic)}"><label>Файл хичээлийн нэр<input name="title" maxlength="120" required></label><label>Файл<input name="file" type="file" accept=".doc,.docx,.ppt,.pptx,.pdf,.mp4,.m4v,.mov,.webm,.mkv,application/pdf,video/*" required></label><small>Зөвхөн сонгосон бүлэг, дэд сэдэвт холбогдоно. Дээд хэмжээ 100 MB. Word файл PDF болж хадгалагдана.</small><button class="primary-button action-button" type="submit">Файл хичээл нэмэх</button></form>` : ""}`;
    } catch (error) {
      host.innerHTML = `<p class="empty-state">Нэмэлт материалыг ачаалж чадсангүй: ${escapeHtml(error.message)}</p>`;
    }
  }

  function renderGrade11Learning() {
    const host = $("#learningContent");
    const formulaReference = $("#formulaReference");
    const glossaryReference = $("#glossaryReference");
    const gradeChapters = selectedContent()?.curriculum || chapters;
    const selected = gradeChapters.find((chapter) => chapter.id === selectedLearningChapter) || gradeChapters[0];
    selectedLearningTopic = selectedLearningTopic && selected.topics.includes(selectedLearningTopic) ? selectedLearningTopic : selected.topics[0];
    const formulas = {
      "grade11-quadratic": ["ax²+bx+c=0", "D=b²−4ac", "x=(−b±√D)/(2a)"],
      "grade11-systems": ["AX=B", "A⁻¹A=I", "X=A⁻¹B"],
      "grade11-functions": ["(f∘g)(x)=f(g(x))", "f⁻¹(f(x))=x"],
      "grade11-progressions": ["aₙ=a₁+(n−1)d", "Sₙ=n(a₁+aₙ)/2", "aₙ=a₁qⁿ⁻¹"],
      "grade11-coordinate": ["y−y₁=k(x−x₁)", "(x−a)²+(y−b)²=r²"],
      "grade11-trigonometry": ["sin²x+cos²x=1", "tan x=sin x/cos x"],
      "grade11-vectors": ["|a|=√(a₁²+a₂²+a₃²)", "a·b=|a||b|cosθ"],
      "grade11-derivatives": ["(xⁿ)'=nxⁿ⁻¹", "(f+g)'=f'+g'"],
      "grade11-derivative-applications": ["f'(x)=0", "v(t)=s'(t)"],
      "grade11-integrals": ["∫xⁿdx=xⁿ⁺¹/(n+1)+C", "∫ₐᵇf(x)dx=F(b)−F(a)"],
      "grade11-data": ["x̄=Σx/n", "IQR=Q₃−Q₁"]
    };
    const formulaCards = (formulas[selected.id] || []).map((formula) => `<article class="formula-card"><span>${escapeHtml(selected.title)}</span><strong>${escapeHtml(formula)}</strong><p>Энэ бүлгийн үндсэн тэмдэглэгээ, томьёог бодлогод хэрэглэнэ.</p></article>`).join("");
    formulaReference.innerHTML = `<h3 id="formulaReferenceTitle">11-р ангийн томьёоны лавлах</h3><label class="reference-search">Томьёо хайх<input id="formulaSearch" type="search" placeholder="Томьёо, тэмдэглэгээгээр хайх"></label><div class="formula-grid" id="formulaBank">${formulaCards}</div>`;
    glossaryReference.innerHTML = `<h3 id="glossaryReferenceTitle">11-р ангийн тайлбар толь</h3><div class="glossary-grid" id="glossaryBank">${selected.topics.map((topic) => `<article class="glossary-card"><strong>${escapeHtml(topic)}</strong><span>${escapeHtml(selected.goal)}</span></article>`).join("")}</div>`;
    host.innerHTML = `<div class="learning-source-note"><strong>${escapeHtml(selected.title)}</strong><span>Тухайн бүлгийн дэд сэдвийг сонгон онол, томьёо, жишээний лавлахыг харна уу.</span></div><div class="learning-chapters">${gradeChapters.map((chapter) => `<button class="learning-chapter${chapter.id === selected.id ? " selected" : ""}" type="button" data-learning-chapter="${escapeHtml(chapter.id)}"><strong>${escapeHtml(chapter.number)} – ${escapeHtml(chapter.title)}</strong><span>${chapter.topics.length} дэд сэдэв</span></button>`).join("")}</div><div class="platform-card"><h3>${escapeHtml(selected.title)} – Агуулга</h3><div class="topic-list">${selected.topics.map((topic) => `<button class="topic-chip" type="button" data-learning-topic="${escapeHtml(topic)}">${escapeHtml(topic)}</button>`).join("")}</div><p id="learningTopicDetail">${escapeHtml(selected.goal)}</p></div>`;
    document.querySelectorAll("[data-learning-chapter]").forEach((button) => button.addEventListener("click", () => { selectedLearningChapter = button.dataset.learningChapter; renderGrade11Learning(); }));
    document.querySelectorAll("[data-learning-topic]").forEach((button) => button.addEventListener("click", () => { $("#learningTopicDetail").textContent = `${button.dataset.learningTopic}: ${selected.goal}`; }));
    document.querySelectorAll("[data-learning-topic]").forEach((button) => button.addEventListener("click", () => { selectedLearningTopic = button.dataset.learningTopic; renderGrade11Learning(); }));
    host.insertAdjacentHTML("afterbegin", `<section class="learning-feature-card medle-resource"><div class="feature-kicker">АЛБАН ЁСНЫ ЦАХИМ ЭХ СУРВАЛЖ</div><h3>MEDLE – 11-р ангийн математик</h3><p>Албан ёсны цахим хичээлийг Medle дээр үзнэ.</p><a class="filter-button" href="https://medle.mn/primarySchool/2/11/5" target="_blank" rel="noopener noreferrer">Medle дээр хичээл үзэх ↗</a></section>`);
    host.insertAdjacentHTML("beforeend", `<section class="lesson-media-section"><div class="lesson-media-heading"><h4>${escapeHtml(selectedLearningTopic)} – нэмэлт файл хичээл</h4><span>Бүлэг: ${escapeHtml(selected.title)}</span></div><div id="grade11Media"><p class="empty-state">Материал ачаалж байна.</p></div></section>`);
    renderGrade11Media(selected.id, selectedLearningTopic);
    $("#formulaSearch")?.addEventListener("input", (event) => { const q = event.target.value.toLocaleLowerCase("mn"); document.querySelectorAll("#formulaBank .formula-card").forEach((card) => card.classList.toggle("hidden", !card.textContent.toLocaleLowerCase("mn").includes(q))); });
  }

  function renderLearning() {
    paintTheory();
    const host = $("#learningContent");
    const formulaReference = $("#formulaReference");
    const glossaryReference = $("#glossaryReference");
    if (false && selectedStudy.grade === "11" && selectedStudy.subject === "mathematics") {
      const grade11Chapters = selectedContent()?.curriculum || chapters;
      chapters = grade11Chapters;
      formulaReference.innerHTML = `<div class="reference-heading"><div><div class="eyebrow muted-eyebrow">${escapeHtml(selectedStudy.grade)}-Р АНГИ – ЛАВЛАХ</div><h3>Бүлэг, сэдвийн лавлах</h3></div><span class="table-count">${chapters.length} бүлэг – ${chapters.reduce((sum, chapter) => sum + chapter.topics.length, 0)} сэдэв</span></div><div class="formula-grid">${chapters.map((chapter) => `<article class="formula-card"><span>${escapeHtml(chapter.number)} бүлэг</span><strong>${escapeHtml(chapter.title)}</strong><p>${chapter.topics.map(escapeHtml).join(" – ")}</p></article>`).join("")}</div>`;
      glossaryReference.innerHTML = `<div class="reference-heading"><div><div class="eyebrow muted-eyebrow">ЭХ СУРВАЛЖ</div><h3>Нэр томьёо, жишээ, бодлого</h3></div></div><div class="platform-card"><p>11-р ангийн нэр томьёо, томьёо, жишээ бодолт болон дасгалуудыг сурах бичгийн эхтэй тулган интерактив хэлбэрт хөрвүүлж байна.</p><a class="filter-button" href="/data/curriculum/11/mathematics/11_matematic.pdf" target="_blank" rel="noopener noreferrer">PDF лавлахыг нээх ↗</a></div>`;
      const pageStarts = [5, 20, 40, 59, 72, 87, 101, 121, 155, 176];
      host.innerHTML = `<div class="learning-source-note"><strong>11-р ангийн математикийн бүрэн сурах бичиг</strong><span>220 хуудас – 10 бүлэг – 32 дэд сэдэв. Бүх онол, жишээ, дасгал, хариу нэг уншигчид багтсан.</span><a class="primary-button action-button" href="/data/curriculum/11/mathematics/11_matematic.pdf" target="_blank" rel="noopener noreferrer">Шинэ цонхонд нээх ↗</a></div><div class="learning-chapter-grid">${chapters.map((chapter, index) => `<article class="learning-chapter"><strong>${escapeHtml(chapter.number)} – ${escapeHtml(chapter.title)}</strong><span>${chapter.topics.length} дэд сэдэв – сурах бичгийн хуудас ${pageStarts[index]}</span><button class="filter-button grade11-page-link" type="button" data-grade11-page="${pageStarts[index]}">Энэ бүлгийг унших →</button><div class="topic-list">${chapter.topics.map((topic) => `<span class="topic-chip">${escapeHtml(topic)}</span>`).join("")}</div></article>`).join("")}</div><div class="grade11-book-viewer"><iframe id="grade11BookFrame" title="11-р ангийн математикийн сурах бичиг" src="/data/curriculum/11/mathematics/11_matematic.pdf#page=5"></iframe></div>`;
      return;
    }
    const formulaEntries = learningCatalog.lessons.flatMap((lesson) => lesson.formulas.map((formula) => ({ ...formula, lesson })));
    const termEntries = learningCatalog.lessons.flatMap((lesson) => lesson.glossary.map((entry) => ({ ...entry, lesson })));
    renderReferenceBanks(formulaEntries, termEntries);
    if (!learningCatalog.lessons.length) {
      host.innerHTML = `${emptyMascot(`Эх сурвалжтай тулган бэлтгэсэн цахим хичээл одоогоор алга.`)}`;
      return;
    }
    const available = learningCatalog.chapters.filter((chapter) => chapter.lesson_count);
    if (selectedLearningChapter && !available.some((chapter) => chapter.id === selectedLearningChapter)) {
      selectedLearningChapter = null;
    }
    if (!selectedLearningChapter) {
      const position = currentPosition();
      selectedLearningChapter = available.some((chapter) => chapter.id === position.chapterId) ? position.chapterId : available[0]?.id || null;
    }
    const lessonChoices = selectedLearningChapter
      ? learningCatalog.lessons.filter((lesson) => lesson.chapter_id === selectedLearningChapter)
      : [];
    if (!lessonChoices.some((lesson) => lesson.id === activeLessonId)) {
      const lessonId = currentPosition().lessonId;
      activeLessonId = (lessonChoices.find((lesson) => lesson.id === lessonId)
        || lessonChoices.find((lesson) => !lessonProgress(lesson.id)?.completed_at)
        || lessonChoices[0])?.id || null;
    }
    const active = learningCatalog.lessons.find((lesson) => lesson.id === activeLessonId);
    const lessonTabs = lessonChoices.map((lesson) => {
      const progress = lessonProgress(lesson.id);
      return `<button type="button" class="lesson-tab${lesson.id === activeLessonId ? " selected" : ""}" data-learning-lesson="${escapeHtml(lesson.id)}"${lesson.id === activeLessonId ? ` aria-current="true"` : ""}>
        <span class="state-mark state-${lessonState(progress)}" aria-label="${STATE_NAMES[lessonState(progress)]}">${progress?.completed_at ? "✓" : ""}</span><strong>${escapeHtml(lesson.title)}</strong><small>${escapeHtml(lesson.topic)}</small></button>`;
    }).join("");
    const tree = learningCatalog.chapters.map((chapter) => {
      if (!chapter.lesson_count) return `<div class="tree-chapter"><div class="learning-chapter unavailable"><strong>${escapeHtml(chapter.number)} – ${escapeHtml(chapter.title)}</strong><span>Тун удахгүй</span></div></div>`;
      const selected = chapter.id === selectedLearningChapter;
      return `<div class="tree-chapter"><button class="learning-chapter${selected ? " selected" : ""}" type="button" data-learning-chapter="${escapeHtml(chapter.id)}" aria-expanded="${selected}"><strong>${escapeHtml(chapter.number)} – ${escapeHtml(chapter.title)}</strong><span>${chapter.lesson_count} цахим хичээл</span></button>${selected ? `<div class="tree-lessons">${lessonTabs}</div>` : ""}</div>`;
    }).join("");
    const lessonCoverage = available.map((chapter) => `${chapter.number} бүлэг – ${chapter.lesson_count} сэдэв`).join(" – ");
    const unpreparedChapters = chapters.length - available.length;
    const lessonSelectionPrompt = "Эхлээд бүлгээ, дараа нь судлах сэдвээ сонгоно уу.";
    $("#medleLink").classList.toggle("hidden", selectedStudy.grade !== "12");
    host.innerHTML = `<div class="learning-source-note teacher-note"><strong>Хөтөлбөрийн хамрах хүрээ</strong><span>Цахим хичээлтэй бүлэг: ${escapeHtml(lessonCoverage)}.${unpreparedChapters ? ` Бусад ${unpreparedChapters} бүлгийн материал хараахан бэлтгэгдээгүй.` : ""}</span></div>
      <div class="learning-layout">
        <nav class="learning-tree${treeOpen ? " open" : ""}" aria-label="Бүлэг, сэдэв"><button class="filter-button tree-toggle" type="button" aria-expanded="${treeOpen}">Бүлэг, сэдэв сонгох</button><div class="tree-body">${tree}</div></nav>
        <div class="lesson-detail">${active ? renderLesson(active) : `<p class="empty-state">${escapeHtml(lessonSelectionPrompt)}</p>`}</div></div>
      <div id="dailyChallenge"></div>
      <div class="learning-tool-grid manage-only teacher-note">
        <section class="learning-feature-card"><div class="feature-kicker">ХӨДӨЛГӨӨНТ ДҮРСЛЭЛ</div><h3>Видео хичээл</h3><p>Эх материалд видео файл эсвэл албан видео холбоос ирээгүй тул зохиомол тоглуулагч, баталгаагүй видео нийтлээгүй. Одоохондоо алхамтай жишээ болон график лабораторийг ашиглаарай.</p></section>
        <section class="learning-feature-card"><div class="feature-kicker">ТУСЛАХ БАГШ</div><h3>AI математикийн туслах</h3><p>AI загварын үйлчилгээ, түлхүүр тохируулагдаагүй. Сурагчийн асуултыг гуравдагч AI үйлчилгээнд илгээх зөвшөөрөлгүйгээр AI гэж дүр эсгэсэн хариу өгөхгүй. Баталгаатай тайлбар, томьёо, жишээ энэ хичээлд нээлттэй.</p></section>
      </div>
      <section class="learning-feature-card independent-panel"><div class="feature-kicker">БИЕ ДААЛТ</div><h3>Дасгалын сангаас бие даан ажиллах</h3><p>Хариулт одоогийн бодлогын сангаар автоматаар шалгагдаж, оролдлого ба оноо таны бүртгэлд хадгалагдана.</p><div id="independentPractice"></div></section>`;
    renderGraphLab();
    renderDailyQuiz();
    mountDecks();
  }

  function renderReferenceBanks(formulaEntries, termEntries) {
    referenceEntries = {
      formula: formulaEntries,
      glossary: [...termEntries].sort((first, second) => first.term.localeCompare(second.term, "mn"))
    };
    paintReference("formula");
    paintReference("glossary");
  }

  // “Миний томьёо”: сонгосон томьёог энэ төхөөрөмж дээр хэрэглэгч бүрээр хадгална.
  const favoriteKey = () => `tsedo-fav-formulas-${currentUser?.id || "guest"}`;
  const formulaId = (item) => `${item.lesson.id}|${item.name}`;

  function readFavorites() {
    try {
      const list = JSON.parse(readStored(favoriteKey()) || "[]");
      return new Set(Array.isArray(list) ? list : []);
    } catch {
      return new Set();
    }
  }

  function toggleFavorite(id) {
    const favorites = readFavorites();
    if (!favorites.delete(id)) favorites.add(id);
    writeStored(favoriteKey(), JSON.stringify([...favorites]));
    return favorites.has(id);
  }

  const REFERENCE_MODES = {
    formula: [["favorites", "★ Миний томьёо"], ["recall", "Цээжлэх горим"], ["compact", "Зөвхөн томьёо"]],
    glossary: [["recall", "Цээжлэх горим"]]
  };

  function starButton(id, active) {
    return `<button class="formula-star" type="button" data-favorite="${escapeHtml(id)}" aria-pressed="${active}" aria-label="Миний томьёонд ${active ? "хадгалсан, хасах" : "нэмэх"}">${active ? "★" : "☆"}</button>`;
  }

  function formulaEntryMarkup(item, favorites) {
    const id = formulaId(item);
    const own = item.example;
    return `<article class="formula-card searchable-formula">
      <div class="formula-top"><h4>${escapeHtml(item.name)}</h4>${starButton(id, favorites.has(id))}</div>
      <strong class="recall-target" data-formula>${escapeHtml(item.formula)}</strong>
      <button class="filter-button recall-button" type="button" data-reveal>Томьёог харах</button>
      <p class="formula-meaning">${escapeHtml(item.meaning)}</p>
      ${own ? `<details class="worked-example formula-own"><summary>Жишээ харах</summary><p>${escapeHtml(own.prompt)}</p><ol>${own.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ol><p class="answer-key">Хариу: ${escapeHtml(own.answer)}</p></details>` : ""}
    </article>`;
  }

  // Жишээ нь томьёонд биш, сэдэвт харьяалагддаг тул сэдвийн бүлгийн доор нэг л удаа гаргана.
  function formulaTopicMarkup(items, favorites) {
    const lesson = items[0].lesson;
    const examples = lesson.worked_examples;
    return `<section class="formula-topic">
      <h3>${escapeHtml(lesson.topic)}</h3>
      <div class="formula-grid">${items.map((item) => formulaEntryMarkup(item, favorites)).join("")}</div>
      ${examples.length ? `<details class="worked-example formula-example math-text"><summary>Энэ сэдвийн жишээ бодлого (${examples.length})</summary>${examples.map((example, index) => `<div class="formula-example-item"><p><b>Жишээ ${index + 1}.</b> ${escapeHtml(example.prompt)}</p><ol>${example.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ol><p class="answer-key">Хариу: ${escapeHtml(example.answer)}</p></div>`).join("")}</details>` : ""}
      <button class="connection-link formula-lesson" type="button" data-theory-lesson="${escapeHtml(lesson.id)}">Онолыг нь үзэх →</button>
    </section>`;
  }

  function formulaBankMarkup(entries, favorites) {
    const topics = new Map();
    for (const item of entries) {
      if (!topics.has(item.lesson.id)) topics.set(item.lesson.id, []);
      topics.get(item.lesson.id).push(item);
    }
    return [...topics.values()].map((items) => formulaTopicMarkup(items, favorites)).join("");
  }

  function glossaryEntryMarkup(item) {
    return `<article class="glossary-card searchable-term"><strong>${escapeHtml(item.term)}</strong><span class="recall-target">${escapeHtml(item.definition)}</span><button class="filter-button recall-button" type="button" data-reveal>Тайлбарыг харах</button><small>${escapeHtml(item.lesson.topic)}</small><button class="connection-link formula-lesson" type="button" data-theory-lesson="${escapeHtml(item.lesson.id)}">Онолыг нь үзэх →</button></article>`;
  }

  // Хайлтгүй үед сонгосон бүлэг (анх нь одоо үзэж буй бүлэг); хайхад бүх бүлгээс хайна.
  function visibleReference(kind) {
    const entries = referenceEntries[kind];
    const query = $(`#${kind}Search`).value.trim().toLocaleLowerCase("mn");
    const selected = $(`#${kind}Chapter`).value;
    const favorites = referenceModes[kind].favorites ? readFavorites() : null;
    return entries.filter((item) => {
      if (favorites && !favorites.has(formulaId(item))) return false;
      if (query) return (kind === "formula" ? `${item.name} ${item.formula} ${item.meaning} ${item.lesson.topic}` : `${item.term} ${item.definition} ${item.lesson.topic}`).toLocaleLowerCase("mn").includes(query);
      return favorites || !selected || item.lesson.chapter_id === selected;
    });
  }

  function paintReference(kind) {
    const host = $(`#${kind}Body`);
    if (!host) return;
    const isFormula = kind === "formula";
    if (!host.firstElementChild) {
      host.innerHTML = `<div class="reference-toolbar"><label class="reference-search">${isFormula ? "Томьёо хайх" : "Нэр томьёо хайх"}<input id="${kind}Search" type="search" placeholder="${isFormula ? "Тэмдэглэгээ, нэрээр хайх" : "Үг, тайлбараар хайх"}" autocomplete="off"></label><label class="reference-search">Бүлэг<select id="${kind}Chapter"></select></label></div><div class="reference-modes" role="group" aria-label="Харах горим">${REFERENCE_MODES[kind].map(([mode, label]) => `<button class="filter-button" type="button" data-reference-mode="${mode}" aria-pressed="false">${label}</button>`).join("")}${isFormula ? `<button class="filter-button" type="button" data-reference-print>Хэвлэх / PDF</button>` : ""}</div><p class="reference-count" id="${kind}Count" aria-live="polite"></p><div class="${isFormula ? "formula-topics" : "glossary-grid"}" id="${kind}Bank"></div>`;
    }
    const entries = referenceEntries[kind];
    const modes = referenceModes[kind];
    const options = learningCatalog.chapters.filter((chapter) => entries.some((item) => item.lesson.chapter_id === chapter.id));
    const known = (id) => id === "" || options.some((chapter) => chapter.id === id);
    const position = currentPosition().chapterId;
    const selected = referenceChapter[kind] != null && known(referenceChapter[kind]) ? referenceChapter[kind]
      : known(position) ? position : "";
    $(`#${kind}Chapter`).innerHTML = `<option value="">Бүх бүлэг</option>${options.map((chapter) => `<option value="${escapeHtml(chapter.id)}">${escapeHtml(chapter.number)} – ${escapeHtml(chapter.title)}</option>`).join("")}`;
    $(`#${kind}Chapter`).value = selected;
    $(`#${kind}Chapter`).disabled = modes.favorites;
    host.querySelectorAll("[data-reference-mode]").forEach((button) => {
      const active = modes[button.dataset.referenceMode];
      button.classList.toggle("selected", active);
      button.setAttribute("aria-pressed", String(active));
    });
    const query = $(`#${kind}Search`).value.trim();
    const visible = visibleReference(kind);
    const favorites = readFavorites();
    $(`#${kind}Count`).textContent = `${visible.length} ${isFormula ? "томьёо" : "нэр томьёо"}${modes.favorites ? " – миний сонгосон (энэ төхөөрөмж дээр хадгалагдана)" : query ? " – бүх бүлгээс хайв" : ""}`;
    const bank = $(`#${kind}Bank`);
    bank.classList.toggle("recall", modes.recall);
    bank.classList.toggle("compact", modes.compact);
    const emptyText = modes.favorites && !query ? "Томьёоны ☆ тэмдгийг дарж өөрийн жагсаалтаа үүсгээрэй."
      : entries.length ? "Тохирох зүйл олдсонгүй." : isFormula ? "Одоогоор баталгаажсан томьёо алга." : "Одоогоор тайлбар тольд нэр томьёо алга.";
    bank.innerHTML = (isFormula ? formulaBankMarkup(visible, favorites) : visible.map(glossaryEntryMarkup).join(""))
      || emptyMascot(emptyText, entries.length ? "mascot-thinking" : "mascot");
  }

  function printFormulas() {
    const visible = visibleReference("formula");
    if (!visible.length) return showToast("Хэвлэх томьёо алга.");
    const groups = learningCatalog.chapters.map((chapter) => [chapter, visible.filter((item) => item.lesson.chapter_id === chapter.id)]).filter(([, items]) => items.length);
    const print = $("#printReport");
    print.innerHTML = `<h1>Tsedo's math – Томьёоны лавлах, ${escapeHtml(learningGrade())}-р анги</h1>${groups.map(([chapter, items]) => `<h2>${escapeHtml(chapter.number)} – ${escapeHtml(chapter.title)}</h2><table class="math-text"><thead><tr><th>Нэр</th><th>Томьёо</th><th>Тайлбар</th></tr></thead><tbody>${items.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td><b>${escapeHtml(item.formula)}</b></td><td>${escapeHtml(item.meaning)}</td></tr>`).join("")}</tbody></table>`).join("")}`;
    document.body.classList.add("print-report");
    window.addEventListener("afterprint", () => document.body.classList.remove("print-report"), { once: true });
    window.setTimeout(() => window.print(), 100); // томьёо хөрвөж дууссаны дараа хэвлэнэ
  }

  async function handleReferenceClick(kind, event) {
    const star = event.target.closest("[data-favorite]");
    if (star) {
      const active = toggleFavorite(star.dataset.favorite);
      if (referenceModes[kind].favorites) return paintReference(kind);
      star.outerHTML = starButton(star.dataset.favorite, active);
      return;
    }
    const reveal = event.target.closest("[data-reveal]");
    if (reveal) return reveal.closest("article").classList.add("revealed");
    const mode = event.target.closest("[data-reference-mode]");
    if (mode) {
      const name = mode.dataset.referenceMode;
      referenceModes[kind][name] = !referenceModes[kind][name];
      return paintReference(kind);
    }
    if (event.target.closest("[data-reference-print]")) return printFormulas();
    const lesson = event.target.closest("[data-theory-lesson]");
    if (lesson) await openHomeLesson(lesson.dataset.theoryLesson);
  }

  // ===== Сонгох хариулт ба математик тэмдгийн товчнууд =====
  function prettyMath(text) {
    return String(text).replace(/<=/g, "≤").replace(/>=/g, "≥").replace(/sqrt/g, "√").replace(/\*/g, "×")
      .replace(/\^2(?![\d.\/])/g, "²").replace(/\^3(?![\d.\/])/g, "³").replace(/\^x/g, "ˣ").replace(/\^n/g, "ⁿ").replace(/ or /g, " эсвэл ");
  }

  function choiceList(name, choices) {
    return `<div class="test-choices choice-grid">${choices.map((choice) => `<label class="test-choice"><input type="radio" name="${escapeHtml(name)}" value="${escapeHtml(choice)}" required><span>${escapeHtml(prettyMath(choice))}</span></label>`).join("")}</div>`;
  }

  function choiceField(name, choices) {
    return `<fieldset class="choice-answer"><legend>Зөв хариуг сонгоно уу</legend>${choiceList(name, choices)}</fieldset>`;
  }

  const MATH_KEYS = [["−", "-"], ["/", "/"], [",", ","], ["( )", "()"], ["√", "√"], ["x²", "²"], ["xⁿ", "^"], ["π", "π"],
    ["x", "x"], ["y", "y"], ["=", "="], ["<", "<"], [">", ">"], ["≤", "≤"], ["≥", "≥"], ["[", "["], ["]", "]"], ["∞", "∞"]];
  let mathKeysTarget = null;
  const mathKeys = document.createElement("div");
  mathKeys.className = "math-keys";
  mathKeys.setAttribute("role", "group");
  mathKeys.setAttribute("aria-label", "Математик тэмдэг оруулах товчнууд");
  mathKeys.innerHTML = MATH_KEYS.map(([label, value]) => `<button type="button" data-math-key="${escapeHtml(value)}">${escapeHtml(label)}</button>`).join("");

  // Бичих талбар руу ормогц түүний доор товчнууд гарч ирнэ.
  document.addEventListener("focusin", (event) => {
    const input = event.target;
    if (!input.matches?.("input[data-math]")) return;
    mathKeysTarget = input;
    const anchor = input.closest("label") || input;
    if (anchor.nextElementSibling !== mathKeys) anchor.after(mathKeys);
  });
  mathKeys.addEventListener("pointerdown", (event) => event.preventDefault());
  mathKeys.addEventListener("click", (event) => {
    const key = event.target.closest("[data-math-key]");
    const input = mathKeysTarget;
    if (!key || !input?.isConnected || input.disabled) return;
    event.preventDefault();
    const value = key.dataset.mathKey;
    input.focus();
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    if (value === "()") {
      const inside = input.value.slice(start, end);
      input.setRangeText(`(${inside})`, start, end, "end");
      if (!inside) input.setSelectionRange(start + 1, start + 1);
    } else input.setRangeText(value, start, end, "end");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

  // ===== PowerPoint хичээлийг слайдаар үзүүлэх (товших бүрт дараагийн алхам) =====
  const deckStates = new Map();

  function deckImage(id, slide, step) {
    return `/media/lessons/${id}.slides/s${String(slide + 1).padStart(3, "0")}-${String(step).padStart(2, "0")}.jpg`;
  }

  function paintDeck(deck) {
    const id = deck.dataset.deck;
    const state = deckStates.get(id);
    if (!state) return;
    const { steps, slide, step } = state;
    deck.querySelector(".deck-slide").src = deckImage(id, slide, step);
    deck.querySelector(".deck-slide").alt = `Слайд ${slide + 1}`;
    deck.querySelector(".deck-count").textContent = `Слайд ${slide + 1} / ${steps.length}${steps[slide] > 1 ? `, алхам ${step} / ${steps[slide] - 1}` : ""}`;
    deck.querySelector('[data-deck-step="-1"]').disabled = slide === 0 && step === 0;
    deck.querySelector('[data-deck-step="1"]').disabled = slide === steps.length - 1 && step === steps[slide] - 1;
    deck.querySelector(".deck-jump").value = String(slide);
    const next = step < steps[slide] - 1 ? [slide, step + 1] : slide < steps.length - 1 ? [slide + 1, 0] : null;
    if (next) new Image().src = deckImage(id, ...next);
  }

  function moveDeck(deck, direction) {
    const state = deckStates.get(deck.dataset.deck);
    if (!state) return;
    const { steps } = state;
    if (direction > 0) {
      if (state.step < steps[state.slide] - 1) state.step += 1;
      else if (state.slide < steps.length - 1) Object.assign(state, { slide: state.slide + 1, step: 0 });
    } else if (state.step > 0) state.step -= 1;
    else if (state.slide > 0) Object.assign(state, { slide: state.slide - 1, step: steps[state.slide - 1] - 1 });
    paintDeck(deck);
  }

  function buildDeck(deck) {
    const { steps } = deckStates.get(deck.dataset.deck);
    deck.innerHTML = `<div class="deck-stage"><img class="deck-slide" alt="" data-deck-step-click></div>
      <div class="deck-bar"><button class="filter-button" type="button" data-deck-step="-1">Өмнөх</button><button class="primary-button action-button" type="button" data-deck-step="1">Дараах</button><span class="deck-count" aria-live="polite"></span><label class="deck-jump-label">Слайд руу очих<select class="deck-jump">${steps.map((_, index) => `<option value="${index}">${index + 1}</option>`).join("")}</select></label><button class="filter-button" type="button" data-deck-full>Бүтэн дэлгэц</button></div>`;
    paintDeck(deck);
  }

  function mountDecks() {
    document.querySelectorAll("#learningContent [data-deck]").forEach(async (deck) => {
      const id = deck.dataset.deck;
      if (deckStates.has(id)) return buildDeck(deck);
      try {
        const { steps } = await api(`/api/lesson-media/${encodeURIComponent(id)}/slides`);
        deckStates.set(id, { steps, slide: 0, step: 0 });
        if (deck.isConnected) buildDeck(deck);
      } catch {
        // PowerPoint-оор зураг болгож чадаагүй үед PDF хувилбарыг үзүүлнэ.
        if (deck.isConnected) deck.innerHTML = `<iframe class="lesson-media-frame" title="Танилцуулга" src="${escapeHtml(deck.dataset.fallback)}#view=FitH"></iframe>`;
      }
    });
  }

  document.addEventListener("click", (event) => {
    const deck = event.target.closest?.("[data-deck]");
    if (!deck) return;
    const step = event.target.closest("[data-deck-step]");
    if (step) moveDeck(deck, Number(step.dataset.deckStep));
    else if (event.target.matches("[data-deck-step-click]")) moveDeck(deck, 1);
    else if (event.target.closest("[data-deck-full]")) {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else if (deck.requestFullscreen) deck.requestFullscreen().then(() => deck.focus()).catch(() => showToast("Бүтэн дэлгэцийн горимыг нээж чадсангүй."));
      else showToast("Энэ төхөөрөмж бүтэн дэлгэцийн горимыг дэмжихгүй байна.");
    }
  });
  document.addEventListener("change", (event) => {
    if (!event.target.matches?.(".deck-jump")) return;
    const deck = event.target.closest("[data-deck]");
    Object.assign(deckStates.get(deck.dataset.deck), { slide: Number(event.target.value), step: 0 });
    paintDeck(deck);
  });
  // Сумны товч, зай, PageUp/PageDown (танилцуулгын удирдлага) ажиллана.
  document.addEventListener("keydown", (event) => {
    const deck = document.fullscreenElement?.matches?.("[data-deck]") ? document.fullscreenElement : event.target.closest?.("[data-deck]");
    if (!deck || event.target.matches?.("select, input")) return;
    if (event.key === " " && event.target.matches?.("button")) return;
    const direction = ["ArrowRight", "ArrowDown", "PageDown", " "].includes(event.key) ? 1 : ["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key) ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    moveDeck(deck, direction);
  });

  function renderLesson(lesson) {
    const progress = lessonProgress(lesson.id);
    const formulas = lesson.formulas.map((item) => `<article class="formula-card"><span>${escapeHtml(item.name)}</span><strong data-formula>${escapeHtml(item.formula)}</strong><p>${escapeHtml(item.meaning)}</p></article>`).join("");
    // Эхний жишээ нээлттэй; бусдыг нь өөрөө бодож үзээд нээнэ.
    const examples = lesson.worked_examples.map((item, index) => index === 0 ? exampleMarkup(item, 1) : `<details class="worked-example"><summary>Жишээ ${index + 1}: ${escapeHtml(item.prompt)}</summary>${exampleMarkup({ ...item, prompt: "Бодолт:" }, 0)}</details>`).join("");
    const questions = lesson.quiz.map((question, index) => {
      const title = `<strong>${index + 1}. ${escapeHtml(question.prompt)} (${question.points} оноо)</strong>`;
      return question.choices?.length
        ? `<fieldset class="test-question choice-answer"><legend>${title}</legend>${choiceList(question.id, question.choices)}</fieldset>`
        : `<label class="test-question">${title}<input name="${escapeHtml(question.id)}" maxlength="1000" autocomplete="off" required data-math></label>`;
    }).join("");
    const errors = learningState.errors.filter((error) => error.lesson_id === lesson.id);
    const quizResult = learningQuizResults.get(lesson.id);
    const glossary = lesson.glossary.map((term) => `<article class="glossary-card"><strong>${escapeHtml(term.term)}</strong><span>${escapeHtml(term.definition)}</span></article>`).join("");
    const connections = lesson.connections.map((item) => {
      const target = learningCatalog.lessons.find((other) => other.id === item.lesson_id);
      return target ? `<button class="connection-link" type="button" data-learning-lesson="${escapeHtml(target.id)}" data-learning-chapter="${escapeHtml(target.chapter_id)}">${escapeHtml(item.label)} →</button>` : "";
    }).join("");
    const result = lesson.application;
    const lessonMedia = lesson.media || [];
    const mediaCard = (media) => {
      const remove = media.can_delete && isTeacherView() ? `<button class="filter-button lesson-media-delete manage-only" type="button" data-delete-lesson-media="${escapeHtml(media.id)}">Устгах</button>` : "";
      if (media.media_type === "link") {
        return `<article class="lesson-media-item"><div class="lesson-media-meta"><strong>${escapeHtml(media.title)}</strong><span>${escapeHtml(media.provider)} бичлэг</span></div><div class="lesson-embed${media.vertical ? " vertical" : ""}"><iframe src="${escapeHtml(media.embed_url)}" title="${escapeHtml(media.title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></div><a class="lesson-media-link" href="${escapeHtml(media.url)}" target="_blank" rel="noopener noreferrer">Эх холбоосоор нээх ↗</a>${remove}</article>`;
      }
      const size = `${Math.max(1, Math.ceil(media.size_bytes / (1024 * 1024)))} MB`;
      const content = media.media_type === "video"
        ? `<video controls preload="metadata" src="${escapeHtml(media.url)}">Таны хөтөч видеог тоглуулж чадсангүй.</video><a class="lesson-media-link" href="${escapeHtml(media.url)}" download>Видеог татах ↓</a>`
        : media.media_type === "presentation"
        ? `<div class="deck" data-deck="${escapeHtml(media.id)}" data-fallback="${escapeHtml(media.preview_url || media.url)}" tabindex="0" aria-label="${escapeHtml(media.title)} танилцуулга"><p class="deck-status" role="status">Слайдуудыг бэлтгэж байна. Анх удаа нэг минут орчим болно.</p></div><div class="lesson-media-actions"><a class="lesson-media-link" href="${escapeHtml(media.url)}" download>PowerPoint файлыг татах ↓</a></div>`
        : `<iframe class="lesson-media-frame" title="${escapeHtml(media.title)}" src="${escapeHtml(media.preview_url || media.url)}#view=FitH" loading="lazy"></iframe><div class="lesson-media-actions"><a class="lesson-media-link" href="${escapeHtml(media.preview_url || media.url)}" target="_blank" rel="noopener noreferrer">Том дэлгэцээр нээх ↗</a><a class="lesson-media-link" href="${escapeHtml(media.url)}" download>Татаж авах ↓</a></div>`;
      return `<article class="lesson-media-item"><div class="lesson-media-meta"><strong>${escapeHtml(media.title)}</strong><span>${escapeHtml(media.original_name)} – ${size}</span></div>${content}${media.can_delete && isTeacherView() ? `<button class="filter-button lesson-media-delete manage-only" type="button" data-delete-lesson-media="${escapeHtml(media.id)}">Устгах</button>` : ""}</article>`;
    };
    const isVideo = (media) => media.media_type === "video" || media.media_type === "link";
    const docMedia = lessonMedia.filter((media) => !isVideo(media));
    const videoMedia = lessonMedia.filter(isVideo);
    const isTeacher = isTeacherView();
    const docForm = isTeacher
      ? `<form class="lesson-media-upload manage-only" data-upload-lesson-media="${escapeHtml(lesson.id)}"><label>Файлын нэр<input name="title" maxlength="120" placeholder="Жишээ: Нэгж хичээлийн танилцуулга" required></label><label>Файл – Word, PPT, PPTX эсвэл PDF<input name="file" type="file" accept=".doc,.docx,.ppt,.pptx,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation" required></label><small>Нэг файл 100 MB хүртэл. PowerPoint нь слайдаар, товшилтоор гарч ирэх хөдөлгөөнтэйгөө нээгдэнэ. Word файл PDF болж хадгалагдана.</small><button class="primary-button action-button" type="submit">Файл хичээл нэмэх</button></form>`
      : "";
    const videoForm = isTeacher
      ? `<form class="lesson-media-upload manage-only" data-upload-lesson-media="${escapeHtml(lesson.id)}"><label>Видеоны нэр<input name="title" maxlength="120" placeholder="Жишээ: Квадрат тэгшитгэл — тайлбар видео" required></label><label>Видео – MP4, MOV, WebM эсвэл MKV<input name="file" type="file" accept=".mp4,.m4v,.mov,.webm,.mkv,video/*" required></label><small>Нэг видео 100 MB хүртэл. Хичээл дотроо шууд тоглогдоно.</small><button class="primary-button action-button" type="submit">Видео нэмэх</button></form>`
      : "";
    const linkForm = isTeacher
      ? `<form class="lesson-media-upload lesson-link-form manage-only" data-lesson-link="${escapeHtml(lesson.id)}"><label>Бичлэгийн нэр<input name="title" maxlength="120" placeholder="Жишээ: 1 минутын тайлбар" required></label><label>Бичлэгийн холбоос (линк)<input name="url" type="url" maxlength="500" placeholder="https://youtube.com/shorts/..." required></label><small>YouTube (Shorts), Vimeo, TikTok, Google Drive, Facebook видео. Хадгалмагц хичээл дотор шууд нээлттэй харагдана.</small><button class="primary-button action-button" type="submit">Холбоос хадгалах</button></form>`
      : "";
    const mediaSection = `<div class="lesson-media-columns"><section class="lesson-media-section"><div class="lesson-media-heading"><h4>Файл хичээл (PPT, PDF)</h4><span>${docMedia.length}</span></div>${docMedia.map(mediaCard).join("") || `<p class="empty-state">Энэ сэдэвт файл хичээл одоогоор алга.</p>`}${docForm}</section>
      <section class="lesson-media-section"><div class="lesson-media-heading"><h4>Видео хичээл</h4><span>${videoMedia.length}</span></div>${videoMedia.map(mediaCard).join("") || `<p class="empty-state">Энэ сэдэвт видео хичээл одоогоор алга.</p>`}${linkForm}${videoForm}</section></div>`;
    return `<article class="lesson-article">
      <div class="lesson-title-row"><div><div class="feature-kicker">${escapeHtml(lesson.topic)} – ${escapeHtml(lesson.objective_codes.join(", "))}</div><h3>${escapeHtml(lesson.title)}</h3></div><span class="lesson-progress-pill state-${lessonState(progress)}">${progress?.completed_at ? "Эзэмшсэн ✓" : STATE_NAMES[lessonState(progress)]}</span></div>
      <p class="lesson-intro">${escapeHtml(lesson.intro)}</p><p class="lesson-source teacher-note">${escapeHtml(lesson.source_note)} – Үнэлгээний шалгуур ${escapeHtml(lesson.criteria.join(", "))}</p>
      ${mediaSection}
      <section class="lesson-block theory-sheet theory-step"><h4>Онолын тайлбар</h4><ul class="theory-points">${lesson.theory.map((paragraph) => `<li>${escapeHtml(paragraph)}</li>`).join("")}</ul></section>
      <section class="lesson-block theory-sheet theory-step"><h4>Алхам алхмаар бодолт</h4>${examples}</section>
      <section class="lesson-block theory-sheet theory-step"><h4>Энэ хичээлийн томьёо</h4><div class="formula-grid">${formulas}</div></section>
      ${lesson.id === "absolute-inequalities" ? `<section class="lesson-block"><h4>Интерактив графикийн лаборатори</h4><p>Төв a болон зай b-г өөрчилж y=|x−a| график, |x−a|&lt;b шийдийн завсрыг ажигла.</p><div id="graphLab"></div></section>` : ""}
      <section class="lesson-block application-block"><h4>Амьдралтай холбосон бодлого</h4><strong>${escapeHtml(result.prompt)}</strong><details class="worked-example"><summary>Бодолтыг нээх</summary><ol>${result.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ol><p class="answer-key">Хариу: ${escapeHtml(result.answer)}</p></details></section>
      <section class="lesson-block"><h4>Хичээлийн дараах мини сорил</h4><p>Нийт онооны 70%-д хүрвэл хичээлийг судалсанд тооцно. Дүн, алдаа тань таны бүртгэлд хадгалагдана.</p><form class="learning-quiz-form" data-quiz="${escapeHtml(lesson.id)}">${questions}<button class="primary-button action-button">Сорил илгээх</button></form><div class="quiz-feedback" aria-live="polite">${quizResult ? `<strong class="${quizResult.passed ? "correct" : "incorrect"}">${quizResult.passed ? "Хичээл амжилттай судлагдлаа." : "Дахин судлаад сорилоо давтан өгөөрэй."} – ${quizResult.points_earned}/${quizResult.points_possible}</strong>${quizResult.answers.map((item) => `<div class="answer-review"><strong class="${item.correct ? "correct" : "incorrect"}">${item.correct ? "Зөв" : "Зөв хариу: " + escapeHtml(item.expected_answer)}</strong><p>${escapeHtml(item.explanation)}</p></div>`).join("")}` : ""}</div></section>
      <section class="lesson-block"><h4>Өмнөх алдаагаа засах – ${errors.length}</h4>${errors.length ? errors.slice(0, 5).map((error) => `<div class="learning-error"><strong>${escapeHtml(error.prompt)}</strong><span>Таны хариу: ${escapeHtml(error.answer || "(хоосон)")} / Зөв хариу: ${escapeHtml(error.expected_answer)}</span><p>${escapeHtml(error.explanation)}</p>${error.quiz_type === "mini" ? `<button class="filter-button retry-learning-quiz" type="button" data-retry-lesson="${escapeHtml(lesson.id)}" data-retry-question="${escapeHtml(error.question_id)}">Энэ асуултыг дахин бодох</button>` : `<button class="filter-button retry-learning-exercise" type="button" data-exercise="${escapeHtml(error.question_id)}" data-chapter="${escapeHtml(lesson.chapter_id)}">Дасгалын санд дахин ажиллах</button>`}</div>`).join("") : `<p class="empty-state">Энэ хичээлийн сорилд одоогоор алдаа бүртгэгдээгүй.</p>`}</section>
      <section class="lesson-block"><h4>Сэдэв хоорондын холбоос</h4><div class="connection-list">${connections}</div></section>
      <section class="lesson-block"><h4>Түлхүүр нэр томьёо</h4><div class="glossary-grid">${glossary}</div></section>
      <section class="lesson-block"><h4>Сэдвийн дүгнэлт</h4><ul class="lesson-recap">${lesson.recap.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section>
      ${lesson.grade !== "12"
        ? `<section class="lesson-block"><h4>Шалгалтад бэлтгэх</h4><p>${escapeHtml(chapters.find((item) => item.id === lesson.chapter_id)?.number || "")} бүлгийн шалгалтын асуултууд нийтлэгдсэн дасгалын сангаас сонгогдоно.</p><button class="filter-button exam-prep-start" type="button" data-assessment="${escapeHtml(lesson.chapter_id)}-unit-test">${escapeHtml(chapters.find((item) => item.id === lesson.chapter_id)?.number || "")} бүлгийн сорилд бэлдэх</button></section>`
        : `<section class="lesson-block"><h4>Шалгалтад бэлтгэх</h4><p>I бүлгийн шалгалтын асуултууд нийтлэгдсэн дасгалын сангаас сонгогдоно.</p><button class="filter-button exam-prep-start" type="button">I бүлгийн сорилд бэлдэх</button></section>`}
      </article>
      `;
  }

  async function saveLessonLink(event) {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await post(`/api/learning/lessons/${encodeURIComponent(form.dataset.lessonLink)}/links`, {
        title: form.elements.title.value.trim(), url: form.elements.url.value.trim()
      });
      await loadLearning();
      showToast("Бичлэгийн холбоос хадгалагдлаа.");
    } catch (error) {
      showToast(error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function uploadLessonMedia(event) {
    event.preventDefault();
    if (currentUser?.role !== "teacher") {
      showToast("Нэмэлт материал зөвхөн багшийн эрхээр байршуулна.");
      return;
    }
    const form = event.target;
    const file = form.elements.file.files[0];
    if (!file) {
      showToast("Байршуулах файлаа сонгоно уу.");
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      showToast("Файлын хэмжээ 100 MB-аас хэтрэхгүй байна.");
      return;
    }
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const query = new URLSearchParams({
        title: form.elements.title.value.trim(),
        filename: file.name,
      });
      const targetLesson = form.dataset.grade11Media
        ? `grade11-${form.dataset.grade11Chapter}-${await grade11MediaDigest(form.dataset.grade11Topic)}`
        : form.dataset.uploadLessonMedia;
      await api(
        `/api/learning/lessons/${encodeURIComponent(targetLesson)}/media?${query}`,
        { method: "POST", body: file, headers: { "Content-Type": "application/octet-stream" } }
      );
      if (form.dataset.grade11Media) await renderGrade11Media(form.dataset.grade11Chapter, form.dataset.grade11Topic);
      else await loadLearning();
      showToast("Нэмэлт материал хичээлд хадгалагдлаа.");
    } catch (error) {
      showToast(error.message);
    } finally {
      button.disabled = false;
    }
  }

  function renderGraphLab() {
    const lab = $("#graphLab");
    if (!lab) return;
    lab.innerHTML = `<div class="graph-controls"><label>Төв a <input id="graphCenter" type="range" min="-4" max="4" step="1" value="1"><output id="graphCenterValue">1</output></label><label>Зай b <input id="graphRadius" type="range" min="1" max="4" step="1" value="3"><output id="graphRadiusValue">3</output></label></div><div class="graph-canvas"><svg id="absoluteGraph" viewBox="0 0 640 300" role="img" aria-label="y тэнцүү абсолют x хасах a график"></svg></div><p class="graph-interpretation" id="graphInterpretation"></p>`;
    updateGraph();
  }

  function updateGraph() {
    const svg = $("#absoluteGraph");
    if (!svg) return;
    const center = Number($("#graphCenter").value);
    const radius = Number($("#graphRadius").value);
    const sx = (x) => 320 + x * 40;
    const sy = (y) => 260 - y * 28;
    const grid = [];
    for (let x = -7; x <= 7; x += 1) grid.push(`<line class="graph-grid-line" x1="${sx(x)}" y1="20" x2="${sx(x)}" y2="260"></line>`);
    for (let y = 0; y <= 8; y += 1) grid.push(`<line class="graph-grid-line" x1="40" y1="${sy(y)}" x2="600" y2="${sy(y)}"></line>`);
    const labels = [];
    for (let x = -6; x <= 6; x += 2) labels.push(`<text class="graph-label" x="${sx(x)}" y="282" text-anchor="middle">${x}</text>`);
    const points = [];
    for (let x = -7; x <= 7; x += 0.1) points.push(`${sx(x).toFixed(1)},${sy(Math.abs(x - center)).toFixed(1)}`);
    const lower = center - radius;
    const upper = center + radius;
    svg.innerHTML = `${grid.join("")}<line class="graph-axis" x1="40" y1="${sy(0)}" x2="600" y2="${sy(0)}"></line><line class="graph-axis" x1="${sx(0)}" y1="20" x2="${sx(0)}" y2="260"></line><polyline class="graph-curve" points="${points.join(" ")}"></polyline><line class="graph-limit" x1="40" y1="${sy(radius)}" x2="600" y2="${sy(radius)}"></line><circle class="graph-point" cx="${sx(center)}" cy="${sy(0)}" r="5"></circle>${labels.join("")}<text class="graph-label" x="606" y="${sy(radius) - 5}">b=${radius}</text>`;
    $("#graphCenterValue").textContent = String(center);
    $("#graphRadiusValue").textContent = String(radius);
    $("#graphInterpretation").textContent = `|x−${center}|<${radius} шийд: ${lower}<x<${upper}. График y=|x−${center}| нь y=${radius} шулуунаас доош байх x-ийн утгуудыг сонгоно.`;
  }

  function renderDailyQuiz() {
    const host = $("#dailyChallenge");
    if (!host || !dailyQuiz) return;
    const question = dailyQuiz.questions[0];
    const prior = learningState.attempts.find((attempt) => attempt.quiz_id === dailyQuiz.quiz_id);
    const results = dailyResult?.quiz_id === dailyQuiz.quiz_id
    ? `${cheerMarkup(dailyResult.answers[0].correct)}<div class="quiz-feedback"><strong class="${dailyResult.answers[0].correct ? "correct" : "incorrect"}">${dailyResult.answers[0].correct ? "Зөв хариуллаа!" : `Зөв хариу: ${escapeHtml(dailyResult.answers[0].expected_answer)}`} / оноо ${dailyResult.points_earned}/${dailyResult.points_possible}</strong><p>${escapeHtml(dailyResult.answers[0].explanation)}</p></div>`
    : "";
    host.innerHTML = `<div class="learning-feature-card daily-card"><div class="feature-kicker">ӨДӨР БҮР – ${escapeHtml(dailyQuiz.quiz_id.slice(-2))}</div><h3>${escapeHtml(dailyQuiz.title)}</h3><p>Бодлогыг I бүлгийн нийтлэгдсэн дасгалын сангаас сонгов. Өдөрт нэг удаа илгээж болно.</p>${prior ? `<div class="quiz-feedback"><strong>Өдрийн сорил гүйцэтгэсэн</strong><p>Оноо: ${prior.points_earned}/${prior.max_points} – ${escapeHtml(prior.submitted_at)}</p></div>` : `<form class="daily-quiz-form" data-question="${escapeHtml(question.id)}"><strong>${escapeHtml(question.prompt)}</strong>${question.choices?.length ? choiceField("answer", question.choices) : `<label>Таны хариу<input name="answer" required maxlength="1000" autocomplete="off" data-math></label>`}<button class="primary-button action-button">Өдрийн сорил илгээх</button></form>`}${results}</div>`;
    fillIcons(host);
  }

  async function openLesson(lessonId, markViewed = true) {
    const lesson = learningCatalog.lessons.find((item) => item.id === lessonId);
    if (!lesson) return;
    activeLessonId = lesson.id;
    selectedLearningChapter = lesson.chapter_id;
    renderLearning();
    if (markViewed && currentUser?.role === "student") {
      try {
        await post(`/api/learning/lessons/${encodeURIComponent(lesson.id)}/view`, {});
        learningState = await api("/api/student/learning");
        renderLearning();
      } catch (error) {
        showToast(error.message);
      }
    }
  }

  function renderIndependentPractice() {
    const host = $("#independentPractice");
    if (!host) return;
    if (!currentUser) {
      host.innerHTML = `<p class="empty-state">Дасгал, оноо хадгалахын тулд сурагчийн эрхээр нэвтэрнэ үү.</p>`;
      return;
    }
    if (currentUser.role !== "student") {
      host.innerHTML = `<p class="empty-state">Бие даалтын оролдлого, оноог сурагчийн эрхээр ажиллуулна.</p>`;
      return;
    }
    if (!exercises.length) {
      host.innerHTML = `${emptyMascot(`Энэ бүлэгт бие даан ажиллах нийтлэгдсэн дасгал одоогоор алга.`)}`;
      return;
    }
    const selected = exercises.find((item) => item.id === $("#independentExerciseSelect")?.value) || exercises[0];
    const options = exercises.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === selected.id ? "selected" : ""}>${escapeHtml(item.topic)} – ${item.level === "basic" ? "Суурь" : item.level === "standard" ? "Стандарт" : "Ахисан"}</option>`).join("");
    host.innerHTML = `<label class="reference-search">Бодлого сонгох<select id="independentExerciseSelect">${options}</select></label><article class="exercise-card independent-exercise"><div class="exercise-meta"><span>${escapeHtml(selected.topic)}</span><span>${selected.points} оноо</span><span>Шалгуур ${escapeHtml(selected.criteria.join(", "))}</span></div><h4>${escapeHtml(selected.prompt)}</h4><form class="answer-form" id="independentExerciseForm" data-id="${escapeHtml(selected.id)}">${selected.choices?.length ? choiceField("answer", selected.choices) : `<label for="independentAnswer">Хариу</label><input id="independentAnswer" name="answer" required maxlength="1000" autocomplete="off" data-math>`}<button class="filter-button">Шалгах, хадгалах</button></form><div class="answer-feedback" aria-live="polite"></div></article>`;
    $("#independentExerciseSelect").addEventListener("change", renderIndependentPractice);
    $("#independentExerciseForm").addEventListener("submit", submitExercise);
  }

  async function submitLearningQuiz(event) {
    event.preventDefault();
    if (!requireStudent()) return;
    const form = event.target;
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      const answers = Object.fromEntries(new FormData(form).entries());
      const result = await post(`/api/learning/quizzes/${encodeURIComponent(form.dataset.quiz)}/submit`, { answers });
      learningQuizResults.set(form.dataset.quiz, result);
      learningState = await api("/api/student/learning");
      renderLearning();
      showToast("Мини сорилын хариу, оноо хадгалагдлаа.");
    } catch (error) {
      showToast(error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function submitDailyQuiz(event) {
    event.preventDefault();
    if (!requireStudent()) return;
    const form = event.target;
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      const result = await post("/api/learning/quizzes/daily/submit", {
        grade: learningGrade(),
        answers: { [form.dataset.question]: new FormData(form).get("answer") }
      });
      dailyResult = result;
      learningState = await api("/api/student/learning");
      renderDailyQuiz();
      showToast("Өдрийн сорилын үр дүн хадгалагдлаа.");
    } catch (error) {
      showToast(error.message);
      button.disabled = false;
    }
  }

  function renderExercises() {
    if (false && selectedStudy.grade === "11" && selectedStudy.subject === "mathematics") {
      chapters = selectedContent()?.curriculum || chapters;
      const pageStarts = [5, 20, 40, 59, 72, 87, 101, 121, 155, 176];
      $("#exerciseList").innerHTML = `<div class="platform-card"><h3>11-р ангийн бүрэн дасгалын эх</h3><p>Бүх бүлгийн жишээ, дасгал, бүлгийн нэмэлт даалгавар болон хариу PDF дотор байна. Бүлгээр нь шууд нээж ажиллана.</p><div class="learning-chapter-grid">${chapters.map((chapter, index) => `<article class="learning-chapter"><strong>${escapeHtml(chapter.number)} – ${escapeHtml(chapter.title)}</strong><span>Сурах бичгийн хуудас ${pageStarts[index]}</span><a class="filter-button" href="/data/curriculum/11/mathematics/11_matematic.pdf#page=${pageStarts[index]}" target="_blank" rel="noopener noreferrer">Дасгалуудыг нээх ↗</a></article>`).join("")}</div></div>`;
      return;
    }
    if (!exercises.length) {
      $("#exerciseList").innerHTML = `${emptyMascot(`Сонгосон түвшинд нийтлэгдсэн дасгал одоогоор алга.`)}`;
      return;
    }
    $("#exerciseList").innerHTML = `<div class="exercise-toolbar"><div class="mode-switch" role="group" aria-label="Харах горим"><button type="button" data-exercise-mode="one">Нэг нэгээр</button><button type="button" data-exercise-mode="list">Жагсаалт</button></div><div class="exercise-position"><strong id="exercisePosition"></strong><span id="exerciseSolved"></span><span class="progress-track" aria-hidden="true"><span id="exerciseBar"></span></span></div></div>
      ${exercises.map((exercise) => `
      <article class="exercise-card" data-exercise="${escapeHtml(exercise.id)}">
        <div class="exercise-meta"><span>${escapeHtml(exercise.topic)}</span><span class="level-badge ${escapeHtml(exercise.level)}">${{ basic: "Суурь", standard: "Стандарт", advanced: "Ахисан" }[exercise.level]}</span><span>${exercise.points} оноо</span>${exerciseStateMarkup(exercise)}</div>
        <h3>${escapeHtml(exercise.prompt)}</h3>
        <form class="answer-form" data-id="${escapeHtml(exercise.id)}">${exercise.choices?.length ? choiceField("answer", exercise.choices) : `<label for="answer-${escapeHtml(exercise.id)}">Таны хариу</label><input id="answer-${escapeHtml(exercise.id)}" name="answer" required maxlength="1000" autocomplete="off" data-math>`}
          <fieldset class="confidence-picker"><legend>Хариултдаа хэр итгэлтэй вэ? (заавал биш)</legend>${Object.entries(CONFIDENCE_NAMES).map(([value, name]) => `<label><input type="radio" name="confidence" value="${value}"><span>${name}</span></label>`).join("")}</fieldset>
          <button class="filter-button check-answer">Хариуг шалгах</button><button class="filter-button hint-button" type="button" data-hint="${escapeHtml(exercise.id)}">Түлхэц авах</button></form>
        <div class="answer-feedback" aria-live="polite"></div>
        <p class="hint-box hidden" aria-live="polite"></p>
      </article>`).join("")}
      <div class="exercise-nav"><button class="filter-button" type="button" data-exercise-step="-1">Өмнөх бодлого</button><button class="filter-button" type="button" data-exercise-step="1">Дараагийн бодлого</button></div>`;
    showExercise();
    document.querySelectorAll(".answer-form").forEach((form) => form.addEventListener("submit", submitExercise));
    if ($("#assignExercise")) {
      $("#assignExercise").innerHTML = exercises.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.topic)} – ${escapeHtml(item.level)} – ${escapeHtml(item.id)}</option>`).join("");
    }
    $("#gameExercise")?.replaceChildren(...exercises.map((item) => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = `${item.topic} – ${item.level}`;
      return option;
    }));
  }

  function exerciseStateMarkup(exercise) {
    if (exercise.tried === undefined) return `<span class="exercise-state"></span>`;
    const state = exercise.solved ? "mastered" : exercise.tried ? "practicing" : "new";
    const name = exercise.solved ? "Зөв бодсон" : exercise.tried ? "Дахин оролдох" : "Бодоогүй";
    return `<span class="exercise-state status-pill state-${state}">${name}</span>`;
  }

  function showExercise() {
    const list = $("#exerciseList");
    if (!exercises.length || !$("#exercisePosition")) return;
    const single = exerciseMode === "one";
    let index = exercises.findIndex((item) => item.id === exerciseCurrentId);
    if (index < 0) index = Math.max(0, exercises.findIndex((item) => !item.solved));
    exerciseCurrentId = exercises[index].id;
    list.classList.toggle("one-by-one", single);
    list.querySelectorAll(":scope > .exercise-card").forEach((card) => card.classList.toggle("hidden", single && card.dataset.exercise !== exerciseCurrentId));
    list.querySelectorAll("[data-exercise-mode]").forEach((button) => {
      button.classList.toggle("active", button.dataset.exerciseMode === exerciseMode);
      button.setAttribute("aria-pressed", String(button.dataset.exerciseMode === exerciseMode));
    });
    list.querySelectorAll(".check-answer").forEach((button) => { button.className = `${single ? "primary-button action-button" : "filter-button"} check-answer`; });
    const solved = exercises.filter((item) => item.solved).length;
    const tracked = exercises[0].tried !== undefined;
    $("#exercisePosition").textContent = single ? `${index + 1} / ${exercises.length}` : `${exercises.length} бодлого`;
    $("#exerciseSolved").textContent = tracked ? `Зөв бодсон ${solved} / ${exercises.length}` : "";
    $("#exerciseBar").style.width = `${(single ? index + 1 : solved) * 100 / exercises.length}%`;
    list.querySelector(".exercise-position .progress-track").classList.toggle("hidden", !single && !tracked);
    const nav = list.querySelector(".exercise-nav");
    nav.classList.toggle("hidden", !single);
    nav.querySelector('[data-exercise-step="-1"]').disabled = index === 0;
    nav.querySelector('[data-exercise-step="1"]').disabled = index === exercises.length - 1;
  }

  async function showHint(button) {
    if (!currentUser) return openAuth();
    const box = button.closest(".exercise-card").querySelector(".hint-box");
    button.disabled = true;
    try {
      const { hint } = await api(`/api/exercises/${encodeURIComponent(button.dataset.hint)}/hint`);
      box.textContent = `Түлхэц: ${hint}`;
      box.classList.remove("hidden");
    } catch (error) {
      button.disabled = false;
      showToast(error.message);
    }
  }

  $("#exerciseList").addEventListener("click", (event) => {
    const mode = event.target.closest("[data-exercise-mode]");
    if (mode) {
      exerciseMode = mode.dataset.exerciseMode;
      writeStored("tsedo-exercise-mode", exerciseMode);
      showExercise();
      return;
    }
    const step = event.target.closest("[data-exercise-step]");
    if (step) {
      const index = exercises.findIndex((item) => item.id === exerciseCurrentId) + Number(step.dataset.exerciseStep);
      if (exercises[index]) exerciseCurrentId = exercises[index].id;
      showExercise();
      return;
    }
    const hint = event.target.closest("[data-hint]");
    if (hint) showHint(hint);
  });

  async function submitExercise(event) {
    event.preventDefault();
    if (!currentUser) {
      openAuth();
      return;
    }
    const form = event.currentTarget;
    const button = form.querySelector('button:not([type="button"])');
    button.disabled = true;
    try {
      const data = new FormData(form);
      const result = await post(`/api/exercises/${encodeURIComponent(form.dataset.id)}/attempts`, { answer: data.get("answer"), confidence: data.get("confidence") });
      form.nextElementSibling.innerHTML = `${cheerMarkup(result.correct)}<p>${escapeHtml(result.message)} ${result.points_earned}/${result.points_possible} оноо</p><p>${escapeHtml(result.explanation)}</p><p class="hint">Санамж: ${escapeHtml(result.hint)}</p>`;
      fillIcons(form.nextElementSibling);
      showToast(result.correct ? `Зөв хариуллаа! +${result.points_earned} оноо.` : "Хариулт хадгалагдлаа.");
      const exercise = exercises.find((item) => item.id === form.dataset.id);
      if (exercise?.tried !== undefined) {
        Object.assign(exercise, { tried: true, solved: result.correct });
        const pill = form.closest(".exercise-card").querySelector(".exercise-state");
        if (pill) pill.outerHTML = exerciseStateMarkup(exercise);
        showExercise();
      }
      renderProgress();
      await refreshClassroom();
    } catch (error) {
      showToast(error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function startAssessment() {
    if (!requireLogin()) return;
    const id = $("#assessmentSelect").value;
    if (!id) return showToast("Шалгалтаа сонгоно уу.");
    try {
      const attempt = await post(`/api/assessments/${encodeURIComponent(id)}/start`, {});
      const details = await api(`/api/assessments/${encodeURIComponent(id)}`);
      renderAssessment(attempt.questions?.length ? { ...details.assessment, questions: attempt.questions } : details.assessment, attempt);
      $("#assessmentWork").scrollIntoView({ block: "start" });
    } catch (error) {
      showToast(error.message);
    }
  }

  function renderAssessment(assessment, attempt) {
    window.clearInterval(assessmentTimer);
    const end = new Date(attempt.expires_at).getTime();
    // АШИГЛАГДАХГҮЙ (2026-12 шалгалт): currentIndex, savedAnswers хоёрыг хаана ч уншдаггүй.
    let currentIndex = 0;
    const savedAnswers = {};
    const renderTimer = () => {
      const seconds = Math.max(0, Math.floor((end - Date.now()) / 1000));
      $("#assessmentTimer").textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
      if (!seconds) {
        window.clearInterval(assessmentTimer);
        $("#assessmentSubmit").disabled = true;
        $("#assessmentNext").disabled = true;
        showToast("Шалгалтын хугацаа дууслаа. Хариултыг илгээх боломжгүй.");
      }
    };
    $("#assessmentWork").innerHTML = `<div class="test-heading"><h3>${escapeHtml(assessment.title)}</h3><strong id="assessmentTimer"></strong></div>
      <form id="assessmentForm" data-attempt-id="${escapeHtml(attempt.attempt_id)}">${assessment.questions.map((question, index) => `<div class="test-question"><strong>${index + 1}. ${escapeHtml(question.prompt)}</strong>${question.choices?.length
        ? `<div class="test-choices">${question.choices.map((choice) => `<label class="test-choice"><input type="radio" name="${escapeHtml(question.id)}" value="${escapeHtml(choice)}" required><span>${escapeHtml(prettyMath(choice))}</span></label>`).join("")}</div>`
        : `<input name="${escapeHtml(question.id)}" maxlength="1000" autocomplete="off" aria-label="${index + 1}-р асуултын хариу" data-math>`}</div>`).join("")}
      <button class="primary-button action-button" id="assessmentSubmit">Шалгалт дуусгах, илгээх</button></form><div id="assessmentResult" aria-live="polite"></div>`;
    renderTimer();
    assessmentTimer = window.setInterval(renderTimer, 1000);
    startedAt = Date.now();
    const assessmentForm = $("#assessmentForm");
    const questionLabels = [...assessmentForm.querySelectorAll(".test-question")];
    const questionProgress = document.createElement("div");
    questionProgress.className = "assessment-question-progress";
    assessmentForm.insertBefore(questionProgress, questionLabels[0]);
    const navigation = document.createElement("div");
    navigation.className = "assessment-navigation";
    const previousButton = document.createElement("button");
    previousButton.type = "button";
    previousButton.className = "filter-button";
    previousButton.textContent = "Өмнөх бодлого";
    const nextButton = document.createElement("button");
    nextButton.type = "button";
    nextButton.id = "assessmentNext";
    nextButton.className = "filter-button";
    nextButton.textContent = "Дараагийн бодлого";
    const submitButton = $("#assessmentSubmit");
    navigation.append(previousButton, nextButton);
    assessmentForm.insertBefore(navigation, submitButton);
    let currentQuestion = 0;
    const showQuestion = (index) => {
      currentQuestion = index;
      questionLabels.forEach((label, labelIndex) => label.classList.toggle("hidden", labelIndex !== currentQuestion));
      questionProgress.textContent = `Бодлого ${currentQuestion + 1} / ${questionLabels.length}`;
      previousButton.disabled = currentQuestion === 0;
      nextButton.classList.toggle("hidden", currentQuestion === questionLabels.length - 1);
      submitButton.classList.toggle("hidden", currentQuestion !== questionLabels.length - 1);
    };
    const currentAnswerIsValid = () => {
      const input = questionLabels[currentQuestion]?.querySelector("input");
      return !input || input.reportValidity();
    };
    previousButton.addEventListener("click", () => {
      if (currentQuestion > 0) showQuestion(currentQuestion - 1);
    });
    nextButton.addEventListener("click", () => {
      if (currentAnswerIsValid() && currentQuestion < questionLabels.length - 1) showQuestion(currentQuestion + 1);
    });
    assessmentForm.addEventListener("submit", (event) => {
      if (currentQuestion !== questionLabels.length - 1) {
        event.preventDefault();
        if (currentAnswerIsValid()) showQuestion(currentQuestion + 1);
      }
    });
    assessmentForm.addEventListener("submit", submitAssessment);
    showQuestion(0);
  }

  async function submitAssessment(event) {
    event.preventDefault();
    const answers = Object.fromEntries(new FormData(event.currentTarget).entries());
    const form = event.currentTarget;
    const button = $("#assessmentSubmit");
    button.disabled = true;
    window.clearInterval(assessmentTimer);
    try {
      const result = await post(`/api/assessments/attempts/${encodeURIComponent(form.dataset.attemptId)}/submit`, { answers });
      const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
      $("#assessmentResult").innerHTML = `<div class="platform-card"><h3>Үр дүн: ${result.points_earned}/${result.points_possible} оноо – ${result.percentage}%</h3><div class="result-grade"><span class="grade-pill g-${escapeHtml(result.grade)}">${escapeHtml(result.grade)}</span><strong>Үнэлгээ: ${escapeHtml(result.grade_label)}</strong></div>${Object.entries(result.answers).map(([id, answer]) => {
        const exercise = byId.get(id);
        return `<div class="answer-review"><strong class="${answer.correct ? "correct" : "incorrect"}">${answer.correct ? "Зөв" : "Буруу"}</strong><span>${escapeHtml(exercise?.prompt || id)}</span><p>Таны хариулт: ${escapeHtml(answer.answer || "—")}${answer.correct ? "" : ` / Зөв хариулт: ${escapeHtml(answer.correct_answer || "")}`}</p><p>${escapeHtml(exercise?.explanation || "")}</p></div>`;
      }).join("")}</div>`;
      form.remove();
      renderProgress();
      scheduleHome();
      showToast("Шалгалтын үр дүн хадгалагдлаа.");
      await Promise.all([refreshAssessments(), refreshClassroom()]);
    } catch (error) {
      button.disabled = false;
      showToast(error.message);
    }
  }

  async function reviewStudentAttempt(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const points = Number(form.querySelector('input[type="number"]').value);
    try {
      await post(`/api/teacher/attempts/${encodeURIComponent(form.dataset.attempt)}/review`, { points });
      showToast("Багшийн үнэлгээ хадгалагдлаа.");
      await refreshClassroom();
    } catch (error) {
      showToast(error.message);
    }
  }

  window.tsedo = {
    api, post, escapeHtml, showToast, plainTitle,
    eeshQuizzes: () => eeshPdfList, reloadEesh: () => loadEeshPdf(), isTeacher: () => isTeacherView(),
    userId: () => `${currentUser?.id || ""}:${previewStudent}`
  };

  function printTeacherReport(report) {
    const print = $("#printReport");
    const table = (heading, headers, rows) => `<h2>${escapeHtml(heading)}</h2><table><thead><tr>${headers.map((value) => `<th>${escapeHtml(value)}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value ?? "—")}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${headers.length}">Мэдээлэл байхгүй</td></tr>`}</tbody></table>`;
    print.innerHTML = `<h1>Tsedo's math – Багшийн тайлан</h1><p>Тайлан гаргасан: ${escapeHtml(currentUser.display_name)} – ${new Date().toLocaleString("mn-MN")}</p>
      ${table("Ангийн дүн", ["Анги", "Сурагч", "Даалгавар", "Дундаж хувь", "Үнэлэх хариулт"], report.classes.map((row) => [row.name, row.student_count, row.assignment_count, row.average_percent == null ? "—" : `${row.average_percent}%`, row.pending_review]))}
      ${table("Сурагчдын ахиц", ["Анги", "Сурагч", "Оролдлого", "Оноо", "Алдсан бодлого"], report.students.map((row) => [row.class_name, row.display_name, row.attempts, row.points, row.error_questions]))}
      ${table("Дасгалын гүйцэтгэл", ["Сурагч", "Сэдэв", "Түвшин", "Хариулт", "Автомат оноо", "Багшийн оноо"], report.attempts.map((row) => [row.display_name, row.topic, row.level, row.answer, `${row.points_earned}/${row.points}`, row.reviewed_points == null ? "Үнэлээгүй" : `${row.reviewed_points}/${row.points}`]))}
      ${table("Шалгалт", ["Сурагч", "Шалгалт", "Оноо", "Боломжит оноо", "Илгээсэн"], report.assessments.map((row) => [row.display_name, row.title, row.points_earned, row.max_points, row.submitted_at]))}`;
    document.body.classList.add("print-report");
    window.addEventListener("afterprint", () => document.body.classList.remove("print-report"), { once: true });
    window.print();
  }

  async function createClass(event) {
    event.preventDefault();
    try {
      const result = await post("/api/classes", { name: $("#newClassName").value, grade: $("#newClassGrade").value });
      newJoinCode = result.class.join_code;
      showToast("Анги үүсгэлээ. Нэг удаа харагдах кодоо хадгална уу.");
      await refreshClassroom();
    } catch (error) {
      showToast(error.message);
    }
  }

  async function joinClass(event) {
    event.preventDefault();
    try {
      const result = await post("/api/classes/join", { join_code: $("#joinCode").value });
      showToast(`${result.class.name} ангид амжилттай элссэн.`);
      await refreshClassroom();
    } catch (error) {
      showToast(error.message);
    }
  }

  async function createAssignment(event) {
    event.preventDefault();
    try {
      const classId = $("#assignClass").value;
      await post(`/api/classes/${encodeURIComponent(classId)}/assignments`, { exercise_id: $("#assignExercise").value, due_at: dueAt("#assignDue") });
      showToast("Дасгалыг ангид даалгалаа.");
      await refreshClassroom();
    } catch (error) {
      showToast(error.message);
    }
  }

  async function addStudentToClass(event) {
    event.preventDefault();
    const classId = $("#studentClass").value;
    try {
      const result = await post(`/api/classes/${encodeURIComponent(classId)}/students`, {
        identifier: $("#studentEmail").value
      });
      $("#studentEmail").value = "";
      showToast(`${result.student.display_name} сурагчийг ${result.class.name} ангид нэмлээ.`);
      await refreshClassroom();
    } catch (error) {
      showToast(error.message);
    }
  }

  async function removeStudentFromClass(event) {
    const button = event.currentTarget;
    if (!window.confirm("Энэ сурагчийг ангиас хасах уу? Бүртгэл болон сурлагын мэдээлэл устахгүй.")) return;
    try {
      const result = await post(
        `/api/classes/${encodeURIComponent(button.dataset.class)}/students/${encodeURIComponent(button.dataset.student)}/remove`
      );
      showToast(`${result.student.display_name} сурагчийг ${result.class.name} ангиас хаслаа.`);
      await refreshClassroom();
    } catch (error) {
      showToast(error.message);
    }
  }

  async function assignAssessment(event) {
    event.preventDefault();
    try {
      await post(`/api/classes/${encodeURIComponent($("#assessmentClass").value)}/assessment-assignments`, {
        assessment_id: $("#assessmentToAssign").value, due_at: dueAt("#assessmentDue") });
      showToast("Шалгалтыг ангид оноолоо.");
      await refreshClassroom();
    } catch (error) {
      showToast(error.message);
    }
  }

  async function startGame() {
    const exercise = exercises.find((item) => item.id === $("#gameExercise").value);
    if (!exercise) return;
    startedAt = Date.now();
    $("#gameArea").innerHTML = `<div class="game-prompt"><h4>${escapeHtml(exercise.prompt)}</h4><form id="gameForm" class="answer-form">${exercise.choices?.length ? choiceField("answer", exercise.choices) : `<label for="gameAnswer">Хариулт</label><input id="gameAnswer" name="answer" required maxlength="1000" data-math>`}<button class="filter-button">Илгээх</button></form><div id="gameResult"></div></div>`;
    $("#gameForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        const result = await post("/api/games/quiz", {
          exercise_id: exercise.id,
          answer: new FormData(event.currentTarget).get("answer"),
          elapsed_seconds: Math.floor((Date.now() - startedAt) / 1000)
        });
        $("#gameResult").innerHTML = `${cheerMarkup(result.correct)}<p class="${result.correct ? "correct" : "incorrect"}">${result.correct ? "Зөв хариулт!" : "Дараагийн удаа амжилт хүсье."} – +${result.points_earned} оноо${result.bonus_points ? ` – хурдны нэмэлт +${result.bonus_points}` : ""}</p>`;
        fillIcons($("#gameResult"));
        renderProgress();
        await refreshLeaderboard();
      } catch (error) {
        showToast(error.message);
      }
    });
  }

  async function refreshLeaderboard() {
    if (currentUser?.role !== "student") return;
    try {
      const { leaderboard } = await api("/api/leaderboard");
      $("#leaderboard").innerHTML = `<h4 class="leader-title"><span class="award-icon" data-icon="trophy" aria-hidden="true"></span>Онооны жагсаалт</h4>${leaderboard.slice(0, 10).map((person, index) => `<div class="leader-row"><span>${index < AWARD_ICONS.length && person.points > 0 ? `<span class="award-icon" data-icon="${AWARD_ICONS[index]}" aria-hidden="true"></span>` : ""}${index + 1}. ${escapeHtml(person.display_name)}</span><strong>${person.points} оноо</strong></div>`).join("") || "<p>Оноо бүртгэгдээгүй байна.</p>"}`;
      fillIcons($("#leaderboard"));
    } catch (error) {
      showToast(error.message);
    }
  }

  async function refreshSession() {
    const result = await api("/api/session");
    pendingUser = result.user?.pending ? result.user : null;
    currentUser = pendingUser ? null : result.user;
    if (currentUser?.role === "student" && currentUser.selected_grade && currentUser.selected_grade !== selectedStudy.grade) {
      selectedStudy.grade = currentUser.selected_grade;
      writeStored("tsedo-grade", selectedStudy.grade);
      renderStudyPicker();
      loadLearning().catch((error) => console.error("Сурагчийн ангийн цахим хичээлийг ачаалж чадсангүй.", error));
    }
    renderProfile();
    await loadTextbooks();
    await loadContact();
    await refreshData();
    await refreshLearningState();
  }

  chapterGrid.addEventListener("click", async (event) => {
    const startGameButton = event.target.closest("[data-start-chapter-game]");
    if (startGameButton) {
      await startChapterGame(startGameButton.dataset.startChapterGame);
      return;
    }
    const nextGameButton = event.target.closest("[data-next-chapter-game]");
    if (nextGameButton) {
      advanceChapterGame(nextGameButton.dataset.nextChapterGame);
      return;
    }
    const labButton = event.target.closest("[data-theory-lab]");
    if (labButton) {
      await openLab(labButton.dataset.theoryLab).catch((error) => showToast(error.message));
      return;
    }
    const lessonButton = event.target.closest("[data-theory-lesson]");
    if (lessonButton) {
      await openHomeLesson(lessonButton.dataset.theoryLesson);
      return;
    }
    const summary = event.target.closest(".chapter-summary");
    if (!summary) return;
    const card = summary.closest(".chapter-card");
    const expanded = card.classList.toggle("expanded");
    summary.setAttribute("aria-expanded", String(expanded));
  });
  chapterGrid.addEventListener("submit", (event) => {
    if (!event.target.matches(".chapter-game-form")) return;
    submitChapterGame(event);
  });
  $("#searchInput").addEventListener("input", renderChapters);
  $("#themeToggle").addEventListener("click", () => {
    const theme = document.body.classList.contains("dark-mode") ? "light" : "dark";
    writeStored("dashboard-theme", theme);
    applyTheme(theme);
  });
  $("#starFilter").addEventListener("click", () => {
    filterStarred = !filterStarred;
    $("#starFilter").classList.toggle("selected", filterStarred);
    $("#starFilter").setAttribute("aria-pressed", String(filterStarred));
    renderChapters();
  });
  $("#clearFilter").addEventListener("click", () => {
    filterStarred = false;
    $("#starFilter").classList.remove("selected");
    $("#starFilter").setAttribute("aria-pressed", "false");
    $("#searchInput").value = "";
    renderChapters();
  });
  $("#profileButton").addEventListener("click", () => {
    if (!currentUser) return openAuth();
    const profileDialog = $("#profileSettingsDialog");
    if (currentUser.profile_image) $("#profilePhotoPreview").src = currentUser.profile_image;
    else $("#profilePhotoPreview").removeAttribute("src");
    $("#newProfileName").value = currentUser.display_name;
    $("#nameChangePassword").value = "";
    $("#newProfileEmail").value = currentUser.email;
    $("#emailChangePassword").value = "";
    $("#currentPassword").value = "";
    $("#newProfilePassword").value = "";
    $("#confirmProfilePassword").value = "";
    profileDialog.showModal();
  });
  $("#changeLogoButton").addEventListener("click", () => $("#logoImageInput").click());
  $("#changeCoverButton").addEventListener("click", () => $("#coverImageInput").click());
  $("#schoolLogoInput").addEventListener("change", async (event) => {
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    try {
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("PNG, JPEG эсвэл WebP зураг сонгоно уу.");
      if (file.size > 4 * 1024 * 1024) throw new Error("Логоны хэмжээ 4 MB-аас хэтрэхгүй байна.");
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => resolve(reader.result));
        reader.addEventListener("error", () => reject(new Error("Зургийн файлыг уншиж чадсангүй.")));
        reader.readAsDataURL(file);
      });
      applySchoolLogo((await post("/api/site/school-logo", { data_url: dataUrl })).school_logo);
      showToast("Сургуулийн логог сольж хадгаллаа.");
    } catch (error) {
      showToast(error.message);
    } finally {
      input.value = "";
    }
  });
  $("#coverImageInput").addEventListener("change", async (event) => {
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    if (currentUser?.role !== "teacher") {
      showToast("Нүүр зураг солих эрх зөвхөн багшид байна.");
      input.value = "";
      return;
    }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      showToast("PNG, JPEG эсвэл WebP зураг сонгоно уу.");
      input.value = "";
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showToast("Нүүр зургийн хэмжээ 4 MB-аас хэтрэхгүй байна.");
      input.value = "";
      return;
    }
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => resolve(reader.result));
        reader.addEventListener("error", () => reject(new Error("Зургийн файлыг уншиж чадсангүй.")));
        reader.readAsDataURL(file);
      });
      const result = await post("/api/site/cover", { data_url: dataUrl });
      applySiteCover(result.cover_image);
      showToast("Нүүр зургийг сольж хадгаллаа.");
    } catch (error) {
      showToast(error.message);
    } finally {
      input.value = "";
    }
  });
  $("#logoImageInput").addEventListener("change", async (event) => {
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    if (currentUser?.role !== "teacher") {
      showToast("Лого зураг солих эрх зөвхөн багшид байна.");
      input.value = "";
      return;
    }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      showToast("PNG, JPEG эсвэл WebP зураг сонгоно уу.");
      input.value = "";
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showToast("Лого зургийн хэмжээ 4 MB-аас хэтрэхгүй байна.");
      input.value = "";
      return;
    }
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => resolve(reader.result));
        reader.addEventListener("error", () => reject(new Error("Зургийн файлыг уншиж чадсангүй.")));
        reader.readAsDataURL(file);
      });
      const result = await post("/api/site/logo", { data_url: dataUrl });
      $("#brandLogoImage").src = result.logo_image;
      $("#brandLogoImage").classList.remove("hidden");
      $("#brandMarkFallback").classList.add("hidden");
      showToast("TSEDO'S MATH лого зураг солигдлоо.");
    } catch (error) {
      showToast(error.message);
    } finally {
      input.value = "";
    }
  });
  $("#closeProfileSettings").addEventListener("click", () => $("#profileSettingsDialog").close());
  $("#profilePhotoInput").addEventListener("change", async (event) => {
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      showToast("PNG, JPEG эсвэл WebP зураг сонгоно уу.");
      input.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast("Зургийн хэмжээ 2 MB-аас хэтрэхгүй байна.");
      input.value = "";
      return;
    }
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => resolve(reader.result));
        reader.addEventListener("error", () => reject(new Error("Зургийн файлыг уншиж чадсангүй.")));
        reader.readAsDataURL(file);
      });
      const result = await post("/api/profile/photo", { data_url: dataUrl });
      currentUser = result.user;
      renderProfile();
      $("#profilePhotoPreview").src = currentUser.profile_image;
      showToast("Профайлын зураг хадгалагдлаа.");
    } catch (error) {
      showToast(error.message);
    } finally {
      input.value = "";
    }
  });
  $("#changeProfileNameForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const result = await post("/api/profile/name", {
        display_name: $("#newProfileName").value,
        password: $("#nameChangePassword").value
      });
      currentUser = result.user;
      renderProfile();
      $("#newProfileName").value = currentUser.display_name;
      $("#nameChangePassword").value = "";
      showToast("Нэр амжилттай солигдлоо.");
    } catch (error) {
      showToast(error.message);
    }
  });
  $("#changeEmailForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const result = await post("/api/profile/email", {
        email: $("#newProfileEmail").value,
        password: $("#emailChangePassword").value
      });
      currentUser = result.user;
      renderProfile();
      $("#emailChangePassword").value = "";
      $("#newProfileEmail").value = currentUser.email;
      showToast("Имэйл хаяг амжилттай солигдлоо.");
    } catch (error) {
      showToast(error.message);
    }
  });
  $("#changePasswordForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if ($("#newProfilePassword").value !== $("#confirmProfilePassword").value) {
      showToast("Шинэ нууц үгийн давталт таарахгүй байна.");
      return;
    }
    try {
      await post("/api/profile/password", {
        current_password: $("#currentPassword").value,
        new_password: $("#newProfilePassword").value
      });
      $("#currentPassword").value = "";
      $("#newProfilePassword").value = "";
      $("#confirmProfilePassword").value = "";
      showToast("Нууц үг солигдлоо. Бусад төхөөрөмжөөс гаргалаа.");
    } catch (error) {
      showToast(error.message);
    }
  });
  $("#loginButton").addEventListener("click", async () => {
    if (!currentUser) return openAuth();
    try {
      await post("/api/auth/logout", {});
      currentUser = null;
      renderProfile();
      await loadTextbooks();
      await loadContact();
      await refreshData();
      await refreshLearningState();
      showToast("Системээс гарлаа.");
    } catch (error) {
      showToast(error.message);
    }
  });
  $("#closeAuth").addEventListener("click", () => dialog.close());
  $("#closePending").addEventListener("click", () => $("#pendingDialog").close());
  async function recheckPending() {
    await refreshSession();
    if (pendingUser) return showToast("Багш хараахан зөвшөөрөөгүй байна.");
    $("#pendingDialog").close();
    showToast("Бүртгэл зөвшөөрөгдсөн байна. Тавтай морил!");
  }
  $("#recheckPending").addEventListener("click", () => recheckPending().catch((error) => showToast(error.message)));
  $("#pendingJoinForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const result = await post("/api/classes/join", { join_code: $("#pendingJoinCode").value });
      $("#pendingJoinCode").value = "";
      $("#pendingDialog").close();
      await refreshSession();
      showToast(`${result.class.name} ангид амжилттай элссэн.`);
    } catch (error) {
      showToast(error.message);
    }
  });
  $("#pendingLogout").addEventListener("click", async () => {
    try {
      await post("/api/auth/logout", {});
      $("#pendingDialog").close();
      await refreshSession();
      showToast("Системээс гарлаа.");
    } catch (error) {
      showToast(error.message);
    }
  });
  $("#toggleRegister").addEventListener("click", () => setAuthMode($("#registerFields").classList.contains("hidden")));
  $("#authRole").addEventListener("change", () => $("#teacherCodeField").classList.toggle("hidden", $("#authRole").value !== "teacher"));
  $("#authForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const register = !$("#registerFields").classList.contains("hidden");
    const identifier = $("#authEmail").value.trim();
    const body = {
      email: identifier.includes("@") ? identifier : "",
      phone: identifier.includes("@") ? "" : identifier,
      password: $("#authPassword").value
    };
    if (register) {
      body.display_name = $("#authName").value;
      body.role = $("#authRole").value;
      body.teacher_invite_code = $("#teacherCode").value;
      body.selected_grade = $("#authGrade").value;
    }
    try {
      await post(register ? "/api/auth/register" : "/api/auth/login", body);
      dialog.close();
      await refreshSession();
      if (pendingUser) openPending();
      else showToast("Амжилттай нэвтэрлээ.");
    } catch (error) {
      showToast(error.message);
    }
  });
  $("#showReset").addEventListener("click", () => {
    $("#resetEmail").value = $("#authEmail").value;
    $("#authForm").classList.add("hidden");
    $("#resetForm").classList.remove("hidden");
  });
  $("#requestReset").addEventListener("click", async () => {
    try {
      await post("/api/auth/password-reset/request", { email: $("#resetEmail").value });
      showToast("Боломжтой бол сэргээх заавар илгээлээ. Код ирэхгүй бол багшдаа хандаарай.");
    } catch (error) {
      showToast(error.message);
    }
  });
  $("#confirmReset").addEventListener("click", async () => {
    try {
      await post("/api/auth/password-reset/confirm", {
        email: $("#resetEmail").value, token: $("#resetToken").value, new_password: $("#newPassword").value
      });
      showToast("Нууц үг шинэчлэгдлээ. Шинэ нууц үгээр нэвтэрнэ үү.");
      setAuthMode(false);
    } catch (error) {
      showToast(error.message);
    }
  });
  $("#exerciseLevel").addEventListener("change", () => refreshData().catch((error) => showToast(error.message)));
  $("#exerciseChapter").addEventListener("change", () => refreshData().catch((error) => showToast(error.message)));
  $("#startAssessment").addEventListener("click", startAssessment);
  $("#assessmentList").addEventListener("click", (event) => {
    const button = event.target.closest("[data-start-assessment]");
    if (!button) return;
    $("#assessmentSelect").value = button.dataset.startAssessment;
    startAssessment();
  });
  $("#progressPicker").addEventListener("change", (event) => {
    if (event.target.id === "progressClass") {
      progressClassId = event.target.value;
      progressStudentId = "";
    } else if (event.target.id === "progressStudent") progressStudentId = event.target.value;
    else return;
    renderProgress();
  });
  $("#errorList").addEventListener("click", (event) => {
    const button = event.target.closest(".retry-error");
    if (button) openExercise(button.dataset.exercise, button.dataset.chapter);
  });
  $("#eeshQuizContent").addEventListener("click", (event) => {
    if (event.target.closest("#startEeshQuiz")) startEeshQuiz();
    if (event.target.closest("[data-start-eesh-game]")) startEeshGame();
    if (event.target.closest("[data-next-eesh-game]")) nextEeshGame();
    const materialButton = event.target.closest("[data-start-eesh-material]");
    if (materialButton) startEeshMaterialPractice(materialButton.dataset.startEeshMaterial);
    if (event.target.closest("[data-toggle-eesh-presentation]")) {
      eeshPresentationMode = !eeshPresentationMode;
      renderEeshMaterialViewer();
    }
    if (event.target.closest("[data-eesh-fullscreen]")) {
      const viewer = $(".eesh-viewer");
      if (viewer?.requestFullscreen) viewer.requestFullscreen().catch(() => showToast("Бүтэн дэлгэцийн горимыг нээж чадсангүй."));
    }
    const stepButton = event.target.closest("[data-eesh-step]");
    if (stepButton) {
      const step = Number(stepButton.dataset.eeshStep);
      persistEeshMaterialResponse().then((saved) => {
        if (!saved) return;
        activeEeshSlide = Math.min(
          activeEeshMaterial.slide_count,
          Math.max(1, activeEeshSlide + step)
        );
        renderEeshMaterialViewer();
      });
    }
    if (event.target.closest("[data-close-eesh-viewer]")) {
      persistEeshMaterialResponse().then((saved) => {
        if (!saved) return;
        activeEeshMaterial = null;
        eeshPresentationMode = false;
        $("#eeshMaterialWork").innerHTML = "";
      });
    }
  });
  $("#eeshQuizContent").addEventListener("submit", (event) => {
    if (event.target.matches("#eeshGameForm")) submitEeshGame(event);
  });
  document.addEventListener("keydown", (event) => {
    if (!activeEeshMaterial || !eeshPresentationMode || ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    if (event.key === "ArrowRight" || event.key === "ArrowDown" || event.key === " ") {
      event.preventDefault();
      document.querySelector('[data-eesh-step="1"]:not([disabled])')?.click();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      document.querySelector('[data-eesh-step="-1"]:not([disabled])')?.click();
    } else if (event.key === "Escape" && document.fullscreenElement) document.exitFullscreen?.();
  });
  $("#learningContent").addEventListener("click", async (event) => {
    const pageLink = event.target.closest("[data-grade11-page]");
    if (pageLink) {
      const frame = $("#grade11BookFrame");
      if (frame) {
        frame.src = `/data/curriculum/11/mathematics/11_matematic.pdf#page=${pageLink.dataset.grade11Page}`;
        frame.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }
    const deleteMediaButton = event.target.closest("[data-delete-lesson-media]");
    if (deleteMediaButton) {
      if (!window.confirm("Энэ нэмэлт материалыг устгах уу?")) return;
      deleteMediaButton.disabled = true;
      try {
        await api(`/api/learning/media/${encodeURIComponent(deleteMediaButton.dataset.deleteLessonMedia)}`, {
          method: "DELETE",
        });
        await loadLearning();
        showToast("Нэмэлт материал устгагдлаа.");
      } catch (error) {
        deleteMediaButton.disabled = false;
        showToast(error.message);
      }
      return;
    }
    const retryButton = event.target.closest(".retry-learning-quiz");
    if (retryButton) {
      await openLesson(retryButton.dataset.retryLesson, false);
      const input = document.querySelector(
        `form.learning-quiz-form input[name="${CSS.escape(retryButton.dataset.retryQuestion)}"]`
      );
      input?.scrollIntoView({ behavior: "smooth", block: "center" });
      input?.focus();
      return;
    }
    const retryExercise = event.target.closest(".retry-learning-exercise");
    if (retryExercise) {
      await openExercise(retryExercise.dataset.exercise, retryExercise.dataset.chapter);
      return;
    }
    const treeToggle = event.target.closest(".tree-toggle");
    if (treeToggle) {
      treeOpen = !treeOpen;
      treeToggle.setAttribute("aria-expanded", String(treeOpen));
      treeToggle.closest(".learning-tree").classList.toggle("open", treeOpen);
      return;
    }
    const lessonButton = event.target.closest("[data-learning-lesson]");
    if (lessonButton) {
      const fromTree = treeOpen && lessonButton.closest(".learning-tree");
      if (fromTree) treeOpen = false;
      await openLesson(lessonButton.dataset.learningLesson);
      if (fromTree) document.querySelector(".lesson-detail")?.scrollIntoView({ block: "start" });
      return;
    }
    const chapterButton = event.target.closest("[data-learning-chapter]");
    if (chapterButton) {
      selectedLearningChapter = chapterButton.dataset.learningChapter;
      activeLessonId = null;
      renderLearning();
      return;
    }
    if (event.target.closest(".exam-prep-start")) {
      if (!requireLogin()) return;
      $("#assessmentSelect").value = event.target.closest(".exam-prep-start").dataset.assessment || "absolute-unit-test";
      showSection("tests");
      await startAssessment();
    }
  });
  $("#learning").addEventListener("input", (event) => {
    if (event.target.id === "graphCenter" || event.target.id === "graphRadius") updateGraph();
  });
  ["formula", "glossary"].forEach((kind) => {
    $(`#${kind}Body`).addEventListener("click", (event) => handleReferenceClick(kind, event));
    $(`#${kind}Body`).addEventListener("input", (event) => {
      if (event.target.id === `${kind}Search`) paintReference(kind);
    });
    $(`#${kind}Body`).addEventListener("change", (event) => {
      if (event.target.id !== `${kind}Chapter`) return;
      referenceChapter[kind] = event.target.value;
      $(`#${kind}Search`).value = "";
      paintReference(kind);
    });
  });
  $("#learningContent").addEventListener("submit", (event) => {
    if (event.target.matches(".learning-quiz-form")) submitLearningQuiz(event);
    if (event.target.matches(".daily-quiz-form")) submitDailyQuiz(event);
    if (event.target.matches(".lesson-link-form")) saveLessonLink(event);
    else if (event.target.matches(".lesson-media-upload")) uploadLessonMedia(event);
  });
  function setMenuOpen(open) {
    $("#sidebar").classList.toggle("open", open);
    document.body.classList.toggle("menu-open", open);
    $("#menuToggle").setAttribute("aria-expanded", String(open));
    $("#menuToggle").setAttribute("aria-label", open ? "Цэс хаах" : "Цэс нээх");
  }
  $("#menuToggle").addEventListener("click", () => setMenuOpen(!$("#sidebar").classList.contains("open")));
  $("#sidebarBackdrop").addEventListener("click", () => setMenuOpen(false));
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") setMenuOpen(false); });
  document.querySelectorAll(".nav-link").forEach((link) => link.addEventListener("click", () => { setMenuOpen(false); window.setTimeout(updateSectionView, 0); }));
  window.addEventListener("hashchange", updateSectionView);
  updateSectionView();
  updateGradeBanner();

  fillIcons($("#gradeCards"));
  $("#gradeCards").addEventListener("click", (event) => {
    const card = event.target.closest("[data-grade-card]");
    if (card) chooseGrade(card.dataset.gradeCard);
  });
  $("#gradeSelect")?.addEventListener("change", (event) => chooseGrade(event.target.value));

  function chooseGrade(grade) {
    selectedStudy.grade = grade;
    simulationFilter = null;
    writeStored("tsedo-grade", selectedStudy.grade);
    renderStudyPicker();
    updateGradeBanner();
    refreshData().catch((error) => console.error("Анги солиход тухайн ангийн санг шинэчилж чадсангүй.", error));
    loadLearning().catch((error) => console.error("Анги солиход цахим хичээлийг шинэчилж чадсангүй.", error));
  }
  $("#subjectSelect")?.addEventListener("change", (event) => {
    selectedStudy.subject = event.target.value;
    writeStored("tsedo-subject", selectedStudy.subject);
    renderStudyPicker();
    refreshData().catch((error) => console.error("Хичээл солиход тухайн хичээлийн санг шинэчилж чадсангүй.", error));
  });
  renderStats();
  loadGradeCatalog().catch((error) => {
    console.error("Анги, хичээлийн каталоги ачаалж чадсангүй.", error);
    $("#studyPickerMessage").textContent = "Анги сонголтыг ачаалж чадсангүй. Холболтоо шалгаад хуудсаа дахин ачаална уу.";
  });
  renderChapters();
  renderCriteria();
  renderProgress();
  renderProfile();
  applyTheme(readStored("dashboard-theme") || "light");
  loadSiteLogo().catch((error) => {
    console.error("Лого зургийг ачаалж чадсангүй.", error);
    showToast("Лого зургийг ачаалж чадсангүй. Хуудсаа дахин ачаална уу.");
  });
  loadSchoolLogo().catch((error) => console.error("Сургуулийн логог ачаалж чадсангүй.", error));
  loadSiteCover().catch((error) => {
    console.error("Нүүр зургийг ачаалж чадсангүй.", error);
    showToast("Нүүр зургийг ачаалж чадсангүй. Хуудсаа дахин ачаална уу.");
  });
  // ---- Симуляци ----
  async function loadSimulations() {
    const list = $("#simulationList");
    if (!list) return;
    const gradeLabel = gradeCatalog?.grades?.find((item) => item.id === selectedStudy.grade)?.label || `${selectedStudy.grade}-р анги`;
    $("#simulationScope").textContent = gradeLabel;
    if (!currentUser) {
      simulations = [];
      $("#simulationFilter").innerHTML = "";
      list.innerHTML = `<p class="empty-state">Симуляци харахын тулд нэвтэрнэ үү.</p>`;
      $("#simulationPlayer").innerHTML = "";
      $("#simulationFormHost").innerHTML = "";
      renderSimulationThemes();
      return;
    }
    const result = await api(`/api/simulations?grade=${encodeURIComponent(selectedStudy.grade)}`);
    simulations = result.simulations;
    renderSimulations();
  }

  // Симуляцид бүлэг заагаагүй тул сэдвийн нэрийг хөтөлбөрийн бүлэг, дэд сэдэвтэй тулгана.
  function simulationChapter(item) {
    const topic = item.topic.trim().toLocaleLowerCase("mn");
    const lower = (value) => value.toLocaleLowerCase("mn");
    const chapter = chapters.find((entry) => [entry.title, ...entry.topics].some((name) => lower(name) === topic))
      || chapters.find((entry) => lower(entry.title).includes(topic) || topic.includes(lower(entry.title)));
    return chapter ? `${chapter.number} бүлэг – ${chapter.title}` : "Бүлэг заагаагүй";
  }

  // Симуляцийг гарчиг, сэдвийн үгээр нь тоглоомын дүрстэй холбоно; таарахгүй бол джойстик.
  const SIMULATION_THEMES = { rocket: /пуужин|парабол|квадрат функц/, basketball: /сагс|траектор|шидэлт/,
    bank: /банк|хүүгийн|нийлмэл хүү|экспонент|илтгэгч функц/, speed: /машин|хурд|уламжлал/ };

  function simulationTheme(item) {
    const words = `${item.title} ${item.topic}`.toLocaleLowerCase("mn");
    return Object.keys(SIMULATION_THEMES).find((key) => SIMULATION_THEMES[key].test(words)) || "joystick";
  }

  const themeGame = (key, grade, title) => ({ id: `builtin-game-${key}`, grade, title, kind: "file", frame_url: `/api/simulations/builtin-game-${key}/frame` });
  const THEME_BUILTINS = { rocket: themeGame("rocket", "10", "Пуужин хөөргөх"), basketball: themeGame("basketball", "10", "Сагсан бөмбөг шидэх"),
    bank: themeGame("bank", "11", "Банкны хүүгийн өсөлт"), speed: themeGame("speed", "11", "Машины хурд ба уламжлал") };
  // Сэдвийн карт зөвхөн өөрийн ангид гарна: тэр ангийн симуляци эсвэл тэр ангийн бэлэн тоглоом.
  const THEME_GAMES = { rocket: /пуужин/, basketball: /сагс/, bank: /банк|нийлмэл хүү/, speed: /машин|хурд/ };
  function renderSimulationThemes() {
    let shown = 0;
    document.querySelectorAll("[data-sim-theme]").forEach((card) => {
      const match = simulations.find((item) => !item.id.startsWith("builtin-lab-") && THEME_GAMES[card.dataset.simTheme].test(`${item.title} ${item.topic}`.toLocaleLowerCase("mn")));
      const builtin = THEME_BUILTINS[card.dataset.simTheme];
      const item = match || (builtin.grade === selectedStudy.grade ? builtin : null);
      card.classList.toggle("hidden", !item);
      if (item) shown += 1;
      card.querySelector(".sim-theme-action").innerHTML = !item ? "" : currentUser
        ? `<button class="filter-button" type="button" data-play-simulation="${escapeHtml(item.id)}" aria-label="${escapeHtml(plainTitle(item.title))} тоглох">Тоглох ▶</button>`
        : "<small>Нэвтэрч тоглоно.</small>";
    });
    $("#simulationThemes").classList.toggle("hidden", !shown);
    // Анги солиход өмнөх ангийн нээлттэй симуляцийг хаана.
    const player = $("#simulationPlayer");
    if (player.dataset.grade && player.dataset.grade !== selectedStudy.grade) player.innerHTML = "";
    fillIcons($("#simulations"));
  }

  // 12-оос олон симуляцитай бол бүлгийн сонголт гарна; өгөгдмөл нь сонгосон анги дахь эхний бүлэг.
  function filteredSimulations() {
    const host = $("#simulationFilter");
    const added = simulations.filter((item) => !item.builtin);
    const builtin = simulations.filter((item) => item.builtin);
    // Бүлгүүд хөтөлбөрийн дарааллаар; бүлэг олдоогүй нь хамгийн сүүлд.
    const order = chapters.map((entry) => `${entry.number} бүлэг – ${entry.title}`);
    const rank = (group) => (order.indexOf(group) + 1) || order.length + 1;
    const groups = [...new Set(builtin.map(simulationChapter))].sort((a, b) => rank(a) - rank(b));
    if (builtin.length <= 12 || groups.length < 2) { host.innerHTML = ""; return [...added, ...builtin]; }
    if (simulationFilter === null || (simulationFilter && !groups.includes(simulationFilter))) simulationFilter = groups[0];
    const option = (value, label) => `<option value="${escapeHtml(value)}"${value === simulationFilter ? " selected" : ""}>${escapeHtml(label)}</option>`;
    const count = (group) => builtin.filter((item) => simulationChapter(item) === group).length;
    host.innerHTML = `<label class="simulation-filter">Бүлэг<select id="simulationChapterSelect">${option("", `Бүх бүлэг (${builtin.length})`)}${groups.map((group) => option(group, `${group} (${count(group)})`)).join("")}</select></label>`;
    return [...added, ...(simulationFilter ? builtin.filter((item) => simulationChapter(item) === simulationFilter) : builtin)];
  }

  function renderSimulations() {
    const list = $("#simulationList");
    const isTeacher = isTeacherView();
    const visible = filteredSimulations();
    list.innerHTML = visible.length
      ? visible.map((item) => `<article class="simulation-card">
          <span class="sim-icon" data-icon="${simulationTheme(item)}" aria-hidden="true"></span>
          <span class="card-kicker">${escapeHtml(simulationChapter(item))}</span>
          <h3>${escapeHtml(plainTitle(item.title))}</h3>
          <span class="simulation-topic">Сэдэв: ${escapeHtml(item.topic)}</span>
          <p>${escapeHtml(item.description)}</p>
          <div class="simulation-actions">
            <button class="primary-button action-button" type="button" data-play-simulation="${escapeHtml(item.id)}">Тоглох ▶</button>
            ${item.can_edit && isTeacher ? `<button class="filter-button manage-only" type="button" data-edit-simulation="${escapeHtml(item.id)}">Засах</button><button class="filter-button danger manage-only" type="button" data-delete-simulation="${escapeHtml(item.id)}">Устгах</button>` : ""}
          </div>
        </article>`).join("")
      : `${emptyMascot(`Энэ ангид симуляци одоогоор алга.${isTeacher ? " “Удирдах” табаас шинээр нэмнэ үү." : ""}`)}`;
    renderSimulationForm();
    renderSimulationThemes();
  }

  function renderSimulationForm() {
    const host = $("#simulationFormHost");
    if (!isTeacherView()) { host.innerHTML = ""; return; }
    const editing = simulations.find((item) => item.id === simulationEditId) || null;
    const grade = editing?.grade || selectedStudy.grade;
    const gradeOptions = ["6", "7", "8", "9", "10", "11", "12"].map((value) => `<option value="${value}"${value === grade ? " selected" : ""}>${value}-р анги</option>`).join("");
    const isLink = editing?.kind === "link";
    host.innerHTML = `<form class="platform-card simulation-form" id="simulationForm" autocomplete="off">
      <div class="test-heading"><h3>${editing ? "Симуляци засах" : "Симуляци нэмэх"}</h3><strong>Багшийн хэсэг</strong></div>
      <label>Анги<select name="grade" required>${gradeOptions}</select></label>
      <label>Сэдэв<input name="topic" maxlength="120" required list="simulationTopics" value="${escapeHtml(editing?.topic || "")}"><datalist id="simulationTopics">${chapters.flatMap((chapter) => chapter.topics).map((topic) => `<option value="${escapeHtml(topic)}"></option>`).join("")}</datalist></label>
      <label>Гарчиг<input name="title" maxlength="120" required value="${escapeHtml(editing?.title || "")}"></label>
      <label>Тайлбар<textarea name="description" maxlength="500" rows="3" required>${escapeHtml(editing?.description || "")}</textarea></label>
      <fieldset class="simulation-source"><legend>Симуляцийн эх</legend>
        <label><input type="radio" name="kind" value="file"${isLink ? "" : " checked"}> HTML файл оруулах</label>
        <label><input type="radio" name="kind" value="link"${isLink ? " checked" : ""}> Холбоос (https://)</label>
      </fieldset>
      <label data-sim-file>HTML файл (дээд хэмжээ 2 MB)<input name="file" type="file" accept=".html,.htm,text/html">${editing && !isLink ? "<small>Шинэ файл сонгохгүй бол одоогийн файл хэвээр үлдэнэ.</small>" : ""}</label>
      <label data-sim-link>Холбоос<input name="url" type="url" maxlength="500" placeholder="https://" value="${escapeHtml(editing?.url || "")}"><small>Зарим сайт өөр хуудсан дотор нээгдэхийг зөвшөөрдөггүй тул ажиллахгүй байж болно.</small></label>
      <div class="simulation-actions"><button class="primary-button action-button" type="submit">${editing ? "Хадгалах" : "Симуляци нэмэх"}</button>${editing ? `<button class="filter-button" type="button" data-cancel-simulation-edit>Болих</button>` : ""}</div>
    </form>`;
    syncSimulationSource();
  }

  function syncSimulationSource() {
    const form = $("#simulationForm");
    if (!form) return;
    const isLink = form.elements.kind.value === "link";
    form.querySelector("[data-sim-file]").classList.toggle("hidden", isLink);
    form.querySelector("[data-sim-link]").classList.toggle("hidden", !isLink);
  }

  function playSimulation(id) {
    const item = simulations.find((entry) => entry.id === id) || Object.values(THEME_BUILTINS).find((entry) => entry.id === id);
    if (!item) return;
    const frame = item.kind === "link"
      ? `<iframe title="${escapeHtml(plainTitle(item.title))}" src="${escapeHtml(item.url)}" sandbox="allow-scripts allow-same-origin allow-popups" referrerpolicy="no-referrer" allowfullscreen></iframe>`
      : `<iframe title="${escapeHtml(plainTitle(item.title))}" src="${escapeHtml(item.frame_url)}" sandbox="allow-scripts" referrerpolicy="no-referrer" allowfullscreen></iframe>`;
    $("#simulationPlayer").dataset.grade = selectedStudy.grade;
    $("#simulationPlayer").innerHTML = `<div class="simulation-player"><div class="simulation-player-bar"><strong>${escapeHtml(plainTitle(item.title))}</strong><button class="filter-button" type="button" data-close-simulation>Хаах ✕</button></div>${frame}</div>`;
    $("#simulationPlayer").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function submitSimulationForm(form) {
    const body = {
      grade: form.elements.grade.value,
      topic: form.elements.topic.value,
      title: form.elements.title.value,
      description: form.elements.description.value,
      kind: form.elements.kind.value
    };
    if (body.kind === "link") {
      body.url = form.elements.url.value;
    } else {
      const file = form.elements.file.files[0];
      if (file) {
        if (file.size > 2 * 1024 * 1024) throw new Error("HTML файлын хэмжээ 2 MB-аас хэтрэхгүй байна.");
        if (!/\.html?$/i.test(file.name)) throw new Error("Зөвхөн .html файл сонгоно уу.");
        body.html = await file.text();
      }
    }
    if (simulationEditId) {
      await api(`/api/simulations/${encodeURIComponent(simulationEditId)}`, { method: "PUT", body: JSON.stringify(body) });
      showToast("Симуляци хадгалагдлаа.");
    } else {
      await post("/api/simulations", body);
      showToast("Симуляци нэмэгдлээ.");
    }
    simulationEditId = null;
    if (body.grade !== selectedStudy.grade) showToast(`Симуляци ${body.grade}-р ангийн жагсаалтад нэмэгдлээ.`);
    await loadSimulations();
  }

  fillIcons($("#eesh"));
  $("#playFirstSimulation").addEventListener("click", () => {
    if (!currentUser) return requireLogin();
    const first = filteredSimulations()[0];
    if (!first) return showToast("Энэ ангид симуляци одоогоор алга.");
    playSimulation(first.id);
  });
  $("#simulations").addEventListener("click", async (event) => {
    try {
      const play = event.target.closest("[data-play-simulation]");
      if (play) return playSimulation(play.dataset.playSimulation);
      if (event.target.closest("[data-close-simulation]")) { $("#simulationPlayer").innerHTML = ""; return; }
      const edit = event.target.closest("[data-edit-simulation]");
      if (edit) {
        simulationEditId = edit.dataset.editSimulation;
        renderSimulationForm();
        $("#simulationForm").scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (event.target.closest("[data-cancel-simulation-edit]")) { simulationEditId = null; renderSimulationForm(); return; }
      const del = event.target.closest("[data-delete-simulation]");
      if (del) {
        if (!window.confirm("Энэ симуляцийг устгах уу? Энэ үйлдлийг буцаах боломжгүй.")) return;
        await api(`/api/simulations/${encodeURIComponent(del.dataset.deleteSimulation)}`, { method: "DELETE", body: "{}" });
        if (simulationEditId === del.dataset.deleteSimulation) simulationEditId = null;
        $("#simulationPlayer").innerHTML = "";
        showToast("Симуляци устгагдлаа.");
        await loadSimulations();
      }
    } catch (error) {
      showToast(error.message);
    }
  });
  $("#simulations").addEventListener("change", (event) => {
    if (event.target.id === "simulationChapterSelect") { simulationFilter = event.target.value; renderSimulations(); return; }
    if (event.target.name === "kind") syncSimulationSource();
  });
  $("#simulations").addEventListener("submit", async (event) => {
    if (event.target.id !== "simulationForm") return;
    event.preventDefault();
    try {
      await submitSimulationForm(event.target);
    } catch (error) {
      showToast(error.message);
    }
  });


  // ===================== Багштай чат ба AI математикийн туслах =====================
  let chatContacts = [];
  let chatActive = null;
  let chatTimer = null;
  let aiHistory = [];
  let aiBusy = false;
  let aiEnabled = null;

  function chatTime(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("mn-MN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function chatAllowed() {
    return currentUser && ["student", "teacher"].includes(currentUser.role);
  }

  async function refreshChatBadge() {
    const badge = $("#chatBadge");
    if (!badge) return;
    if (!chatAllowed()) { badge.classList.add("hidden"); return; }
    try {
      const result = await api("/api/chat/contacts");
      chatContacts = result.contacts;
      badge.textContent = result.unread_total;
      badge.classList.toggle("hidden", !result.unread_total);
    } catch (error) { /* чатын тоолуурыг чимээгүй алгасна */ }
  }

  function renderChatShell() {
    const host = $("#chatPanel");
    if (!chatAllowed()) {
      host.innerHTML = `<p class="empty-state">Чатлахын тулд сурагч эсвэл багшаар нэвтэрнэ үү.</p>`;
      return;
    }
    if (!chatContacts.length) {
      host.innerHTML = `<p class="empty-state">${currentUser.role === "student" ? "Та ангид нэгдсэний дараа багштайгаа чатлах боломжтой. “Миний анги” хэсэгт ангийн кодоо оруулна уу." : "Таны ангид сурагч бүртгэгдээгүй байна. Сурагч ангид нэгдсэний дараа энд харагдана."}</p>`;
      return;
    }
    host.innerHTML = `<div class="chat-layout">
      <div class="chat-contacts">${chatContacts.map((c) => `<button class="chat-contact${chatActive === c.id ? " active" : ""}" type="button" data-chat-contact="${escapeHtml(c.id)}"><span>${escapeHtml(c.display_name)}${c.class_name ? `<small>${escapeHtml(c.class_name)}</small>` : ""}</span>${c.unread ? `<span class="chat-unread">${c.unread}</span>` : ""}</button>`).join("")}</div>
      <div class="chat-thread-box">
        <div class="chat-messages" id="chatMessages"><p class="empty-state">Харилцагч сонгоно уу.</p></div>
        <form class="chat-form" id="chatForm" ${chatActive ? "" : "hidden"}><textarea id="chatInput" maxlength="1000" placeholder="Зурвасаа бичнэ үү..." required></textarea><button type="submit">Илгээх</button></form>
      </div></div>`;
    if (chatActive) loadChatThread(false);
  }

  async function loadChatThread(scroll = true) {
    if (!chatActive) return;
    try {
      const result = await api(`/api/chat/messages?with=${encodeURIComponent(chatActive)}`);
      const box = $("#chatMessages");
      if (!box) return;
      const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
      box.innerHTML = result.messages.length
        ? result.messages.map((m) => `<div class="chat-bubble${m.mine ? " mine" : ""}">${escapeHtml(m.body)}<time>${escapeHtml(chatTime(m.created_at))}</time></div>`).join("")
        : `${emptyMascot(`Одоохондоо зурвас алга. Эхний зурвасаа бичээрэй.`)}`;
      if (scroll || atBottom) box.scrollTop = box.scrollHeight;
      refreshChatBadge();
    } catch (error) {
      showToast(error.message);
    }
  }

  async function openChat() {
    clearInterval(chatTimer);
    if (!chatAllowed()) { renderChatShell(); return; }
    await refreshChatBadge();
    renderChatShell();
    chatTimer = setInterval(() => {
      if (window.location.hash !== "#chat" || document.hidden) return;
      if (chatActive) loadChatThread(false); else refreshChatBadge();
    }, 6000);
  }

  function renderAiPanel() {
    const host = $("#aiPanel");
    if (!chatAllowed()) {
      host.innerHTML = `<p class="empty-state">AI туслахыг ашиглахын тулд нэвтэрнэ үү.</p>`;
      return;
    }
    if (host.querySelector("#aiMessages")) return;
    host.innerHTML = `<div class="ai-box">
      ${aiEnabled === false ? `<div class="ai-note">${isTeacherView() ? "AI туслах тохируулагдаагүй байна (сервер дээр GEMINI_API_KEY, GROQ_API_KEY, OPENAI_API_KEY эсвэл ANTHROPIC_API_KEY шаардлагатай)." : "AI туслах одоогоор ажиллахгүй байна. Асуултаа багшаасаа асуугаарай."}</div>` : `<div class="ai-note">AI алдаа гаргаж болно. Хариуг өөрөө шалгаж, эргэлзвэл багшаасаа асуугаарай. Хувийн мэдээлэл бүү бич.</div>`}
      <div class="ai-suggestions">${["x²−5x+6=0 тэгшитгэлийг бодоход туслаач", "Уламжлал гэж юу вэ? Жишээгээр тайлбарла", "sin²α+cos²α=1 томьёо яагаад биелдэг вэ?"].map((t) => `<button type="button" data-ai-suggest="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join("")}</div>
      <div class="chat-messages" id="aiMessages"><div class="chat-bubble">Сайн байна уу! Би математикийн туслах. Бодлого, томьёо, ойлгоогүй зүйлээ асуугаарай.</div></div>
      <form class="chat-form" id="aiForm"><textarea id="aiInput" maxlength="2000" placeholder="Асуултаа бичнэ үү..." required></textarea><button type="submit">Асуух</button></form>
    </div>`;
  }

  async function openAi() {
    renderAiPanel();
    if (chatAllowed() && aiEnabled === null) {
      try { aiEnabled = (await api("/api/ai/status")).enabled; } catch (error) { aiEnabled = null; }
      const old = $("#aiPanel .ai-box");
      if (old && aiEnabled === false) { old.remove(); renderAiPanel(); }
    }
  }

  async function sendAi(text) {
    if (aiBusy || !text.trim() || !$("#aiMessages")) return;
    aiBusy = true;
    const box = $("#aiMessages");
    const button = $("#aiForm button");
    button.disabled = true;
    aiHistory.push({ role: "user", content: text.trim() });
    box.insertAdjacentHTML("beforeend", `<div class="chat-bubble mine">${escapeHtml(text.trim())}</div><div class="chat-bubble" id="aiPending">Бодож байна...</div>`);
    box.scrollTop = box.scrollHeight;
    try {
      const result = await post("/api/ai/chat", { messages: aiHistory });
      aiHistory.push({ role: "assistant", content: result.reply });
      $("#aiPending").outerHTML = `<div class="chat-bubble">${escapeHtml(result.reply)}</div>`;
    } catch (error) {
      aiHistory.pop();
      $("#aiPending").outerHTML = `<div class="chat-bubble">${escapeHtml(error.message)}</div>`;
    } finally {
      aiBusy = false;
      button.disabled = false;
      box.scrollTop = box.scrollHeight;
    }
  }

  document.addEventListener("click", (event) => {
    const contact = event.target.closest("[data-chat-contact]");
    if (contact) {
      chatActive = contact.dataset.chatContact;
      renderChatShell();
      loadChatThread(true);
      return;
    }
    const suggest = event.target.closest("[data-ai-suggest]");
    if (suggest) sendAi(suggest.dataset.aiSuggest);
  });
  document.addEventListener("submit", async (event) => {
    if (event.target.id === "chatForm") {
      event.preventDefault();
      const input = $("#chatInput");
      const body = input.value.trim();
      if (!body || !chatActive) return;
      try {
        await post("/api/chat/messages", { to: chatActive, body });
        input.value = "";
        await loadChatThread(true);
      } catch (error) { showToast(error.message); }
    } else if (event.target.id === "aiForm") {
      event.preventDefault();
      const input = $("#aiInput");
      const text = input.value;
      input.value = "";
      sendAi(text);
    }
  });
  function onChatAiRoute() {
    const hash = window.location.hash;
    if (hash === "#chat") openChat();
    else if (hash === "#ai") openAi();
  }
  window.addEventListener("hashchange", onChatAiRoute);
  setInterval(() => { if (chatAllowed() && !document.hidden) refreshChatBadge(); }, 30000);
  setTimeout(() => { onChatAiRoute(); refreshChatBadge(); }, 1200);


  // ===================== ЭЕШ-ын сорил (PDF) – 100 минут – гүйцэтгэлийн түвшин =====================
  let eeshPdfUser = null;
  let eeshPdfTimer = null;
  let eeshPdfList = [];
  let eeshPdfExam = null;

  function eeshPdfLevelPill(item) {
    return `<span class="grade-pill g-${escapeHtml(item.level)}">${escapeHtml(item.level)} – ${escapeHtml(item.level_label)}</span>`;
  }

  async function loadEeshPdf() {
    const host = $("#eeshPdfContent");
    if (!host) return;
    if (!currentUser) {
      eeshPdfList = [];
      host.innerHTML = `<p class="empty-state">PDF сорил өгөхийн тулд нэвтэрнэ үү.</p>`;
      return;
    }
    try {
      eeshPdfList = (await api("/api/eesh/pdf-quizzes")).quizzes;
      if (!eeshPdfExam) renderEeshPdfCatalog();
    } catch (error) {
      host.innerHTML = `<p class="empty-state">ЭЕШ-ын сорилыг ачаалж чадсангүй: ${escapeHtml(error.message)}</p>`;
    }
  }

  const eeshOpenYears = new Map(); // жагсаалт дахин зурагдахад сурагчийн нээсэн он хэвээр
  document.addEventListener("toggle", (event) => {
    if (event.target.matches?.("[data-eesh-year]")) eeshOpenYears.set(Number(event.target.dataset.eeshYear), event.target.open);
  }, true);

  function eeshTemplateKey() {
    const points = (n) => (n <= 8 ? 1 : n === 27 || (n >= 29 && n <= 31) || n >= 33 ? 3 : 2);
    return Array.from({ length: 36 }, (_, i) => `${i + 1} ? ${points(i + 1)}`).join("\n");
  }

  function renderEeshPdfCatalog() {
    const host = $("#eeshPdfContent");
    const teacher = isTeacherView();
    // Файлаас импортолсон шалгалтын картыг esh.js зурна. Нийтлээгүйг сурагчийн харагдацад үзүүлэхгүй.
    const visible = eeshPdfList.filter((quiz) => teacher || !quiz.exam || quiz.published);
    const renderQuiz = (quiz) => {
      if (quiz.exam) return window.eshExam?.card(quiz, teacher) || "";
      let action = "";
      if (teacher) {
        action = `<span class="view-only">Дүн харах, татах бол “Удирдах” таб.</span><div class="eesh-pdf-actions manage-only"><button class="filter-button" type="button" data-eesh-results="${escapeHtml(quiz.id)}">Нэгдсэн дүн харах</button><a class="filter-button" href="/api/teacher/eesh/pdf-quizzes/${escapeHtml(quiz.id)}/results.xlsx">Дүн татах (.xlsx)</a>${quiz.can_delete ? `<button class="filter-button lesson-media-delete" type="button" data-eesh-delete="${escapeHtml(quiz.id)}">Устгах</button><details class="eesh-scale"><summary>800 онооны хөрвүүлэх хүснэгт</summary><form class="form-stack eesh-scale-form" data-quiz="${escapeHtml(quiz.id)}"><small>БҮТ-ийн албан ёсны хүснэгт байвал мөр бүрт “анхны оноо(0–100) хэмжээст оноо” бичнэ. Хоосон хадгалбал ойролцоо тооцоо ашиглана.</small><textarea name="table" rows="6" placeholder="0 200&#10;21 500&#10;60 700&#10;90 800">${escapeHtml(quiz.scale_table || "")}</textarea><button class="filter-button">Хүснэгт хадгалах</button></form></details>` : ""}</div>`;
      } else if (quiz.status === "done") {
        action = `<span class="eesh-done">Өгсөн – ${quiz.result.points_earned}/${quiz.result.max_points} оноо – ${quiz.result.percentage}% – <b>${quiz.result.scaled} / 800</b> ${eeshPdfLevelPill(quiz.result)}</span>`;
      } else if (quiz.status === "expired") {
        action = `<span class="eesh-expired">Хугацаа дууссан (илгээгээгүй)</span>`;
      } else {
        action = `<button class="primary-button action-button" type="button" data-eesh-start="${escapeHtml(quiz.id)}">${quiz.status === "in_progress" ? "Үргэлжлүүлэх" : "Сорил өгөх"}</button>`;
      }
      return `<article class="eesh-pdf-card"><div><strong>${escapeHtml(quiz.variant)} хувилбар</strong><span>${quiz.duration_minutes} минут – ${quiz.question_count} асуулт – ${quiz.max_points} оноо</span></div><div class="eesh-pdf-actions">${action}</div></article>`;
    };
    const years = [...new Set(visible.map((quiz) => quiz.year))].sort((x, y) => y - x);
    const cards = years.map((year) => {
      const items = visible.filter((quiz) => quiz.year === year).sort((x, y) => x.variant.localeCompare(y.variant));
      const open = eeshOpenYears.get(year) ?? year === years[0];
      return `<details class="eesh-year" data-eesh-year="${year}"${open ? " open" : ""}><summary><h4>${year} оны ЭЕШ <span class="eesh-year-count">${items.length} / 4 хувилбар</span></h4></summary>${items.map(renderQuiz).join("")}</details>`;
    }).join("");
    const form = teacher ? `<details class="platform-card create-class-box manage-only"><summary>＋ ЭЕШ-ын сорил нэмэх (PDF + хариултын түлхүүр)</summary>
      <form class="form-stack" id="eeshPdfForm">
        <label>Он<input name="year" type="number" min="2000" max="2100" value="${new Date().getFullYear()}" required></label>
        <label>Хувилбар (нэг жилд 4 хүртэл)<select name="variant" required><option value="A">A хувилбар</option><option value="B">B хувилбар</option><option value="C">C хувилбар</option><option value="D">D хувилбар</option></select></label>
        <label>Хариултын сонголт<select name="choices"><option value="4">4 сонголттой (A–D)</option><option value="5">5 сонголттой (A–E) – 2018 он</option></select></label>
        <label>Хугацаа (минут)<input name="duration" type="number" min="1" max="300" value="100" required></label>
        <label>Сорилын PDF файл<input name="file" type="file" accept=".pdf,application/pdf" required></label>
        <label>Хариултын түлхүүр – мөр бүр: <code>дугаар хариу оноо</code><textarea name="key" rows="10" required placeholder="1 B 1&#10;2 D 1&#10;27 A 3&#10;2.1a 5 2"></textarea></label>
        <small>Сонгох асуултад A, B, C, D (2018 оны 5 сонголттой бол E) үсгийг, нөхөх нүдэнд тоог бичнэ. Оноо бичихгүй бол 1 оноо. 2018 оны бүтцээр (36 сонгох) <button class="inline-button" type="button" id="eeshTemplateKey">загвар мөр үүсгэх</button> — дараа нь “?” тэмдгийг зөв хариугаар солино. Хоёрдугаар хэсгийн нүдийг <code>2.1a 5 2</code> гэж нэмнэ.</small>
        <button class="primary-button action-button" type="submit">Сорил нэмэх</button></form></details><div id="eeshPdfResults" class="manage-only"></div>` : "";
    host.innerHTML = `${teacher ? `<div id="eshImports" class="manage-only"></div>` : ""}<div class="platform-card"><h3>ЭЕШ-ын сорил</h3><p>Он, хувилбараа сонго. “Жинхэнэ ЭЕШ” нь хугацаатай шалгалт, “Дасгал” нь хугацаагүй бөгөөд асуулт бүрийн дараа зөв хариуг харуулна. Үр дүнд оноо, 200–800 хэмжээст оноо, алдсан асуултууд гарна.</p>${cards || `${emptyMascot(`${teacher ? "Одоогоор сорил нэмээгүй байна. “Удирдах” табаас PDF сорилоо нэмнэ үү." : "Багш ЭЕШ-ын сорил оруулаагүй байна."}`)}`}</div>${form}`;
    window.eshExam?.importPanel();
  }

  async function startEeshPdf(quizId) {
    try {
      const attempt = await post(`/api/eesh/pdf-quizzes/${encodeURIComponent(quizId)}/start`, {});
      eeshPdfExam = attempt;
      renderEeshPdfExam(attempt);
    } catch (error) {
      showToast(error.message);
      loadEeshPdf();
    }
  }

  function renderEeshPdfExam(attempt) {
    window.clearInterval(eeshPdfTimer);
    const host = $("#eeshPdfContent");
    const storeKey = `eeshpdf:${attempt.attempt_id}`;
    const saved = JSON.parse(localStorage.getItem(storeKey) || "{}");
    const end = new Date(attempt.expires_at).getTime();
    const sheet = attempt.questions.map((q) => {
      const value = saved[q.label] || "";
      const control = q.kind === "choice"
        ? `<span class="eesh-options">${(q.options || ["A", "B", "C", "D"]).map((o) => `<label><input type="radio" name="${escapeHtml(q.label)}" value="${o}"${value === o ? " checked" : ""}><span>${o}</span></label>`).join("")}</span>`
        : `<input class="eesh-fill" name="${escapeHtml(q.label)}" maxlength="30" autocomplete="off" value="${escapeHtml(value)}" aria-label="${escapeHtml(q.label)}-р асуултын хариу">`;
      return `<div class="eesh-row"><b>${escapeHtml(q.label)}</b>${control}<small>${q.points}о</small></div>`;
    }).join("");
    host.innerHTML = `<div class="platform-card"><div class="test-heading"><h3>${escapeHtml(attempt.title)} – ЭЕШ-ын сорил</h3><strong id="eeshPdfTimer"></strong></div>
      <div class="eesh-exam"><div class="eesh-paper"><div class="eesh-paper-tools"><a class="filter-button" href="${escapeHtml(attempt.file_url)}" target="_blank" rel="noopener">PDF-ийг бүтнээр нээх ↗</a><a class="filter-button" href="${escapeHtml(attempt.file_url)}" download>Татах ↓</a></div><div class="eesh-pages" id="eeshPages"><p class="empty-state">Сорилын хуудсуудыг ачаалж байна...</p></div></div>
      <form id="eeshPdfForm" class="eesh-sheet" data-attempt-id="${escapeHtml(attempt.attempt_id)}"><h4>Хариултын хуудас</h4><div class="eesh-sheet-rows">${sheet}</div><button class="primary-button action-button" id="eeshPdfSubmit" type="submit">Сорил дуусгах, илгээх</button></form></div>
      <div id="eeshPdfResult" aria-live="polite"></div></div>`;
    loadEeshPages(attempt);
    const form = $("#eeshPdfForm");
    const collect = () => Object.fromEntries([...new FormData(form).entries()].filter(([, v]) => String(v).trim()));
    form.addEventListener("input", () => localStorage.setItem(storeKey, JSON.stringify(collect())));
    form.addEventListener("submit", (event) => { event.preventDefault(); submitEeshPdf(form, storeKey, false); });
    const tick = () => {
      const seconds = Math.max(0, Math.floor((end - Date.now()) / 1000));
      $("#eeshPdfTimer").textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
      if (!seconds) { window.clearInterval(eeshPdfTimer); showToast("Хугацаа дууслаа. Хариултыг автоматаар илгээж байна."); submitEeshPdf(form, storeKey, true); }
    };
    tick();
    if (end > Date.now()) eeshPdfTimer = window.setInterval(tick, 1000);
  }

  async function loadEeshPages(attempt) {
    const box = $("#eeshPages");
    let pages = [];
    try { pages = (await api(attempt.file_url.replace(/\/file$/, "/pages"))).pages; } catch (error) { console.error(error); }
    if (!box.isConnected) return;
    box.innerHTML = pages.length
      ? pages.map((url, index) => `<img class="eesh-page" src="${escapeHtml(url)}" alt="Сорилын ${index + 1}-р нүүр" loading="lazy">`).join("")
      : `<iframe class="eesh-exam-frame" title="ЭЕШ-ын сорилын PDF" src="${escapeHtml(attempt.file_url)}#view=FitH"></iframe><small>Утсан дээр зөвхөн эхний нүүр харагдвал “PDF-ийг бүтнээр нээх” товчийг дарна уу.</small>`;
  }

  async function submitEeshPdf(form, storeKey, auto) {
    if (!auto && !window.confirm("Сорилыг дуусгаж илгээх үү? Илгээснийг дахин засах боломжгүй.")) return;
    const button = $("#eeshPdfSubmit");
    if (button.disabled && auto) return;
    button.disabled = true;
    window.clearInterval(eeshPdfTimer);
    const answers = Object.fromEntries([...new FormData(form).entries()].filter(([, v]) => String(v).trim()));
    try {
      const result = await post(`/api/eesh/pdf-attempts/${encodeURIComponent(form.dataset.attemptId)}/submit`, { answers });
      localStorage.removeItem(storeKey);
      eeshPdfExam = null;
      $("#eeshPdfResult").innerHTML = `<h3>Үр дүн: ${result.points_earned}/${result.points_possible} оноо – ${result.percentage}%</h3><p class="eesh-scaled">ЭЕШ-ын хэмжээст оноо: <strong>${result.scaled}</strong> / 800<small>${escapeHtml(result.scale_source)}</small></p><div class="result-grade">${eeshPdfLevelPill(result)}<strong>Гүйцэтгэлийн түвшин: ${escapeHtml(result.level)} – ${escapeHtml(result.level_label)}</strong></div>
        <div class="table-wrap"><table><thead><tr><th>Асуулт</th><th>Таны хариулт</th><th>Зөв хариулт</th><th>Оноо</th></tr></thead><tbody>${Object.entries(result.answers).map(([label, a]) => `<tr class="${a.correct ? "eesh-ok" : "eesh-bad"}"><td>${escapeHtml(label)}</td><td>${escapeHtml(a.answer || "—")}</td><td>${escapeHtml(a.expected_answer)}</td><td>${a.points}</td></tr>`).join("")}</tbody></table></div>
        <button class="filter-button" type="button" id="eeshPdfBack">← Сорилын жагсаалт</button>`;
      form.remove();
      document.querySelector(".eesh-paper")?.remove();
      showToast("ЭЕШ-ын сорилын үр дүн хадгалагдлаа.");
    } catch (error) {
      button.disabled = false;
      showToast(error.message);
    }
  }

  // 2018 оны B хувилбарын асуултуудыг сэдвээр ангилсан загвар (багш засаж болно)
  const EESH_TOPICS_2018B = [
    "1, 2, 9, 21, 23, 24, 35: Тоо тоолол, процент",
    "3, 11, 12: Тэгшитгэл, тэнцэтгэл биш, илэрхийлэл",
    "10, 22, 25, 33, 34: Зэрэг, язгуур, логарифм",
    "4, 13: Дараалал",
    "15, 26: Функц ба график",
    "14, 27, 2.1: Тригонометр",
    "16, 28, 29, 36, 2.2: Хязгаар, уламжлал, интеграл",
    "5, 6, 7, 17, 18, 30, 31, 2.4: Геометр",
    "19: Вектор",
    "8, 20, 32, 2.3: Магадлал, статистик, комбинаторик"
  ];

  function eeshTopicTemplate(labels) {
    // Тухайн сорилд байхгүй дугаарыг загвараас хасна
    const has = (token) => labels.some((label) => label === token || (token.includes(".") && label.startsWith(token) && !/\d/.test(label.charAt(token.length))));
    return EESH_TOPICS_2018B.map((line) => {
      const [numbers, topic] = line.split(": ");
      const kept = numbers.split(", ").filter(has);
      return kept.length ? `${kept.join(", ")}: ${topic}` : "";
    }).filter(Boolean).join("\n");
  }

  const eeshPercent = (value) => value == null ? "—" : `${value}%`;

  async function showEeshPdfResults(quizId, classId = "", topic = "") {
    const box = $("#eeshPdfResults");
    const firstOpen = box.dataset.quiz !== quizId;
    box.dataset.quiz = quizId;
    if (firstOpen) box.innerHTML = `<p class="empty-state">Дүнг ачаалж байна...</p>`;
    const base = `/api/teacher/eesh/pdf-quizzes/${encodeURIComponent(quizId)}/results`;
    const link = (cls, tp) => {
      const query = new URLSearchParams();
      if (cls) query.set("class_id", cls);
      if (tp) query.set("topic", tp);
      return `${base}.xlsx${query.toString() ? `?${query}` : ""}`;
    };
    try {
      const query = new URLSearchParams();
      if (classId) query.set("class_id", classId);
      if (topic) query.set("topic", topic);
      const data = await api(`${base}${query.toString() ? `?${query}` : ""}`);
      if (!data.all_classes) {
        box.innerHTML = `<p class="platform-card eesh-warning"><strong>Сервер хуучин хувилбараар ажиллаж байна.</strong> Серверийг дахин асаагаад хуудсаа Ctrl+F5-аар шинэчилнэ үү.</p>`;
        return;
      }
      const s = data.summary;
      const metric = (label, value) => `<div class="student-metric"><span>${label}</span><strong>${value}</strong></div>`;
      const metrics = [metric("Өгсөн / нийт", `${s.submitted} / ${s.students}`), metric("Дундаж хувь", eeshPercent(s.average_percent)),
        ...(topic ? [] : [metric("Дундаж оноо (800-аас)", s.average_scaled ?? "—"), metric(`${s.threshold}-аас дээш`, s.above_threshold)]),
        ...["IV", "III", "II", "I"].map((lv) => metric(`${lv} түвшин`, s.levels[lv] || 0))].join("");
      const table = (head, rows, empty) => rows.length ? `<div class="table-wrap eesh-table"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>` : `<p class="empty-state">${empty}</p>`;
      const option = (value, label, current) => `<option value="${escapeHtml(value)}"${value === current ? " selected" : ""}>${escapeHtml(label)}</option>`;
      const download = (cls, tp) => `<a class="filter-button" href="${escapeHtml(link(cls, tp))}">Excel ↓</a>`;
      const editor = data.quiz.can_edit ? `<details class="eesh-topic-editor"${data.all_topics.length ? "" : " open"}><summary>Асуултуудыг сэдэвт хуваарилах ${data.all_topics.length ? "(засах)" : "— сэдвээр татахын тулд эхлээд үүнийг бөглөнө"}</summary>
        <form class="form-stack eesh-topic-form" data-quiz="${escapeHtml(quizId)}" data-labels="${escapeHtml(data.quiz.labels.join(" "))}">
          <small>Мөр бүрт “асуултын дугаарууд: сэдвийн нэр”. Жишээ: <code>1-4, 9: Тоо тоолол</code>. <code>2.1</code> гэвэл 2.1-ийн бүх нүд орно. Асуултын дугаарууд: ${escapeHtml(data.quiz.labels.join(", "))}</small>
          <textarea name="text" rows="11" placeholder="1-4, 9: Тоо тоолол">${escapeHtml(data.quiz.topics_text)}</textarea>
          <div class="eesh-pdf-actions">${data.quiz.year === 2018 && data.quiz.variant === "B" ? `<button type="button" class="filter-button eesh-topic-template">2018 B загвар бөглөх</button>` : ""}<button class="primary-button action-button">Сэдэв хадгалах</button></div>
        </form></details>` : "";
      box.innerHTML = `<div class="platform-card eesh-results"><h3>${escapeHtml(data.quiz.title)} – нэгдсэн дүн</h3>
        <div class="eesh-filter">
          <label>Анги бүлэг<select data-eesh-filter="class">${option("", "Бүх анги", classId)}${data.all_classes.map((c) => option(c.id, c.name, classId)).join("")}</select></label>
          <label>Сэдэв<select data-eesh-filter="topic"${data.all_topics.length ? "" : " disabled"}>${option("", "Бүх сэдэв", topic)}${data.all_topics.map((t) => option(t, t, topic)).join("")}</select></label>
          <a class="primary-button action-button" href="${escapeHtml(link(classId, topic))}">Сонгосон дүнг Excel-ээр татах</a>
        </div>
        <div class="student-dashboard">${metrics}</div>
        ${topic ? "" : `<p class="class-meta">${escapeHtml(s.scale_source)}</p>`}
        <h4>1. Анги бүлгээр</h4>${table(["Анги", "Сурагч", "Өгсөн", "Дундаж", "800-аас", "IV", "III", "II", "I", "Татах"], data.classes.map((c) => `<tr><td>${escapeHtml(c.class_name)}</td><td>${c.students}</td><td>${c.submitted}</td><td>${eeshPercent(c.average_percent)}</td><td>${c.average_scaled ?? "—"}</td><td>${c.IV}</td><td>${c.III}</td><td>${c.II}</td><td>${c.I}</td><td>${download(c.class_id, topic)}</td></tr>`), "Анги алга.")}
        <h4>2. Сэдвээр</h4>${editor}${table(["Сэдэв", "Асуулт", "Оноо", "Дундаж гүйцэтгэл", "Татах"], data.topics.map((t) => `<tr><td>${escapeHtml(t.topic)}</td><td>${t.questions}</td><td>${t.max_points}</td><td><div class="eesh-bar"><i style="width:${t.average_percent || 0}%"></i></div>${eeshPercent(t.average_percent)}</td><td>${download(classId, t.topic)}</td></tr>`), "Асуултуудад сэдэв оноогоогүй байна.")}
        <h4>3. Сурагчаар</h4>${table(["Анги", "Сурагч", "Төлөв", "Оноо", "Хувь", "800-аас", "Түвшин"], data.rows.map((r) => `<tr><td>${escapeHtml(r.class_name)}</td><td>${escapeHtml(r.display_name)}</td><td>${escapeHtml(r.status)}</td><td>${r.points_earned ?? "—"} / ${r.max_points}</td><td>${eeshPercent(r.percentage)}</td><td><b>${r.scaled ?? "—"}</b></td><td>${r.level ? eeshPdfLevelPill(r) : "—"}</td></tr>`), "Ангид сурагч алга.")}</div>`;
      if (firstOpen) box.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      box.innerHTML = `<p class="empty-state">${escapeHtml(error.message)}</p>`;
    }
  }

  document.addEventListener("change", (event) => {
    if (!event.target.matches("[data-eesh-filter]")) return;
    const box = $("#eeshPdfResults");
    const value = (name) => box.querySelector(`[data-eesh-filter="${name}"]`).value;
    showEeshPdfResults(box.dataset.quiz, value("class"), value("topic"));
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest(".eesh-topic-template");
    if (!button) return;
    const form = button.closest("form");
    form.elements.text.value = eeshTopicTemplate(form.dataset.labels.split(" "));
  });
  document.addEventListener("submit", async (event) => {
    const form = event.target.closest(".eesh-topic-form");
    if (!form) return;
    event.preventDefault();
    try {
      const result = await post(`/api/teacher/eesh/pdf-quizzes/${encodeURIComponent(form.dataset.quiz)}/topics`, { text: form.elements.text.value });
      showToast(`${result.assigned} асуултад сэдэв хадгаллаа.`);
      const classId = $("#eeshPdfResults").querySelector('[data-eesh-filter="class"]').value;
      await showEeshPdfResults(form.dataset.quiz, classId, "");
    } catch (error) {
      showToast(error.message);
    }
  });

  async function uploadEeshPdf(form) {
    const file = form.elements.file.files[0];
    if (!file) return showToast("PDF файлаа сонгоно уу.");
    if (file.size > 30 * 1024 * 1024) return showToast("PDF файл 30 MB-аас хэтрэхгүй байна.");
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const query = new URLSearchParams({
        year: form.elements.year.value, variant: form.elements.variant.value.trim(), choices: form.elements.choices.value, duration: form.elements.duration.value,
        key: form.elements.key.value, filename: file.name
      });
      const result = await api(`/api/eesh/pdf-quizzes?${query}`, { method: "POST", body: file, headers: { "Content-Type": "application/octet-stream" } });
      showToast(`Сорил нэмэгдлээ: ${result.question_count} асуулт, ${result.max_points} оноо.`);
      await loadEeshPdf();
    } catch (error) {
      showToast(error.message);
    } finally {
      button.disabled = false;
    }
  }

  document.addEventListener("click", async (event) => {
    const start = event.target.closest("[data-eesh-start]");
    if (start) { startEeshPdf(start.dataset.eeshStart); return; }
    const results = event.target.closest("[data-eesh-results]");
    if (results) { showEeshPdfResults(results.dataset.eeshResults); return; }
    if (event.target.closest("#eeshPdfBack")) { eeshPdfExam = null; loadEeshPdf().then(renderEeshPdfCatalog); return; }
    if (event.target.closest("#eeshTemplateKey")) { $("#eeshPdfForm").elements.key.value = eeshTemplateKey(); return; }
    const del = event.target.closest("[data-eesh-delete]");
    if (del && window.confirm("Энэ сорил болон бүх сурагчийн дүн устна. Үргэлжлүүлэх үү?")) {
      try { await api(`/api/eesh/pdf-quizzes/${encodeURIComponent(del.dataset.eeshDelete)}`, { method: "DELETE" }); await loadEeshPdf(); } catch (error) { showToast(error.message); }
    }
  });
  document.addEventListener("input", (event) => {
    const form = event.target.form;
    if (form?.id === "eeshPdfForm" && event.target.name === "year" && form.elements.choices) form.elements.choices.value = Number(event.target.value) === 2018 ? "5" : "4";
  });
  document.addEventListener("submit", (event) => {
    if (event.target.id === "eeshPdfForm" && event.target.elements.file && event.target.elements.variant) { event.preventDefault(); uploadEeshPdf(event.target); }
  });
  document.addEventListener("submit", async (event) => {
    const form = event.target.closest(".eesh-scale-form");
    if (!form) return;
    event.preventDefault();
    try {
      const result = await post(`/api/teacher/eesh/pdf-quizzes/${encodeURIComponent(form.dataset.quiz)}/scale`, { table: form.elements.table.value });
      showToast(result.custom ? "Хөрвүүлэх хүснэгт хадгалагдлаа." : "Ойролцоо тооцоог ашиглана.");
      await loadEeshPdf();
    } catch (error) {
      showToast(error.message);
    }
  });
  // Нэвтрэх/гарах үед жагсаалтыг шинэчилнэ
  setInterval(() => {
    const id = currentUser?.id || "";
    if (id !== eeshPdfUser) { eeshPdfUser = id; eeshPdfExam = null; loadEeshPdf(); }
  }, 1500);

  loadLearning().catch((error) => {
    console.error("Цахим хичээлийг ачаалж чадсангүй.", error);
    $("#learningContent").innerHTML = `<p class="empty-state">Цахим хичээлийг ачаалж чадсангүй. Холболтоо шалгаад хуудсаа дахин ачаална уу.</p>`;
  });
  loadEeshQuizzes();
  refreshSession().catch((error) => {
    console.error("Сервертэй холбогдож хэрэглэгчийн сессийг уншиж чадсангүй.", error);
    showToast("Холбогдож чадсангүй. Интернэтээ шалгаад дахин оролдоорой.");
  });
})();
