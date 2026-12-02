(function (RPG) {
  'use strict';

  // Acoes do turno (de legalActions), configuracao da acao escolhida e decisoes pendentes.
  const GROUPS = Object.freeze([
    ['attack', 'Ataques'], ['magic', 'Magias'], ['skill', 'Habilidades'], ['item', 'Itens'],
    ['movement', 'Movimento'], ['basic', 'Ações'], ['turn', 'Turno'],
  ]);
  const COST = Object.freeze({
    action: 'Ação', attack: 'Ataque', bonus_action: 'Ação Bônus', reaction: 'Reação', free: 'Livre',
    movement: 'Movimento', none: '',
  });
  const DECISION = Object.freeze({
    initiative_tie: 'Empate de iniciativa', knockout: 'Nocautear?', opportunity_attack: 'Ataque de Oportunidade',
    on_hit: 'Ao acertar', heroic_inspiration: 'Inspiração Heroica', tactical_mind: 'Mente Tática',
    indomitable: 'Indomável', relentless_endurance: 'Resistência Implacável', mastery: 'Maestria em Armas',
    combat_prowess: 'Proeza em Combate', move_after: 'Movimento extra', parry: 'Aparar',
  });

  const testId = (id) => String(id).replace(/[^A-Za-z0-9_:.-]/g, '-');

  function actionList(actions, selectedId, onPick) {
    const { h } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    return h('div', { class: 'action-groups', testid: 'combat-actions' }, GROUPS.map(([group, title]) => {
      const list = actions.filter((a) => a.group === group);
      if (!list.length) return null;
      return h('section', { class: 'action-group', testid: `actions-${group}` },
        h('h3', null, title),
        h('div', { class: 'action-grid' }, list.map((action) => button({
          label: COST[action.cost] ? `${action.label} · ${COST[action.cost]}` : action.label,
          testid: `action-${testId(action.id)}`,
          ariaPressed: RPG.ui.combatSession.isImmediate(action) || action.id === 'move'
            ? undefined : action.id === selectedId,
          variant: action.group === 'turn' ? 'primary' : null,
          disabledReason: action.enabled ? null : action.reason,
          onClick: () => onPick(action),
        }))));
    }));
  }

  // Escolhas iniciais ao selecionar uma acao.
  function initialSelection(action) {
    const selection = { actionId: action.id, targets: [], cure: [], amount: '' };
    const valid = action.targeting.validTargets;
    if (action.targeting.kind === 'creature' && valid.length === 1) selection.targets = valid.slice();
    if ((action.slotOptions || []).length) selection.slot = action.slotOptions[0].id;
    if (action.targeting.kind === 'area') selection.shape = action.targeting.shapes[0].id;
    if (action.optionKey === 'option' || action.optionKey === 'attackId' || action.optionKey === 'skill') {
      selection.option = action.optionList.length ? action.optionList[0].id : undefined;
    }
    return selection;
  }

  // Painel da acao escolhida. env: { state, selection, change(patch), toggleTarget(pid), confirm(), cancel() }
  function configure(action, env) {
    const { h } = RPG.ui.dom;
    const { button, option, segmented } = RPG.ui.components;
    const { state, selection, change } = env;
    const targeting = action.targeting;
    const name = (pid) => state.participants[pid].name;
    const parts = [h('p', { class: 'muted' }, action.description)];

    if ((action.slotOptions || []).length) {
      parts.push(h('div', { class: 'field field-narrow' },
        h('label', { for: 'config-slot' }, 'Como pagar a magia'),
        h('select', {
          id: 'config-slot', testid: 'config-slot', value: selection.slot,
          onChange: (event) => change({ slot: event.target.value, targets: selection.targets }),
        }, action.slotOptions.map((s) => h('option', { value: s.id }, `${s.label} · até ${s.maxTargets} alvo(s)`)))));
    }

    if (targeting.kind === 'creature') {
      const limit = RPG.ui.combatSession.targetLimit(action, selection);
      parts.push(h('fieldset', null,
        h('legend', null, `Alvo (${selection.targets.length} de ${limit}) — escolha aqui ou no tabuleiro`),
        h('div', { class: 'option-grid' },
          targeting.validTargets.map((pid) => option({
            type: limit === 1 ? 'radio' : 'checkbox', name: 'config-target', testid: `target-${pid}`,
            label: name(pid), description: `${state.participants[pid].hp} de ${state.participants[pid].max_hp} PV`,
            checked: selection.targets.includes(pid), onChange: () => env.toggleTarget(pid),
          })),
          targeting.invalidTargets.map(({ pid, reason }) => option({
            testid: `target-${pid}`, label: name(pid), checked: false, disabledReason: reason, onChange: () => {},
          })))));
    }

    if (targeting.kind === 'area') {
      parts.push(
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Forma'),
          segmented({
            label: 'Forma da área', testid: 'config-shape', value: selection.shape,
            options: targeting.shapes.map((s) => ({ id: s.id, label: s.label })),
            onChange: (shape) => change({ shape }),
          })),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Direção — escolha aqui ou toque em um quadrado'),
          h('div', { class: 'compass' }, ['nw', 'n', 'ne', 'w', null, 'e', 'sw', 's', 'se'].map((id) => {
            if (!id) return h('span', { 'aria-hidden': 'true' });
            const d = targeting.directions.find((x) => x.id === id);
            return button({
              label: d.label, testid: `direction-${id}`,
              ariaPressed: Boolean(selection.direction) && selection.direction.x === d.x && selection.direction.y === d.y,
              onClick: () => change({ direction: { x: d.x, y: d.y } }),
            });
          }))));
    }

    if (action.optionKey === 'cure') {
      const target = selection.targets[0];
      const available = (action.cureByTarget && action.cureByTarget[target]) || [];
      parts.push(h('div', { class: 'field field-narrow' },
        h('label', { for: 'config-amount' }, `PV a curar (reserva: ${action.amountRange.max})`),
        h('input', {
          id: 'config-amount', testid: 'config-amount', type: 'number', inputmode: 'numeric',
          min: action.amountRange.min, max: action.amountRange.max, step: 1, value: selection.amount,
          onInput: (event) => { selection.amount = event.target.value; },
          onChange: (event) => change({ amount: event.target.value }),
        })));
      const cures = action.optionList.filter((o) => available.includes(o.id));
      if (cures.length) {
        parts.push(h('div', { class: 'option-grid' }, cures.map((c) => option({
          testid: `config-cure-${c.id}`, label: c.label, checked: selection.cure.includes(c.id),
          onChange: (on) => change({ cure: on ? [...selection.cure, c.id] : selection.cure.filter((x) => x !== c.id) }),
        }))));
      }
    } else if ((action.optionList || []).length) {
      const mode = action.optionKey === 'mode';
      const choices = mode ? [{ id: '', label: 'Automático (pela distância)' }, ...action.optionList]
        : action.optionList;
      // Remocao de condicao: so as presentes no alvo, conforme o motor informou.
      const target = selection.targets[0];
      const byTarget = action.optionsByTarget && target ? action.optionsByTarget[target] : null;
      const list = byTarget ? choices.filter((c) => byTarget.includes(c.id)) : choices;
      parts.push(h('div', { class: 'field field-narrow' },
        h('label', { for: 'config-option' }, mode ? 'Modo do ataque' : 'Opção'),
        h('select', {
          id: 'config-option', testid: 'config-option', value: selection.option || '',
          onChange: (event) => change({ option: event.target.value || undefined }),
        }, list.map((c) => h('option', { value: c.id }, c.label)))));
    }

    const intent = RPG.ui.combatSession.buildIntent(action, selection);
    // O motor e puro: perguntar a ele (sem aplicar) da o motivo exato do bloqueio.
    const trial = RPG.combat.engine.dispatch(state, intent);
    let missing = null;
    if (targeting.kind === 'area' && !selection.direction) missing = 'Escolha a direção.';
    else if (targeting.kind === 'creature' && !selection.targets.length) missing = 'Escolha o alvo.';
    const reason = missing || (trial.ok ? null : trial.reason);

    return h('section', { class: 'panel stack config', testid: 'action-config' },
      h('h3', { testid: 'config-title' }, action.label),
      parts,
      h('div', { class: 'card-actions' },
        button({
          label: 'Confirmar', testid: 'action-confirm', variant: 'primary', disabledReason: reason,
          onClick: env.confirm,
        }),
        button({ label: 'Cancelar', testid: 'action-cancel', variant: 'ghost', onClick: env.cancel })));
  }

  // Decisao pendente. onChoose(choiceId); opcoes "cell:x:y" sao escolhidas no tabuleiro.
  function decision(state, onChoose) {
    const { h } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const pending = state.pending;
    const owner = state.participants[pending.pid];
    const system = Boolean(owner) && !RPG.ui.combatSession.isHuman(state, pending.pid);
    const cells = pending.options.filter((o) => String(o.id).startsWith('cell:'));
    const others = pending.options.filter((o) => !String(o.id).startsWith('cell:'));
    return h('section', {
      class: 'panel stack decision', testid: 'pending-panel', role: 'region', 'aria-labelledby': 'pending-title',
    },
    h('h2', { id: 'pending-title' }, `Decisão: ${DECISION[pending.type] || pending.type}`),
    h('p', { testid: 'pending-prompt' }, pending.prompt),
    system ? h('p', { class: 'muted', role: 'status' }, 'O sistema está decidindo…') : [
      cells.length ? h('p', { class: 'notice tone-info' },
        'Escolha um quadrado destacado no tabuleiro, ou recuse abaixo.') : null,
      h('div', { class: 'card-actions' }, others.map((o, index) => h('div', { class: 'decision-option' },
        button({
          label: o.label, testid: `pending-option-${testId(o.id)}`, variant: index === 0 ? null : 'primary',
          onClick: () => onChoose(o.id),
        }),
        o.description ? h('small', { class: 'muted' }, o.description) : null))),
    ]);
  }

  (RPG.ui = RPG.ui || {}).combatControls = { actionList, configure, decision, initialSelection, testId, DECISION };
})(globalThis.RPG = globalThis.RPG || {});
