(function (RPG) {
  'use strict';

  // Cartao flutuante com o ultimo resultado rolado nas telas.
  let region = null;
  let announcer = null;

  function mount(container) {
    const { h } = RPG.ui.dom;
    region = h('section', {
      class: 'roll-card', testid: 'roll-card', hidden: true, 'aria-label': 'Resultado da rolagem',
      onKeydown: (event) => { if (event.key === 'Escape') hide(); },
    });
    announcer = h('p', { class: 'sr-only', 'aria-live': 'polite', testid: 'roll-announcer' });
    container.appendChild(region);
    container.appendChild(announcer);
  }

  let showing = 0; // numero do resultado que deve aparecer (descarta os atrasados da mesa de dados)

  function clearCard() {
    region.setAttribute('hidden', '');
    RPG.ui.dom.clear(region);
  }

  function hide() {
    if (!region) return;
    showing += 1;
    clearCard();
  }

  // { title, subtitle, entry:{expression,dice,modifier,total}, badges, details, follow:{label,onClick} }
  function show(data) {
    if (!region) return;
    showing += 1;
    const mine = showing;
    // Com a mesa de dados, o cartao aparece quando os dados param; senao, na hora com o dado simples.
    if (RPG.ui.table.available(data.entry.dice)) {
      clearCard();
      RPG.ui.table.throw(data.entry.dice).then((shown) => {
        if (mine === showing) render(data, !shown);
      });
      return;
    }
    render(data, true);
  }

  function render(data, withStage) {
    const { h, replace } = RPG.ui.dom;
    const { button, badge, dieList } = RPG.ui.components;
    const { entry } = data;
    replace(region,
      h('header', { class: 'roll-card-header' },
        h('div', null, h('h2', { testid: 'roll-title' }, data.title),
          data.subtitle ? h('small', { class: 'muted' }, data.subtitle) : null),
        button({
          label: 'Fechar resultado', testid: 'roll-close', icon: 'close', iconOnly: true, variant: 'ghost',
          onClick: hide,
        })),
      withStage ? RPG.ui.components.diceStage(entry.dice, { size: 52, testid: 'roll-stage' }) : null,
      h('div', { class: 'roll-card-body' },
        h('p', { class: 'dice-total' }, h('span', null, 'Total'), h('strong', { testid: 'roll-total' }, entry.total)),
        h('div', { class: 'stack' },
          h('p', { class: 'muted' }, entry.expression),
          dieList(entry.dice, 'roll-dice'),
          data.badges && data.badges.length ? h('p', { class: 'card-badges', testid: 'roll-badges' },
            data.badges.map((b) => badge(b.label, b.tone))) : null)),
      data.details && data.details.length ? h('ul', { class: 'roll-details' },
        data.details.map((d) => h('li', null, d))) : null,
      data.follow ? button({
        label: data.follow.label, testid: 'roll-follow', variant: 'primary', onClick: data.follow.onClick,
      }) : null);
    region.removeAttribute('hidden');
    replace(announcer, `${data.title}: total ${entry.total}. ${(data.badges || []).map((b) => b.label).join('. ')}`);
  }

  // Anuncio para leitores de tela (area fixa, que nao e redesenhada com as telas).
  function announce(text) {
    if (announcer) RPG.ui.dom.replace(announcer, text);
  }

  (RPG.ui = RPG.ui || {}).rollCard = { mount, show, hide, announce };
})(globalThis.RPG = globalThis.RPG || {});
