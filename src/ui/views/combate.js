(function (RPG) {
  'use strict';

  // Tela de combate: preparacao, tabuleiro, turnos e resultado. Toda regra e do motor.

  const ENDED = ['victory', 'defeat'];
  const POTION = [
    { id: 'auto', label: 'Automático: o Orc bebe a poção depois de sofrer dano de fogo' },
    { id: 'start', label: 'Orc começa sob a poção de resistência a fogo (a poção é consumida)' },
    { id: 'never', label: 'Orc não usa a poção' },
  ];

  const session = () => RPG.ui.combatSession;

  function later(run) {
    const timer = globalThis.setTimeout(run, 0);
    if (timer && typeof timer.unref === 'function') timer.unref();
  }

  const focusLater = (testid) => later(() => {
    const el = RPG.ui.dom.byTestId(globalThis.document.body, testid);
    if (el) RPG.ui.dom.focus(el);
  });

  // ---------- preparacao ----------

  function setupState(ctx) {
    const rows = RPG.ui.model.characters(ctx.db);
    const players = rows.filter((r) => r.controller === 'player');
    const enemies = rows.filter((r) => r.controller !== 'player');
    if (!ctx.state.setup) {
      const enemy = enemies.find((r) => r.in_default_encounter) || enemies[0];
      const fixed = ctx.seed();
      ctx.state.setup = {
        players: players.filter((r) => r.in_default_encounter).map((r) => r.id),
        enemy: enemy ? enemy.id : null,
        mode: 'player', // 'player': joga o grupo; 'master': joga todos, inclusive o oponente
        potion: 'auto',
        seed: fixed === null ? '' : String(fixed),
      };
    }
    const setup = ctx.state.setup;
    setup.players = setup.players.filter((id) => players.some((p) => p.id === id));
    return { players, enemies, setup };
  }

  function configFor(ctx, setup) {
    const map = ctx.db.maps[0];
    return {
      name: `Encontro: ${map.name}`,
      map_id: map.id,
      participants: [
        ...setup.players.map((id) => ({ character_id: id, team: 'players' })),
        ...(setup.enemy ? [{ character_id: setup.enemy, team: 'enemies' }] : []),
      ],
      options: { npcPotion: setup.potion, master: setup.mode === 'master' },
    };
  }

  async function restore(ctx, ids) {
    const result = session().restoreAll(ctx.store.db(), ids);
    if (!ctx.toast.result(result)) return false;
    const saved = await ctx.store.replace(result.db, 'restore');
    if (!saved.ok && ctx.store.status() !== 'error') return ctx.toast.result(saved);
    ctx.toast.success('Participantes preparados para uma nova luta.');
    return true;
  }

  async function startCombat(ctx) {
    const { setup } = setupState(ctx);
    const raw = String(setup.seed).trim();
    if (raw && !Number.isInteger(Number(raw))) {
      ctx.toast.error('A semente precisa ser um número inteiro.');
      return;
    }
    const seed = raw ? Number(raw) : ctx.newSeed();
    const result = RPG.combat.engine.start(configFor(ctx, setup), ctx.store.db(), { seed });
    if (!ctx.toast.result(result)) return;
    Object.assign(ctx.state, { prep: false, sel: null, message: null, inspect: null, logSize: 0, pendingId: null });
    await session().save(ctx.store, result.state);
  }

  function preparation(ctx) {
    const { h } = RPG.ui.dom;
    const { card, option, button, portrait, badge } = RPG.ui.components;
    const { players, enemies, setup } = setupState(ctx);
    const selected = [...setup.players, setup.enemy].filter(Boolean);
    const map = ctx.db.maps[0];
    const notReady = [];

    const fighter = (row, control) => {
      const s = RPG.ui.model.summary(ctx.db, row.id);
      const issues = session().readiness(ctx.db, row.id);
      const chosen = selected.includes(row.id);
      if (chosen && issues.length) notReady.push({ row, issues });
      return card({
        testid: `setup-card-${row.id}`,
        className: chosen ? 'is-highlighted' : null,
        title: row.name,
        subtitle: `${RPG.ui.model.subtitle(s)} · ${s.hp.current}/${s.hp.max} PV · CA ${s.ac}`,
        media: portrait(row, { size: 'sm', decorative: true }),
        badges: [issues.length ? badge('Precisa de preparação', 'warn') : badge('Inteiro', 'success')],
        body: [
          control,
          issues.length ? h('ul', { class: 'log', testid: `setup-issues-${row.id}` },
            issues.map((i) => h('li', { class: 'reason' }, i))) : null,
        ],
      });
    };

    const playerCards = players.map((row) => fighter(row, option({
      testid: `setup-player-${row.id}`, label: 'Participa', checked: setup.players.includes(row.id),
      onChange: (on) => {
        setup.players = on ? [...new Set([...setup.players, row.id])] : setup.players.filter((id) => id !== row.id);
        ctx.refresh();
      },
    })));
    const enemyCards = enemies.map((row) => fighter(row, option({
      type: 'radio', name: 'setup-enemy', testid: `setup-enemy-${row.id}`, label: 'Oponente deste combate',
      checked: setup.enemy === row.id,
      onChange: (on) => { if (on) { setup.enemy = row.id; ctx.refresh(); } },
    })));

    const trial = RPG.combat.engine.start(configFor(ctx, setup), ctx.db, { seed: 1 });

    return h('div', { class: 'view', testid: 'combat-setup' },
      h('section', { class: 'block' }, h('h2', null, 'Grupo'), h('div', { class: 'grid' }, playerCards)),
      h('section', { class: 'block' }, h('h2', null, 'Oponente'), h('div', { class: 'grid' }, enemyCards)),
      h('section', { class: 'panel stack', testid: 'setup-mode' },
        h('h2', null, 'Quem joga'),
        h('div', { class: 'options-row' },
          option({
            type: 'radio', name: 'setup-mode', testid: 'setup-mode-player', label: 'Jogar como jogador',
            description: 'Você controla o grupo. O sistema joga o turno do oponente.',
            checked: setup.mode !== 'master', onChange: (on) => { if (on) { setup.mode = 'player'; ctx.refresh(); } },
          }),
          option({
            type: 'radio', name: 'setup-mode', testid: 'setup-mode-master', label: 'Jogar como mestre',
            description: 'Você controla todos os combatentes, inclusive o oponente (NPC). O sistema não joga nenhum turno.',
            checked: setup.mode === 'master', onChange: (on) => { if (on) { setup.mode = 'master'; ctx.refresh(); } },
          }))),
      h('section', { class: 'panel stack' },
        h('h2', null, 'Opções'),
        h('p', { class: 'muted' }, `Mapa: ${map.name} (${map.width} × ${map.height} quadrados). ${map.description}`),
        h('div', { class: 'field' },
          h('label', { for: 'setup-potion' }, 'Poção de resistência do oponente'),
          h('select', {
            id: 'setup-potion', testid: 'setup-potion', value: setup.potion,
            onChange: (event) => { setup.potion = event.target.value; ctx.refresh(); },
          }, POTION.map((p) => h('option', { value: p.id }, p.label))),
          setup.mode === 'master' && setup.potion === 'auto'
            ? h('small', { class: 'muted', testid: 'setup-potion-master' }, 'No modo mestre, "Automático" não faz nada: o oponente só bebe a poção se você usar o item.') : null),
        h('div', { class: 'field field-narrow' },
          h('label', { for: 'setup-seed' }, 'Semente dos dados (vazio = aleatória)'),
          h('input', {
            id: 'setup-seed', testid: 'setup-seed', type: 'number', inputmode: 'numeric', step: 1, value: setup.seed,
            onInput: (event) => { setup.seed = event.target.value; },
          })),
        notReady.length ? h('div', { class: 'notice tone-warn stack', testid: 'setup-not-ready' },
          h('strong', null, 'Há participantes que não estão inteiros:'),
          h('ul', { class: 'log' }, notReady.map((n) => h('li', null, `${n.row.name}: ${n.issues.join(' ')}`))),
          h('p', null, '"Preparar para nova luta" é um recurso de simulação deste MVP, não uma regra do SRD: devolve PV, condição e recursos sem mudar nível, escolhas ou inventário; monstros voltam ao estado inicial.'),
          h('div', { class: 'card-actions' }, button({
            label: 'Preparar para nova luta', testid: 'setup-restore',
            onClick: () => restore(ctx, notReady.map((n) => n.row.id)),
          }))) : null,
        h('div', { class: 'card-actions' }, button({
          label: 'Iniciar combate', testid: 'combat-start', variant: 'primary',
          disabledReason: trial.ok ? null : trial.reason, onClick: () => startCombat(ctx),
        }))));
  }

  // ---------- combate ----------

  async function send(ctx, intent) {
    if (ctx.state.rolling) return; // lancando os dados da acao anterior
    const row = session().activeRow(ctx.store.db());
    if (!row) return;
    const result = RPG.combat.engine.dispatch(row.state, intent);
    if (!result.ok) {
      ctx.state.message = { tone: 'danger', text: result.reason };
      ctx.refresh();
      return;
    }
    // O motor ja decidiu. Antes de mostrar o resultado no tabuleiro: o golpe (animacao e som) e o
    // lancamento dos dados de acerto e dano.
    const fx = RPG.ui.slash.fromAttack(row.state, result);
    const planned = RPG.ui.table.enabled() ? RPG.ui.combatRoll.plan(row.state, result) : null;
    if (fx || planned) {
      ctx.state.rolling = true;
      try {
        if (fx) await RPG.ui.slash.swing(fx);
        // O impacto (acerto, crítico ou erro) aparece junto do resultado do d20; se este envio não traz
        // o d20 para lançar (ex.: veio depois de uma decisão), aparece logo depois do corte.
        const d20 = planned && planned.steps.some((step) => step.id === 'attack');
        if (fx && d20) {
          planned.onResult = (step) => {
            if (step.id === 'attack') RPG.ui.slash.impact(fx);
          };
        } else if (fx) {
          await RPG.ui.slash.impact(fx);
        }
        if (planned) await RPG.ui.combatRoll.run(planned);
      } finally {
        ctx.state.rolling = false;
      }
    }
    ctx.state.message = null;
    ctx.state.sel = null;
    await session().save(ctx.store, result.state);
  }

  function say(ctx, tone, text) {
    ctx.state.message = { tone, text };
    ctx.refresh();
  }

  function view(ctx, state) {
    const current = RPG.combat.engine.current(state);
    const owner = current ? state.participants[current] : null;
    const pending = state.status === 'active' ? state.pending : null;
    const pendingOwner = pending ? state.participants[pending.pid] : null;
    const myTurn = state.status === 'active' && !pending && Boolean(owner) && session().isHuman(state, current);
    const actions = myTurn ? RPG.combat.engine.legalActions(state, current) : [];
    const sel = ctx.state.sel;
    const selected = sel ? actions.find((a) => a.id === sel.actionId && a.enabled) || null : null;
    return {
      state, current, owner, pending, pendingOwner, myTurn, actions, selected,
      move: actions.find((a) => a.id === 'move') || null,
    };
  }

  function toggleTarget(ctx, action, pid) {
    const sel = ctx.state.sel;
    const limit = session().targetLimit(action, sel);
    let targets;
    if (sel.targets.includes(pid)) targets = limit === 1 ? [pid] : sel.targets.filter((t) => t !== pid);
    else if (limit === 1) targets = [pid];
    else if (sel.targets.length < limit) targets = [...sel.targets, pid];
    else {
      say(ctx, 'danger', `No máximo ${limit} alvo(s). Desmarque um para trocar.`);
      return;
    }
    ctx.state.sel = { ...sel, targets, cure: [] };
    ctx.state.message = null;
    ctx.refresh();
  }

  function inspect(ctx, v, pid) {
    const name = v.state.participants[pid].name;
    ctx.state.inspect = pid;
    if (!v.myTurn || pid === v.current) {
      say(ctx, 'info', `${name} selecionado: veja o cartão em Combatentes.`);
      return;
    }
    const attacks = v.actions.filter((a) => a.group === 'attack');
    const reaching = attacks.filter((a) => a.enabled && a.targeting.validTargets.includes(pid)).map((a) => a.label);
    const why = attacks.map((a) => a.targeting.invalidTargets.find((t) => t.pid === pid)).find(Boolean);
    say(ctx, 'info', reaching.length
      ? `${name} está ao alcance de: ${reaching.join(', ')}.`
      : `${name}: nenhum ataque disponível agora.${why ? ` ${why.reason}` : ''}`);
  }

  function onCell(ctx, v, x, y) {
    const { state } = v;
    const here = Object.values(state.participants)
      .filter((p) => p.x === x && p.y === y && p.status !== 'fled')
      .sort((a, b) => Number(a.status === 'dead') - Number(b.status === 'dead'));
    if (v.pending) {
      const cellChoice = v.pending.options.some((o) => String(o.id).startsWith('cell:'));
      if (cellChoice && session().isHuman(v.state, v.pending.pid)) {
        return send(ctx, { type: 'resolve', pid: v.pending.pid, decisionId: v.pending.id, choice: `cell:${x}:${y}` });
      }
      return here.length ? inspect(ctx, v, here[0].id) : say(ctx, 'info', 'Há uma decisão pendente.');
    }
    if (!v.myTurn) {
      return here.length ? inspect(ctx, v, here[0].id) : say(ctx, 'info', 'Aguarde a vez de um personagem seu.');
    }
    const action = v.selected;
    if (action && action.targeting.kind === 'area') {
      const direction = { x: x - v.owner.x, y: y - v.owner.y };
      if (!direction.x && !direction.y) return say(ctx, 'info', 'Escolha um quadrado fora da sua posição.');
      // O motor aproxima qualquer vetor para uma das 8 direcoes.
      ctx.state.sel = { ...ctx.state.sel, direction };
      ctx.state.message = null;
      return ctx.refresh();
    }
    if (action && action.targeting.kind === 'creature') {
      if (!here.length) return say(ctx, 'info', 'Escolha um alvo destacado ou cancele a ação para mover.');
      const valid = here.find((p) => action.targeting.validTargets.includes(p.id));
      if (valid) return toggleTarget(ctx, action, valid.id);
      const invalid = action.targeting.invalidTargets.find((t) => t.pid === here[0].id);
      return say(ctx, 'danger', `${here[0].name}: ${invalid ? invalid.reason : 'alvo inválido.'}`);
    }
    if (here.some((p) => p.status !== 'dead')) return inspect(ctx, v, here[0].id);
    if (action) return say(ctx, 'info', 'Cancele a ação escolhida para mover.');
    // Destino fora do alcance tambem vai ao motor, que explica a recusa.
    return send(ctx, { type: 'move', pid: v.current, to: { x, y } });
  }

  function highlights(ctx, v) {
    const { state, selected } = v;
    const reach = new Map();
    const targets = new Set();
    const chosen = new Set(selected && ctx.state.sel ? ctx.state.sel.targets : []);
    const area = new Set();
    const { key } = RPG.ui.combatBoard;
    if (v.pending && session().isHuman(state, v.pending.pid) && v.pending.context.cells) {
      for (const c of v.pending.context.cells) reach.set(key(c.x, c.y), c.cost);
    } else if (v.myTurn && !selected && v.move && v.move.enabled) {
      for (const c of v.move.cells) reach.set(key(c.x, c.y), c.cost);
    }
    if (selected && selected.targeting.kind === 'creature') {
      for (const id of selected.targeting.validTargets) targets.add(id);
    } else if (!selected) {
      for (const a of v.actions) {
        if (a.group === 'attack' && a.enabled) for (const id of a.targeting.validTargets) targets.add(id);
      }
    }
    if (selected && selected.targeting.kind === 'area' && ctx.state.sel.direction) {
      const shape = selected.targeting.shapes.find((s) => s.id === ctx.state.sel.shape);
      if (shape) {
        for (const c of RPG.combat.grid.areaCells(state, v.current, shape, ctx.state.sel.direction)) area.add(key(c.x, c.y));
      }
    }
    return { reach, targets, chosen, area };
  }

  function statusBar(ctx, v) {
    const { h } = RPG.ui.dom;
    const { button, badge, option } = RPG.ui.components;
    const { state } = v;
    const { slash } = RPG.ui;
    const active = state.status === 'active';
    const system = active && Boolean(RPG.combat.ai.next(state));
    return h('div', { class: 'combat-status panel', testid: 'combat-status' },
      h('div', null,
        h('p', { class: 'combat-round', testid: 'combat-round' }, `Rodada ${state.round}`),
        h('p', { class: 'combat-turn', testid: 'combat-turn' },
          active ? `Turno de ${v.owner ? v.owner.name : '—'}` : 'Combate encerrado'),
        system ? badge('Vez do sistema…', 'info', { testid: 'combat-ai' }) : null,
        state.options && state.options.master ? badge('Modo mestre', 'warn', { testid: 'combat-master' }) : null),
      slash.supported() ? h('div', { class: 'combat-fx', testid: 'combat-fx' },
        slash.canAnimate() ? option({
          type: 'checkbox', name: 'fx-animation', testid: 'combat-fx-animation', label: 'Animação do golpe',
          checked: slash.animationOn(), onChange: (on) => { slash.setAnimation(on); ctx.refresh(); },
        }) : null,
        slash.canSound() ? option({
          type: 'checkbox', name: 'fx-sound', testid: 'combat-fx-sound', label: 'Som do golpe',
          checked: slash.soundOn(), onChange: (on) => { slash.setSound(on); ctx.refresh(); },
        }) : null) : null,
      active ? button({
        label: 'Abandonar combate', testid: 'combat-abandon', variant: 'danger',
        onClick: async () => {
          const sure = await ctx.modal.confirm({
            title: 'Abandonar o combate?', testid: 'confirm-abandon', confirmLabel: 'Abandonar', danger: true,
            message: 'O encontro termina sem resultado: os personagens ficam como estavam antes dele.',
          });
          if (!sure) return;
          ctx.state.prep = true;
          ctx.state.sel = null;
          await ctx.store.replace(session().abandon(ctx.store.db(), state.id), 'combat');
        },
      }) : null);
  }

  function result(ctx, state) {
    const { h } = RPG.ui.dom;
    const { button } = RPG.ui.components;
    const victory = state.status === 'victory';
    const ids = Object.keys(state.participants);
    return h('section', { class: ['panel', 'stack', 'result', victory ? 'is-victory' : 'is-defeat'], testid: 'combat-result', role: 'status' },
      h('h2', { testid: 'combat-outcome' }, victory ? 'Vitória!' : 'Derrota'),
      h('p', null, victory ? 'Todos os inimigos foram derrotados.' : 'O grupo não pode mais lutar.',
        ' PV, condições, recursos e itens foram gravados nos personagens.'),
      h('ul', { class: 'log' }, ids.map((id) => {
        const p = state.participants[id];
        const row = RPG.ui.format.find(ctx.db, 'characters', id);
        return h('li', null, `${p.name}: ${RPG.ui.format.status(p.status).label}, ${p.hp}/${p.max_hp} PV`
          + `${row && p.team === 'players' ? ` · ${row.experience} XP` : ''}`);
      })),
      h('p', { class: 'muted' }, '"Preparar para nova luta" é um recurso de simulação, não uma regra do SRD.'),
      h('div', { class: 'card-actions' },
        button({
          label: 'Preparar para nova luta', testid: 'result-restore', variant: 'primary',
          onClick: async () => {
            ctx.state.prep = true;
            if (!await restore(ctx, ids)) ctx.refresh();
          },
        }),
        button({
          label: 'Montar novo combate', testid: 'result-new',
          onClick: () => { ctx.state.prep = true; ctx.refresh(); },
        })));
  }

  function battle(ctx, state) {
    const { h } = RPG.ui.dom;
    const { combatBoard, combatPanels, combatControls } = RPG.ui;
    const stamp = `${state.id}:${state.seq}`;
    if (ctx.state.stamp !== stamp) {
      ctx.state.stamp = stamp;
      ctx.state.sel = null;
      ctx.state.message = null;
    }
    announce(ctx, state);
    const v = view(ctx, state);
    const marks = highlights(ctx, v);
    const actor = state.participants[v.current] || state.participants[state.order[0]];
    if (!ctx.state.cursor || ctx.state.cursorTurn !== `${state.round}:${v.current}`) {
      ctx.state.cursor = { x: actor.x, y: actor.y };
      ctx.state.cursorTurn = `${state.round}:${v.current}`;
    }

    if (v.pending && ctx.state.pendingId !== v.pending.id) {
      ctx.state.pendingId = v.pending.id;
      const first = v.pending.options.find((o) => !String(o.id).startsWith('cell:'));
      if (first && session().isHuman(state, v.pending.pid)) focusLater(`pending-option-${combatControls.testId(first.id)}`);
    }

    const board = combatBoard.render({
      state, db: ctx.db, cursor: ctx.state.cursor, current: v.current, selected: ctx.state.inspect,
      ...marks,
      onCursor: (x, y) => { ctx.state.cursor = { x, y }; },
      onCell: (x, y) => onCell(ctx, v, x, y),
    });

    const config = v.selected ? combatControls.configure(v.selected, {
      state,
      selection: ctx.state.sel,
      change: (patch) => {
        const next = { ...ctx.state.sel, ...patch };
        if (v.selected.targeting.kind === 'creature') {
          next.targets = next.targets.slice(0, session().targetLimit(v.selected, next));
        }
        ctx.state.sel = next;
        ctx.state.message = null;
        ctx.refresh();
      },
      toggleTarget: (pid) => toggleTarget(ctx, v.selected, pid),
      confirm: () => send(ctx, session().buildIntent(v.selected, ctx.state.sel)),
      cancel: () => {
        const id = combatControls.testId(ctx.state.sel.actionId);
        ctx.state.sel = null;
        ctx.refresh();
        focusLater(`action-${id}`);
      },
    }) : null;

    const pick = (action) => {
      ctx.state.message = null;
      if (action.id === 'move') {
        ctx.state.sel = null;
        say(ctx, 'info', `Escolha um quadrado destacado. ${action.description}`);
        return undefined;
      }
      if (session().isImmediate(action)) return send(ctx, session().buildIntent(action, combatControls.initialSelection(action)));
      ctx.state.sel = combatControls.initialSelection(action);
      ctx.refresh();
      focusLater('action-cancel');
      return undefined;
    };

    const message = ctx.state.message;
    return h('div', { class: 'view', testid: 'combat-battle' },
      statusBar(ctx, v),
      ENDED.includes(state.status) ? result(ctx, state) : null,
      v.pending ? combatControls.decision(state, (choice) => send(ctx, {
        type: 'resolve', pid: v.pending.pid, decisionId: v.pending.id, choice,
      })) : null,
      h('div', { class: 'combat-layout' },
        h('div', { class: 'combat-main' },
          board,
          h('div', { class: 'combat-message', 'aria-live': 'assertive' },
            message ? h('p', { class: ['notice', `tone-${message.tone}`], testid: 'combat-message' }, message.text) : null),
          config),
        h('div', { class: 'combat-side' },
          state.status !== 'active' ? null : h('section', { class: 'block' },
            h('h2', null, v.myTurn ? `Ações de ${v.owner.name}` : 'Ações'),
            v.myTurn ? [combatPanels.turnEconomy(state, v.current), combatControls.actionList(
              v.actions, ctx.state.sel && ctx.state.sel.actionId, pick)]
              : h('p', { class: 'muted', testid: 'combat-waiting' },
                v.pending ? 'Responda à decisão pendente para continuar.' : 'O sistema está jogando este turno.')),
          combatPanels.initiative(state, v.current))),
      combatPanels.participants(ctx, state, { current: v.current, selected: ctx.state.inspect }),
      combatPanels.history(ctx, state));
  }

  // Le em voz alta o que entrou no historico desde o ultimo desenho.
  function announce(ctx, state) {
    const seen = ctx.state.logOwner === state.id ? ctx.state.logSize || 0 : state.log.length;
    if (state.log.length > seen) {
      RPG.ui.rollCard.announce(state.log.slice(seen).slice(-6).map((e) => e.text).join(' '));
    }
    ctx.state.logOwner = state.id;
    ctx.state.logSize = state.log.length;
  }

  function render(ctx) {
    const { h } = RPG.ui.dom;
    const { pageHeader, emptyState } = RPG.ui.components;
    const header = pageHeader({
      title: 'Combate', nameEn: 'Combat', description: 'Iniciativa, turnos e movimentação no tabuleiro.',
    });
    if (!RPG.combat || !RPG.combat.engine) {
      return [header, emptyState({ testid: 'combat-unavailable', title: 'Motor de combate indisponível' })];
    }
    const active = session().activeRow(ctx.db);
    const latest = session().latestRow(ctx.db);
    let content;
    if (active) {
      ctx.state.prep = false;
      content = battle(ctx, active.state);
    } else if (latest && ENDED.includes(latest.state.status) && !ctx.state.prep) {
      content = battle(ctx, latest.state);
    } else {
      content = preparation(ctx);
    }
    const store = ctx.store;
    session().ensureAI({
      store,
      isActive: () => RPG.ui.app.store() === store
        && RPG.ui.router.parse(globalThis.window.location.hash).name === 'combate',
      onError: (reason) => ctx.toast.error(reason),
    });
    return [header, h('div', null, content)];
  }

  const ui = (RPG.ui = RPG.ui || {});
  (ui.views = ui.views || {}).combate = { render };
})(globalThis.RPG = globalThis.RPG || {});
