/* Thai för resan – logik. Data finns i data.js (window.THAI_DATA). */
(() => {
  // biome-ignore lint/suspicious/noRedundantUseStrict: loaded with a classic <script>, not as a module, so this is what turns strict mode on
  "use strict";

  const { GENDER, CATEGORIES } = window.THAI_DATA;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const norm = (s) =>
    String(s)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
  const root = document.documentElement;

  /* ---------- Lagring (kan saknas i privata fönster) ---------- */
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v === null ? d : v;
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v);
      } catch {
        /* ignoreras: sidan fungerar utan lagring */
      }
    },
    getJSON(k, d) {
      try {
        const v = JSON.parse(localStorage.getItem(k));
        return v === null ? d : v;
      } catch {
        return d;
      }
    },
    setJSON(k, v) {
      this.set(k, JSON.stringify(v));
    },
  };

  /* ---------- Fraser som objekt ---------- */
  const itemsById = new Map();
  const register = (it) => {
    itemsById.set(it.id, it);
    return it;
  };
  for (const c of CATEGORIES) {
    c.items = c.items.map((p) => register({ id: `p:${p[1]}|${p[0]}`, sv: p[0], th: p[1], rom: p[2] || "" }));
  }

  let gender = store.get("thai-gender", "m");
  if (!GENDER[gender]) gender = "m";
  const fill = (txt, idx) =>
    String(txt)
      .replace(/\{(k|q|me)\}/g, (_, t) => GENDER[gender][t][idx])
      .replace(/ +/g, " ")
      .trim();
  const thai = (it) => fill(it.th, 0);
  const rom = (it) => fill(it.rom, 1);

  /* ---------- Inställningar ---------- */
  const settings = {
    theme: store.get("thai-theme", "auto"),
    size: store.get("thai-size", "m"),
    rom: store.get("thai-rom", "1") !== "0",
    slow: store.get("thai-slow", "0") === "1",
  };
  if (!["auto", "light", "dark"].includes(settings.theme)) settings.theme = "auto";
  if (!["m", "l", "xl"].includes(settings.size)) settings.size = "m";

  function applySettings() {
    if (settings.theme === "auto") delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
    if (settings.size === "m") delete root.dataset.size;
    else root.dataset.size = settings.size;
    root.classList.toggle("no-rom", !settings.rom);
    const accent = getComputedStyle(root).getPropertyValue("--accent").trim();
    $('meta[name="theme-color"]').setAttribute("content", accent || "#0f766e");
    $$("[data-theme-set]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.themeSet === settings.theme));
    });
    $$("[data-size-set]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.sizeSet === settings.size));
    });
    $("#set-rom").checked = settings.rom;
    $("#set-slow").checked = settings.slow;
  }
  const darkMq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  if (darkMq?.addEventListener) darkMq.addEventListener("change", applySettings);

  const dlg = $("#settings");
  $("#open-settings").addEventListener("click", () => {
    if (dlg.showModal) dlg.showModal();
    else dlg.setAttribute("open", "");
  });
  $("#close-settings").addEventListener("click", () => {
    if (dlg.close) dlg.close();
    else dlg.removeAttribute("open");
  });
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg && dlg.close) dlg.close(); // klick på bakgrunden
    const t = e.target.closest("[data-theme-set]");
    if (t) {
      settings.theme = t.dataset.themeSet;
      store.set("thai-theme", settings.theme);
      applySettings();
    }
    const s = e.target.closest("[data-size-set]");
    if (s) {
      settings.size = s.dataset.sizeSet;
      store.set("thai-size", settings.size);
      applySettings();
    }
  });
  $("#set-rom").addEventListener("change", (e) => {
    settings.rom = e.target.checked;
    store.set("thai-rom", settings.rom ? "1" : "0");
    applySettings();
  });
  $("#set-slow").addEventListener("change", (e) => {
    settings.slow = e.target.checked;
    store.set("thai-slow", settings.slow ? "1" : "0");
  });

  /* ---------- Uppläsning ---------- */
  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
  let voice = null;
  function pickVoice() {
    if (!synth) return;
    const vs = synth.getVoices();
    voice = vs.find((v) => /^th/i.test(v.lang)) || null;
    if (vs.length) $("#voice-note").hidden = !!voice;
  }
  if (synth) {
    pickVoice();
    if (synth.addEventListener) synth.addEventListener("voiceschanged", pickVoice);
    setTimeout(() => {
      if (!voice) $("#voice-note").hidden = false;
    }, 1500);
  } else {
    $("#voice-note").hidden = false;
  }
  // Visar ett kort meddelande när uppläsningen misslyckas, i stället för att bara vara tyst.
  let msgTimer = 0;
  function speakMsg(text) {
    const m = $("#speak-msg");
    m.textContent = text;
    m.hidden = false;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => {
      m.hidden = true;
    }, 6000);
  }
  const NO_VOICE = "Ingen thailändsk röst hittades. Installera thailändska under enhetens inställningar för text-till-tal och ladda om sidan.";
  // Referensen hindrar att Chrome slänger yttrandet innan det spelats klart.
  let current = null;
  let watchdog = 0;
  function speak(text, el) {
    if (!text) return;
    if (!synth) {
      speakMsg("Den här webbläsaren kan inte läsa upp text.");
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "th-TH";
    if (voice) u.voice = voice;
    u.rate = settings.slow ? 0.6 : 0.9;
    const done = () => {
      clearTimeout(watchdog);
      if (el) el.classList.remove("playing");
      if (current === u) current = null;
    };
    u.onstart = () => clearTimeout(watchdog);
    u.onend = done;
    u.onerror = (e) => {
      done();
      // cancel() ger "interrupted"/"canceled" när nästa fras startar, det är inget fel.
      if (e.error === "interrupted" || e.error === "canceled") return;
      if (e.error === "language-unavailable" || e.error === "voice-unavailable" || !voice) speakMsg(NO_VOICE);
      else if (e.error === "network") speakMsg("Rösten behöver internet och kunde inte nås. Försök igen när du är uppkopplad.");
      else if (e.error === "not-allowed") speakMsg("Webbläsaren stoppade ljudet. Tryck på frasen en gång till.");
      else speakMsg(`Uppläsningen misslyckades (${e.error || "okänt fel"}).`);
    };
    if (el) el.classList.add("playing");
    clearTimeout(watchdog);
    // Om inget har börjat låta efter några sekunder har motorn tappat yttrandet tyst.
    watchdog = setTimeout(() => {
      if (current === u && !synth.speaking) {
        done();
        synth.cancel();
        speakMsg(voice ? "Ljudet startade inte. Kontrollera att ljudet är på och försök igen." : NO_VOICE);
      }
    }, 3000);
    current = u;
    // Chrome kan fastna i pausat läge, t.ex. efter att fliken legat i bakgrunden.
    if (synth.paused) synth.resume();
    if (synth.speaking || synth.pending) {
      // Chrome tappar ibland ett yttrande som läggs direkt efter cancel(), så vänta en stund.
      synth.cancel();
      setTimeout(() => {
        if (current === u) synth.speak(u);
      }, 80);
    } else {
      synth.speak(u);
    }
  }

  /* ---------- Favoriter ---------- */
  const validItem = (f) => f && typeof f.id === "string" && typeof f.sv === "string" && typeof f.th === "string";
  let favs = store.getJSON("thai-favs", []);
  if (!Array.isArray(favs)) favs = [];
  favs = favs.filter(validItem).map((f) => register({ id: f.id, sv: f.sv, th: f.th, rom: typeof f.rom === "string" ? f.rom : "" }));
  const isFav = (id) => favs.some((f) => f.id === id);

  function refreshFavButtons() {
    $$("[data-fav]").forEach((b) => {
      const on = isFav(b.dataset.fav);
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-label", on ? "Ta bort från favoriter" : "Spara som favorit");
      b.textContent = on ? b.dataset.labelOn || "★" : b.dataset.labelOff || "☆";
    });
  }
  function toggleFav(it) {
    if (isFav(it.id)) favs = favs.filter((f) => f.id !== it.id);
    else favs.unshift(it);
    store.setJSON(
      "thai-favs",
      favs.map((f) => ({ id: f.id, sv: f.sv, th: f.th, rom: f.rom })),
    );
    if (cat === "fav") renderList();
    refreshFavButtons();
  }

  /* ---------- Fraskort ---------- */
  function card(it) {
    const t = esc(thai(it));
    const r = rom(it);
    const id = esc(it.id);
    const on = isFav(it.id);
    return `<div class="phrase">
      <div class="body" role="button" tabindex="0" data-say="${t}">
        <span class="sv">${esc(it.sv)}</span>
        <a href="#" class="th say" lang="th" data-say="${t}">${t}</a>
        ${r ? `<span class="rom rom-opt">${esc(r)}</span>` : ""}
      </div>
      <div class="acts">
        <button class="icon primary" data-say="${t}" aria-label="Spela upp">▶</button>
        <button class="icon" data-show="${id}" aria-label="Visa stort för personalen">⛶</button>
        <button class="icon fav" data-fav="${id}" aria-pressed="${on}" aria-label="${on ? "Ta bort från favoriter" : "Spara som favorit"}">${on ? "★" : "☆"}</button>
      </div>
    </div>`;
  }

  /* ---------- Fraslistan ---------- */
  let cat = "all";
  function renderChips() {
    const chips = [["all", "Alla"], ["fav", "★ Favoriter"], ...CATEGORIES.map((c) => [c.id, c.label])];
    $("#chips").innerHTML = chips.map(([id, l]) => `<button class="chip" data-cat="${id}" aria-pressed="${id === cat}">${esc(l)}</button>`).join("");
  }
  function renderList() {
    const q = norm($("#q").value.trim());
    const match = (it) => !q || norm(it.sv).includes(q) || norm(rom(it)).includes(q) || thai(it).includes(q);
    let html = "";
    if (cat === "fav") {
      const items = favs.filter(match);
      if (items.length) html = items.map(card).join("");
      else html = `<p class="empty">${favs.length ? "Inga favoriter matchar sökningen." : "Inga favoriter än. Tryck på ☆ vid en fras eller en översättning för att spara den här."}</p>`;
    } else {
      for (const c of CATEGORIES) {
        if (cat !== "all" && cat !== c.id) continue;
        const items = c.items.filter(match);
        if (!items.length) continue;
        if (cat === "all") html += `<h2>${esc(c.label)}</h2>`;
        html += items.map(card).join("");
      }
      if (!html) html = '<p class="empty">Inga fraser hittades.</p>';
    }
    $("#list").innerHTML = html;
  }
  $("#chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    cat = b.dataset.cat;
    renderChips();
    renderList();
    scrollTo({ top: 0 });
  });
  $("#q").addEventListener("input", renderList);

  /* ---------- Visa stort för personalen ---------- */
  let showing = null;
  let wakeLock = null;
  function openShow(it) {
    showing = it;
    $("#show-th").textContent = thai(it);
    $("#show-rom").textContent = rom(it);
    $("#show-sv").textContent = it.sv;
    $("#show").hidden = false;
    document.body.classList.add("noscroll");
    history.pushState({ show: true }, "");
    if (navigator.wakeLock?.request) {
      navigator.wakeLock
        .request("screen")
        .then((l) => {
          wakeLock = l;
        })
        .catch(() => {
          /* skärmen kan släckas som vanligt */
        });
    }
    $("#show-close").focus();
  }
  function hideShow() {
    if ($("#show").hidden) return;
    $("#show").hidden = true;
    document.body.classList.remove("noscroll");
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
    showing = null;
  }
  function closeShow() {
    if (history.state?.show) history.back();
    else hideShow();
  }
  $("#show-close").addEventListener("click", closeShow);
  $("#show-play").addEventListener("click", () => showing && speak(thai(showing)));
  window.addEventListener("popstate", hideShow);

  /* ---------- Man/kvinna ---------- */
  const learnTpl = $("#tab-learn").innerHTML;
  function renderLearn() {
    $("#tab-learn").innerHTML = learnTpl
      .replace(/\{k\}/g, GENDER[gender].k[0])
      .replace(/<span class="th">([^<]*)<\/span>/g, (_, t) => `<a href="#" class="th say" lang="th" data-say="${t}">${t}</a>`);
  }
  function setGender(g) {
    gender = g;
    store.set("thai-gender", g);
    $("#g-m").setAttribute("aria-pressed", String(g === "m"));
    $("#g-f").setAttribute("aria-pressed", String(g === "f"));
    renderLearn();
    renderList();
    renderHistory();
    if (quiz) renderQuiz();
  }
  $("#g-m").addEventListener("click", () => setGender("m"));
  $("#g-f").addEventListener("click", () => setGender("f"));

  /* ---------- Quiz ---------- */
  const pool = [...new Map(CATEGORIES.flatMap((c) => c.items).map((it) => [it.sv, it])).values()];
  let stats = store.getJSON("thai-stats", {});
  if (!stats || typeof stats !== "object" || Array.isArray(stats)) stats = {};
  const MODES = {
    th: "Vad betyder frasen?",
    sv: "Hur säger man det på thai?",
    listen: "Lyssna. Vad betyder det?",
  };
  let mode = store.get("thai-quiz-mode", "th");
  if (!MODES[mode]) mode = "th";
  let quiz = null;
  let right = 0;
  let total = 0;

  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  /* Fraser man svarat fel på kommer oftare tillbaka. */
  const weight = (it) => {
    const s = stats[it.sv];
    if (!Array.isArray(s)) return 2;
    return Math.min(10, Math.max(1, 1 + 3 * s[1] - s[0]));
  };
  const toReview = () => Object.values(stats).filter((s) => Array.isArray(s) && s[1] > s[0]).length;

  function pick() {
    const cand = pool.filter((it) => !quiz || it !== quiz.item);
    let x = Math.random() * cand.reduce((sum, it) => sum + weight(it), 0);
    for (const it of cand) {
      x -= weight(it);
      if (x <= 0) return it;
    }
    return cand[cand.length - 1];
  }
  function newQuestion() {
    const item = pick();
    const key = mode === "sv" ? (it) => thai(it) : (it) => it.sv;
    const seen = new Set([key(item)]);
    const wrong = [];
    for (const it of shuffle(pool.slice())) {
      if (wrong.length === 3) break;
      if (!seen.has(key(it))) {
        seen.add(key(it));
        wrong.push(it);
      }
    }
    quiz = { item, opts: shuffle([item, ...wrong]), answered: false, chosen: -1 };
    renderQuiz();
    $("#next").hidden = true;
    if (mode === "listen") speak(thai(item));
  }
  function updateScore() {
    const n = toReview();
    const parts = [total ? `Rätt: ${right} av ${total}` : MODES[mode]];
    if (n) parts.push(`${n} ${n === 1 ? "fras" : "fraser"} att repetera`);
    $("#score").textContent = parts.join(" · ");
  }
  function renderQuiz() {
    const it = quiz.item;
    const t = esc(thai(it));
    const r = rom(it);
    const reveal = `<a href="#" class="th say" lang="th" data-say="${t}">${t}</a>${r ? `<span class="rom rom-opt">${esc(r)}</span>` : ""}`;
    let prompt;
    if (mode === "th") prompt = `${reveal}<button class="chip" data-say="${t}">🔊 Lyssna</button>`;
    else if (mode === "sv") prompt = `<div class="q-sv">${esc(it.sv)}</div>${quiz.answered ? reveal : ""}`;
    else prompt = `<button class="btn listen-btn" data-say="${t}">🔊 Spela igen</button>${quiz.answered ? `<div class="q-reveal">${reveal}</div>` : ""}`;
    $("#q-prompt").innerHTML = prompt;
    $("#opts").innerHTML = quiz.opts
      .map((o, i) => {
        let cls = "";
        if (quiz.answered && o === it) cls = " right";
        else if (quiz.answered && i === quiz.chosen) cls = " wrong";
        const label =
          mode === "sv"
            ? `<span class="th" lang="th">${esc(thai(o))}</span>${rom(o) ? `<span class="rom rom-opt">${esc(rom(o))}</span>` : ""}`
            : esc(o.sv);
        return `<button class="opt${cls}" data-i="${i}" aria-disabled="${quiz.answered}">${label}</button>`;
      })
      .join("");
    $$("#q-modes [data-mode]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
    });
    updateScore();
  }
  $("#opts").addEventListener("click", (e) => {
    const b = e.target.closest(".opt");
    if (!b || !quiz || quiz.answered) return;
    quiz.answered = true;
    quiz.chosen = Number(b.dataset.i);
    const ok = quiz.opts[quiz.chosen] === quiz.item;
    total++;
    if (ok) right++;
    const s = Array.isArray(stats[quiz.item.sv]) ? stats[quiz.item.sv] : [0, 0];
    s[ok ? 0 : 1]++;
    stats[quiz.item.sv] = s;
    store.setJSON("thai-stats", stats);
    renderQuiz();
    $("#next").hidden = false;
    if (mode !== "th") speak(thai(quiz.item));
  });
  $("#next").addEventListener("click", newQuestion);
  $("#q-modes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]");
    if (!b) return;
    mode = b.dataset.mode;
    store.set("thai-quiz-mode", mode);
    right = total = 0;
    newQuestion();
  });
  $("#reset-stats").addEventListener("click", (e) => {
    stats = {};
    store.setJSON("thai-stats", stats);
    right = total = 0;
    if (quiz) updateScore();
    e.target.textContent = "Nollställt ✓";
  });

  /* ---------- Taligenkänning (delas av svenska och thai) ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let active = null;
  const REC_ERRORS = {
    "not-allowed": "Mikrofonen är blockerad. Tillåt mikrofon för sidan i webbläsarens inställningar.",
    "service-not-allowed": "Mikrofonen är blockerad. Tillåt mikrofon för sidan i webbläsarens inställningar.",
    "no-speech": "Jag hörde inget. Försök igen närmare mikrofonen.",
    "audio-capture": "Hittade ingen mikrofon.",
    network: "Taligenkänningen behöver internet. Kontrollera anslutningen.",
    "language-not-supported": "Språket stöds inte av taligenkänningen i den här webbläsaren.",
  };
  /* owner = vilken knapp som lyssnar. Tryck igen på samma knapp = stoppa och använd resultatet. */
  function listen(owner, lang, h) {
    if (active) {
      if (active.owner === owner) {
        active.rec.stop();
        return;
      }
      active.aborted = true;
      active.rec.abort();
    }
    if (synth) synth.cancel();
    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    const st = { owner, rec, final: "", interim: "", failed: false, aborted: false };
    active = st;
    rec.onstart = () => h.onStart();
    rec.onresult = (e) => {
      st.interim = "";
      for (let k = e.resultIndex; k < e.results.length; k++) {
        const tr = e.results[k][0].transcript;
        if (e.results[k].isFinal) st.final += tr;
        else st.interim += tr;
      }
      h.onUpdate((st.final + st.interim).trim());
    };
    rec.onerror = (e) => {
      if (e.error === "aborted") return;
      st.failed = true;
      h.onError(REC_ERRORS[e.error] || `Taligenkänningen misslyckades (${e.error}).`);
    };
    rec.onend = () => {
      if (active === st) active = null;
      h.onEnd((st.final || st.interim).trim(), st.failed, st.aborted);
    };
    try {
      rec.start();
    } catch {
      if (active === st) active = null;
      h.onError("Taligenkänningen kunde inte starta. Försök igen.");
      h.onEnd("", true, false);
    }
  }

  /* ---------- Översätt ---------- */
  const decodeEntities = (t) => new DOMParser().parseFromString(t, "text/html").documentElement.textContent;
  async function mmTranslate(text, pair) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const url = `https://api.mymemory.translated.net/get?langpair=${pair}&q=${encodeURIComponent(text)}`;
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`http ${res.status}`);
      const data = await res.json();
      const raw = data?.responseData?.translatedText;
      if (Number(data.responseStatus) !== 200 || !raw || /MYMEMORY WARNING/i.test(raw)) throw new Error("quota");
      return decodeEntities(raw).trim();
    } finally {
      clearTimeout(timer);
    }
  }
  function translateError(err) {
    if (!navigator.onLine) return "Du är offline. Översättning kräver internet.";
    if (err.name === "AbortError") return "Översättningen tog för lång tid.";
    if (err.message === "quota") return "Översättningstjänsten svarade inte just nu (gratisgränsen kan vara nådd). Försök igen senare.";
    return "Kunde inte översätta. Kontrollera internetanslutningen och försök igen.";
  }
  function withParticle(text, question) {
    if (/(ครับ|ค่ะ|คะ)[\s.!?]*$/.test(text)) return text;
    const g = GENDER[gender];
    return text.replace(/[\s.!?]+$/, "") + (question ? g.q[0] : g.k[0]);
  }

  /* Historik över egna översättningar */
  const trItem = (sv, th) => register({ id: `t:${th}`, sv, th, rom: "" });
  let hist = store.getJSON("thai-history", []);
  if (!Array.isArray(hist)) hist = [];
  hist = hist.filter((h) => h && typeof h.sv === "string" && typeof h.th === "string").slice(0, 15);
  hist.forEach((h) => {
    trItem(h.sv, h.th);
  });
  function renderHistory() {
    const el = $("#t-hist");
    if (!hist.length) {
      el.innerHTML = "";
      return;
    }
    el.innerHTML =
      '<div class="hist-head"><h3>Senaste översättningar</h3><button class="chip" id="t-hist-clear">Rensa</button></div>' +
      hist.map((h) => card(trItem(h.sv, h.th))).join("");
  }
  $("#t-hist").addEventListener("click", (e) => {
    if (!e.target.closest("#t-hist-clear")) return;
    hist = [];
    store.setJSON("thai-history", hist);
    renderHistory();
  });

  let translating = false;
  async function translate() {
    const input = $("#t-in").value.trim();
    const out = $("#t-out");
    if (!input || translating) return;
    translating = true;
    $("#t-go").disabled = true;
    $("#t-go").textContent = "Översätter…";
    out.hidden = false;
    out.innerHTML = '<p class="muted">Hämtar översättning…</p>';
    try {
      let th = await mmTranslate(input, "sv|th");
      if ($("#t-polite").checked) th = withParticle(th, /\?\s*$/.test(input));
      const it = trItem(input, th);
      hist = [{ sv: input, th }, ...hist.filter((h) => h.th !== th)].slice(0, 15);
      store.setJSON("thai-history", hist);
      const t = esc(th);
      const id = esc(it.id);
      out.innerHTML = `<a href="#" class="th say" lang="th" data-say="${t}">${t}</a>
        <div class="t-actions">
          <button class="chip" data-say="${t}">🔊 Lyssna</button>
          <button class="chip" data-show="${id}">⛶ Visa stort</button>
          <button class="chip fav" data-fav="${id}" data-label-on="★ Sparad" data-label-off="☆ Spara">☆ Spara</button>
          <button class="chip" id="t-copy">Kopiera</button>
        </div>
        <p class="muted small">Ungefärlig maskinöversättning, uttal saknas.</p>`;
      renderHistory();
      refreshFavButtons();
      speak(th);
    } catch (err) {
      out.innerHTML = `<p class="t-error">${esc(translateError(err))}</p>`;
    } finally {
      translating = false;
      $("#t-go").disabled = false;
      $("#t-go").textContent = "Översätt";
    }
  }
  $("#t-go").addEventListener("click", translate);
  $("#t-in").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      translate();
    }
  });
  $("#t-out").addEventListener("click", (e) => {
    const b = e.target.closest("#t-copy");
    const th = $("#t-out .th");
    if (!b || !th) return;
    const done = (ok) => {
      b.textContent = ok ? "Kopierat ✓" : "Kunde inte kopiera";
    };
    if (navigator.clipboard) navigator.clipboard.writeText(th.dataset.say).then(() => done(true), () => done(false));
    else done(false);
  });

  /* Tala in svenska (går att rätta med tangentbordet efteråt) */
  const micBtn = $("#t-mic");
  const micStatus = (msg, isError) => {
    const el = $("#t-mic-status");
    el.hidden = !msg;
    el.textContent = msg || "";
    el.classList.toggle("t-error", !!isError);
  };
  const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  if (!SR) {
    micBtn.hidden = true;
    micStatus("Tips: använd tangentbordets mikrofonknapp för att tala in text.");
  } else {
    let base = "";
    const join = (txt) => (base ? `${base} ${txt}` : txt).slice(0, 300);
    micBtn.addEventListener("click", () => {
      if (active?.owner !== "sv") base = $("#t-in").value.trim();
      listen("sv", "sv-SE", {
        onStart: () => {
          micBtn.classList.add("listening");
          micBtn.textContent = "⏹ Stoppa";
          micStatus("Lyssnar… tala svenska. Tryck på Stoppa när du är klar.");
        },
        onUpdate: (txt) => {
          $("#t-in").value = join(txt);
        },
        onError: (msg) => micStatus(msg, true),
        onEnd: (txt, failed, aborted) => {
          micBtn.classList.remove("listening");
          micBtn.textContent = "🎤 Tala";
          if (aborted) return micStatus("");
          if (failed) return;
          if (!txt) return micStatus("Jag hörde inget. Försök igen.", true);
          /* Stor bokstav bara i början av en mening */
          $("#t-in").value = join(!base || /[.!?]$/.test(base) ? capitalize(txt) : txt);
          micStatus("Rätta texten med tangentbordet vid behov och tryck sedan Översätt.");
        },
      });
    });
  }

  /* Spela in thai -> svenska */
  const recBtn = $("#rec-btn");
  const recOut = $("#rec-out");
  const recShow = (thaiText, html) => {
    recOut.hidden = false;
    recOut.innerHTML = (thaiText ? `<p class="muted rec-th">Thai: <span lang="th">${esc(thaiText)}</span></p>` : "") + html;
  };
  if (!SR) {
    recBtn.disabled = true;
    $("#rec-support").textContent = "Din webbläsare stöder inte taligenkänning. Prova Chrome, Edge eller Safari.";
  } else {
    recBtn.addEventListener("click", () => {
      listen("th", "th-TH", {
        onStart: () => {
          recBtn.classList.add("listening");
          recBtn.textContent = "⏹ Lyssnar… tryck för att stoppa";
          recShow("", '<p class="muted">Lyssnar…</p>');
        },
        onUpdate: (txt) => recShow(txt, '<p class="muted">Lyssnar…</p>'),
        onError: (msg) => recShow("", `<p class="t-error">${esc(msg)}</p>`),
        onEnd: async (txt, failed, aborted) => {
          recBtn.classList.remove("listening");
          recBtn.textContent = "🎤 Spela in thai";
          if (aborted) {
            recOut.hidden = true;
            return;
          }
          if (failed) return;
          if (!txt) {
            recShow("", '<p class="t-error">Jag hörde inget. Försök igen närmare mikrofonen.</p>');
            return;
          }
          recShow(txt, '<p class="muted">Översätter…</p>');
          try {
            const sv = await mmTranslate(txt, "th|sv");
            recShow(txt, `<p class="rec-sv">${esc(sv)}</p><p class="muted small">Ungefärlig maskinöversättning. Kontrollera viktiga saker med personen.</p>`);
          } catch (err) {
            recShow(txt, `<p class="t-error">${esc(translateError(err))}</p>`);
          }
        },
      });
    });
  }

  /* Offline-meddelande */
  const updateOnline = () => {
    $("#offline-note").hidden = navigator.onLine;
  };
  window.addEventListener("online", updateOnline);
  window.addEventListener("offline", updateOnline);

  /* ---------- Flikar ---------- */
  const TABS = ["learn", "phrases", "translate", "quiz"];
  function showTab(tab) {
    for (const t of TABS) {
      $(`#tab-${t}`).hidden = t !== tab;
      $(`#n-${t}`).setAttribute("aria-selected", String(t === tab));
    }
    if (tab === "quiz" && !quiz) newQuestion();
    scrollTo({ top: 0 });
  }

  /* ---------- Gemensam klickhantering ---------- */
  document.addEventListener("click", (e) => {
    const tab = e.target.closest("[data-tab]");
    if (tab) return showTab(tab.dataset.tab);
    const go = e.target.closest("[data-goto]");
    if (go) return showTab(go.dataset.goto);
    const sh = e.target.closest("[data-show]");
    if (sh) {
      const it = itemsById.get(sh.dataset.show);
      if (it) openShow(it);
      return;
    }
    const fv = e.target.closest("[data-fav]");
    if (fv) {
      const it = itemsById.get(fv.dataset.fav);
      if (it) toggleFav(it);
      return;
    }
    const sy = e.target.closest("[data-say]");
    if (sy) {
      e.preventDefault();
      speak(sy.dataset.say, sy);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("#show").hidden) closeShow();
    if ((e.key === "Enter" || e.key === " ") && e.target.matches('[role="button"][data-say]:not(a)')) {
      e.preventDefault();
      e.target.click();
    }
  });

  /* ---------- Offline (service worker) ---------- */
  const offlineStatus = $("#offline-status");
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").catch(() => {
      offlineStatus.textContent = "Offline-läget kunde inte aktiveras i den här webbläsaren.";
    });
    navigator.serviceWorker.ready.then(() => {
      offlineStatus.textContent = "Klart: fraser, övningar och uppläsning fungerar utan internet (uppläsning kräver thailändsk röst på enheten). Översättning kräver internet.";
    });
  } else {
    offlineStatus.textContent = "Offline-läge kräver att sidan öppnas via https, t.ex. på GitHub Pages.";
  }

  /* ---------- Start ---------- */
  applySettings();
  renderChips();
  setGender(gender);
  updateOnline();
})();
