(function (RPG) {
  'use strict';

  // Painéis de consulta do combate: participantes, iniciativa, historico e rolagens.

  // Valores atuais calculados pelo motor (CA, resistencias e movimento mudam durante a luta).
  function current(state, pid) {
    const p = state.participants[pid];
    const internal = (RPG.combat && RPG.combat.internal) || {};
    return {
      ac: internal.armorClass ? internal.armorClass(state, pid).value : p.sheet.ac.value,
      resistances: internal.resistances ? internal.resistances(state, pid) : p.sheet.resistances,
      movement: internal.movementLeft ? internal.movementLeft(state, pid) : null,
    };
  }

  function turnEconomy(state, pid) {
    const { h } = RPG.ui.dom;
    const { badge } = RPG.ui.components;
    const p = state.participants[pid];
    const turn = p.turn;
    const flag = (label, free) => badge(`${label}: ${free ? 'livre' : 'usada'}`, free ? 'success' : 'muted');
    const movement = current(state, pid).movement;
    return h('p', { class: 'card-badges', testid: 'turn-economy' },
      flag('Ação', turn.action_available || turn.extra_actions > 0),
      flag('Ação Bônus', turn.bonus_available),
      flag('Reação', turn.reaction_available),
      turn.attacks_remaining > 0 ? badge(`Ataques restantes: ${turn.attacks_remaining}`, 'info') : null,
      movement === null ? null : badge(`Movimento: ${movement} pés`, movement > 0 ? 'info' : 'muted'));
  }

  function participantCard(ctx, state, pid, options) {
    const { h } = RPG.ui.dom;
    const { card, badge, hpBar, portrait, resourceList } = RPG.ui.components;
    const { format, text } = RPG.ui;
    const p = state.participants[pid];
    const values = current(state, pid);
    const row = format.find(ctx.db, 'characters', p.character_id) || { id: pid, name: p.name };
    const status = format.status(p.status);
    const turn = state.status === 'active' && options.current === pid;
    const name = (id) => (state.participants[id] ? state.participants[id].name : null);
    const conditions = p.conditions.map((c) => {
      const info = format.find(ctx.db, 'conditions', c.id);
      const source = c.source_pid && name(c.source_pid);
      return h('li', null, badge(`${info ? info.name : c.id}${source ? ` (de ${source})` : ''}`, 'warn',
        { title: info ? info.effects.join(' ') : null }));
    });
    const effects = p.effects.map((e) => h('li', null, badge(
      `${e.name}${e.source_pid && e.source_pid !== pid ? ` (de ${name(e.source_pid)})` : ''}${e.concentration ? ' · concentração' : ''}`,
      'info')));
    const resources = Object.entries(p.resources)
      .map(([id, r]) => ({ key: id, name: r.name || format.resourceName(ctx.db, id), current: r.current, max: r.max }));
    const body = [
      hpBar({ current: p.hp, max: p.max_hp, temp: p.temp_hp, label: `Pontos de vida de ${p.name}`, testid: `combat-hp-${pid}` }),
      h('p', { class: 'card-badges' },
        badge(`CA ${values.ac}`, 'muted', { testid: `combat-ac-${pid}` }),
        p.temp_hp ? badge(`PV temporários: ${p.temp_hp}`, 'info') : null,
        badge(`Iniciativa ${format.known(p.initiative.total)}`, 'muted'),
        badge(`Posição (${p.x}, ${p.y})`, 'muted')),
      values.resistances.length ? h('p', { class: 'muted', testid: `combat-resist-${pid}` },
        `Resistências: ${values.resistances.map((r) => (r === 'all' ? 'todos os tipos' : text.damageType(ctx.db, r))).join(', ')}`) : null,
      p.status === 'unconscious' || p.status === 'stable' ? h('p', { class: 'notice tone-warn' },
        `Testes contra a morte: ${p.death_saves.successes} sucesso(s), ${p.death_saves.failures} falha(s).`) : null,
      p.concentration ? h('p', { class: 'muted' }, `Concentração: ${p.concentration_name || 'ativa'}`) : null,
      conditions.length || effects.length
        ? h('ul', { class: 'card-badges', testid: `combat-status-${pid}`, 'aria-label': 'Condições e efeitos' }, conditions, effects)
        : h('p', { class: 'muted', testid: `combat-status-${pid}` }, 'Sem condições ou efeitos.'),
      turn ? turnEconomy(state, pid) : null,
      RPG.ui.components.disclosure(ctx.state, `resources:${pid}`, `combat-resources-toggle-${pid}`,
        'Recursos', resourceList(resources, { testid: `combat-resources-${pid}` })),
    ];
    return card({
      testid: `combatant-${pid}`,
      className: [turn && 'is-turn', options.selected === pid && 'is-highlighted'].filter(Boolean).join(' '),
      title: p.name,
      subtitle: p.team === 'players' ? 'Grupo' : 'Oponente',
      media: portrait(row, { size: 'sm', decorative: true }),
      badges: [
        badge(status.label, status.tone, { testid: `combat-state-${pid}` }),
        turn ? badge('Turno atual', 'success') : null,
        !RPG.ui.combatSession.isHuman(state, pid) ? badge('Sistema', 'info')
          : state.options && state.options.master && p.controller === 'ai' ? badge('Mestre', 'warn') : badge('Jogador', 'muted'),
      ].filter(Boolean),
      body,
    });
  }

  function participants(ctx, state, options) {
    const { h } = RPG.ui.dom;
    const ids = state.order.filter((id) => state.participants[id]);
    return h('section', { class: 'block', testid: 'combat-participants' },
      h('h2', null, 'Combatentes'),
      h('div', { class: 'grid' }, ids.map((id) => participantCard(ctx, state, id, options))));
  }

  function initiative(state, currentPid) {
    const { h } = RPG.ui.dom;
    const dice = (pid) => {
      const rolls = state.rolls.filter((r) => r.pid === pid && /iniciativa/i.test(r.context));
      const last = rolls[rolls.length - 1];
      return last ? `d20: ${RPG.ui.diceLogic.diceList(last.dice).map((d) => d.value).join(', ')}` : '';
    };
    return h('section', { class: 'block', testid: 'combat-initiative' },
      h('h2', null, 'Ordem de iniciativa'),
      h('ol', { class: 'initiative' }, state.order.map((pid, index) => {
        const p = state.participants[pid];
        return h('li', {
          class: [pid === currentPid && 'is-turn', p.status === 'dead' && 'is-dead'],
          testid: `initiative-${pid}`, 'aria-current': pid === currentPid ? 'true' : null,
        },
        h('span', { class: 'initiative-position' }, `${index + 1}º`),
        h('span', { class: 'initiative-name' }, p.name,
          h('small', { class: 'muted' }, [dice(pid), p.status !== 'ok' ? RPG.ui.format.status(p.status).label : null,
            pid === currentPid ? 'turno atual' : null].filter(Boolean).join(' · '))),
        h('strong', null, RPG.ui.format.known(p.initiative.total)));
      })));
  }

  function history(ctx, state) {
    const { h } = RPG.ui.dom;
    const entries = state.log.slice().reverse();
    const rolls = state.rolls.slice().reverse();
    const name = (pid) => (state.participants[pid] ? state.participants[pid].name : '');
    return h('section', { class: 'block', testid: 'combat-history' },
      h('h2', null, 'Histórico do combate'),
      h('p', { class: 'muted' }, 'Mais recentes primeiro.'),
      h('ol', { class: 'combat-log', testid: 'combat-log', tabindex: '0', 'aria-label': 'Histórico do combate' },
        entries.map((e) => h('li', { class: `log-${e.action_type}` },
          h('small', { class: 'muted' }, `Rodada ${e.round}`), h('span', null, e.text)))),
      RPG.ui.components.disclosure(ctx.state, 'rolls', 'combat-rolls-toggle', `Rolagens (${rolls.length})`,
        h('ol', { class: 'combat-log', testid: 'combat-rolls' }, rolls.map((r) => h('li', null,
          h('small', { class: 'muted' }, [name(r.pid), r.context].filter(Boolean).join(' · ')),
          h('span', null, `${r.expression} [${RPG.ui.diceLogic.diceList(r.dice).map((d) => d.value).join(', ')}] = ${r.total}`))))));
  }

  (RPG.ui = RPG.ui || {}).combatPanels = { current, turnEconomy, participants, initiative, history };
})(globalThis.RPG = globalThis.RPG || {});
