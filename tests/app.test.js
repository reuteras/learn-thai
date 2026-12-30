/* Testar app.js mot den riktiga index.html och data.js. */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { loadData, reply, settle, startApp } = require("./helpers.js");

const { CATEGORIES } = loadData();
const total = CATEGORIES.reduce((n, c) => n + c.items.length, 0);
const texts = (app, selector) => app.$$(selector).map((el) => el.textContent);
const attr = (app, selector, name) => app.$$(selector).map((el) => el.getAttribute(name));
const spoken = (app) => app.synth.spoken.map((u) => u.text);
const EVIL = '<img src="x">&"';

/* ---------- Start och flikar ---------- */

test("första starten visar alla fraser för en man", () => {
  const app = startApp();
  assert.equal(app.$$("#list .phrase").length, total);
  assert.equal(app.$$("#list h2").length, CATEGORIES.length);
  assert.equal(app.$("#list .th").textContent, "สวัสดีครับ");
  assert.equal(app.$("#list .rom").textContent, "sa-wàt-dii khráp");
  assert.equal(app.$("#g-m").getAttribute("aria-pressed"), "true");
});

test("sidan startar när localStorage är spärrat eller innehåller skräp", () => {
  assert.equal(startApp({ storage: null }).$$("#list .phrase").length, total);
  for (const junk of ["{", "null", "7", '"x"', "[null, 1, {}]", "{}"]) {
    const keys = ["thai-gender", "thai-theme", "thai-size", "thai-favs", "thai-history", "thai-stats", "thai-quiz-mode"];
    const app = startApp({ storage: Object.fromEntries(keys.map((k) => [k, junk])) });
    assert.equal(app.$$("#list .phrase").length, total, junk);
    app.click("#n-quiz");
    assert.equal(app.$$(".opt").length, 4, junk);
    assert.ok(app.$("#score").textContent, junk);
    app.click(".opt");
    assert.equal(Object.keys(app.storage.json("thai-stats")).length, 1, junk);
    assert.equal(app.$$('[data-theme-set][aria-pressed="true"]').length, 1, junk);
    app.click('[data-cat="fav"]');
    assert.equal(app.$$("#list .phrase").length, 0, junk);
  }
});

test("flikarna visar en sida i taget", () => {
  const app = startApp();
  const visible = () => ["learn", "phrases", "translate", "quiz"].filter((t) => !app.$(`#tab-${t}`).hidden);
  assert.deepEqual(visible(), ["learn"]);
  for (const t of ["quiz", "translate", "phrases", "learn"]) {
    app.click(`#n-${t}`);
    assert.deepEqual(visible(), [t]);
    assert.deepEqual(attr(app, "[data-tab]", "aria-selected").filter((v) => v === "true").length, 1);
    assert.equal(app.$(`#n-${t}`).getAttribute("aria-selected"), "true");
  }
  app.click("[data-goto]");
  assert.deepEqual(visible(), ["phrases"]);
});

/* ---------- Man/Kvinna ---------- */

test("Kvinna byter artighetsord och jag överallt, och sparas", () => {
  const app = startApp();
  assert.match(app.$("#tab-learn").textContent, /สวัสดีครับ/);
  app.click("#g-f");
  assert.equal(app.storage.getItem("thai-gender"), "f");
  assert.equal(app.$("#g-f").getAttribute("aria-pressed"), "true");
  assert.equal(app.$("#g-m").getAttribute("aria-pressed"), "false");
  assert.match(app.$("#tab-learn").textContent, /สวัสดีค่ะ/);
  const list = app.$("#list").textContent;
  assert.match(list, /ฉันไม่เข้าใจค่ะ/);
  assert.match(list, /chǎn mâi khâo jai khâ/);
  assert.match(list, /ร้านขายยาอยู่ที่ไหนคะ/);
  assert.doesNotMatch(list, /ครับ|ผม|[{}]/);
  assert.equal(startApp({ storage: { "thai-gender": "f" } }).$("#list .th").textContent, "สวัสดีค่ะ");
});

