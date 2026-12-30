/* Startar sidans skript i en egen miljö med låtsasversioner av webbläsarens
 * API:er. Inget nätverk används. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const { Target, createDocument } = require("./dom.js");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const run = (file, context) => vm.runInContext(read(file), context, { filename: file });

/* Data från vm har andra prototyper än testets, vilket deepEqual inte godtar. */
const plain = (value) => JSON.parse(JSON.stringify(value));

function loadData() {
  const context = vm.createContext({ window: {} });
  run("data.js", context);
  return plain(context.window.THAI_DATA);
}

/* Väntar tills alla löften som redan är klara har hanterats. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

/* Ett känt fel: testet beskriver rätt beteende och ska misslyckas tills felet
 * är rättat. Byt då knownBug mot test. */
function knownBug(name, fn) {
  test(`känt fel: ${name}`, async () => {
    await assert.rejects(async () => fn(), assert.AssertionError, "Felet verkar vara rättat: byt knownBug mot test.");
  });
}

function makeStorage(initial) {
  const data = new Map(Object.entries(initial).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    json: (k) => JSON.parse(data.get(k) ?? "null"),
  };
}

/* setTimeout som testet styr själv. */
function makeTimers() {
  let now = 0;
  let lastId = 0;
  const waiting = new Map();
  return {
    setTimeout: (fn, ms) => {
      waiting.set(++lastId, { fn, at: now + ms });
      return lastId;
    },
    clearTimeout: (id) => waiting.delete(id),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...waiting].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        waiting.delete(next[0]);
        now = next[1].at;
        next[1].fn();
      }
      now = end;
    },
  };
}

function makeSynth(voices) {
  const synth = new Target();
  return Object.assign(synth, {
    voices,
    spoken: [],
    cancelled: 0,
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => synth.voices,
    speak: (u) => synth.spoken.push(u),
    cancel: () => {
      synth.cancelled++;
      synth.speaking = false;
    },
    resume: () => {
      synth.paused = false;
    },
  });
}

const THAI_VOICE = { lang: "th-TH", name: "Kanya" };

/* Startar appen. options:
 *   storage   det som redan finns i localStorage, eller null om det är spärrat
 *   voices    röster för uppläsning, eller null om webbläsaren saknar stöd
 *   speech    false om webbläsaren saknar taligenkänning
 *   fetch     ersätter anropet till översättningstjänsten */
function startApp({ storage = {}, voices = [THAI_VOICE], speech = true, fetch, online = true, url = "https://example.test/", swError } = {}) {
  const document = createDocument(read("index.html"));
  const window = new Target();
  const timers = makeTimers();
  const synth = voices && makeSynth(voices);
  const recognizers = [];
  const requests = [];
  const copied = [];
  const locks = [];
  const registered = [];
  const localStorage = storage && makeStorage(storage);
  const { protocol, hostname } = new URL(url);

  class Recognition {
    constructor() {
      recognizers.push(this);
    }
    start() {
      if (Recognition.startError) throw Recognition.startError;
      this.onstart();
    }
    stop() {
      this.onend();
    }
    abort() {
      this.onerror({ error: "aborted" });
      this.onend();
    }
    /* parts: [[text, isFinal], …] */
    result(parts, resultIndex = 0) {
      this.onresult({ resultIndex, results: parts.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal })) });
    }
    fail(error) {
      this.onerror({ error });
      this.onend();
    }
  }

  const history = {
    state: null,
    pushState: (state) => {
      history.state = state;
    },
    back: () => {
      history.state = null;
      window.dispatch("popstate");
    },
  };

  Object.assign(window, {
    document,
    history,
    location: { protocol, hostname },
    navigator: {
      onLine: online,
      clipboard: {
        writeText: async (text) => {
          copied.push(text);
        },
      },
      wakeLock: {
        request: async () => {
          const lock = { released: false };
          lock.release = async () => {
            lock.released = true;
          };
          locks.push(lock);
          return lock;
        },
      },
      serviceWorker: {
        ready: swError ? new Promise(() => {}) : Promise.resolve(),
        register: async (file) => {
          registered.push(file);
          if (swError) throw swError;
        },
      },
    },
    AbortController,
    DOMParser: class {
      parseFromString(html) {
        return createDocument(`<html><body>${html}</body></html>`);
      }
    },
    SpeechSynthesisUtterance: class {
      constructor(text) {
        this.text = text;
      }
    },
    fetch: async (target, init) => {
      requests.push(new URL(target));
      return fetch(new URL(target), init);
    },
    getComputedStyle: () => ({ getPropertyValue: () => " #123456 " }),
    scrollTo: () => {},
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
  });
  if (localStorage) window.localStorage = localStorage;
  if (synth) window.speechSynthesis = synth;
  if (speech) window.webkitSpeechRecognition = Recognition;
  window.window = window;

  const context = vm.createContext(window);
  run("data.js", context);
  run("app.js", context);

  const $ = (s) => document.querySelector(s);
  return {
    $,
    $$: (s) => document.querySelectorAll(s),
    Recognition,
    copied,
    document,
    locks,
    recognizers,
    registered,
    requests,
    storage: localStorage,
    synth,
    timers,
    window,
    click(selector) {
      const el = $(selector);
      assert.ok(el, `${selector} finns inte`);
      return el.click();
    },
    type(selector, value) {
      $(selector).value = value;
      $(selector).dispatch("input");
    },
    /* Klickar på Översätt och väntar på svaret. */
    async translate(text) {
      $("#t-in").value = text;
      $("#t-go").click();
      await settle();
    },
    /* Bestämmer vad Math.random ger i appen. */
    random(fn) {
      vm.runInContext("(fn) => { Math.random = fn; }", context)(fn);
    },
  };
}

/* Svar från MyMemory. */
const reply = (translatedText, responseStatus = 200) => async () => ({
  ok: true,
  status: 200,
  json: async () => ({ responseData: { translatedText }, responseStatus }),
});

module.exports = { ROOT, knownBug, loadData, makeStorage, plain, read, reply, run, settle, startApp };
