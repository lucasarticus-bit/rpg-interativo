(function (RPG) {
  'use strict';

  // Construcao segura de DOM: todo texto dinamico vira no de texto; innerHTML nao e aceito.
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const LATE_PROPS = ['value', 'checked', 'selected']; // aplicadas depois dos filhos (select)
  const FORBIDDEN = ['innerhtml', 'outerhtml', 'srcdoc'];
  const SAFE_DATA_IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/;

  const doc = () => globalThis.document;

  function isSafeUrl(url) {
    const text = String(url);
    return text.startsWith('#') || text.startsWith('blob:') || SAFE_DATA_IMAGE.test(text);
  }

  function report(error) {
    if (globalThis.console) globalThis.console.error(error);
    const toast = RPG.ui && RPG.ui.toast;
    if (toast) toast.error(`Erro inesperado: ${(error && error.message) || error}`);
  }

  // Nenhuma acao da tela pode falhar em silencio (inclusive as assincronas).
  function guard(handler) {
    return function guarded(event) {
      try {
        const out = handler.call(this, event);
        if (out && typeof out.then === 'function') out.then(null, report);
        return out;
      } catch (error) {
        report(error);
        return undefined;
      }
    };
  }

  function append(el, ...children) {
    for (const child of children) {
      if (child === null || child === undefined || child === false || child === true) continue;
      if (Array.isArray(child)) append(el, ...child);
      else if (typeof child === 'object' && child.nodeType) el.appendChild(child);
      else el.appendChild(doc().createTextNode(String(child)));
    }
    return el;
  }

  const classText = (value) => (Array.isArray(value) ? value.filter(Boolean).join(' ') : String(value));

  function apply(el, attrs) {
    const late = [];
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === null || value === undefined) continue;
      const lower = key.toLowerCase();
      if (FORBIDDEN.includes(lower)) throw new Error(`dom: atributo não permitido (${key})`);
      if (lower.startsWith('on')) {
        if (typeof value !== 'function') throw new Error(`dom: ${key} precisa ser uma função`);
        el.addEventListener(lower.slice(2), guard(value));
      } else if (key === 'class') {
        const text = classText(value);
        if (text) el.setAttribute('class', text);
      } else if (key === 'testid') {
        el.setAttribute('data-testid', String(value));
      } else if (key === 'style' && typeof value === 'object') {
        for (const [prop, v] of Object.entries(value)) el.style.setProperty(prop, String(v));
      } else if (LATE_PROPS.includes(key)) {
        late.push([key, value]);
      } else if (value === false) {
        // atributos booleanos falsos ficam ausentes; aria-* usa texto "false"
        if (key.startsWith('aria-')) el.setAttribute(key, 'false');
      } else if ((key === 'href' || key === 'src') && !isSafeUrl(value)) {
        continue;
      } else {
        el.setAttribute(key, value === true ? (key.startsWith('aria-') ? 'true' : '') : String(value));
      }
    }
    return late;
  }

  function build(el, attrs, children) {
    const late = apply(el, attrs);
    append(el, children);
    for (const [key, value] of late) el[key] = value;
    return el;
  }

  const h = (tag, attrs, ...children) => build(doc().createElement(tag), attrs, children);
  const svg = (tag, attrs, ...children) => build(doc().createElementNS(SVG_NS, tag), attrs, children);

  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
    return el;
  }

  const replace = (el, ...children) => append(clear(el), ...children);

  function byTestId(root, testid) {
    if (!root || !testid) return null;
    const escaped = String(testid).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return root.querySelector(`[data-testid="${escaped}"]`);
  }

  function focus(el) {
    if (el && typeof el.focus === 'function') el.focus({ preventScroll: true });
  }

  // Redesenha o conteudo de um container sem perder o foco do teclado.
  function keepFocus(container, render) {
    const active = doc().activeElement;
    const testid = active && container.contains(active) && active.getAttribute
      ? active.getAttribute('data-testid') : null;
    render();
    if (testid) focus(byTestId(container, testid));
  }

  (RPG.ui = RPG.ui || {}).dom = { h, svg, append, clear, replace, byTestId, focus, keepFocus, isSafeUrl, guard, report };
})(globalThis.RPG = globalThis.RPG || {});