/* ---------- Fraslistan ---------- */

test("en kategori visar bara sina fraser", () => {
  const app = startApp();
  for (const c of CATEGORIES) {
    app.click(`[data-cat="${c.id}"]`);
    assert.deepEqual(texts(app, "#list .sv"), c.items.map((i) => i[0]));
    assert.equal(app.$(`[data-cat="${c.id}"]`).getAttribute("aria-pressed"), "true");
    assert.equal(app.$('[data-cat="all"]').getAttribute("aria-pressed"), "false");
  }
});

test("sökningen hittar svenska, uttal utan accenter och thai", () => {
  const app = startApp();
  const search = (q) => {
    app.type("#q", q);
    return texts(app, "#list .sv");
  };
  assert.deepEqual(search("  JAG FÖRSTÅR INTE "), ["Jag förstår inte"]);
  assert.deepEqual(search("jag forstar inte"), ["Jag förstår inte"]);
  assert.ok(search("sa-wat-dii khrap").includes("Hej / hejdå"));
  assert.ok(search("ไม่เข้าใจครับ").includes("Jag förstår inte"));
  assert.deepEqual(search("finns inte alls"), []);
  assert.equal(app.$("#list").textContent, "Inga fraser hittades.");
  assert.equal(search("").length, total);
});

/* ---------- Favoriter ---------- */

test("favoriter sparas, visas och tas bort", () => {
  const app = startApp();
  app.click('[data-cat="fav"]');
  assert.match(app.$("#list").textContent, /Inga favoriter än/);
  app.click('[data-cat="basic"]');
  app.click("#list [data-fav]");
  const star = app.$("#list [data-fav]");
  assert.equal(star.textContent, "★");
  assert.equal(star.getAttribute("aria-pressed"), "true");
  assert.equal(star.getAttribute("aria-label"), "Ta bort från favoriter");
  assert.deepEqual(app.storage.json("thai-favs"), [
    { id: "p:สวัสดี{k}|Hej / hejdå", sv: "Hej / hejdå", th: "สวัสดี{k}", rom: "sa-wàt-dii {k}" },
  ]);

  const again = startApp({ storage: { "thai-favs": app.storage.json("thai-favs"), "thai-gender": "f" } });
  again.click('[data-cat="fav"]');
  assert.deepEqual(texts(again, "#list .th"), ["สวัสดีค่ะ"]);
  again.type("#q", "tack");
  assert.match(again.$("#list").textContent, /Inga favoriter matchar/);
  again.type("#q", "");
  again.click("#list [data-fav]");
  assert.deepEqual(again.storage.json("thai-favs"), []);
  assert.match(again.$("#list").textContent, /Inga favoriter än/);
});

test("den senaste favoriten kommer först", () => {
  const app = startApp();
  const [first, second] = app.$$("#list [data-fav]");
  first.click();
  second.click();
  app.click('[data-cat="fav"]');
  assert.deepEqual(texts(app, "#list .sv"), ["Tack", "Hej / hejdå"]);
});

test("HTML i sparade favoriter och historik visas som text", () => {
  const app = startApp({
    storage: {
      "thai-favs": [{ id: `x${EVIL}`, sv: EVIL, th: EVIL, rom: EVIL }],
      "thai-history": [{ sv: EVIL, th: EVIL }],
    },
  });
  app.click('[data-cat="fav"]');
  for (const list of ["#list", "#t-hist"]) {
    assert.equal(app.$$(`${list} img`).length, 0);
    assert.equal(app.$(`${list} .sv`).textContent, EVIL);
    assert.equal(app.$(`${list} .th`).getAttribute("data-say"), EVIL);
  }
  /* id:t måste överleva citattecknen för att knappen ska fungera. */
  app.click("#list [data-fav]");
  assert.deepEqual(app.storage.json("thai-favs"), []);
});

/* ---------- Visa stort ---------- */

