/* En liten DOM för testerna, så att de klarar sig utan jsdom och npm.
 * Stöder bara det app.js använder: id, klass, attribut, innerHTML,
 * enkla selektorer och händelser som bubblar. */
const VOID = new Set(["br", "img", "input", "link", "meta"]);
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const decode = (s) => s.replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e]);
const encode = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const dataAttr = (k) => `data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

class Target {
  constructor() {
    this.listeners = {};
  }
  addEventListener(type, fn) {
    this.listeners[type] ??= [];
    this.listeners[type].push(fn);
  }
  /* Kör lyssnarna här och sedan uppåt i trädet. */
  dispatch(type, init = {}) {
    const event = {
      type,
      target: this,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      ...init,
    };
    const chain = [];
    for (let node = this; node; node = node.parent) chain.push(node);
    for (const node of chain) for (const fn of node.listeners[type] ?? []) fn(event);
    return event;
  }
}

class Element extends Target {
  constructor(tag, attrs = {}) {
    super();
    this.tag = tag;
    this.attrs = attrs;
    this.children = [];
    this.parent = null;
    this.value = attrs.value ?? "";
    this.checked = "checked" in attrs;
    this.disabled = "disabled" in attrs;
    this.dataset = new Proxy(this, {
      get: (el, k) => el.attrs[dataAttr(k)],
      set: (el, k, v) => {
        el.attrs[dataAttr(k)] = String(v);
        return true;
      },
      deleteProperty: (el, k) => delete el.attrs[dataAttr(k)],
    });
    const classes = () => new Set((this.attrs.class ?? "").split(/\s+/).filter(Boolean));
    const save = (set) => {
      this.attrs.class = [...set].join(" ");
    };
    this.classList = {
      contains: (c) => classes().has(c),
      add: (c) => save(classes().add(c)),
      remove: (c) => {
        const set = classes();
        set.delete(c);
        save(set);
      },
      toggle: (c, on = !classes().has(c)) => (on ? this.classList.add(c) : this.classList.remove(c)),
    };
  }
  get hidden() {
    return "hidden" in this.attrs;
  }
  set hidden(on) {
    if (on) this.attrs.hidden = "";
    else delete this.attrs.hidden;
  }
  getAttribute(k) {
    return this.attrs[k] ?? null;
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  append(child) {
    child.parent = this;
    this.children.push(child);
  }
  get textContent() {
    return this.children.map((c) => (c instanceof Element ? c.textContent : c.text)).join("");
  }
  set textContent(text) {
    this.children = [];
    this.append({ text: String(text) });
  }
  get innerHTML() {
    return this.children.map((c) => (c instanceof Element ? c.outerHTML : encode(c.text))).join("");
  }
  set innerHTML(html) {
    this.children = [];
    parse(html, this);
  }
  get outerHTML() {
    const attrs = Object.entries(this.attrs).map(([k, v]) => ` ${k}="${encode(v).replaceAll('"', "&quot;")}"`);
    const open = `<${this.tag}${attrs.join("")}>`;
    return VOID.has(this.tag) ? open : `${open}${this.innerHTML}</${this.tag}>`;
  }
  matches(selector) {
    return matches(this, selector);
  }
  closest(selector) {
    for (let el = this; el instanceof Element; el = el.parent) if (el.matches(selector)) return el;
    return null;
  }
  querySelectorAll(selector) {
    const found = [];
    const walk = (el) => {
      for (const c of el.children) {
        if (!(c instanceof Element)) continue;
        if (c.matches(selector)) found.push(c);
        walk(c);
      }
    };
    walk(this);
    return found;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  click() {
    /* En avstängd knapp ger inget klick i webbläsaren heller. */
    return this.disabled ? null : this.dispatch("click");
  }
  focus() {
    this.focused = true;
  }
}

function parse(html, root) {
  const token = /<!--[\s\S]*?-->|<!doctype[^>]*>|<style>[\s\S]*?<\/style>|<\/([a-z][a-z0-9]*)>|<([a-z][a-z0-9]*)((?:\s+[^\s=/>]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/gi;
  let at = root;
  let end = 0;
  for (const m of html.matchAll(token)) {
    if (m.index !== end) throw new Error(`Kan inte tolka: ${html.slice(end, end + 60)}`);
    end = m.index + m[0].length;
    if (m[4]) at.append({ text: decode(m[4]) });
    else if (m[1]) {
      if (at === root || at.tag !== m[1]) throw new Error(`Oväntad sluttagg: ${m[0]}`);
      at = at.parent;
    } else if (m[2]) {
      const attrs = {};
      for (const a of m[3].matchAll(/([^\s=/>]+)(?:="([^"]*)")?/g)) attrs[a[1]] = decode(a[2] ?? "");
      const el = new Element(m[2], attrs);
      at.append(el);
      if (!VOID.has(el.tag)) at = el;
    }
  }
  if (end !== html.length || at !== root) throw new Error("HTML:en är inte komplett");
}

function matchesOne(el, selector) {
  const not = selector.match(/^(.*):not\((.+)\)$/);
  if (not) return matchesOne(el, not[1]) && !matchesOne(el, not[2]);
  const part = /^[a-z][a-z0-9]*|#[\w-]+|\.[\w-]+|\[([\w-]+)(?:="([^"]*)")?\]/gi;
  const parts = [...selector.matchAll(part)];
  if (!parts.length || parts.map((m) => m[0]).join("") !== selector) throw new Error(`Selektorn stöds inte: ${selector}`);
  return parts.every((m) => {
    if (m[0][0] === "#") return el.attrs.id === m[0].slice(1);
    if (m[0][0] === ".") return el.classList.contains(m[0].slice(1));
    if (m[1]) return m[1] in el.attrs && (m[2] === undefined || el.attrs[m[1]] === m[2]);
    return el.tag === m[0];
  });
}

/* Klarar "a b" (b någonstans inuti a). */
function matches(el, selector) {
  const steps = selector.split(" ");
  if (!matchesOne(el, steps.pop())) return false;
  let up = el.parent;
  while (steps.length) {
    const step = steps.pop();
    while (up instanceof Element && !matchesOne(up, step)) up = up.parent;
    if (!(up instanceof Element)) return false;
    up = up.parent;
  }
  return true;
}

function createDocument(html) {
  const doc = new Element("#document");
  parse(html, doc);
  doc.documentElement = doc.querySelector("html");
  doc.body = doc.querySelector("body");
  return doc;
}

module.exports = { Target, createDocument };
