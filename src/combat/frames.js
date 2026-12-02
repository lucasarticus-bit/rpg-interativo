(function (RPG) {
  'use strict';

  // Pilha de resolucao serializavel. Cada quadro e um objeto simples { kind, step, ... } e as
  // decisoes pendentes ficam em state.pending; assim o combate pode ser salvo no meio de tudo.
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});
  const F = (X.frames = X.frames || {});

  const rules = () => RPG.core.rules;

  X.push = (ctx, frame) => {
    const f = { step: 0, ...frame };
    for (const key of Object.keys(f)) if (f[key] === undefined) delete f[key]; // estado serializavel
    ctx.state.stack.push(f);
    return f;
  };

  // Remove o quadro e entrega o resultado a quem estiver abaixo.
  X.pop = (ctx, frame, result) => {
    const stack = ctx.state.stack;
    const index = stack.lastIndexOf(frame);
    if (index >= 0) stack.splice(index, 1);
    if (result !== undefined && index > 0) stack[index - 1].ret = result;
  };

  X.take = (frame, key) => {
    const value = frame[key];
    delete frame[key];
    return value;
  };

  // Resultado do combate se ja estiver decidido, senao null (S-15).
  X.outcome = (state) => {
    const list = Object.values(state.participants);
    const players = list.filter((p) => p.team === 'players');
    const enemies = list.filter((p) => p.team === 'enemies');
    if (!enemies.some(X.conscious)) {
      if (players.some((p) => p.status === 'unconscious' && p.hp === 0)) return null;
      return players.some((p) => p.status !== 'dead' && p.status !== 'fled') ? 'victory' : 'defeat';
    }
    return players.some(X.conscious) ? null : 'defeat';
  };

  X.checkEnd = (ctx) => {
    const state = ctx.state;
    if (state.status !== 'active') return;
    const result = X.outcome(state);
    if (!result) return;
    state.status = result;
    state.pending = null;
    state.stack = [];
    state.autoEnd = false;
    X.log(ctx, 'combat_end', null, result === 'victory'
      ? 'Vitória! Todos os inimigos foram derrotados.'
      : 'Derrota. O grupo não pode mais lutar.', { result });
  };

  // Pede uma decisao. Quando o combate ja esta decidido, decisoes opcionais sao recusadas sozinhas.
  X.ask = (ctx, frame, decision) => {
    const state = ctx.state;
    if (X.outcome(state) && decision.options.some((o) => o.id === 'skip')) {
      frame.answer = { choice: 'skip', data: {} };
      return;
    }
    state.pending = {
      id: X.nextId(state, 'dec'),
      type: decision.type,
      pid: decision.pid,
      prompt: decision.prompt,
      options: decision.options,
      context: decision.context || {},
    };
    ctx.events.push({
      type: 'decision', pid: decision.pid, text: decision.prompt,
      decisionId: state.pending.id, decision_type: decision.type,
    });
  };

  X.runStack = (ctx) => {
    const state = ctx.state;
    let guard = 0;
    while (state.status === 'active' && !state.pending && state.stack.length) {
      const frame = state.stack[state.stack.length - 1];
      const handler = F[frame.kind];
      if (!handler) throw new Error(`combat: quadro desconhecido "${frame.kind}"`);
      handler(ctx, frame);
      guard += 1;
      if (guard > 20000) throw new Error('combat: laco sem fim na pilha de resolucao');
    }
  };

  // Executa a pilha e passa os turnos de quem nao pode agir.
  X.drive = (ctx) => {
    const state = ctx.state;
    let guard = 0;
    while (state.status === 'active') {
      X.runStack(ctx);
      if (state.status !== 'active' || state.pending) break;
      X.checkEnd(ctx);
      if (state.status !== 'active') break;
      const p = state.participants[state.order[state.turnIndex]];
      if (state.autoEnd || p.status !== 'ok') {
        state.autoEnd = false;
        X.push(ctx, { kind: 'turn_end', pid: p.id });
        guard += 1;
        if (guard > 2000) throw new Error('combat: turnos passando sem fim');
        continue;
      }
      break;
    }
    X.refresh(state);
  };

  X.refresh = (state) => {
    for (const p of Object.values(state.participants)) p.turn.movement_max = X.movementMax(state, p.id);
  };

  // ---------------------------------------------------------------- vida e morte

  X.die = (ctx, pid, why) => {
    const p = ctx.state.participants[pid];
    if (p.status === 'dead') return;
    p.status = 'dead';
    p.hp = 0;
    p.temp_hp = 0;
    X.log(ctx, 'death', pid, `${p.name} morre${why ? ` (${why})` : ''}.`);
    X.onIncapacitated(ctx, pid);
    X.dropHeld(ctx, pid);
    p.conditions = [];
    for (const effect of p.effects.slice()) X.removeEffect(ctx, pid, effect.id, null);
  };

  X.knockDown = (ctx, pid) => {
    const p = ctx.state.participants[pid];
    p.status = 'unconscious';
    p.death_saves = { successes: 0, failures: 0 };
    X.addCondition(ctx, pid, 'unconscious', { silent: true });
    X.addCondition(ctx, pid, 'prone', { silent: true });
    X.onIncapacitated(ctx, pid);
    X.dropHeld(ctx, pid);
  };

  X.stabilize = (ctx, pid) => {
    const p = ctx.state.participants[pid];
    if (p.hp > 0) {
      // Nocauteado: primeiros socorros encerram a condicao (S-24).
      p.status = 'ok';
      X.removeCondition(ctx, pid, 'unconscious', 'primeiros socorros');
      X.log(ctx, 'stabilize', pid, `${p.name} recobra a consciência.`);
    } else {
      p.status = 'stable';
      X.log(ctx, 'stabilize', pid, `${p.name} está Estável.`);
    }
    p.death_saves = { successes: 0, failures: 0 };
  };

  X.heal = (ctx, pid, amount, label) => {
    const p = ctx.state.participants[pid];
    if (!X.present(p)) return 0;
    const result = rules().heal({ hp: p.hp, max_hp: p.max_hp }, amount);
    p.hp = result.hp;
    X.log(ctx, 'heal', pid, `${p.name} recupera ${result.healed} PV (${label}) e fica com ${p.hp}/${p.max_hp}.`, { healed: result.healed });
    if (amount > 0 && p.hp > 0 && p.status !== 'ok') {
      p.status = 'ok';
      p.death_saves = { successes: 0, failures: 0 };
      X.removeCondition(ctx, pid, 'unconscious', 'recuperou PV');
    }
    return result.healed;
  };

  X.gainTempHp = (ctx, pid, value, label) => {
    const p = ctx.state.participants[pid];
    if (!X.present(p) || value <= 0) return;
    if (value > p.temp_hp) {
      p.temp_hp = value;
      X.log(ctx, 'temp_hp', pid, `${p.name} fica com ${value} PV temporários (${label}).`, { temp_hp: value });
    } else {
      X.log(ctx, 'temp_hp', pid, `${p.name} mantém ${p.temp_hp} PV temporários (os de ${label} não somam).`);
    }
  };

  // ---------------------------------------------------------------- testes de d20

  function describeOutcome(test, result) {
    if (result.autoFail) return 'falha automática';
    if (test.kind === 'initiative') return '';
    if (result.success === null) return '';
    return result.success ? 'sucesso' : 'falha';
  }

  function finishD20(ctx, f) {
    const r = f.result;
    if (f.log) {
      const p = ctx.state.participants[f.pid];
      const dc = f.test.dc === null || f.test.dc === undefined ? '' : ` contra CD ${f.test.dc}`;
      const outcome = describeOutcome(f.test, r);
      const text = r.autoFail
        ? `${p.name}: ${f.label} — falha automática.`
        : `${p.name}: ${f.label}: ${X.d20Text(r)}${dc}${outcome ? ` — ${outcome}` : ''}.`;
      X.log(ctx, f.log, f.pid, text, { dice_result: r.autoFail ? null : r.total, success: r.success });
    }
    X.pop(ctx, f, r);
  }

  function recordD20(ctx, f) {
    const r = f.result;
    X.recordRoll(ctx, f.pid, f.label, {
      expression: `${r.rolls.length}d20`,
      dice: r.rolls.map((value) => ({ sides: 20, value, sign: 1 })),
      modifier: r.total - r.natural,
      total: r.total,
    });
  }

  function reevaluate(f, natural, bonus) {
    const r = f.result;
    r.natural = natural;
    r.bonus = bonus;
    Object.assign(r, rules().evaluateD20({
      kind: f.test.kind, natural, mod: r.mod, bonus, dc: f.test.dc, critRange: r.critRange,
    }));
  }

  const failed = (f) => f.result.success === false;

  // quadro: { pid, label, test:{kind,mod,dc,adv[],dis[],critRange,flat[],bonusDice[]}, autoFail, log }
  F.d20 = (ctx, f) => {
    const state = ctx.state;
    const p = state.participants[f.pid];
    if (f.step === 0) {
      if (f.autoFail) {
        f.result = { autoFail: true, success: false, crit: false, autoMiss: false, total: 0, natural: 0, rolls: [], bonus: [], mod: 0 };
        finishD20(ctx, f);
        return;
      }
      f.result = rules().d20Test({ ...f.test, rng: ctx.rng });
      for (const b of f.result.bonus) {
        if (b.dice) X.recordRoll(ctx, f.pid, b.label, { expression: b.expression, dice: b.dice, modifier: 0, total: b.value });
      }
      recordD20(ctx, f);
      f.step = 1;
      return;
    }
    if (f.step === 1) { // Inspiracao Heroica (S-19)
      const answer = X.take(f, 'answer');
      if (!answer) {
        const usable = X.resourceLeft(p, 'heroic_inspiration') > 0
          && (failed(f) || f.test.kind === 'initiative');
        if (!usable) { f.step = 2; return; }
        X.ask(ctx, f, {
          type: 'heroic_inspiration',
          pid: f.pid,
          prompt: `${p.name}: usar Inspiração Heroica para rolar de novo o d20 de ${f.label}? (${X.d20Text(f.result)})`,
          options: [{ id: 'skip', label: 'Manter o resultado' }]
            .concat(f.result.rolls.map((v, i) => ({ id: `die:${i}`, label: `Rolar de novo o dado que deu ${v}` }))),
          context: { rolls: f.result.rolls.slice(), total: f.result.total, dc: f.test.dc, kind: f.test.kind },
        });
        return;
      }
      if (answer.choice !== 'skip') {
        const index = Number(answer.choice.split(':')[1]);
        X.spendResource(p, 'heroic_inspiration', 1);
        const before = f.result.rolls[index];
        const value = ctx.rng.die(20);
        f.result.rolls[index] = value;
        let natural = f.result.rolls[0];
        if (f.result.mode === 'advantage') natural = Math.max(...f.result.rolls);
        if (f.result.mode === 'disadvantage') natural = Math.min(...f.result.rolls);
        reevaluate(f, natural, f.result.bonus);
        X.recordRoll(ctx, f.pid, 'Inspiração Heroica', {
          expression: '1d20', dice: [{ sides: 20, value, sign: 1 }], modifier: 0, total: value,
        });
        X.log(ctx, 'heroic_inspiration', f.pid, `${p.name} usa Inspiração Heroica: ${before} vira ${value}.`, { dice_result: value });
      }
      f.step = 2;
      return;
    }
    if (f.step === 2) { // Mente Tatica
      const found = X.skillWithEffect(p, 'add_die_to_check');
      const answer = X.take(f, 'answer');
      if (!answer) {
        const usable = found && f.test.kind === 'check' && failed(f) && !f.result.autoFail
          && X.resourceLeft(p, found.effect.resource) > 0;
        if (!usable) { f.step = 3; return; }
        X.ask(ctx, f, {
          type: 'tactical_mind',
          pid: f.pid,
          prompt: `${p.name} falhou em ${f.label} (${f.result.total} contra CD ${f.test.dc}). Usar Mente Tática (+${found.effect.die})?`,
          options: [
            { id: 'skip', label: 'Não usar' },
            { id: 'use', label: `Somar ${found.effect.die}`, description: 'O uso de Retomar o Fôlego só é gasto se o teste passar.' },
          ],
          context: { total: f.result.total, dc: f.test.dc, die: found.effect.die },
        });
        return;
      }
      if (answer.choice === 'use') {
        const roll = X.roll(ctx, f.pid, 'Mente Tática', found.effect.die);
        reevaluate(f, f.result.natural, f.result.bonus.concat([{ label: 'Mente Tática', value: roll.total }]));
        if (f.result.success) X.spendResource(p, found.effect.resource, 1);
        X.log(ctx, 'tactical_mind', f.pid,
          `${p.name} usa Mente Tática: +${roll.total}, total ${f.result.total}${f.result.success ? '' : ' (ainda falha; o uso não é gasto)'}.`,
          { dice_result: roll.total });
      }
      f.step = 3;
      return;
    }
    if (f.step === 3) { // Indomavel
      const found = X.skillWithEffect(p, 'reroll_save');
      const key = found ? 'indomitable' : null;
      const answer = X.take(f, 'answer');
      if (!answer) {
        const usable = found && (f.test.kind === 'save' || f.test.kind === 'death') && failed(f) && !f.result.autoFail
          && X.resourceLeft(p, key) > 0;
        if (!usable) { finishD20(ctx, f); return; }
        const bonus = rules().evalFormula(found.effect.bonus, X.vars(state, f.pid));
        X.ask(ctx, f, {
          type: 'indomitable',
          pid: f.pid,
          prompt: `${p.name} falhou em ${f.label}. Usar Indomável para rolar de novo com +${bonus}?`,
          options: [{ id: 'skip', label: 'Manter a falha' }, { id: 'use', label: `Rolar de novo (+${bonus})` }],
          context: { total: f.result.total, dc: f.test.dc, bonus },
        });
        return;
      }
      if (answer.choice === 'use') {
        const bonus = rules().evalFormula(found.effect.bonus, X.vars(state, f.pid));
        X.spendResource(p, key, 1);
        const test = { ...f.test, flat: (f.test.flat || []).concat([{ value: bonus, label: 'Indomável' }]) };
        f.result = rules().d20Test({ ...test, rng: ctx.rng });
        recordD20(ctx, f);
        X.log(ctx, 'indomitable', f.pid, `${p.name} usa Indomável e rola de novo: ${X.d20Text(f.result)}.`, { dice_result: f.result.total });
      }
      finishD20(ctx, f);
    }
  };

  function bonusDice(state, pid, appliesTo) {
    const seen = new Map();
    for (const e of state.participants[pid].effects) {
      const data = e.data || {};
      if (data.bonus_die && (data.applies_to || []).includes(appliesTo)) seen.set(e.key, { expr: data.bonus_die, label: e.name });
    }
    return Array.from(seen.values());
  }
  X.bonusDice = bonusDice;

  // quadro: { pid, ability, dc, source, label, cover }
  F.save = (ctx, f) => {
    const state = ctx.state;
    const ret = X.take(f, 'ret');
    if (ret) { X.pop(ctx, f, ret); return; }
    const p = state.participants[f.pid];
    const dex = f.ability === 'dexterity';
    const adv = [];
    const dis = [];
    const flat = [];
    const autoFail = (f.ability === 'strength' || dex)
      && ['paralyzed', 'petrified', 'stunned', 'unconscious'].some((c) => X.has(state, f.pid, c));
    if (dex && X.has(state, f.pid, 'restrained')) dis.push('Contido');
    if (dex && X.isDodging(state, f.pid)) adv.push('Esquivando');
    if (p.sheet.abilities[f.ability].save_disadvantage || (p.armor_penalty && (f.ability === 'strength' || dex))) {
      dis.push('Armadura sem treino');
    }
    const source = f.source ? state.participants[f.source] : null;
    if (source) {
      for (const e of p.effects) {
        const types = e.data && e.data.save_advantage_vs;
        if (types && types.includes(source.sheet.creature_type)) adv.push(e.name);
      }
    }
    const aura = X.auraSaveBonus(state, f.pid);
    if (aura) flat.push({ value: aura.value, label: aura.label });
    if (dex && f.cover) {
      const value = rules().constants.COVER_BONUS[f.cover] || 0;
      if (value) flat.push({ value, label: 'Cobertura' });
    }
    X.push(ctx, {
      kind: 'd20',
      pid: f.pid,
      label: f.label || `resistência de ${X.abilityName(f.ability)}`,
      autoFail,
      log: 'save',
      test: {
        kind: 'save', mod: p.sheet.abilities[f.ability].save, dc: f.dc, adv, dis, flat,
        bonusDice: bonusDice(state, f.pid, 'save'),
      },
    });
  };

  // quadro: { pid, skill, dc }
  F.check = (ctx, f) => {
    const state = ctx.state;
    const ret = X.take(f, 'ret');
    if (ret) { X.pop(ctx, f, ret); return; }
    const p = state.participants[f.pid];
    const check = p.sheet.checks[f.skill];
    const adv = [];
    const dis = [];
    if (check.advantage === true || check.advantage === 'advantage') adv.push('Vantagem da ficha');
    if (check.advantage === 'disadvantage' || check.disadvantage) dis.push('Desvantagem da ficha');
    if (X.has(state, f.pid, 'poisoned')) dis.push('Envenenado');
    if (X.has(state, f.pid, 'frightened') && X.frightenedInSight(state, f.pid)) dis.push('Amedrontado');
    else if (p.armor_penalty && (check.ability === 'strength' || check.ability === 'dexterity')) dis.push('Armadura sem treino');
    const dice = [];
    for (const e of p.effects) {
      const data = e.data || {};
      if (data.check_die && data.skill === f.skill) dice.push({ expr: data.check_die, label: e.name });
    }
    X.push(ctx, {
      kind: 'd20',
      pid: f.pid,
      label: `teste de ${X.skillCheckName(f.skill)}`,
      log: 'check',
      test: { kind: 'check', mod: check.mod, dc: f.dc, adv, dis, bonusDice: dice },
    });
  };

  // ---------------------------------------------------------------- dano

  const damageSummary = (calc) => {
    const parts = [];
    for (const step of calc.steps) {
      if (step.label === 'Dano rolado') continue;
      parts.push(`${step.label}: ${step.before}→${step.after} ${X.damageName(step.type)}`);
    }
    return parts.length ? ` [${parts.join('; ')}]` : '';
  };

  // quadro: { target, source, parts:[{amount,type}], half, crit, melee, label }
  F.damage = (ctx, f) => {
    const state = ctx.state;
    const t = state.participants[f.target];
    if (!X.present(t)) { X.pop(ctx, f, { final: 0, dropped: false }); return; }
    const answer = X.take(f, 'answer');
    if (f.step === 0) {
      f.calc = rules().applyDamage({
        hp: t.hp, max_hp: t.max_hp, temp_hp: t.temp_hp,
        resistances: X.resistances(state, f.target),
        vulnerabilities: t.sheet.vulnerabilities || [],
        immunities: t.sheet.immunities || [],
      }, f.parts, { half: Boolean(f.half) });
      f.step = 1;
      return;
    }
    if (f.step === 1) { // Resistencia Implacavel (S-46)
      const found = X.skillWithEffect(t, 'survive_at_1');
      if (!answer) {
        const usable = found && t.hp > 0 && f.calc.hp === 0 && f.calc.overflow < t.max_hp
          && X.resourceLeft(t, 'relentless_endurance') > 0;
        if (!usable) { f.step = 2; return; }
        X.ask(ctx, f, {
          type: 'relentless_endurance',
          pid: f.target,
          prompt: `${t.name} cairia a 0 PV. Usar Resistência Implacável para ficar com ${found.effect.hp} PV?`,
          options: [{ id: 'skip', label: 'Não usar' }, { id: 'use', label: 'Usar Resistência Implacável' }],
          context: { damage: f.calc.final, hp: t.hp },
        });
        return;
      }
      if (answer.choice === 'use') {
        X.spendResource(t, 'relentless_endurance', 1);
        f.calc.hp = found.effect.hp;
        f.relentless = true;
      }
      f.step = 2;
      return;
    }
    if (f.step === 2) { // Nocaute (S-24)
      const source = f.source ? state.participants[f.source] : null;
      if (!answer) {
        const usable = source && f.melee && source.controller === 'player' && source.team !== t.team
          && t.hp > 0 && f.calc.hp === 0 && t.status === 'ok';
        if (!usable) { f.step = 3; return; }
        X.ask(ctx, f, {
          type: 'knockout',
          pid: f.source,
          prompt: `O golpe reduziria ${t.name} a 0 PV. Nocautear em vez disso?`,
          options: [
            { id: 'skip', label: 'Causar o dano normalmente' },
            { id: 'knockout', label: 'Nocautear', description: 'O alvo fica com 1 PV e Inconsciente.' },
          ],
          context: { targetId: f.target, damage: f.calc.final },
        });
        return;
      }
      if (answer.choice === 'knockout') {
        f.calc.hp = 1;
        f.knockout = true;
      }
      f.step = 3;
      return;
    }
    if (f.step === 3) {
      applyCalculated(ctx, f, t);
      f.step = 4;
      return;
    }
    if (f.step === 4) { // Concentracao (S-21)
      if (f.calc.final > 0 && t.status === 'ok' && t.concentration) {
        f.step = 5;
        X.push(ctx, {
          kind: 'save', pid: f.target, ability: 'constitution',
          dc: rules().concentrationDC(f.calc.final),
          label: `resistência de Constituição (Concentração em ${t.concentration_name})`,
        });
        return;
      }
      f.step = 6;
      return;
    }
    if (f.step === 5) {
      const ret = X.take(f, 'ret');
      if (ret && !ret.success) X.endConcentration(ctx, f.target, 'falhou na resistência após sofrer dano');
      f.step = 6;
      return;
    }
    X.checkGrapples(ctx);
    X.pop(ctx, f, { final: f.calc.final, dropped: f.calc.hp === 0, knockout: Boolean(f.knockout) });
  };

  function applyCalculated(ctx, f, t) {
    const calc = f.calc;
    const final = calc.final;
    const wasDown = t.hp === 0;
    t.temp_hp = calc.temp_hp;
    t.hp = calc.hp;
    for (const part of f.parts) {
      if (part.amount > 0) t.damaged_by[part.type] = true;
    }
    const types = Array.from(new Set(f.parts.map((p) => X.damageName(p.type)))).join(' e ');
    const absorbed = calc.absorbed ? ` ${calc.absorbed} absorvido(s) por PV temporários.` : '';
    X.log(ctx, 'damage', f.target,
      `${t.name} sofre ${final} de dano ${types}${f.label ? ` (${f.label})` : ''}${damageSummary(calc)}.${absorbed} PV: ${t.hp}/${t.max_hp}.`,
      { damage: final, targetId: f.target, source: f.source || null, hp: t.hp, temp_hp: t.temp_hp });
    if (f.relentless) X.log(ctx, 'relentless_endurance', f.target, `${t.name} usa Resistência Implacável e fica com ${t.hp} PV.`);
    if (f.knockout) {
      t.status = 'unconscious';
      t.death_saves = { successes: 0, failures: 0 };
      X.log(ctx, 'knockout', f.target, `${t.name} é nocauteado: fica com 1 PV e Inconsciente.`);
      X.addCondition(ctx, f.target, 'unconscious', { silent: true });
      X.addCondition(ctx, f.target, 'prone', { silent: true });
      X.onIncapacitated(ctx, f.target);
      X.dropHeld(ctx, f.target);
    } else if (final > 0 && wasDown) { // dano com 0 PV (S-22)
      if (final >= t.max_hp) {
        X.die(ctx, f.target, 'dano massivo');
      } else {
        if (t.status === 'stable') t.death_saves = { successes: 0, failures: 0 };
        t.status = 'unconscious';
        t.death_saves.failures = Math.min(rules().constants.DEATH_SAVE_FAILURES, t.death_saves.failures + (f.crit ? 2 : 1));
        X.log(ctx, 'death_save_failure', f.target,
          `${t.name} sofre dano com 0 PV: ${f.crit ? 'duas falhas' : 'uma falha'} (falhas: ${t.death_saves.failures}).`);
        if (t.death_saves.failures >= rules().constants.DEATH_SAVE_FAILURES) X.die(ctx, f.target, 'três falhas');
      }
    } else if (t.hp === 0 && !wasDown) {
      if (X.isMonster(t)) {
        X.die(ctx, f.target, null);
      } else if (calc.overflow >= t.max_hp) {
        X.die(ctx, f.target, 'dano massivo');
      } else {
        X.log(ctx, 'unconscious', f.target, `${t.name} cai a 0 PV e fica Inconsciente.`);
        X.knockDown(ctx, f.target);
      }
    }
    if (final > 0 && t.status !== 'dead') {
      X.removeConditions(ctx, f.target, (c) => c.data && c.data.ends_on_damage, 'sofreu dano');
    }
  }

  // ---------------------------------------------------------------- turnos

  X.freshTurn = (previous) => ({
    movement_used: 0,
    movement_max: previous ? previous.movement_max : 0,
    dashes: 0,
    action_available: true,
    extra_actions: 0,
    bonus_available: true,
    reaction_available: true,
    attacks_remaining: 0,
    attack_action_taken: false,
    disengaged: false,
    slot_spent: false,
    light_used: [],
    light_extra_used: false,
    loading_used: false,
    extra_action_used: false,
    restricted_choice: null,
    boon_used: false,
    once: {},
  });

  F.turn_start = (ctx, f) => {
    const state = ctx.state;
    const p = state.participants[f.pid];
    if (f.step === 0) {
      for (const other of Object.values(state.participants)) other.turn.once = {};
      X.tick(ctx, 'start', f.pid);
      if (!X.present(p)) {
        state.autoEnd = true;
        X.pop(ctx, f);
        return;
      }
      p.turn = X.freshTurn(p.turn);
      p.turn.once = {};
      X.log(ctx, 'turn_start', f.pid, `Turno de ${p.name} (rodada ${state.round}).`);
      X.checkGrapples(ctx);
      f.step = 1;
      return;
    }
    if (f.step === 1) {
      for (const e of X.sheetEffects(p, 'gain_inspiration')) {
        if (e.timing !== 'turn_start' || p.status !== 'ok' || X.resourceLeft(p, 'heroic_inspiration') > 0) continue;
        p.resources.heroic_inspiration = { current: 1, max: 1, name: 'Inspiração Heroica' };
        X.log(ctx, 'heroic_inspiration', f.pid, `${p.name} ganha Inspiração Heroica (${e.origin_name || 'Guerreiro Heroico'}).`);
      }
      for (const e of X.sheetEffects(p, 'regen')) {
        if (p.status !== 'ok' || p.hp < 1 || p.hp > Math.floor(p.max_hp / 2)) continue;
        X.heal(ctx, f.pid, rules().evalFormula(e.amount, X.vars(state, f.pid)), e.origin_name || 'Reagrupamento Heroico');
      }
      for (const e of p.effects) {
        if (e.data && e.data.temp_hp_each_turn) X.gainTempHp(ctx, f.pid, e.data.temp_hp_each_turn, e.name);
      }
      // Dano no inicio do turno: Nimbo Sagrado e queimaduras de castigo.
      f.queue = [];
      for (const source of Object.values(state.participants)) {
        const nimbus = X.effect(source, 'holy_nimbus');
        if (!nimbus || source.team === p.team || X.incapacitated(state, source.id)) continue;
        const radius = X.protectionRadius(source);
        if (radius && X.inAura(state, source.id, f.pid, radius)) f.queue.push({ type: 'nimbus', source: source.id });
      }
      for (const e of p.effects) {
        if (e.data && e.data.ongoing) f.queue.push({ type: 'ongoing', effectId: e.id });
      }
      f.step = 2;
      return;
    }
    if (f.step === 2) {
      const item = f.queue.shift();
      if (!item || !X.present(p)) { f.step = 5; return; }
      if (item.type === 'nimbus') {
        const source = state.participants[item.source];
        const data = X.effect(source, 'holy_nimbus').data;
        const amount = rules().evalFormula(data.damage, X.vars(state, item.source));
        X.push(ctx, {
          kind: 'damage', target: f.pid, source: item.source, label: 'Nimbo Sagrado',
          parts: [{ amount, type: data.damage_type }],
        });
        return;
      }
      const effect = p.effects.find((e) => e.id === item.effectId);
      if (!effect) return;
      const ongoing = effect.data.ongoing;
      const roll = X.roll(ctx, effect.source_pid, effect.name, ongoing.dice);
      f.current = { effectId: effect.id, save: ongoing.save, dc: ongoing.dc, source: effect.source_pid, name: effect.name };
      f.step = 3;
      X.push(ctx, {
        kind: 'damage', target: f.pid, source: effect.source_pid, label: `${effect.name}: ${X.diceText(roll)}`,
        parts: [{ amount: roll.total, type: ongoing.damage_type }],
      });
      return;
    }
    if (f.step === 3) { // dano primeiro, resistencia depois (p. 160)
      delete f.ret;
      if (!X.present(p) || !p.effects.some((e) => e.id === f.current.effectId)) { f.step = 2; return; }
      f.step = 4;
      X.push(ctx, {
        kind: 'save', pid: f.pid, ability: f.current.save, dc: f.current.dc, source: f.current.source,
        label: `resistência de ${X.abilityName(f.current.save)} (${f.current.name})`,
      });
      return;
    }
    if (f.step === 4) {
      const ret = X.take(f, 'ret');
      if (ret && ret.success) X.removeEffect(ctx, f.pid, f.current.effectId, 'sucesso na resistência');
      f.step = 2;
      return;
    }
    if (f.step === 5) { // teste contra a morte (p. 17)
      delete f.ret;
      if (p.status === 'unconscious' && p.hp === 0) {
        const adv = X.sheetEffects(p, 'advantage').filter((e) => e.on === 'death_save').map((e) => e.origin_name || 'Sobrevivente');
        const range = X.sheetEffects(p, 'death_save_crit_range').reduce((acc, e) => Math.min(acc, e.value), 20);
        const flat = [];
        const aura = X.auraSaveBonus(state, f.pid);
        if (aura) flat.push({ value: aura.value, label: aura.label });
        for (const e of X.sheetEffects(p, 'save_bonus')) {
          if (e.origin_type === 'item' && typeof e.value === 'number') flat.push({ value: e.value, label: e.origin_name });
        }
        f.step = 6;
        X.push(ctx, {
          kind: 'd20', pid: f.pid, label: 'teste contra a morte', log: 'death_save',
          test: { kind: 'death', mod: 0, dc: rules().constants.DEATH_SAVE_DC, adv, flat, critRange: range, bonusDice: bonusDice(state, f.pid, 'save') },
        });
        return;
      }
      f.step = 7;
      return;
    }
    if (f.step === 6) {
      applyDeathSave(ctx, f.pid, X.take(f, 'ret'));
      f.step = 7;
      return;
    }
    if (f.step === 7) {
      const command = X.effect(p, 'command');
      if (command && p.status === 'ok') {
        f.step = 8;
        X.push(ctx, { kind: 'command', pid: f.pid, effectId: command.id });
        return;
      }
      X.pop(ctx, f);
      return;
    }
    const ret = X.take(f, 'ret');
    if (ret && ret.endTurn) state.autoEnd = true;
    X.pop(ctx, f);
  };

  function applyDeathSave(ctx, pid, r) {
    const p = ctx.state.participants[pid];
    const c = rules().constants;
    if (!r || p.status !== 'unconscious' || p.hp !== 0) return;
    if (r.crit) {
      X.log(ctx, 'death_save_result', pid, `${p.name} desafia a morte!`);
      X.heal(ctx, pid, 1, 'teste contra a morte');
      return;
    }
    if (r.success) p.death_saves.successes += 1;
    else p.death_saves.failures = Math.min(c.DEATH_SAVE_FAILURES, p.death_saves.failures + (r.autoMiss ? 2 : 1));
    X.log(ctx, 'death_save_result', pid,
      `${p.name}: ${p.death_saves.successes} sucesso(s) e ${p.death_saves.failures} falha(s) contra a morte.`);
    if (p.death_saves.failures >= c.DEATH_SAVE_FAILURES) X.die(ctx, pid, 'três falhas');
    else if (p.death_saves.successes >= c.DEATH_SAVE_SUCCESSES) X.stabilize(ctx, pid);
  }

  F.turn_end = (ctx, f) => {
    const state = ctx.state;
    const p = state.participants[f.pid];
    p.turn.attacks_remaining = 0;
    p.turn.extra_actions = 0;
    X.tick(ctx, 'end', f.pid);
    state.turnIndex += 1;
    if (state.turnIndex >= state.order.length) {
      state.turnIndex = 0;
      state.round += 1;
      X.log(ctx, 'round_start', null, `Começa a rodada ${state.round}.`);
    }
    X.pop(ctx, f);
    X.push(ctx, { kind: 'turn_start', pid: state.order[state.turnIndex] });
  };

  // ---------------------------------------------------------------- iniciativa

  F.initiative = (ctx, f) => {
    const state = ctx.state;
    if (f.step === 0) {
      // Monstros identicos fazem uma unica rolagem (p. 13).
      const groups = new Map();
      for (const pid of state.order) {
        const p = state.participants[pid];
        const key = X.isMonster(p) && p.sheet.npc_template_id ? `npc:${p.sheet.npc_template_id}:${p.team}` : pid;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(pid);
      }
      f.queue = Array.from(groups.values());
      f.listing = state.order.slice();
      f.step = 1;
      return;
    }
    if (f.step === 1) {
      if (!f.queue.length) { f.decided = []; f.step = 3; return; }
      f.group = f.queue.shift();
      const p = state.participants[f.group[0]];
      const adv = [];
      const dis = [];
      if (p.sheet.initiative.advantage) adv.push('Vantagem em iniciativa');
      if (p.sheet.initiative.disadvantage) dis.push('Desvantagem da ficha');
      if (X.has(state, p.id, 'invisible')) adv.push('Invisível');
      if (X.incapacitated(state, p.id) && p.status === 'ok') dis.push('Incapacitado');
      f.step = 2;
      X.push(ctx, {
        kind: 'd20', pid: p.id, label: 'iniciativa', log: 'initiative',
        test: { kind: 'initiative', mod: p.sheet.initiative.mod, dc: null, adv, dis },
      });
      return;
    }
    if (f.step === 2) {
      const r = X.take(f, 'ret');
      for (const pid of f.group) state.participants[pid].initiative = { total: r.total, natural: r.natural };
      f.step = 1;
      return;
    }
    // Ordem (S-3): total, modificador de Destreza, jogador antes de NPC, escolha entre personagens.
    const answer = X.take(f, 'answer');
    if (answer) f.decided.push(answer.choice);
    const dex = (pid) => state.participants[pid].sheet.abilities.dexterity.mod;
    const isPlayer = (pid) => (state.participants[pid].controller === 'player' ? 1 : 0);
    const rank = (pid) => {
      const i = f.decided.indexOf(pid);
      return i < 0 ? Number.MAX_SAFE_INTEGER : i;
    };
    const same = (a, b) => state.participants[a].initiative.total === state.participants[b].initiative.total
      && dex(a) === dex(b) && isPlayer(a) === isPlayer(b);
    const order = f.listing.slice().sort((a, b) =>
      state.participants[b].initiative.total - state.participants[a].initiative.total
      || dex(b) - dex(a) || isPlayer(b) - isPlayer(a) || rank(a) - rank(b)
      || f.listing.indexOf(a) - f.listing.indexOf(b));
    for (const pid of order) {
      if (!isPlayer(pid) || f.decided.includes(pid)) continue;
      const tied = order.filter((o) => same(o, pid) && !f.decided.includes(o));
      if (tied.length < 2) continue;
      X.ask(ctx, f, {
        type: 'initiative_tie',
        pid: tied[0],
        prompt: `Empate de iniciativa (${state.participants[pid].initiative.total}). Quem age primeiro?`,
        options: tied.map((id) => ({ id, label: state.participants[id].name })),
        context: { tied },
      });
      return;
    }
    state.order = order;
    state.round = 1;
    state.turnIndex = 0;
    X.log(ctx, 'initiative_order', null,
      `Ordem de iniciativa: ${order.map((id) => `${state.participants[id].name} (${state.participants[id].initiative.total})`).join(', ')}.`);
    X.pop(ctx, f);
    X.push(ctx, { kind: 'turn_start', pid: order[0] });
  };
})(globalThis.RPG = globalThis.RPG || {});