test("Visa stort visar frasen, håller skärmen tänd och stängs", async () => {
  const app = startApp();
  app.click("#list [data-show]");
  await settle();
  assert.equal(app.$("#show").hidden, false);
  assert.equal(app.$("#show-th").textContent, "สวัสดีครับ");
  assert.equal(app.$("#show-rom").textContent, "sa-wàt-dii khráp");
  assert.equal(app.$("#show-sv").textContent, "Hej / hejdå");
  assert.ok(app.document.body.classList.contains("noscroll"));
  app.click("#show-play");
  assert.deepEqual(spoken(app), ["สวัสดีครับ"]);

  app.click("#show-close");
  assert.equal(app.$("#show").hidden, true);
  assert.ok(!app.document.body.classList.contains("noscroll"));
  assert.deepEqual(app.locks.map((l) => l.released), [true]);
});

test("Escape och bakåtknappen stänger Visa stort", () => {
  const app = startApp();
  app.click("#list [data-show]");
  app.document.body.dispatch("keydown", { key: "Escape" });
  assert.equal(app.$("#show").hidden, true);
  app.click("#list [data-show]");
  app.window.dispatch("popstate");
  assert.equal(app.$("#show").hidden, true);
});

/* ---------- Inställningar ---------- */

test("inställningarna används, sparas och läses in igen", () => {
  const app = startApp();
  const root = app.document.documentElement;
  app.click('[data-theme-set="dark"]');
  app.click('[data-size-set="xl"]');
  for (const [id, on] of [["#set-rom", false], ["#set-slow", true]]) {
    app.$(id).checked = on;
    app.$(id).dispatch("change");
  }
  const check = (a) => {
    const el = a.document.documentElement;
    assert.equal(el.getAttribute("data-theme"), "dark");
    assert.equal(el.getAttribute("data-size"), "xl");
    assert.ok(el.classList.contains("no-rom"));
    assert.equal(a.$("#set-rom").checked, false);
    assert.equal(a.$("#set-slow").checked, true);
    assert.deepEqual(attr(a, "[data-theme-set]", "aria-pressed"), ["false", "false", "true"]);
    assert.deepEqual(attr(a, "[data-size-set]", "aria-pressed"), ["false", "false", "true"]);
  };
  check(app);
  const keys = ["thai-theme", "thai-size", "thai-rom", "thai-slow"];
  check(startApp({ storage: Object.fromEntries(keys.map((k) => [k, app.storage.getItem(k)])) }));

  app.click('[data-theme-set="auto"]');
  app.click('[data-size-set="m"]');
  assert.equal(root.getAttribute("data-theme"), null);
  assert.equal(root.getAttribute("data-size"), null);
  assert.equal(app.$('meta[name="theme-color"]').getAttribute("content"), "#123456");
});

/* ---------- Uppläsning ---------- */

test("en fras läses upp på thai med vald hastighet", () => {
  const app = startApp();
  app.click("#list [data-say]");
  const [u] = app.synth.spoken;
  assert.equal(u.text, "สวัสดีครับ");
  assert.equal(u.lang, "th-TH");
  assert.equal(u.voice.name, "Kanya");
  assert.equal(u.rate, 0.9);
  assert.ok(app.$("#list .body").classList.contains("playing"));
  u.onend();
  assert.ok(!app.$("#list .body").classList.contains("playing"));

  const slow = startApp({ storage: { "thai-slow": "1" } });
  slow.click("#list [data-say]");
  assert.equal(slow.synth.spoken[0].rate, 0.6);
});

test("Enter och mellanslag läser upp en fras", () => {
  const app = startApp();
  for (const key of ["Enter", " "]) assert.ok(app.$("#list .body").dispatch("keydown", { key }).defaultPrevented);
  app.$("#list .body").dispatch("keydown", { key: "a" });
  assert.equal(app.synth.spoken.length, 2);
});

test("en ny fras avbryter den som läses", () => {
  const app = startApp();
  const [first, second] = app.$$("#list .body");
  first.click();
  app.synth.speaking = true;
  app.synth.paused = true;
  second.click();
  assert.equal(app.synth.paused, false, "Chrome kan fastna i pausat läge");
  assert.equal(app.synth.cancelled, 1);
  assert.equal(app.synth.spoken.length, 1, "nästa fras väntar en stund");
  app.timers.advance(80);
  assert.deepEqual(spoken(app), ["สวัสดีครับ", "ขอบคุณครับ"]);
});

