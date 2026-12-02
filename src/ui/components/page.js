(function (RPG) {
  'use strict';

  // Pecas comuns das telas de um personagem.

  // Cabecalho, troca de personagem, identidade, avisos e o conteudo devolvido por body(sheet, lock).
  function characterPage(ctx, { title, nameEn, description }, body) {
    const { h } = RPG.ui.dom;
    const { pageHeader, characterTabs, portrait, badge, emptyState } = RPG.ui.components;
    const { model, format, actions } = RPG.ui;
    const head = [
      pageHeader({ title, nameEn, description }),
      characterTabs({ db: ctx.db, routeName: ctx.route.name, currentId: ctx.characterId }),
    ];
    const derived = actions.sheetOf(ctx.db, ctx.characterId);
    if (!derived.ok) {
      return [...head, emptyState({
        testid: 'sheet-error', title: 'Ficha indisponível', message: derived.reason,
        links: [{ label: 'Ver personagens', href: '#/personagens', testid: 'sheet-error-characters' }],
      })];
    }
    const sheet = derived.sheet;
    const summary = model.summary(ctx.db, ctx.characterId);
    const state = format.status(sheet.status);
    const lock = actions.combatLock(ctx.db, ctx.characterId);
    return [
      ...head,
      h('div', { class: 'identity', testid: 'identity' },
        portrait(ctx.character, { size: 'md' }),
        h('div', null,
          h('h2', null, sheet.name),
          h('p', { class: 'muted' }, [model.subtitle(summary), sheet.subclass && sheet.subclass.name,
            sheet.background && sheet.background.name].filter(Boolean).join(' · ')),
          h('p', { class: 'card-badges' }, badge(state.label, state.tone, { testid: 'identity-status' }),
            badge(sheet.controller === 'player' ? 'Jogador' : 'Controlado pelo sistema',
              sheet.controller === 'player' ? 'success' : 'info')))),
      lock ? h('p', { class: 'notice tone-warn', role: 'status', testid: 'combat-lock', id: 'combat-lock' }, lock) : null,
      ...[].concat(body(sheet, lock)),
    ];
  }

  // Bloco com titulo.
  function section(title, id, ...children) {
    const { h } = RPG.ui.dom;
    return h('section', { class: 'block', 'aria-labelledby': `${id}-titulo`, testid: id },
      h('h2', { id: `${id}-titulo` }, title), children);
  }

  // Lista de pares rotulo/valor; omite valores vazios.
  function facts(pairs, testid) {
    const { h } = RPG.ui.dom;
    return h('dl', { class: 'facts', testid },
      pairs.filter(([, value]) => value !== null && value !== undefined && value !== '')
        .map(([label, value]) => h('div', null, h('dt', null, label), h('dd', null, value))));
  }

  // "Força +2 · Proficiência +2" em um detalhe recolhivel.
  function breakdown(list) {
    const { h } = RPG.ui.dom;
    if (!list || !list.length) return null;
    return h('small', { class: 'breakdown' },
      list.map((p, i) => `${p.label} ${i ? RPG.ui.format.signed(p.value) : p.value}`).join(' · '));
  }

  // Grupo de opcoes exclusivas desenhado como botoes.
  function segmented({ label, testid, value, options, onChange }) {
    const { h } = RPG.ui.dom;
    return h('div', { class: 'segmented-group', role: 'group', 'aria-label': label },
      options.map((o) => RPG.ui.components.button({
        label: o.label, testid: `${testid}-${o.id}`, ariaPressed: value === o.id, onClick: () => onChange(o.id),
      })));
  }

  // Bloco recolhivel que continua aberto depois de a tela ser redesenhada.
  function disclosure(state, key, testid, summary, ...children) {
    const { h } = RPG.ui.dom;
    return h('details', {
      class: 'disclosure', open: state[key] ? true : null,
      onToggle: (event) => { state[key] = Boolean(event.target.open); },
    }, h('summary', { testid }, summary), h('div', { class: 'stack' }, children));
  }

  // Caixa ou botao de opcao com texto, descricao e motivo de bloqueio.
  function option({ type, name, testid, label, description, checked, disabledReason, lockedBy, onChange, extra }) {
    const { h } = RPG.ui.dom;
    const reasonId = disabledReason ? `${testid}-motivo` : null;
    return h('label', { class: ['option', checked && 'is-checked', (disabledReason || lockedBy) && 'is-disabled'] },
      h('input', {
        type: type || 'checkbox', name, testid, checked: Boolean(checked),
        disabled: disabledReason || lockedBy ? true : null,
        'aria-describedby': reasonId || lockedBy,
        onChange: (event) => onChange(Boolean(event.target.checked)),
      }),
      h('span', { class: 'option-text' },
        h('span', { class: 'option-label' }, label, extra || null),
        description ? h('small', { class: 'muted' }, description) : null,
        disabledReason ? h('small', { class: 'reason', id: reasonId }, disabledReason) : null));
  }

  const ui = (RPG.ui = RPG.ui || {});
  Object.assign(ui.components = ui.components || {}, {
    characterPage, section, facts, breakdown, segmented, disclosure, option,
  });
})(globalThis.RPG = globalThis.RPG || {});
