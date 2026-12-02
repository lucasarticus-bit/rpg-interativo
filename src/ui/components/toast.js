(function (RPG) {
  'use strict';

  const MAX_VISIBLE = 4;
  const TIMEOUT = Object.freeze({ error: 12000, success: 5000, info: 7000 });
  let region = null;
  let count = 0;

  function mount(container) {
    region = RPG.ui.dom.h('div', { class: 'toasts', 'aria-live': 'polite', testid: 'toasts' });
    container.appendChild(region);
    return region;
  }

  function show(message, options) {
    if (!region) return null;
    const { h } = RPG.ui.dom;
    const type = (options && options.type) || 'info';
    const timeout = options && options.timeout !== undefined ? options.timeout : TIMEOUT[type];
    count += 1;
    let timer = null;
    const dismiss = () => {
      if (timer) globalThis.clearTimeout(timer);
      if (node.parentNode) node.parentNode.removeChild(node);
    };
    const node = h('div', {
      class: ['toast', `toast-${type}`], role: type === 'error' ? 'alert' : 'status', testid: `toast-${type}`,
    },
    h('p', null, String(message)),
    RPG.ui.components.button({
      label: 'Fechar aviso', testid: `toast-close-${count}`, icon: 'close', iconOnly: true,
      variant: 'ghost', onClick: dismiss,
    }));
    region.appendChild(node);
    while (region.childNodes.length > MAX_VISIBLE) region.removeChild(region.firstChild);
    if (timeout > 0) {
      timer = globalThis.setTimeout(dismiss, timeout);
      if (timer && typeof timer.unref === 'function') timer.unref();
    }
    return { dismiss };
  }

  const error = (message) => show(message, { type: 'error' });
  const success = (message) => show(message, { type: 'success' });
  const info = (message) => show(message, { type: 'info' });

  // Mostra o motivo de uma recusa { ok:false, reason }. Devolve result.ok.
  function result(value, successMessage) {
    if (!value || !value.ok) {
      error((value && value.reason) || 'A ação não pôde ser concluída.');
      return false;
    }
    if (successMessage) success(successMessage);
    return true;
  }

  (RPG.ui = RPG.ui || {}).toast = { mount, show, error, success, info, result };
})(globalThis.RPG = globalThis.RPG || {});