test("meddelande när uppläsningen misslyckas, men inte när den avbryts", () => {
  const cases = { network: /internet/, "not-allowed": /stoppade ljudet/, "voice-unavailable": /Ingen thailändsk röst/, "synthesis-failed": /\(synthesis-failed\)/ };
  for (const [error, message] of Object.entries(cases)) {
    const app = startApp();
    app.click("#list [data-say]");
    app.synth.spoken[0].onerror({ error });
    assert.equal(app.$("#speak-msg").hidden, false);
    assert.match(app.$("#speak-msg").textContent, message);
    app.timers.advance(6000);
    assert.equal(app.$("#speak-msg").hidden, true);
  }
  const app = startApp();
  app.click("#list [data-say]");
  for (const error of ["interrupted", "canceled"]) app.synth.spoken[0].onerror({ error });
  assert.equal(app.$("#speak-msg").hidden, true);
});

test("meddelande när ljudet aldrig startar", () => {
  const app = startApp();
  app.click("#list [data-say]");
  app.timers.advance(3000);
  assert.match(app.$("#speak-msg").textContent, /Ljudet startade inte/);

  const ok = startApp();
  ok.click("#list [data-say]");
  ok.synth.spoken[0].onstart();
  ok.timers.advance(3000);
  assert.equal(ok.$("#speak-msg").hidden, true);
});

test("tips när enheten saknar thailändsk röst eller uppläsning", () => {
  assert.equal(startApp().$("#voice-note").hidden, true);
  assert.equal(startApp({ voices: [{ lang: "sv-SE" }] }).$("#voice-note").hidden, false);

  const late = startApp({ voices: [] });
  assert.equal(late.$("#voice-note").hidden, true, "rösterna kan komma senare");
  late.timers.advance(1500);
  assert.equal(late.$("#voice-note").hidden, false);
  late.synth.voices = [{ lang: "th" }];
  late.synth.dispatch("voiceschanged");
  assert.equal(late.$("#voice-note").hidden, true);

  const none = startApp({ voices: null });
  assert.equal(none.$("#voice-note").hidden, false);
  none.click("#list [data-say]");
  assert.match(none.$("#speak-msg").textContent, /kan inte läsa upp/);
});

/* ---------- Översätt ---------- */

test("översättningen skickas till MyMemory, visas, läses upp och sparas", async () => {
  const app = startApp({ fetch: reply("ห้องน้ำอยู่ที่ไหน?") });
  await app.translate(" Var är toaletten? ");
  assert.equal(app.requests.length, 1);
  const [url] = app.requests;
  assert.equal(url.origin + url.pathname, "https://api.mymemory.translated.net/get");
  assert.equal(url.searchParams.get("langpair"), "sv|th");
  assert.equal(url.searchParams.get("q"), "Var är toaletten?");

  const th = "ห้องน้ำอยู่ที่ไหนครับ";
  assert.equal(app.$("#t-out .th").textContent, th);
  assert.deepEqual(spoken(app), [th]);
  assert.deepEqual(app.storage.json("thai-history"), [{ sv: "Var är toaletten?", th }]);
  assert.equal(app.$("#t-hist .sv").textContent, "Var är toaletten?");
  assert.equal(app.$("#t-go").textContent, "Översätt");
  assert.equal(app.$("#t-go").disabled, false);
});

test("artighetsordet följer kön och frågetecken, och läggs inte till två gånger", async () => {
  const cases = [
    ["m", "Hej.", "สวัสดี.", true, "สวัสดีครับ"],
    ["f", "Hej.", "สวัสดี", true, "สวัสดีค่ะ"],
    ["f", "Hur mår du? ", "สบายดีไหม", true, "สบายดีไหมคะ"],
    ["f", "Hej", "สวัสดีครับ!", true, "สวัสดีครับ!"],
    ["f", "Hej", "สวัสดี!", false, "สวัสดี!"],
  ];
  for (const [gender, sv, answer, polite, expected] of cases) {
    const app = startApp({ storage: { "thai-gender": gender }, fetch: reply(answer) });
    app.$("#t-polite").checked = polite;
    await app.translate(sv);
    assert.equal(app.$("#t-out .th").textContent, expected);
  }
});

