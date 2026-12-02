(function (RPG) {
  'use strict';

  function partyCard(ctx, row) {
    const { h } = RPG.ui.dom;
    const { card, portrait, hpBar, stat, badge, linkButton } = RPG.ui.components;
    const { format, model } = RPG.ui;
    const s = model.summary(ctx.db, row.id);
    const state = format.status(s.status);
    return card({
      testid: `dash-card-${s.id}`,
      title: s.name,
      subtitle: model.subtitle(s),
      media: portrait(row, { size: 'md' }),
      badges: [
        badge(state.label, state.tone),
        s.controller === 'ai' ? badge('Controlado pelo sistema', 'info') : null,
        s.isNpc && !s.inDefaultEncounter ? badge('Reserva', 'muted') : null,
      ].filter(Boolean),
      body: [
        hpBar({ ...s.hp, label: `Pontos de vida de ${s.name}`, testid: `dash-hp-${s.id}` }),
        h('div', { class: 'stats' },
          stat('CA', format.known(s.ac), { hint: 'Classe de Armadura' }),
          stat('Iniciativa', format.signed(s.initiative)),
          stat('Desloc.', format.known(s.speed), { hint: 'pés' })),
        s.warning ? h('p', { class: 'notice tone-warn' }, s.warning) : null,
      ],
      actions: [
        linkButton({
          label: 'Ficha', variant: 'primary', testid: `dash-ficha-${s.id}`, href: ctx.href('ficha', s.id),
          ariaLabel: `Ficha de ${s.name}`,
        }),
        linkButton({
          label: 'Inventário', testid: `dash-inventario-${s.id}`, href: ctx.href('inventario', s.id),
          ariaLabel: `Inventário de ${s.name}`,
        }),
        s.isNpc ? null : linkButton({
          label: 'Progressão', testid: `dash-progressao-${s.id}`, href: ctx.href('progressao', s.id),
          ariaLabel: `Progressão de ${s.name}`,
        }),
      ].filter(Boolean),
    });
  }

  function render(ctx) {
    const { h } = RPG.ui.dom;
    const { button, linkButton } = RPG.ui.components;
    const { format, model, router, diceLogic } = RPG.ui;
    const compatibility = format.find(ctx.db, 'meta', 'compatibility');
    const rows = model.characters(ctx.db);
    const party = rows.filter((r) => r.controller === 'player');
    const others = rows.filter((r) => r.controller !== 'player');
    const rolls = diceLogic.history(ctx.db.dice_rolls, 5);
    const active = (ctx.db.combat_encounters || []).find((e) => e.status === 'active');

    const group = (id, title, list) => (list.length ? h('section', { 'aria-labelledby': id },
      h('h2', { id }, title),
      h('div', { class: 'grid' }, list.map((row) => partyCard(ctx, row)))) : null);

    return [
      h('header', { class: 'hero' },
        h('p', { class: 'hero-kicker' }, compatibility ? compatibility.value : 'Compatível com 5E'),
        h('h1', { testid: 'page-title' }, 'RPG Interativo'),
        h('p', null, 'Fichas, dados, inventário, progressão e combate tático em um único arquivo, salvo no seu navegador.'),
        h('div', { class: 'card-actions' },
          linkButton({ label: 'Ver personagens', variant: 'primary', testid: 'dash-characters', href: '#/personagens' }),
          button({ label: 'Abrir rolador de dados', testid: 'dash-roller', onClick: () => ctx.openRoller() }))),
      active ? h('section', { class: 'panel', testid: 'dash-combat' },
        h('h2', null, 'Combate em andamento'),
        h('p', null, `${active.name || 'Encontro'}: rodada ${active.current_round}. O progresso está salvo.`),
        h('div', { class: 'card-actions' }, linkButton({
          label: 'Continuar combate', variant: 'primary', testid: 'dash-continue-combat', href: '#/combate',
        }))) : null,
      group('dash-grupo', 'Grupo de aventureiros', party),
      group('dash-oponentes', 'Oponentes', others),
      h('section', { 'aria-labelledby': 'dash-explorar' },
        h('h2', { id: 'dash-explorar' }, 'Explorar'),
        h('ul', { class: 'tiles' }, router.ROUTES.filter((r) => r.name !== 'dashboard').map((route) => h('li', null,
          h('a', { class: 'tile', href: ctx.href(route.name), testid: `dash-tile-${route.name}` },
            h('strong', null, route.label), h('span', null, route.hint)))))),
      h('div', { class: 'grid grid-wide' },
        h('section', { class: 'panel', 'aria-labelledby': 'dash-rolagens' },
          h('h2', { id: 'dash-rolagens' }, 'Últimas rolagens'),
          rolls.length ? h('ol', { class: 'roll-log', testid: 'dash-rolls' }, rolls.map((row) => {
            const who = format.find(ctx.db, 'characters', row.character_id);
            return h('li', null,
              h('span', null, row.expression,
                h('small', { class: 'muted' },
                  [row.context, who && who.name, format.dateTime(row.timestamp)].filter(Boolean).join(' · '))),
              h('strong', null, row.total));
          })) : h('p', { class: 'muted', testid: 'dash-rolls' }, 'Nenhuma rolagem registrada ainda.')),
        h('section', { class: 'panel', 'aria-labelledby': 'dash-salvamento' },
          h('h2', { id: 'dash-salvamento' }, 'Salvamento'),
          h('p', null, ctx.store.persistent()
            ? 'O progresso é salvo automaticamente neste navegador.'
            : 'Salvamento automático indisponível: exporte o JSON antes de fechar a página.'),
          h('div', { class: 'card-actions' }, button({
            label: 'Exportar, importar ou restaurar', testid: 'dash-data',
            onClick: () => RPG.ui.dataManager.open(ctx.store),
          })))),
    ];
  }

  const ui = (RPG.ui = RPG.ui || {});
  (ui.views = ui.views || {}).dashboard = { render };
})(globalThis.RPG = globalThis.RPG || {});
