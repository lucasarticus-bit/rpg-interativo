'use strict';
// DOM minimo e auxiliares dos testes de interface (sem dependencias).
// Nao substitui o QA no navegador: layout, CSS, <dialog> nativo e canvas ficam de fora.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { sources } = require('../build.js');

// ---------- DOM minimo ----------
class Node {
  constructor() { this.childNodes = []; this.parentNode = null; }
  get firstChild() { return this.childNodes[0] || null; }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  removeChild(child) {
    const index = this.childNodes.indexOf(child);
    if (index < 0) throw new Error('removeChild: no que nao e filho');
    this.childNodes.splice(index, 1);
    child.parentNode = null;
    return child;
  }
  contains(node) {
    for (let n = node; n; n = n.parentNode) if (n === this) return true;
    return false;
  }
  get isConnected() { return Boolean(globalThis.document) && globalThis.document.body.contains(this); }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
}

class Text extends Node {
  constructor(data) { super(); this.nodeType = 3; this.data = data; }
  get textContent() { return this.data; }
}

class Element extends Node {
  constructor(tag) {
    super();
    this.nodeType = 1;
    this.tagName = tag.toLowerCase();
    this.attributes = new Map();
    this.listeners = {};
    this.style = { setProperty: (k, v) => { this.style[k] = v; } };
    const element = this;
    this.classList = {
      contains: (name) => (element.getAttribute('class') || '').split(' ').includes(name),
      toggle: (name, force) => {
        const set = new Set((element.getAttribute('class') || '').split(' ').filter(Boolean));
        if (force) set.add(name); else set.delete(name);
        element.setAttribute('class', [...set].join(' '));
      },
    };
  }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
  hasAttribute(k) { return this.attributes.has(k); }
  removeAttribute(k) { this.attributes.delete(k); }
  get disabled() { return this.hasAttribute('disabled'); }
  set disabled(v) { if (v) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); }
  get value() { return this._value !== undefined ? this._value : this.getAttribute('value') || ''; }
  set value(v) { this._value = String(v); }
  get open() { return this.hasAttribute('open'); }
  showModal() { this.setAttribute('open', ''); }
  close() { this.removeAttribute('open'); this.dispatch('close'); }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
  dispatch(type, extra) {
    const event = { type, target: this, preventDefault() { this.defaultPrevented = true; }, ...(extra || {}) };
    for (const fn of this.listeners[type] || []) fn.call(this, event);
    return event;
  }
  click() {
    if (this.disabled) return;
    this.dispatch('click');
    const href = this.getAttribute('href');
    if (this.tagName === 'a' && href && href.startsWith('#')) globalThis.window.location.hash = href;
  }
  focus() { globalThis.document.activeElement = this; }
  select() {}
  all() {
    return this.childNodes.filter((c) => c.nodeType === 1).flatMap((c) => [c, ...c.all()]);
  }
  querySelectorAll(selector) {
    const attr = /^\[data-testid="(.*)"\]$/.exec(selector);
    return this.all().filter((el) => (attr ? el.getAttribute('data-testid') === attr[1] : el.tagName === selector));
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

function fakeStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function install({ hash = '', search = '?seed=7', storage = fakeStorage() } = {}) {
  const body = new Element('body');
  const document = {
    body,
    activeElement: body,
    title: '',
    createElement: (tag) => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
    createTextNode: (text) => new Text(text),
  };
  const listeners = {};
  let current = hash;
  const dispatch = (type, extra) => {
    for (const fn of [...(listeners[type] || [])]) fn({ type, preventDefault() {}, ...(extra || {}) });
  };
  const window = {
    document,
    dispatch,
    localStorage: storage,
    scrollTo() {},
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener: (type, fn) => { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); },
    location: {
      pathname: '/index.html',
      search,
      get hash() { return current; },
      set hash(value) {
        const next = value.startsWith('#') ? value : `#${value}`;
        if (next === current) return;
        current = next;
        dispatch('hashchange');
      },
    },
    history: { replaceState: (_, __, url) => { current = url.slice(url.indexOf('#')); } },
  };
  globalThis.window = window;
  globalThis.document = document;
  const root = new Element('div');
  body.appendChild(root);
  return { window, document, body, root, storage };
}

// ---------- carga ----------
function load(layers) {
  const { data, scripts } = sources({ ui: true });
  const RPG = { data };
  globalThis.RPG = RPG;
  const wanted = new RegExp(`[\\\\/]src[\\\\/](${layers.join('|')})[\\\\/]`);
  for (const file of scripts.filter((f) => wanted.test(f))) new Function(fs.readFileSync(file, 'utf8'))();
  return RPG;
}

const consoleErrors = [];
console.error = (...args) => consoleErrors.push(args.map((a) => (a && a.stack) || String(a)).join(' '));

const tick = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

async function boot(options, layers) {
  const env = install(options);
  const RPG = load(layers || ['core', 'store', 'character', 'ui']);
  consoleErrors.length = 0;
  await RPG.ui.app.start(env.root);
  await tick();
  const find = (id) => env.body.querySelector(`[data-testid="${id}"]`);
  const get = (id) => {
    const el = find(id);
    assert.ok(el, `elemento ${id} nao encontrado`);
    return el;
  };
  const click = async (id) => {
    const el = get(id);
    assert.equal(el.disabled, false, `${id} esta desabilitado`);
    el.click();
    await tick();
  };
  const type = async (id, value) => {
    const el = get(id);
    el.value = value;
    el.dispatch('input');
    el.dispatch('change');
    await tick();
  };
  const go = async (hash) => { env.window.location.hash = hash; await tick(); };
  const saved = () => JSON.parse(env.storage.map.get('rpg-interativo'));
  return { ...env, RPG, find, get, click, type, go, saved };
}

// Regras de acessibilidade e "nenhum botao decorativo" para tudo o que esta na tela.
function audit(app, where) {
  const seen = new Map();
  for (const el of app.body.all()) {
    const tag = el.tagName;
    if (!['button', 'a', 'input', 'select', 'textarea'].includes(tag)) continue;
    const id = el.getAttribute('data-testid');
    assert.ok(id, `${where}: <${tag}> sem data-testid ("${el.textContent}")`);
    assert.equal(seen.has(id), false, `${where}: data-testid repetido ${id}`);
    seen.set(id, el);
    if (tag === 'a') assert.match(el.getAttribute('href') || '', /^#\//, `${where}: link ${id} sem destino`);
    if (tag === 'button') {
      if (el.disabled) {
        const reasonId = el.getAttribute('aria-describedby');
        const reason = app.body.all().find((n) => n.getAttribute('id') === reasonId);
        assert.ok(reason && reason.textContent.trim(), `${where}: ${id} desabilitado sem motivo`);
      } else {
        assert.ok((el.listeners.click || []).length, `${where}: botao ${id} sem acao`);
      }
      const name = el.getAttribute('aria-label') || el.textContent.trim();
      assert.ok(name, `${where}: botao ${id} sem nome`);
    }
  }
}


const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const FULL = ['core', 'store', 'character', 'combat', 'ui'];

if (require.main === module) test('DOM de teste: elementos, eventos e consulta por data-testid', () => {
  const env = install();
  const a = env.document.createElement('div');
  a.setAttribute('data-testid', 'x');
  env.body.appendChild(a);
  let clicked = 0;
  a.addEventListener('click', () => { clicked += 1; });
  a.click();
  assert.equal(clicked, 1);
  assert.equal(env.body.querySelector('[data-testid="x"]'), a);
});

module.exports = { install, load, boot, audit, tick, wait, fakeStorage, FULL, consoleErrors };