test("svaret från tjänsten avkodas en gång och visas som text", async () => {
  const app = startApp({ fetch: reply("ก &amp; ข &quot;ค&quot; &lt;b&gt;") });
  app.$("#t-polite").checked = false;
  await app.translate("test");
  assert.equal(app.$("#t-out .th").textContent, 'ก & ข "ค" <b>');
  assert.equal(app.$$("#t-out b").length, 0);
  assert.equal(app.$("#t-out .th").getAttribute("data-say"), 'ก & ข "ค" <b>');
});

test("tom text skickas inte, och bara en översättning i taget", async () => {
  let answer;
  const app = startApp({
    fetch: () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  });
  await app.translate("   ");
  assert.equal(app.requests.length, 0);
  await app.translate("hej");
  assert.equal(app.$("#t-go").disabled, true);
  app.$("#t-in").dispatch("keydown", { key: "Enter" });
  assert.equal(app.requests.length, 1);
  answer(await reply("สวัสดี")());
  await settle();
  assert.equal(app.$("#t-go").disabled, false);
  assert.ok(!app.$("#t-in").dispatch("keydown", { key: "Enter", shiftKey: true }).defaultPrevented);
  assert.equal(app.requests.length, 1);
  app.$("#t-in").dispatch("keydown", { key: "Enter" });
  assert.equal(app.requests.length, 2);
});

test("fel från tjänsten ger ett begripligt meddelande", async () => {
  const fail = (error) => async () => {
    throw error;
  };
  const cases = [
    [reply("MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS"), /gratisgränsen/],
    [reply("x", 429), /gratisgränsen/],
    [reply(""), /gratisgränsen/],
    [async () => ({ ...(await reply("svar")()), ok: false, status: 500 }), /Kunde inte översätta/],
    [fail(new TypeError("failed")), /Kunde inte översätta/],
  ];
  for (const [fetch, message] of cases) {
    const app = startApp({ fetch });
    await app.translate("hej");
    assert.match(app.$("#t-out .t-error").textContent, message);
    assert.equal(app.storage.json("thai-history"), null);
    assert.equal(app.$("#t-go").disabled, false);
  }
  const offline = startApp({ online: false, fetch: fail(new TypeError("failed")) });
  await offline.translate("hej");
  assert.match(offline.$("#t-out .t-error").textContent, /Du är offline/);
});

test("översättningen avbryts efter tio sekunder", async () => {
  const app = startApp({
    fetch: (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      }),
  });
  await app.translate("hej");
  app.timers.advance(9999);
  await settle();
  assert.equal(app.$$("#t-out .t-error").length, 0);
  app.timers.advance(1);
  await settle();
  assert.match(app.$("#t-out .t-error").textContent, /tog för lång tid/);
});

test("historiken har högst 15, utan dubbletter, och kan rensas", async () => {
  const stored = Array.from({ length: 20 }, (_, i) => ({ sv: `s${i}`, th: `ก${i}` }));
  const app = startApp({ storage: { "thai-history": stored }, fetch: reply("ก3") });
  assert.equal(app.$$("#t-hist .phrase").length, 15);
  app.$("#t-polite").checked = false;
  await app.translate("ny");
  const hist = app.storage.json("thai-history");
  assert.equal(hist.length, 15);
  assert.deepEqual(hist[0], { sv: "ny", th: "ก3" });
  assert.equal(hist.filter((h) => h.th === "ก3").length, 1);
  app.click("#t-hist-clear");
  assert.deepEqual(app.storage.json("thai-history"), []);
  assert.equal(app.$("#t-hist").innerHTML, "");
});

