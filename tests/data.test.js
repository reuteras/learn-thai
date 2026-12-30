/* Kontrollerar fraserna i data.js. */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { loadData } = require("./helpers.js");

const { GENDER, CATEGORIES } = loadData();
const phrases = CATEGORIES.flatMap((c) => c.items.map((item) => ({ cat: c.id, item })));
const placeholders = (s) => (s.match(/\{[^}]*\}/g) ?? []).sort();

test("artighetsord och jag finns för man och kvinna, som [thai, uttal]", () => {
  assert.deepEqual(GENDER, {
    m: { k: ["ครับ", "khráp"], q: ["ครับ", "khráp"], me: ["ผม", "phǒm"] },
    f: { k: ["ค่ะ", "khâ"], q: ["คะ", "khá"], me: ["ฉัน", "chǎn"] },
  });
});

test("kategorierna har eget id, namn och fraser", () => {
  const ids = CATEGORIES.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  /* all och fav är appens egna val i listan. */
  for (const id of ["all", "fav"]) assert.ok(!ids.includes(id), id);
  for (const c of CATEGORIES) {
    assert.ok(c.label.trim(), c.id);
    assert.ok(c.items.length > 0, c.id);
  }
});

test("varje fras är [svenska, thai, uttal]", () => {
  for (const { cat, item } of phrases) {
    assert.equal(item.length, 3, `${cat}: ${item}`);
    for (const s of item) {
      assert.equal(typeof s, "string", `${cat}: ${item}`);
      assert.ok(s && s === s.trim(), `${cat}: ${item}`);
    }
    const [sv, th, rom] = item;
    assert.match(th, /[\u0e00-\u0e7f]/, `${cat}: ${sv} saknar thai`);
    assert.doesNotMatch(sv + rom, /[\u0e00-\u0e7f]/, `${cat}: ${sv} har thai på fel plats`);
  }
});

test("platshållarna är giltiga och samma i thai och uttal", () => {
  for (const { cat, item } of phrases) {
    const [sv, th, rom] = item;
    assert.deepEqual(placeholders(sv), [], `${cat}: ${sv}`);
    assert.deepEqual(placeholders(th), placeholders(rom), `${cat}: ${sv}`);
    for (const p of placeholders(th)) assert.ok(["{k}", "{q}", "{me}"].includes(p), `${cat}: ${sv} har ${p}`);
    assert.doesNotMatch((th + rom).replace(/\{(k|q|me)\}/g, ""), /[{}]/, `${cat}: ${sv}`);
  }
});

test("en fras finns bara en gång per kategori", () => {
  for (const c of CATEGORIES) {
    const sv = c.items.map((item) => item[0]);
    assert.deepEqual(sv.filter((s, i) => sv.indexOf(s) !== i), [], c.id);
  }
});

test("samma svenska fras har samma thai överallt", () => {
  /* Övningen och statistiken skiljer fraserna åt på den svenska texten. */
  const seen = new Map();
  for (const { cat, item } of phrases) {
    const [sv, th] = item;
    assert.equal(seen.get(sv) ?? th, th, `${cat}: ${sv}`);
    seen.set(sv, th);
  }
});
