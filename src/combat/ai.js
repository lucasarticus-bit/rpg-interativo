(function (RPG) {
  'use strict';

  // IA dos NPCs (S-14): alvo mais proximo e com menos PV; usa o que alcancar o alvo.
  // Toda intencao e verificada pelo proprio motor antes de ser devolvida.
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});

  const valid = (state, intent) => intent && X.check(state, intent) === null;

  function targetsOf(state, pid) {
    const me = state.participants[pid];
    return Object.values(state.participants)
      .filter((t) => t.team !== me.team && X.conscious(t) && !X.charmedBy(state, pid, t.id)) // ignora quem esta com 0 PV
      .sort((a, b) => combat.grid.distance(me, a) - combat.grid.distance(me, b) || a.hp - b.hp
        || state.order.indexOf(a.id) - state.order.indexOf(b.id));
  }

  const average = (attack) => (attack.damage || []).reduce(
    (acc, d) => acc + (d.dice ? RPG.core.dice.average(d.dice) : 0) + (d.bonus || 0), 0);

  const byDamage = (list) => list.slice().sort((a, b) => average(b) - average(a));
  const meleeAttacks = (p) => byDamage((p.sheet.attacks || []).filter((a) => a.kind === 'melee'))
    .concat((p.sheet.attacks || []).filter((a) => a.kind === 'unarmed'));
  const rangedAttacks = (p) => byDamage((p.sheet.attacks || []).filter((a) => a.kind === 'ranged' || a.thrown));

  // Melhor ataque corpo a corpo possivel agora contra algum alvo.
  function meleeNow(state, pid, targets) {
    const me = state.participants[pid];
    for (const t of targets) {
      for (const attack of meleeAttacks(me)) {
        const intent = { type: 'attack', pid, attackId: attack.id, targetId: t.id, mode: 'melee' };
        if (valid(state, intent)) return intent;
      }
    }
    return null;
  }

  function rangedNow(state, pid, targets, onlyNormal) {
    const me = state.participants[pid];
    for (const t of targets) {
      for (const attack of rangedAttacks(me)) {
        const mode = attack.kind === 'ranged' ? 'ranged' : 'thrown';
        if (onlyNormal && combat.grid.distance(me, t) > attack.range.normal) continue;
        const intent = { type: 'attack', pid, attackId: attack.id, targetId: t.id, mode };
        if (valid(state, intent)) return intent;
      }
    }
    return null;
  }

  // Destino (dentro de budget) de onde o alvo fica ao alcance corpo a corpo.
  function meleeCell(state, pid, targets, budget) {
    const me = state.participants[pid];
    const reach = Math.max(...meleeAttacks(me)
      .filter((a) => X.weaponStock(me, a) === null || X.weaponStock(me, a) > 0)
      .map((a) => a.reach), 0);
    const cells = combat.grid.reachable(state, pid, { budget });
    for (const t of targets) {
      const options = cells.filter((c) => combat.grid.distance(c, t) <= reach && combat.grid.lineOfSight(state, c, t))
        .sort((a, b) => a.cost - b.cost || a.y - b.y || a.x - b.x);
      if (options.length) return options[0];
    }
    return null;
  }

  function rangedCell(state, pid, targets) {
    const me = state.participants[pid];
    const attack = rangedAttacks(me).find((a) => X.weaponStock(me, a) === null || X.weaponStock(me, a) > 0);
    if (!attack) return null;
    const cells = combat.grid.reachable(state, pid);
    for (const t of targets) {
      const options = cells.filter((c) => combat.grid.distance(c, t) <= attack.range.normal
        && combat.grid.distance(c, t) > RPG.core.rules.constants.ADJACENT_FEET
        && combat.grid.lineOfSight(state, c, t))
        .sort((a, b) => a.cost - b.cost || a.y - b.y || a.x - b.x);
      if (options.length) return options[0];
    }
    return null;
  }

  // Anda em direcao ao alvo, so quando isso realmente aproxima (evita vai e vem).
  function advance(state, pid, targets) {
    const near = RPG.core.rules.constants.ADJACENT_FEET;
    const me = state.participants[pid];
    if (targets.some((t) => combat.grid.distance(me, t) <= near)) return null;
    for (const t of targets) {
      const goal = X.approachPath(state, pid, t.id, near);
      if (!goal) continue;
      // Sem caminho ate o alvo, so vale chegar mais perto em linha reta.
      if (combat.grid.distance(goal, t) > near && combat.grid.distance(goal, t) >= combat.grid.distance(me, t)) continue;
      const path = X.affordablePath(state, pid, goal.path);
      if (!path.length) continue;
      const to = path[path.length - 1];
      const intent = { type: 'move', pid, to: { x: to.x, y: to.y } };
      if (valid(state, intent)) return intent;
    }
    return null;
  }

  const moveTo = (pid, cell) => (cell ? { type: 'move', pid, to: { x: cell.x, y: cell.y } } : null);

  function skillOfKind(p, kind) {
    return (p.sheet.skills || []).map((s) => X.activeSkill(p, s.skill_id)).find((s) => s && s.kind === kind) || null;
  }

  function turnIntent(state, pid) {
    const me = state.participants[pid];
    const targets = targetsOf(state, pid);
    if (!targets.length) return null;

    // 1. Pocao de resistencia depois de sofrer dano do tipo correspondente.
    if (state.options.npcPotion === 'auto' && me.turn.bonus_available) {
      const entry = X.resistancePotion(me);
      if (entry) {
        const effect = X.row('items', entry.item_id).effects.find((e) => e.type === 'resistance');
        if (me.damaged_by[effect.damage_type] && !X.resistances(state, pid).includes(effect.damage_type)) {
          const drink = { type: 'use_item', pid, inventoryId: entry.inventory_id, targetId: pid };
          if (valid(state, drink)) return drink;
        }
      }
    }

    // 2. Levantar e escapar.
    const stand = { type: 'stand_up', pid };
    if (X.has(state, pid, 'prone') && valid(state, stand)) return stand;

    const canAttack = X.attackReason(state, pid) === null;
    const rush = skillOfKind(me, 'dash');
    const rushIntent = rush ? { type: 'use_skill', pid, skillId: rush.id } : null;
    const rushOk = rushIntent && valid(state, rushIntent);
    const melee = canAttack ? meleeNow(state, pid, targets) : null;

    // Usa Acoes Bonus sempre que puder (p. 255): PV temporarios quando ja esta engajado.
    if (melee) {
      const temp = rush && rush.effects.find((e) => e.type === 'temp_hp');
      if (rushOk && temp && me.temp_hp < RPG.core.rules.evalFormula(temp.value, X.vars(state, pid))) return rushIntent;
      return melee;
    }

    if (X.grapplersOf(state, pid).length) {
      const escape = { type: 'escape_grapple', pid };
      if (valid(state, escape)) return escape;
    }

    const left = X.movementLeft(state, pid);
    if (canAttack) {
      const near = moveTo(pid, meleeCell(state, pid, targets, left));
      if (valid(state, near)) return near;
      if (rushOk && meleeCell(state, pid, targets, left + X.speed(state, pid))) return rushIntent;
      const shot = rangedNow(state, pid, targets, true);
      if (shot) return shot;
      const spot = moveTo(pid, rangedCell(state, pid, targets));
      if (valid(state, spot)) return spot;
      const long = rangedNow(state, pid, targets, false);
      if (long) return long;
    }

    // 3. Sem como atacar: aproximar, correndo se ajudar.
    if (rushOk && left < X.speed(state, pid)) return rushIntent;
    const step = advance(state, pid, targets);
    const dash = { type: 'dash', pid };
    const adjacent = targets.some((t) => combat.grid.distance(me, t) <= RPG.core.rules.constants.ADJACENT_FEET);
    if (step) return step;
    if (!adjacent && canAttack && me.turn.attacks_remaining === 0) {
      if (rushOk) return rushIntent;
      if (left < RPG.core.rules.constants.SQUARE_FEET && valid(state, dash)) return dash;
    }
    return null;
  }

  function decisionIntent(state) {
    const d = state.pending;
    const p = state.participants[d.pid];
    const has = (id) => d.options.some((o) => o.id === id);
    let choice = null;
    if (has('use')) choice = 'use';
    if (d.type === 'opportunity_attack') {
      const options = d.options.filter((o) => o.id !== 'skip')
        .map((o) => X.findAttack(p, o.id))
        .filter(Boolean)
        .sort((a, b) => average(b) - average(a));
      if (options.length) choice = options[0].id;
    }
    if (d.type === 'mastery') choice = (d.options.find((o) => o.id !== 'skip') || {}).id;
    if (d.type === 'heroic_inspiration' && d.context.rolls) {
      const lowest = d.context.rolls.indexOf(Math.min(...d.context.rolls));
      choice = `die:${lowest}`;
    }
    if (d.type === 'initiative_tie') choice = d.options[0].id;
    if (['knockout', 'on_hit', 'move_after'].includes(d.type)) choice = 'skip';
    if (!choice || !has(choice)) choice = has('skip') ? 'skip' : d.options[0].id;
    return { type: 'resolve', pid: d.pid, decisionId: d.id, choice };
  }

  function next(state) {
    if (!state || state.status !== 'active') return null;
    if (state.options && state.options.master) return null; // modo mestre: ninguem e do sistema
    if (state.pending) {
      const owner = state.participants[state.pending.pid];
      return owner && owner.controller === 'ai' ? decisionIntent(state) : null;
    }
    const pid = X.currentPid(state);
    const p = state.participants[pid];
    if (!p || p.controller !== 'ai') return null;
    const intent = p.status === 'ok' ? turnIntent(state, pid) : null;
    return valid(state, intent) ? intent : { type: 'end_turn', pid };
  }

  combat.ai = { next };
})(globalThis.RPG = globalThis.RPG || {});