test("en översättning kan sparas som favorit och kopieras", async () => {
  const app = startApp({ fetch: reply("สวัสดี") });
  await app.translate("hej");
  app.click("#t-out [data-fav]");
  assert.equal(app.$("#t-out [data-fav]").textContent, "★ Sparad");
  assert.deepEqual(app.storage.json("thai-favs"), [{ id: "t:สวัสดีครับ", sv: "hej", th: "สวัสดีครับ", rom: "" }]);
  app.click("#t-copy");
  await settle();
  assert.deepEqual(app.copied, ["สวัสดีครับ"]);
  assert.equal(app.$("#t-copy").textContent, "Kopierat ✓");
});

/* ---------- Taligenkänning ---------- */

test("tala in svenska fyller på texten", () => {
  const app = startApp();
  app.$("#t-in").value = "Hej.";
  app.click("#t-mic");
  const [rec] = app.recognizers;
  assert.equal(rec.lang, "sv-SE");
  assert.match(app.$("#t-mic").textContent, /Stoppa/);
  rec.result([["var är", false]]);
  assert.equal(app.$("#t-in").value, "Hej. var är");
  rec.result([["var är hotellet", true]]);
  app.click("#t-mic"); /* samma knapp = stoppa och använd resultatet */
  assert.equal(app.$("#t-in").value, "Hej. Var är hotellet");
  assert.match(app.$("#t-mic").textContent, /Tala/);
  assert.match(app.$("#t-mic-status").textContent, /Rätta texten/);

  app.$("#t-in").value = "Jag vill ha";
  app.click("#t-mic");
  app.recognizers[1].result([["Vatten", true]]);
  app.recognizers[1].stop();
  assert.equal(app.$("#t-in").value, "Jag vill ha Vatten");

  app.$("#t-in").value = "Jag vill ha";
  app.click("#t-mic");
  app.recognizers[2].result([["två", false]]);
  app.recognizers[2].result([["två kaffe", false]]);
  app.recognizers[2].stop();
  assert.equal(app.$("#t-in").value, "Jag vill ha två kaffe");
  assert.match(app.$("#t-mic-status").textContent, /Rätta texten/, "även text som inte hann bli klar används");

  app.$("#t-in").value = "";
  app.click("#t-mic");
  app.recognizers[3].result([["a".repeat(400), true]]);
  assert.equal(app.$("#t-in").value.length, 300, "samma gräns som textrutan");
});

test("tala in thai visar texten och översättningen", async () => {
  const app = startApp({ fetch: reply("Var är hotellet?") });
  app.click("#rec-btn");
  const [rec] = app.recognizers;
  assert.equal(rec.lang, "th-TH");
  rec.result([["โรงแรม", true], ["อยู่ที่ไหน", false]]);
  rec.stop();
  await settle();
  assert.equal(app.requests[0].searchParams.get("langpair"), "th|sv");
  assert.equal(app.requests[0].searchParams.get("q"), "โรงแรม");
  assert.equal(app.$("#rec-out .rec-sv").textContent, "Var är hotellet?");
  assert.match(app.$("#rec-out .rec-th").textContent, /โรงแรม/);
});

test("HTML i tal och svar visas som text", async () => {
  const app = startApp({ fetch: reply("&lt;b&gt;svar&lt;/b&gt;") });
  app.click("#rec-btn");
  app.recognizers[0].result([[EVIL, true]]);
  app.recognizers[0].stop();
  await settle();
  assert.equal(app.$$("#rec-out img").length + app.$$("#rec-out b").length, 0);
  assert.equal(app.$("#rec-out .rec-sv").textContent, "<b>svar</b>");
  assert.ok(app.$("#rec-out .rec-th").textContent.includes(EVIL));
  assert.equal(app.requests[0].searchParams.get("q"), EVIL, "& får inte dela upp adressen");
});

