(function (RPG) {
  'use strict';

  // Janela modal sobre <dialog>: o navegador prende o foco e trata Esc.
  let layer = null;
  let count = 0;
  const stack = [];

  function mount(container) {
    layer = RPG.ui.dom.h('div', { class: 'modal-layer' });
    container.appendChild(layer);
    stack.length = 0;
    return layer;
  }

  // actions: [{ label, testid, variant, disabledReason, onClick(handle) }]
  // onClick devolvendo false mantem a janela aberta.
  function open(options) {
    if (!layer) throw new Error('modal: camada não montada');
    const { h, byTestId, focus } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const { title, content, actions, testid, onClose, dismissible = true } = options;
    const doc = globalThis.document;
    const previous = doc.activeElement;
    const previousId = previous && previous.getAttribute ? previous.getAttribute('data-testid') : null;
    count += 1;
    const titleId = `modal-titulo-${count}`;
    const name = testid || 'modal';
    let closed = false;

    function close(value) {
      if (closed) return;
      closed = true;
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      if (dialog.parentNode) dialog.parentNode.removeChild(dialog);
      const index = stack.indexOf(handle);
      if (index >= 0) stack.splice(index, 1);
      // Devolve o foco ao elemento de origem (ou ao equivalente apos redesenho).
      if (previous && previous.isConnected) focus(previous);
      else focus(byTestId(doc.body, previousId));
      if (onClose) onClose(value);
    }

    const handle = { close, element: null };
    const body = h('div', { class: 'modal-body' }, content);
    const footer = actions && actions.length ? h('div', { class: 'modal-actions' },
      actions.map((a) => button({
        label: a.label, testid: a.testid, variant: a.variant, disabledReason: a.disabledReason,
        onClick: async () => {
          const out = a.onClick ? await a.onClick(handle) : undefined;
          if (out !== false) close(a.value);
        },
      }))) : null;

    const dialog = h('dialog', {
      class: 'modal', testid: name, 'aria-labelledby': titleId, 'aria-modal': 'true',
      onCancel: (event) => {
        event.preventDefault();
        if (dismissible) close();
      },
      onClose: () => close(),
      onClick: (event) => { if (dismissible && event.target === dialog) close(); },
    },
    h('div', { class: 'modal-box' },
      h('header', { class: 'modal-header' },
        h('h2', { id: titleId }, title),
        dismissible ? button({
          label: 'Fechar', testid: `${name}-close`, icon: 'close', iconOnly: true, variant: 'ghost',
          onClick: () => close(),
        }) : null),
      body, footer));

    handle.element = dialog;
    handle.body = body;
    layer.appendChild(dialog);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    stack.push(handle);
    return handle;
  }

  // Promessa de true (confirmado) ou false.
  function confirm({ title, message, confirmLabel, danger, testid }) {
    const name = testid || 'confirm';
    return new Promise((resolve) => {
      open({
        title,
        testid: name,
        content: RPG.ui.dom.h('p', null, message),
        actions: [
          { label: 'Cancelar', testid: `${name}-cancel`, variant: 'ghost', value: false },
          { label: confirmLabel || 'Confirmar', testid: `${name}-ok`, variant: danger ? 'danger' : 'primary', value: true },
        ],
        onClose: (value) => resolve(value === true),
      });
    });
  }

  function closeAll() {
    for (const handle of [...stack].reverse()) handle.close();
  }

  (RPG.ui = RPG.ui || {}).modal = { mount, open, confirm, closeAll, isOpen: () => stack.length > 0 };
})(globalThis.RPG = globalThis.RPG || {});
