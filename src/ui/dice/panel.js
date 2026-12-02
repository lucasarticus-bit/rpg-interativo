(function (RPG) {
  'use strict';

  // Rolador de dados: painel lateral disponivel em todas as telas.
  let panel = null;
  let content = null;
  let announcer = null; // anuncia o total para leitores de tela
  let context = null; // { store, seed(), onToggle(open) }
  let form = null;
  let outcome = null; // { result } | { error }
  let rng = null;
  let sequence = 0; // ids do historico
  let rollSeq = 0; // rolagem em andamento na mesa de dados
  let returnFocus = null;

  const logic = () => RPG.ui.diceLogic;

  function mount(container, options) {
    const { h } = RPG.ui.dom;
    context = options;
    form = logic().defaults();
    outcome = null;
    rng = null;
    returnFocus = null;
    content = h('div', { class: 'dice-content' });
    announcer = h('p', { class: 'sr-only', 'aria-live': 'polite', testid: 'dice-announcer' });
    panel = h('aside', {
      class: 'dice-panel', id: 'rolador', testid: 'dice-panel', hidden: true,
      role: 'dialog', 'aria-labelledby': 'rolador-titulo',
      onKeydown: (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
        }
      },
    },
    h('header', { class: 'dice-header' },
      h('h2', { id: 'rolador-titulo' }, 'Rolador de dados'),
      RPG.ui.components.button({
        label: 'Fechar rolador', testid: 'dice-close', icon: 'close', iconOnly: true, variant: 'ghost',
        onClick: close,
      })),
    content, announcer);
    container.appendChild(panel);
    return panel;
  }

  const isOpen = () => Boolean(panel) && !panel.hasAttribute('hidden');

  function set(patch) {
    form = logic().change(form, patch);
    outcome = null;
    rollSeq += 1;
    draw();
  }

  // preset: { sides, count, modifier, mode, characterId, label }
  function open(preset) {
    if (!panel) return;
    const wasOpen = isOpen();
    if (preset) {
      const base = { ...logic().defaults(), characterId: form.characterId };
      form = logic().change(base, preset);
      outcome = null;
    }
    if (!wasOpen) returnFocus = globalThis.document.activeElement;
    panel.removeAttribute('hidden');
    draw();
    context.onToggle(true);
    RPG.ui.dom.focus(RPG.ui.dom.byTestId(panel, preset ? 'dice-roll' : `dice-sides-d${form.sides}`));
  }

  function close() {
    if (!isOpen()) return;
    panel.setAttribute('hidden', '');
    context.onToggle(false);
    if (returnFocus && returnFocus.isConnected) RPG.ui.dom.focus(returnFocus);
    else RPG.ui.dom.focus(RPG.ui.dom.byTestId(globalThis.document.body, 'dice-open'));
  }

  const toggle = () => (isOpen() ? close() : open());

  // Depois de importar ou restaurar os dados.
  function reset() {
    if (!panel) return;
    form = logic().defaults();
    outcome = null;
    rollSeq += 1;
    refresh();
  }

  function refresh() {
    if (isOpen()) draw();
  }

  // Grava no historico um resultado (do rolador ou de outra tela).
  // meta: { context, characterId, encounterId }
  function save(result, meta) {
    sequence += 1;
    const now = new Date();
    const row = logic().record(result, {
      ...(meta || {}),
      id: `ui_roll_${now.getTime().toString(36)}_${sequence}_${Math.floor(Math.random() * 1e6).toString(36)}`,
      timestamp: now.toISOString(),
    });
    return context.store.update((draft) => {
      draft.dice_rolls = logic().appendRoll(draft.dice_rolls, row);
    }, 'dice');
  }

  // Rola o painel ate o resultado ficar visivel por inteiro.
  function reveal() {
    const region = RPG.ui.dom.byTestId(panel, 'dice-result');
    if (region && typeof region.scrollIntoView === 'function') region.scrollIntoView({ block: 'nearest' });
  }

  async function doRoll() {
    const ready = logic().available(RPG.core, form.mode);
    if (!ready.ok) {
      outcome = { error: ready.reason };
      draw();
      return;
    }
    if (!rng) rng = RPG.core.rng.seeded(context.seed());
    const rolled = logic().roll(form, { core: RPG.core, rng });
    if (!rolled.ok) {
      outcome = { error: rolled.reason };
      draw();
      return;
    }
    // O motor ja decidiu: a mesa de dados so mostra o lancamento (e o resultado aparece quando eles param).
    rollSeq += 1;
    const mine = rollSeq;
    const toss = RPG.ui.table.available(rolled.result.dice);
    const saving = save(rolled.result, { characterId: form.characterId, context: form.label || 'Rolador' });
    if (toss) {
      outcome = { pending: true };
      draw();
      await RPG.ui.table.throw(rolled.result.dice);
      // outra rolagem tomou a mesa, ou a pessoa mexeu no formulario enquanto os dados rolavam
      if (mine !== rollSeq || !outcome || !outcome.pending) return;
    }
    // stage: null = a mesa ja mostrou os dados; undefined = desenhar o dado simples.
    outcome = { result: rolled.result, stage: toss ? null : undefined };
    draw();
    RPG.ui.dom.replace(announcer, `${rolled.result.expression}: total ${rolled.result.total}`);
    reveal();
    const saved = await saving;
    // Falha de gravacao ja aparece no aviso fixo de salvamento; aqui so recusas.
    if (!saved.ok && context.store.status() !== 'error') RPG.ui.toast.result(saved);
  }

  function stepper(field, label, testid, limits, lockReason) {
    const { h } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const noteId = `${testid}-nota`;
    const step = (delta) => {
      const current = form[field] === '' ? NaN : Number(form[field]);
      const base = Number.isFinite(current) ? Math.trunc(current) : 0;
      set({ [field]: Math.min(limits.max, Math.max(limits.min, base + delta)) });
    };
    const stepButton = (delta, text, suffix) => button({
      label: text, testid: `${testid}-${suffix}`, className: 'btn-step',
      ariaLabel: `${delta < 0 ? 'Diminuir' : 'Aumentar'} ${label.toLowerCase()}`,
      lockedBy: lockReason ? noteId : null,
      onClick: () => step(delta),
    });
    return h('div', { class: 'field' },
      h('label', { for: testid }, label),
      h('div', { class: 'stepper' }, stepButton(-1, '−', 'minus'),
        h('input', {
          id: testid, testid, type: 'number', inputmode: 'numeric', step: 1, min: limits.min, max: limits.max,
          value: String(form[field]), disabled: lockReason ? true : null, 'aria-describedby': noteId,
          onInput: (event) => {
            form = { ...form, [field]: event.target.value };
            outcome = null;
          },
          onKeydown: (event) => (event.key === 'Enter' ? doRoll() : undefined),
        }),
        stepButton(1, '+', 'plus')),
      h('small', { class: lockReason ? 'reason' : 'muted', id: noteId }, lockReason || `De ${limits.min} a ${limits.max}.`));
  }

  function resultView() {
    const { h } = RPG.ui.dom;
    if (!outcome) return h('p', { class: 'muted' }, 'O resultado aparece aqui.');
    if (outcome.error) return h('p', { class: 'notice tone-danger', role: 'alert', testid: 'dice-error' }, outcome.error);
    if (outcome.pending) return h('p', { class: 'muted', testid: 'dice-pending' }, 'Lançando os dados…');
    const r = outcome.result;
    const flat = r.modifier ? `Modificador ${RPG.ui.format.signed(r.modifier)}` : 'Sem modificador';
    // O mesmo no de dados serve aos redesenhos seguintes: a animacao roda uma vez por rolagem.
    if (outcome.stage === undefined) outcome.stage = RPG.ui.components.diceStage(r.dice, { size: 56 });
    return h('div', { class: 'dice-outcome' },
      outcome.stage,
      h('p', { class: 'muted' }, r.expression, r.mode !== 'normal' ? ` · ${logic().MODE_LABELS[r.mode]}` : ''),
      RPG.ui.components.dieList(r.dice, 'dice-individual'),
      h('p', { class: 'muted' }, flat),
      h('p', { class: 'dice-total' }, h('span', null, 'Total'), h('strong', { testid: 'dice-total' }, r.total)),
      r.natural === 20 || r.natural === 1
        ? h('p', { class: ['badge', r.natural === 20 ? 'tone-success' : 'tone-danger'] }, `${r.natural} natural no d20`) : null);
  }

  function historyView(db) {
    const { h } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const rows = logic().history(db.dice_rolls, 20);
    const loose = (db.dice_rolls || []).some((r) => !r.encounter_id);
    const who = (id) => {
      const c = RPG.ui.format.find(db, 'characters', id);
      return c ? c.name : null;
    };
    return h('section', { class: 'dice-history' },
      h('h3', null, 'Histórico'),
      rows.length ? h('ol', { testid: 'dice-history' }, rows.map((row, index) => h('li', { testid: `dice-history-item-${index}` },
        h('div', { class: 'history-line' }, h('span', null, row.expression), h('strong', null, row.total)),
        h('small', { class: 'muted' },
          [
            logic().diceList(row.dice).map((d) => (d.dropped ? `(${d.value})` : d.value)).join(', '),
            row.context, who(row.character_id), RPG.ui.format.dateTime(row.timestamp),
          ].filter(Boolean).join(' · ')))))
        : h('p', { class: 'muted', testid: 'dice-history' }, 'Nenhuma rolagem registrada.'),
      button({
        label: 'Limpar rolagens avulsas', testid: 'dice-history-clear', variant: 'ghost',
        disabledReason: loose ? null : 'Não há rolagens avulsas para limpar.',
        onClick: async () => {
          const sure = await RPG.ui.modal.confirm({
            title: 'Limpar histórico?', testid: 'confirm-clear-rolls', confirmLabel: 'Limpar', danger: true,
            message: 'As rolagens feitas fora de combate serão apagadas.',
          });
          if (!sure) return;
          const saved = await context.store.update((draft) => {
            draft.dice_rolls = logic().clearLoose(draft.dice_rolls);
          }, 'dice');
          RPG.ui.toast.result(saved, 'Histórico limpo.');
          outcome = null;
          draw();
        },
      }));
  }

  function draw() {
    const { h, replace, keepFocus } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const { SIDES, MODES, MODE_LABELS, LIMITS } = logic();
    const db = context.store.db();
    if (!db) {
      replace(content, h('p', { class: 'muted' }, 'Carregando os dados…'));
      return;
    }
    if (form.characterId && !RPG.ui.format.find(db, 'characters', form.characterId)) {
      form = { ...form, characterId: null };
    }
    const ready = logic().available(RPG.core, form.mode);
    const modeLock = form.sides === 20 ? null : 'Vantagem e desvantagem valem só para o d20.';
    const countLock = form.mode === 'normal' ? null : 'Com vantagem ou desvantagem a rolagem usa um único d20.';

    keepFocus(content, () => replace(content,
      form.label ? h('p', { class: 'notice tone-info', testid: 'dice-label' }, `Rolando: ${form.label}`) : null,
      h('fieldset', null,
        h('legend', null, 'Dado'),
        h('div', { class: 'segmented segmented-dice' }, SIDES.map((sides) => button({
          label: `d${sides}`, testid: `dice-sides-d${sides}`, ariaPressed: form.sides === sides,
          onClick: () => set({ sides, label: null }),
        })))),
      h('div', { class: 'field-row' },
        stepper('count', 'Quantidade', 'dice-count', LIMITS.count, countLock),
        stepper('modifier', 'Modificador', 'dice-modifier', LIMITS.modifier, null)),
      h('fieldset', null,
        h('legend', null, 'Modo do d20'),
        h('div', { class: 'segmented' }, MODES.map((mode) => button({
          label: MODE_LABELS[mode], testid: `dice-mode-${mode}`, ariaPressed: form.mode === mode,
          lockedBy: modeLock && mode !== 'normal' ? 'dice-modo-nota' : null,
          onClick: () => set({ mode }),
        }))),
        modeLock ? h('small', { class: 'reason', id: 'dice-modo-nota', testid: 'dice-mode-reason' }, modeLock) : null),
      h('div', { class: 'field' },
        h('label', { for: 'dice-character' }, 'Quem rola'),
        h('select', {
          id: 'dice-character', testid: 'dice-character', value: form.characterId || '',
          onChange: (event) => { form = { ...form, characterId: event.target.value || null }; },
        },
        h('option', { value: '' }, 'Sem personagem'),
        RPG.ui.model.characters(db).map((c) => h('option', { value: c.id }, c.name)))),
      button({
        label: 'Rolar', testid: 'dice-roll', variant: 'primary', className: 'btn-block',
        disabledReason: ready.ok ? null : ready.reason, onClick: doRoll,
      }),
      RPG.ui.table.supported() ? RPG.ui.components.option({
        type: 'checkbox', name: 'dice-table', testid: 'dice-table-toggle',
        label: 'Lançar os dados na mesa', description: 'Os dados rolam na tela e o resultado aparece quando param.',
        checked: RPG.ui.table.enabled(),
        onChange: (on) => { RPG.ui.table.setEnabled(on); draw(); },
      }) : null,
      h('div', { class: 'dice-result', testid: 'dice-result' }, resultView()),
      historyView(db)));
  }

  (RPG.ui = RPG.ui || {}).diceRoller = { mount, open, close, toggle, refresh, reset, save, isOpen };
})(globalThis.RPG = globalThis.RPG || {});
