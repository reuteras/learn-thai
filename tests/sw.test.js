/* Testar offline-läget i sw.js. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const { ROOT, plain, read, run } = require("./helpers.js");

const ORIGIN = "https://example.test";
const response = (body, ok = true) => ({ body, ok, clone: () => response(body, ok) });

function startWorker({ fetch = async () => response("nät"), stored = {} } = {}) {
  const handlers = {};
  const calls = [];
  const keyOf = (req, ignoreSearch) => {
    const url = new URL(req.url ?? req, `${ORIGIN}/`);
    return ignoreSearch ? url.pathname : url.pathname + url.search;
  };
  const stores = new Map(Object.entries(stored).map(([name, files]) => [name, new Map(Object.entries(files))]));
  const caches = {
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const files = stores.get(name);
      return {
        addAll: async (list) => {
          for (const file of list) files.set(keyOf(file), response("installerad"));
        },
        put: async (req, res) => files.set(keyOf(req), res),
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async (req, options) => {
      for (const files of stores.values()) {
        const hit = files.get(keyOf(req, options?.ignoreSearch));
        if (hit) return hit;
      }
      return undefined;
    },
  };
  const context = vm.createContext({
    URL,
    Response: { error: () => "nätverksfel" },
    caches,
    fetch: async (req) => {
      calls.push(req.url);
      return fetch(req);
    },
    self: {
      addEventListener: (type, fn) => {
        handlers[type] = fn;
      },
      clients: { claim: async () => calls.push("claim") },
      location: { origin: ORIGIN },
      skipWaiting: async () => calls.push("skipWaiting"),
    },
  });
  run("sw.js", context);
  const { cache, assets } = plain(vm.runInContext("({ cache: CACHE, assets: ASSETS })", context));

  /* answer är svaret till sidan, background det som får fortsätta efteråt. */
  function send(type, init = {}) {
    const waits = [];
    let answer;
    handlers[type]({
      ...init,
      waitUntil: (p) => waits.push(p),
      respondWith: (p) => {
        answer = p;
      },
    });
    return { answer, background: Promise.all(waits) };
  }
  const get = (url, extra) => send("fetch", { request: { method: "GET", mode: "no-cors", url: ORIGIN + url, ...extra } });
  return { assets, cache, calls, get, send, stores };
}

test("alla filer i ASSETS finns", () => {
  const { assets } = startWorker();
  for (const file of assets) assert.ok(fs.existsSync(path.join(ROOT, file)), file);
  assert.equal(new Set(assets).size, assets.length);
});

test("allt som sidan laddar finns i ASSETS", () => {
  const { assets } = startWorker();
  const used = [...read("index.html").matchAll(/\s(?:src|href)="([^"#][^"]*)"/g)].map((m) => m[1]);
  const icons = JSON.parse(read("manifest.webmanifest")).icons.map((i) => i.src);
  assert.ok(used.includes("app.js"));
  assert.ok(icons.length > 0);
  for (const file of ["./", "index.html", ...used, ...icons]) assert.ok(assets.includes(file), file);
});

test("installationen sparar alla filer och aktiverar direkt", async () => {
  const w = startWorker();
  await w.send("install").background;
  assert.equal(w.stores.get(w.cache).size, w.assets.length);
  assert.deepEqual(w.calls, ["skipWaiting"]);
});

test("aktiveringen tar bort gamla versioner men inte den nya", async () => {
  const w = startWorker({ stored: { "thai-v1": {}, "thai-v2": {} } });
  await w.send("install").background;
  await w.send("activate").background;
  assert.deepEqual([...w.stores.keys()], [w.cache]);
  assert.equal(w.calls.at(-1), "claim");
});

test("en sparad fil visas utan att vänta på nätet och uppdateras i bakgrunden", async () => {
  let fromNetwork;
  const w = startWorker({
    fetch: () =>
      new Promise((resolve) => {
        fromNetwork = resolve;
      }),
  });
  await w.send("install").background;
  const { answer, background } = w.get("/app.js");
  assert.equal((await answer).body, "installerad");
  fromNetwork(response("ny"));
  await background;
  const next = w.get("/app.js");
  assert.equal((await next.answer).body, "ny");
});

test("sökdelen i adressen spelar ingen roll för sparade filer", async () => {
  const w = startWorker();
  await w.send("install").background;
  assert.equal((await w.get("/index.html?source=pwa").answer).body, "installerad");
});

test("en fil som inte är sparad hämtas och sparas", async () => {
  const w = startWorker();
  assert.equal((await w.get("/ny.js").answer).body, "nät");
  assert.equal(w.stores.get(w.cache).get("/ny.js").body, "nät");
});

test("felsvar ersätter inte den sparade filen", async () => {
  const w = startWorker({ fetch: async () => response("404", false) });
  await w.send("install").background;
  const { answer, background } = w.get("/app.js");
  await answer;
  await background;
  assert.equal(w.stores.get(w.cache).get("/app.js").body, "installerad");
  assert.equal((await w.get("/saknas").answer).body, "404");
  assert.ok(!w.stores.get(w.cache).has("/saknas"));
});

test("utan nät: sidor ger startsidan, andra filer ger fel", async () => {
  const w = startWorker({
    fetch: async () => {
      throw new TypeError("offline");
    },
  });
  assert.equal(await w.get("/okänd", { mode: "navigate" }).answer, "nätverksfel");
  await w.send("install").background;
  assert.equal((await w.get("/app.js").answer).body, "installerad");
  assert.equal((await w.get("/okänd", { mode: "navigate" }).answer).body, "installerad");
  assert.equal(await w.get("/okänd.js").answer, "nätverksfel");
});

test("andra domäner och andra metoder än GET lämnas i fred", () => {
  const w = startWorker();
  assert.equal(w.get("/", { url: "https://api.mymemory.translated.net/get?q=hej" }).answer, undefined);
  assert.equal(w.get("/", { method: "POST" }).answer, undefined);
  assert.deepEqual(w.calls, []);
});