test("taligenkänningens fel visas", () => {
  const cases = { "not-allowed": /blockerad/, "no-speech": /hörde inget/, "audio-capture": /ingen mikrofon/, network: /internet/, annat: /\(annat\)/ };
  for (const [error, message] of Object.entries(cases)) {
    const app = startApp();
    app.click("#t-mic");
    app.recognizers[0].fail(error);
    assert.match(app.$("#t-mic-status").textContent, message);
    app.click("#rec-btn");
    app.recognizers[1].fail(error);
    assert.match(app.$("#rec-out .t-error").textContent, message);
  }
  const aborted = startApp();
  aborted.click("#rec-btn");
  aborted.recognizers[0].fail("aborted");
  assert.match(aborted.$("#rec-out .t-error").textContent, /hörde inget/);

  const silent = startApp();
  silent.click("#t-mic");
  silent.click("#t-mic");
  assert.match(silent.$("#t-mic-status").textContent, /hörde inget/);
  silent.click("#rec-btn");
  silent.click("#rec-btn");
  assert.match(silent.$("#rec-out .t-error").textContent, /hörde inget/);
  assert.equal(silent.requests.length, 0);
});

test("den andra mikrofonknappen tar över utan felmeddelande", () => {
  const app = startApp();
  app.click("#t-mic");
  app.click("#rec-btn");
  assert.equal(app.recognizers.length, 2);
  assert.match(app.$("#t-mic").textContent, /Tala/);
  assert.equal(app.$("#t-mic-status").hidden, true);
  assert.match(app.$("#rec-btn").textContent, /Lyssnar/);
  app.click("#t-mic");
  assert.equal(app.$("#rec-out").hidden, true);
});

test("utan taligenkänning visas ett tips", () => {
  const app = startApp({ speech: false });
  assert.equal(app.$("#t-mic").hidden, true);
  assert.equal(app.$("#rec-btn").disabled, true);
  assert.match(app.$("#rec-support").textContent, /stöder inte taligenkänning/);
});

test("ett meddelande visas om taligenkänningen inte kan starta", () => {
  const app = startApp();
  app.Recognition.startError = new Error("InvalidStateError");
  app.click("#rec-btn");
  assert.match(app.$("#rec-out .t-error").textContent, /kunde inte starta/);
  app.click("#t-mic");
  assert.match(app.$("#t-mic-status").textContent, /kunde inte starta/);
  assert.match(app.$("#t-mic").textContent, /Tala/);

  app.Recognition.startError = null;
  app.click("#t-mic");
  assert.match(app.$("#t-mic-status").textContent, /Lyssnar/, "ett nytt försök fungerar");
});

/* ---------- Övning ---------- */

test("övningen har fyra olika svar och räknar rätt och fel", () => {
  const app = startApp();
  app.random(() => 0);
  app.click("#n-quiz");
  assert.equal(new Set(texts(app, ".opt")).size, 4);
  assert.equal(app.$("#next").hidden, true);
  const hello = app.$$(".opt").find((el) => el.textContent === "Hej / hejdå");
  assert.ok(hello, "med slumptalet 0 väljs den första frasen");
  hello.click();
  assert.equal(app.$("#score").textContent, "Rätt: 1 av 1");
  assert.deepEqual(texts(app, "#opts .right"), ["Hej / hejdå"]);
  assert.equal(app.$$("#opts .wrong").length, 0);
  app.$$(".opt")[0].click();
  assert.equal(app.$("#score").textContent, "Rätt: 1 av 1", "bara ett svar per fråga");
  assert.deepEqual(app.storage.json("thai-stats"), { "Hej / hejdå": [1, 0] });

  app.click("#next");
  const asked = app.$("#q-prompt .th").textContent;
  assert.notEqual(asked, "สวัสดีครับ", "samma fras kommer inte två gånger i rad");
  const right = CATEGORIES[0].items[1][0];
  app.$$(".opt").find((el) => el.textContent !== right).click();
  assert.equal(app.$("#score").textContent, "Rätt: 1 av 2 · 1 fras att repetera");
  assert.deepEqual(texts(app, "#opts .right"), [right]);
  assert.equal(app.$$("#opts .wrong").length, 1);
  assert.deepEqual(app.storage.json("thai-stats")[right], [0, 1]);
});

