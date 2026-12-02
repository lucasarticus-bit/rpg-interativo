(function (RPG) {
  'use strict';

  // Aplicacao e remocao de efeitos e condicoes, concentracao e duracoes (S-13).
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});

  // expires: { when:'start'|'end', pid, remaining } | null
  X.untilNextTurnStart = (pid) => ({ when: 'start', pid, remaining: 1 });
  X.untilNextTurnEnd = (state, pid) => ({ when: 'end', pid, remaining: X.currentPid(state) === pid ? 2 : 1 });
  X.lasting = (pid, rounds) => (rounds ? { when: 'start', pid, remaining: rounds } : null);

  // Adiciona uma condicao. Devolve false se imune. A mesma condicao da mesma fonte nao se repete.
  X.addCondition = (ctx, pid, id, options) => {
    const o = options || {};
    const p = ctx.state.participants[pid];
    if (X.conditionImmune(ctx.state, pid, id, o.source_pid)) {
      X.log(ctx, 'immune', pid, `${p.name} é imune à condição ${X.conditionName(id)}.`, { condition: id });
      return false;
    }
    const before = X.incapacitated(ctx.state, pid);
    const entry = { id, source_pid: o.source_pid || null, expires: o.expires || null, data: o.data || {} };
    const index = p.conditions.findIndex((c) => c.id === id && c.source_pid === entry.source_pid);
    if (index >= 0) p.conditions[index] = entry;
    else p.conditions.push(entry);
    if (!o.silent) {
      X.log(ctx, 'condition_added', pid, `${p.name} fica com a condição ${X.conditionName(id)}.`, { condition: id });
    }
    if (!before && X.incapacitated(ctx.state, pid)) X.onIncapacitated(ctx, pid);
    return true;
  };

  X.removeConditions = (ctx, pid, filter, reason) => {
    const p = ctx.state.participants[pid];
    const removed = p.conditions.filter(filter);
    if (!removed.length) return [];
    p.conditions = p.conditions.filter((c) => !removed.includes(c));
    for (const c of removed) {
      if (reason === null) continue;
      const why = reason ? ` (${reason})` : '';
      X.log(ctx, 'condition_removed', pid, `${p.name} deixa de estar com a condição ${X.conditionName(c.id)}${why}.`, { condition: c.id });
    }
    return removed;
  };

  X.removeCondition = (ctx, pid, id, reason) => X.removeConditions(ctx, pid, (c) => c.id === id, reason);

  // Efeito: { key, name, source_pid, concentration, data, expires }. A mesma magia nao acumula (p. 106).
  X.addEffect = (ctx, pid, effect) => {
    const p = ctx.state.participants[pid];
    const old = p.effects.find((e) => e.key === effect.key);
    if (old) X.removeEffect(ctx, pid, old.id, null, { keepCaster: effect.concentration && old.data.group === (effect.data || {}).group });
    const entry = {
      id: effect.id || X.nextId(ctx.state, 'fx'),
      key: effect.key,
      name: effect.name,
      source_pid: effect.source_pid || pid,
      concentration: Boolean(effect.concentration),
      data: effect.data || {},
      expires: effect.expires || null,
    };
    p.effects.push(entry);
    return entry;
  };

  X.removeEffect = (ctx, pid, effectId, reason, opts) => {
    const state = ctx.state;
    const p = state.participants[pid];
    const effect = p.effects.find((e) => e.id === effectId);
    if (!effect) return null;
    p.effects = p.effects.filter((e) => e !== effect);
    const data = effect.data || {};
    if (data.hp_max) {
      p.max_hp = Math.max(1, p.max_hp - data.hp_max);
      p.hp = Math.min(p.hp, p.max_hp); // S-39
    }
    X.removeConditions(ctx, pid, (c) => c.data && c.data.effectId === effectId, reason === null ? null : '');
    if (reason) X.log(ctx, 'effect_ended', pid, `${effect.name} termina em ${p.name} (${reason}).`, { effect: effect.key });
    // Concentracao sem efeitos restantes deixa de existir.
    if (effect.concentration && data.group && !(opts && opts.keepCaster)) {
      const caster = state.participants[effect.source_pid];
      const remains = Object.values(state.participants)
        .some((x) => x.effects.some((e) => e.data && e.data.group === data.group));
      if (!remains && caster && caster.concentration === data.group) caster.concentration = null;
    }
    return effect;
  };

  X.endConcentration = (ctx, pid, reason) => {
    const state = ctx.state;
    const caster = state.participants[pid];
    const group = caster.concentration;
    if (!group) return false;
    caster.concentration = null;
    const name = caster.concentration_name || 'a magia';
    caster.concentration_name = null;
    X.log(ctx, 'concentration_end', pid, `${caster.name} perde a Concentração em ${name} (${reason}).`);
    for (const p of Object.values(state.participants)) {
      for (const effect of p.effects.filter((e) => e.data && e.data.group === group)) {
        X.removeEffect(ctx, p.id, effect.id, null);
      }
    }
    return true;
  };

  // Comeca a concentrar; devolve o id do grupo usado pelos efeitos.
  X.startConcentration = (ctx, pid, name) => {
    const caster = ctx.state.participants[pid];
    X.endConcentration(ctx, pid, 'começou outro efeito de Concentração');
    const group = X.nextId(ctx.state, 'conc');
    caster.concentration = group;
    caster.concentration_name = name;
    return group;
  };

  X.releaseGrapple = (ctx, targetPid, grapplerPid, reason) => X.removeConditions(
    ctx, targetPid, (c) => c.id === 'grappled' && c.source_pid === grapplerPid, reason);

  // Agarroes terminam se o agarrador ficar Incapacitado ou a distancia passar do alcance (p. 182).
  X.checkGrapples = (ctx) => {
    const state = ctx.state;
    for (const target of Object.values(state.participants)) {
      for (const c of target.conditions.filter((x) => x.id === 'grappled' && x.source_pid)) {
        const g = state.participants[c.source_pid];
        let why = null;
        if (!X.present(g) || X.incapacitated(state, g.id)) why = 'o agarrador não pode mais segurar';
        else if (!X.present(target)) why = 'alvo fora de combate';
        else if (combat.grid.distance(g, target) > ((c.data && c.data.reach) || RPG.core.rules.constants.MELEE_REACH)) {
          why = 'fora do alcance';
        }
        if (why) X.releaseGrapple(ctx, target.id, g.id, why);
      }
    }
  };

  X.onIncapacitated = (ctx, pid) => {
    const p = ctx.state.participants[pid];
    X.endConcentration(ctx, pid, 'ficou Incapacitado');
    const dodge = X.effect(p, 'dodge');
    if (dodge) X.removeEffect(ctx, pid, dodge.id, null);
    for (const targetPid of X.draggedBy(ctx.state, pid)) {
      X.releaseGrapple(ctx, targetPid, pid, 'o agarrador ficou Incapacitado');
    }
    p.turn.attacks_remaining = 0;
  };

  // Largar o que segura (Inconsciente ou morto).
  X.dropHeld = (ctx, pid) => {
    const p = ctx.state.participants[pid];
    p.wielded = null;
    const sacred = X.effect(p, 'sacred_weapon');
    if (sacred) X.removeEffect(ctx, pid, sacred.id, 'deixou de portar a arma');
  };

  // Avanca duracoes no inicio ou no fim do turno de pid.
  X.tick = (ctx, when, pid) => {
    const state = ctx.state;
    for (const p of Object.values(state.participants)) {
      const expired = [];
      for (const e of p.effects) {
        const x = e.expires;
        if (!x || x.when !== when || x.pid !== pid) continue;
        x.remaining -= 1;
        if (x.remaining <= 0) expired.push(e.id);
      }
      for (const id of expired) {
        const effect = p.effects.find((e) => e.id === id);
        if (effect) X.removeEffect(ctx, p.id, id, effect.data && effect.data.silent ? null : 'a duração acabou');
      }
      const gone = [];
      for (const c of p.conditions) {
        const x = c.expires;
        if (!x || x.when !== when || x.pid !== pid) continue;
        x.remaining -= 1;
        if (x.remaining <= 0) gone.push(c);
      }
      if (gone.length) X.removeConditions(ctx, p.id, (c) => gone.includes(c), 'a duração acabou');
    }
  };
})(globalThis.RPG = globalThis.RPG || {});
