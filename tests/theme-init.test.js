/* Testar theme-init.js, som körs innan sidan ritas. */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const vm = require("node:vm");
const { createDocument } = require("./dom.js");
const { makeStorage, run } = require("./helpers.js");

function attributes(stored) {
  const document = createDocument("<html><body></body></html>");
  const context = { document };
  if (stored) context.localStorage = makeStorage(stored);
  run("theme-init.js", vm.createContext(context));
  return document.documentElement.attrs;
}

test("sparade val används", () => {
  assert.deepEqual(attributes({ "thai-theme": "dark", "thai-size": "xl", "thai-rom": "0" }), {
    "data-theme": "dark",
    "data-size": "xl",
    class: "no-rom",
  });
  assert.deepEqual(attributes({ "thai-theme": "light", "thai-size": "l", "thai-rom": "1" }), { "data-theme": "light", "data-size": "l" });
});

test("standardvärden, okända värden och spärrad lagring ändrar inget", () => {
  assert.deepEqual(attributes({}), {});
  assert.deepEqual(attributes({ "thai-theme": "auto", "thai-size": "m" }), {});
  assert.deepEqual(attributes({ "thai-theme": "rosa", "thai-size": "9" }), {});
  assert.deepEqual(attributes(null), {});
});