test("fraser med fel svar kommer oftare, inlärda mer sällan", () => {
  const names = [...new Set(CATEGORIES.flatMap((c) => c.items.map((i) => i[0])))];
  /* Alla andra fraser väger 1. Då väljs den första frasen för slumptal under
   * weight / (weight + antalet andra). */
  const others = Object.fromEntries(names.slice(1).map((n) => [n, [0, 0]]));
  const cases = [
    [undefined, 2], /* aldrig besvarad */
    [[0, 0], 1],
    [[0, 1], 4],
    [[2, 1], 2],
    [[9, 0], 1],
    [[0, 9], 10],
  ];
  for (const [stat, weight] of cases) {
    const picked = (point) => {
      const app = startApp({ storage: { "thai-stats": stat ? { ...others, [names[0]]: stat } : others } });
      app.random(() => point / (weight + names.length - 1));
      app.click("#n-quiz");
      return app.$("#q-prompt .th").textContent;
    };
    assert.equal(picked(weight - 0.5), "สวัสดีครับ", `${stat}`);
    assert.equal(picked(weight + 0.5), "ขอบคุณครับ", `${stat}`);
  }
});

test("de andra övningarna: svenska till thai och lyssna", () => {
  const app = startApp({ storage: { "thai-quiz-mode": "sv" } });
  app.random(() => 0);
  app.click("#n-quiz");
  assert.equal(app.$("#q-prompt .q-sv").textContent, "Hej / hejdå");
  assert.equal(app.$$("#q-prompt .th").length, 0, "svaret avslöjas inte");
  app.click("#g-f");
  assert.ok(texts(app, "#opts .th").includes("สวัสดีค่ะ"), "svaren följer Man/Kvinna");
  app.click("#g-m");
  assert.ok(texts(app, "#opts .th").includes("สวัสดีครับ"));
  app.click(".opt");
  assert.equal(app.$("#q-prompt .th").textContent, "สวัสดีครับ");

  assert.deepEqual(spoken(app), ["สวัสดีครับ"], "svaret läses upp");
  app.synth.spoken.length = 0;
  app.click('[data-mode="listen"]');
  assert.equal(app.storage.getItem("thai-quiz-mode"), "listen");
  assert.equal(app.synth.spoken.length, 1);
  assert.equal(app.$$("#q-prompt .th").length, 0);
  assert.doesNotMatch(app.$("#q-prompt").textContent, /[ก-๙]/);
  assert.match(app.$("#score").textContent, /^Lyssna/);
});

test("statistiken kan nollställas", () => {
  const app = startApp({ storage: { "thai-stats": { Tack: [0, 2], Hej: [2, 1], Ja: [1, 1] } } });
  app.click("#n-quiz");
  assert.match(app.$("#score").textContent, /1 fras att repetera/);
  app.click("#reset-stats");
  assert.deepEqual(app.storage.json("thai-stats"), {});
  assert.doesNotMatch(app.$("#score").textContent, /repetera/);
});

/* ---------- Offline ---------- */

test("offline-läget aktiveras bara över https och på localhost", async () => {
  for (const [url, registered] of [["https://example.test/", 1], ["http://localhost:8000/", 1], ["http://example.test/", 0]]) {
    const app = startApp({ url });
    await settle();
    assert.equal(app.registered.length, registered, url);
    assert.match(app.$("#offline-status").textContent, registered ? /^Klart/ : /kräver att sidan öppnas via https/);
  }
  const failed = startApp({ swError: new Error("nej") });
  await settle();
  assert.match(failed.$("#offline-status").textContent, /kunde inte aktiveras/);
});

test("offline-meddelandet följer anslutningen", () => {
  const app = startApp();
  assert.equal(app.$("#offline-note").hidden, true);
  app.window.navigator.onLine = false;
  app.window.dispatch("offline");
  assert.equal(app.$("#offline-note").hidden, false);
  app.window.navigator.onLine = true;
  app.window.dispatch("online");
  assert.equal(app.$("#offline-note").hidden, true);
});
