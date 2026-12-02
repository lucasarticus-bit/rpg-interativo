(function (RPG) {
  'use strict';

  // Jogadas de ataque, castigos, maestrias e Ataques de Oportunidade (p. 14-16, p. 89-90).
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});
  const F = (X.frames = X.frames || {});

  const rules = () => RPG.core.rules;
  const MASTERY_NAME = (id) => X.rowName('weapon_masteries', id);

  X.findAttack = (p, attackId) => (p.sheet.attacks || []).find((a) => a.id === attackId) || null;
  const hasProp = (attack, prop) => (attack.properties || []).includes(prop);
  X.hasProp = hasProp;

  // Quantidade disponivel da arma no inventario vivo (null = sem controle de estoque).
  X.weaponStock = (p, attack) => {
    if (attack.kind === 'unarmed' || !attack.item_id) return null;
    if (attack.inventory_id) {
      const entry = X.invById(p, attack.inventory_id);
      return entry ? entry.quantity : 0;
    }
    if (p.inventory.some((i) => i.item_id === attack.item_id)) return X.itemCount(p, attack.item_id);
    return hasProp(attack, 'thrown') && p.thrown[attack.item_id] ? 0 : null;
  };

  X.ammoItem = (attack) => {
    if (!attack.item_id || !hasProp(attack, 'ammunition')) return null;
    const weapon = X.row('weapons', attack.item_id);
    return weapon ? weapon.ammunition_item_id : null;
  };

  // Maos livres conforme o equipamento (S-10): escudo, arma empunhada e agarroes ocupam uma cada.
  X.freeHands = (state, pid) => {
    const p = state.participants[pid];
    const shield = X.shieldEntry(p) ? 1 : 0;
    const weapon = p.wielded ? 1 : 0;
    return 2 - shield - weapon - X.draggedBy(state, pid).length;
  };

  X.canUseVersatile = (state, pid, attack) => Boolean(attack.versatile_dice)
    && !X.shieldEntry(state.participants[pid]) && X.draggedBy(state, pid).length === 0;

  X.imbued = (p, attack) => {
    const effect = X.effect(p, 'sacred_weapon');
    return effect && effect.data.attack_id === attack.id ? effect : null;
  };

  // Modo do ataque em funcao da distancia: corpo a corpo no alcance, senao arremesso/distancia.
  X.attackMode = (attack, distance, wanted) => {
    const melee = attack.kind === 'melee' || attack.kind === 'unarmed';
    const thrown = Boolean(attack.thrown && attack.range);
    let mode = wanted || null;
    if (!mode) {
      if (!melee) mode = 'ranged';
      else if (distance <= attack.reach || !thrown) mode = 'melee';
      else mode = 'thrown';
    }
    if (mode === 'melee') {
      if (!melee) return { ok: false, reason: 'Esta arma não ataca corpo a corpo.' };
      if (distance > attack.reach) return { ok: false, reason: `Fora do alcance (${distance} pés; alcance ${attack.reach} pés).` };
      return { ok: true, mode };
    }
    if (mode === 'thrown' && !thrown) return { ok: false, reason: 'Esta arma não pode ser arremessada.' };
    if (mode === 'ranged' && attack.kind !== 'ranged') return { ok: false, reason: 'Esta arma não é de ataque à distância.' };
    if (!attack.range) return { ok: false, reason: 'Esta arma não tem alcance à distância.' };
    if (distance > attack.range.long) {
      return { ok: false, reason: `Fora do alcance (${distance} pés; alcance longo ${attack.range.long} pés).` };
    }
    return { ok: true, mode };
  };

  // Listas de vantagem/desvantagem de uma jogada de ataque.
  X.attackModifiers = (state, pid, targetPid, info) => {
    const a = state.participants[pid];
    const t = state.participants[targetPid];
    const adv = [];
    const dis = [];
    const distance = combat.grid.distance(a, t);
    const ranged = info.mode !== 'melee';
    const shining = t.effects.some((e) => e.data && e.data.grant_advantage_against);
    if (X.has(state, pid, 'invisible')) adv.push('Atacante invisível');
    if (X.has(state, targetPid, 'invisible') && !shining) dis.push('Alvo invisível');
    for (const id of ['blinded', 'restrained', 'poisoned', 'prone']) {
      if (X.has(state, pid, id)) dis.push(X.conditionName(id));
    }
    if (X.has(state, pid, 'frightened') && X.frightenedInSight(state, pid)) dis.push('Amedrontado');
    if (X.activeConditions(state, pid, 'grappled').some((c) => c.source_pid !== targetPid)) dis.push('Agarrado');
    for (const id of ['blinded', 'restrained', 'paralyzed', 'petrified', 'stunned', 'unconscious']) {
      if (X.has(state, targetPid, id)) adv.push(`Alvo: ${X.conditionName(id)}`);
    }
    if (X.has(state, targetPid, 'prone')) {
      if (distance <= rules().constants.ADJACENT_FEET) adv.push('Alvo caído');
      else dis.push('Alvo caído e distante');
    }
    if (X.isDodging(state, targetPid) && !X.has(state, targetPid, 'blinded') && !X.has(state, pid, 'invisible')) {
      dis.push('Alvo esquivando');
    }
    if (ranged) {
      const range = info.range;
      if (range && distance > range.normal) dis.push('Alcance longo');
      const threatened = Object.values(state.participants).some((e) => e.team !== a.team && X.conscious(e)
        && !X.incapacitated(state, e.id) && !X.has(state, e.id, 'blinded') && !X.has(state, pid, 'invisible')
        && combat.grid.distance(a, e) <= rules().constants.ADJACENT_FEET);
      if (threatened) dis.push('Inimigo adjacente');
    }
    const attack = info.attack || {};
    if (attack.disadvantage !== undefined) {
      // A ficha ja traz Arma Pesada e armadura sem treino.
      if (attack.disadvantage) dis.push(...(attack.disadvantage_reasons || ['Desvantagem da ficha']));
    } else {
      if (hasProp(attack, 'heavy') && info.mode !== 'thrown') {
        const score = a.sheet.abilities[info.mode === 'ranged' ? 'dexterity' : 'strength'].score;
        if (score < rules().constants.HEAVY_MIN_SCORE) dis.push('Arma pesada');
      }
      if (a.armor_penalty && (attack.ability === 'strength' || attack.ability === 'dexterity')) dis.push('Armadura sem treino');
    }
    for (const e of X.sheetEffects(a, 'pack_tactics')) {
      const ally = Object.values(state.participants).some((o) => o.id !== pid && o.team === a.team
        && X.conscious(o) && !X.incapacitated(state, o.id) && combat.grid.distance(o, t) <= e.range);
      if (ally) adv.push(e.origin_name || 'Táticas de Matilha');
    }
    if (shining) adv.push('Destruição Reluzente');
    for (const e of t.effects) {
      const types = e.data && e.data.attackers_disadvantage;
      if (types && types.includes(a.sheet.creature_type)) dis.push(e.name);
    }
    for (const e of a.effects) {
      const data = e.data || {};
      if (data.next_attack_disadvantage) dis.push(e.name);
      if (data.next_attack_advantage && data.target === targetPid) adv.push(e.name);
    }
    return { adv, dis };
  };

  // Lentidao, Importunar etc. valem para o proximo ataque e sao gastos nele.
  function consumeNextAttack(ctx, pid, targetPid) {
    const a = ctx.state.participants[pid];
    for (const e of a.effects.slice()) {
      const data = e.data || {};
      if (data.next_attack_disadvantage || (data.next_attack_advantage && data.target === targetPid)) {
        X.removeEffect(ctx, pid, e.id, null);
      }
    }
  }

  // ---------------------------------------------------------------- castigos

  X.isSmite = (spell) => Boolean(spell) && spell.casting_time && spell.casting_time.trigger === 'melee_hit';

  X.sheetSpell = (p, spellId) => (p.sheet.spells || []).find((s) => s.spell_id === spellId
    && (s.prepared || s.always_prepared)) || null;

  // Formas de pagar uma magia agora: [{ id:'free'|n, free, slot }].
  X.castPayments = (state, pid, spell) => {
    const p = state.participants[pid];
    const entry = X.sheetSpell(p, spell.id);
    if (!entry) return [];
    if (spell.spell_level === 0) return [{ id: '0', free: false, slot: 0 }];
    const out = [];
    if (entry.free_resource && X.resourceLeft(p, entry.free_resource) > 0) {
      out.push({ id: 'free', free: true, slot: spell.spell_level });
    }
    if (!p.turn.slot_spent) {
      for (let level = spell.spell_level; level <= 9; level++) {
        if (X.resourceLeft(p, `spell_slot_${level}`) > 0) out.push({ id: String(level), free: false, slot: level });
      }
    }
    return out;
  };

  X.hasMaterial = (p, spell) => !spell.material || X.itemCount(p, spell.material.item_id) > 0;

  X.paySpell = (ctx, pid, spell, payment) => {
    const p = ctx.state.participants[pid];
    if (spell.spell_level > 0) {
      if (payment.free) {
        X.spendResource(p, X.sheetSpell(p, spell.id).free_resource, 1);
      } else {
        X.spendResource(p, `spell_slot_${payment.slot}`, 1);
        p.turn.slot_spent = true; // p. 105: um espaco por turno
      }
    }
    if (spell.material && spell.material.consumed) {
      const entry = X.invByItem(p, spell.material.item_id)[0];
      entry.quantity -= 1;
      X.log(ctx, 'item_consumed', pid, `${p.name} consome ${X.rowName('items', spell.material.item_id)} como componente.`);
    }
  };

  function smiteOptions(state, f) {
    const p = state.participants[f.pid];
    if (X.currentPid(state) !== f.pid || !p.turn.bonus_available || X.incapacitated(state, f.pid)) return [];
    if (X.restriction(state, f.pid, 'bonus') || p.cannot_cast) return [];
    const out = [];
    for (const entry of p.sheet.spells || []) {
      const spell = X.row('spells', entry.spell_id);
      if (!spell || spell.automation === 'reference' || !X.isSmite(spell) || !X.hasMaterial(p, spell)) continue;
      for (const pay of X.castPayments(state, f.pid, spell)) {
        const how = pay.free ? 'sem gastar espaço' : `espaço de ${pay.slot}º círculo`;
        out.push({ id: `${spell.id}:${pay.id}`, label: `${spell.name} (${how})`, description: spell.description });
      }
    }
    return out;
  }

  X.perSlotDice = (effect, spell, slot) => {
    let expr = effect.dice;
    const extra = Math.max(0, slot - spell.spell_level);
    if (effect.per_slot_dice) for (let i = 0; i < extra; i++) expr += ` + ${effect.per_slot_dice}`;
    return expr;
  };

  // ---------------------------------------------------------------- quadro de ataque

  const attackWord = (f, attack) => {
    if (f.cleave) return `${attack.name} (Trespassar)`;
    if (f.opportunity) return `${attack.name} (Ataque de Oportunidade)`;
    if (f.offhand) return `${attack.name} (ataque adicional de arma Leve)`;
    return f.mode === 'thrown' ? `${attack.name} (arremesso)` : attack.name;
  };

  // quadro: { pid, target, attackId, mode, versatile, damageType, offhand, cleave, opportunity }
  F.attack = (ctx, f) => {
    const state = ctx.state;
    const a = state.participants[f.pid];
    const t = state.participants[f.target];
    const attack = X.findAttack(a, f.attackId);
    const answer = X.take(f, 'answer');

    if (f.step === 0) {
      if (!attack || !X.present(t) || a.status !== 'ok') { X.pop(ctx, f); return; }
      startAttack(ctx, f, a, t, attack);
      return;
    }

    if (f.step === 1) { // resultado do d20 e Mira Inigualavel
      if (!answer) {
        const r = X.take(f, 'ret') || f.roll;
        f.roll = r;
        f.hit = Boolean(r.success);
        f.crit = Boolean(r.crit);
        const boon = X.sheetEffects(a, 'miss_to_hit')[0];
        if (!f.hit && boon && !a.turn.boon_used && X.present(t)) {
          X.ask(ctx, f, {
            type: 'combat_prowess',
            pid: f.pid,
            prompt: `${a.name} errou ${t.name}. Usar ${boon.origin_name || 'Proeza de Combate'} para acertar?`,
            options: [{ id: 'skip', label: 'Aceitar o erro' }, { id: 'use', label: 'Acertar mesmo assim' }],
            context: { targetId: f.target, total: r.total, ac: f.ac },
          });
          return;
        }
      } else if (answer.choice === 'use') {
        f.hit = true;
        f.crit = false;
        f.prowess = true;
        a.turn.boon_used = true;
        X.log(ctx, 'combat_prowess', f.pid, `${a.name} usa Mira Inigualável e transforma o erro em acerto.`);
      }
      f.step = 2;
      return;
    }

    if (f.step === 2) { // Aparar
      const found = X.skillWithEffect(t, 'parry');
      if (!answer) {
        const bonus = found ? found.effect.ac_bonus : 0;
        const usable = found && f.hit && !f.prowess && f.mode === 'melee' && t.status === 'ok'
          && !X.incapacitated(state, f.target) && t.turn.reaction_available && t.wielded && t.wielded !== 'unarmed'
          && f.roll.natural !== rules().constants.NATURAL_HIT && f.roll.total < f.ac + bonus
          && !X.restriction(state, f.target, 'reaction');
        if (!usable) { f.step = 3; return; }
        X.ask(ctx, f, {
          type: 'parry',
          pid: f.target,
          prompt: `${a.name} acertou ${t.name} (${f.roll.total} contra CA ${f.ac}). Usar Aparar (+${bonus} de CA)?`,
          options: [{ id: 'skip', label: 'Não aparar' }, { id: 'use', label: `Aparar (+${bonus} CA)` }],
          context: { attackerId: f.pid, total: f.roll.total, ac: f.ac, bonus },
        });
        return;
      }
      if (answer.choice === 'use') {
        t.turn.reaction_available = false;
        f.ac += found.effect.ac_bonus;
        if (f.roll.total < f.ac) { f.hit = false; f.crit = false; }
        X.log(ctx, 'parry', f.target, `${t.name} usa Aparar: CA ${f.ac} contra este ataque.`);
      }
      f.step = 3;
      return;
    }

    if (f.step === 3) { // anuncia acerto ou erro
      const distance = combat.grid.distance(a, t);
      if (f.hit && distance <= rules().constants.ADJACENT_FEET
        && (X.has(state, f.target, 'paralyzed') || X.has(state, f.target, 'unconscious'))) f.crit = true;
      const verdict = f.hit ? (f.crit ? 'ACERTO CRÍTICO' : 'acerto') : (f.roll.autoMiss ? 'falha crítica, erro' : 'erro');
      const { adv, dis, cover } = f.modifiers;
      const notes = [
        adv.length ? `vantagem: ${adv.join(', ')}` : '',
        dis.length ? `desvantagem: ${dis.join(', ')}` : '',
        cover === 'half' ? 'meia cobertura' : cover === 'three_quarters' ? 'cobertura de três quartos' : '',
      ].filter(Boolean).join('; ');
      X.log(ctx, 'attack', f.pid,
        `${a.name} ataca ${t.name} com ${attackWord(f, attack)}: ${X.d20Text(f.roll)} contra CA ${f.ac} — ${verdict}${notes ? ` (${notes})` : ''}.`,
        {
          dice_result: f.roll.total, targetId: f.target, hit: f.hit, crit: f.crit, natural: f.roll.natural, ac: f.ac,
          mode: f.mode, attackKind: attack.kind, // so para a interface escolher a animacao do golpe
        });
      if (!f.hit) { onMiss(ctx, f, a, t, attack); return; }
      f.step = 4;
      return;
    }

    if (f.step === 4) { // castigos, antes da rolagem de dano (S-17)
      if (!answer) {
        const melee = attack.kind === 'unarmed' || attack.kind === 'melee';
        const options = melee && X.present(t) ? smiteOptions(state, f) : [];
        if (!options.length) { f.step = 5; return; }
        X.ask(ctx, f, {
          type: 'on_hit',
          pid: f.pid,
          prompt: `${a.name} acertou ${t.name}${f.crit ? ' com um crítico' : ''}. Conjurar um castigo?`,
          options: [{ id: 'skip', label: 'Não usar castigo' }].concat(options),
          context: { targetId: f.target, crit: f.crit },
        });
        return;
      }
      if (answer.choice !== 'skip') {
        const [spellId, pay] = answer.choice.split(':');
        const spell = X.row('spells', spellId);
        const payment = X.castPayments(state, f.pid, spell).find((x) => x.id === pay);
        a.turn.bonus_available = false;
        X.useRestricted(state, f.pid, 'bonus');
        X.paySpell(ctx, f.pid, spell, payment);
        f.smite = { spellId, slot: payment.slot };
        X.log(ctx, 'cast', f.pid, `${a.name} conjura ${spell.name}${payment.free ? ' sem gastar espaço' : ` com espaço de ${payment.slot}º círculo`}.`,
          { spellId, targetId: f.target });
        if (spell.duration.concentration) f.smite.group = X.startConcentration(ctx, f.pid, spell.name);
        smiteOfProtection(ctx, a, spell);
      }
      f.step = 5;
      return;
    }

    if (f.step === 5) { // dano
      if (!X.present(t)) { f.step = 6; return; }
      const damage = rollDamage(ctx, f, a, t, attack);
      f.step = 6;
      X.push(ctx, {
        kind: 'damage', target: f.target, source: f.pid, parts: damage.parts, crit: f.crit,
        melee: f.mode === 'melee', label: damage.text,
      });
      return;
    }

    if (f.step === 6) {
      const ret = X.take(f, 'ret') || { final: 0 };
      f.dealt = ret.final;
      if (f.smite) smiteAftermath(ctx, f, a, t);
      f.step = 7;
      return;
    }

    if (f.step === 7) { masteryOnHit(ctx, f, a, t, attack, answer); return; }

    if (f.step === 8) { // Derrubar
      const ret = X.take(f, 'ret');
      if (ret && !ret.success && X.present(t)) X.addCondition(ctx, f.target, 'prone', { source_pid: f.pid });
      f.step = 10;
      return;
    }

    if (f.step === 9) { // Trespassar: escolha do segundo alvo
      if (!answer) {
        const targets = cleaveTargets(state, f, a, t, attack);
        if (!targets.length) { f.step = 10; return; }
        X.ask(ctx, f, {
          type: 'mastery',
          pid: f.pid,
          prompt: 'Trespassar: atacar uma segunda criatura?',
          options: [{ id: 'skip', label: 'Não trespassar' }]
            .concat(targets.map((id) => ({ id: `cleave:${id}`, label: `Atacar ${state.participants[id].name}` }))),
          context: { mastery: 'cleave', targets, attackId: f.attackId },
        });
        return;
      }
      f.step = 10;
      if (answer.choice !== 'skip') {
        a.turn.once.cleave = true;
        X.push(ctx, {
          kind: 'attack', pid: f.pid, target: answer.choice.slice('cleave:'.length), attackId: f.attackId,
          mode: 'melee', versatile: f.versatile, damageType: f.damageType, cleave: true,
        });
      }
      return;
    }

    // fim: Atleta Notavel (movimento apos um critico)
    delete f.ret;
    const after = f.crit && f.hit
      ? X.sheetEffects(a, 'move_after').find((e) => e.trigger === 'critical_hit')
      : null;
    X.pop(ctx, f);
    if (after && a.status === 'ok') {
      X.push(ctx, { kind: 'move_after', pid: f.pid, fraction: after.fraction, reason: after.origin_name || 'Atleta Notável' });
    }
  };

  function startAttack(ctx, f, a, t, attack) {
    const state = ctx.state;
    const distance = combat.grid.distance(a, t);
    const ranged = f.mode !== 'melee';
    const cover = combat.grid.cover(state, f.pid, f.target);
    const base = X.armorClass(state, f.target).value;
    f.cover = cover;
    f.ac = base + (rules().constants.COVER_BONUS[cover] || 0);
    const range = ranged ? attack.range : null;
    const { adv, dis } = X.attackModifiers(state, f.pid, f.target, {
      mode: f.mode, range, attack,
    });
    const flat = [];
    const imbued = X.imbued(a, attack);
    if (imbued) flat.push({ value: imbued.data.attack_bonus, label: imbued.name });
    const dice = X.bonusDice(state, f.pid, 'attack');
    consumeNextAttack(ctx, f.pid, f.target);

    // Municao e armas arremessadas (S-11).
    if (f.mode === 'ranged' && !X.isMonster(a)) {
      const ammo = X.ammoItem(attack);
      if (ammo) {
        const entry = X.invByItem(a, ammo)[0];
        if (entry) {
          entry.quantity -= 1;
          a.ammo_spent[ammo] = (a.ammo_spent[ammo] || 0) + 1;
        }
      }
    }
    f.imbuedBonus = Boolean(imbued);
    if (f.mode === 'thrown' && attack.item_id) {
      const entry = (attack.inventory_id && X.invById(a, attack.inventory_id)) || X.invByItem(a, attack.item_id)[0];
      if (entry) {
        entry.quantity -= 1;
        a.thrown[entry.inventory_id] = (a.thrown[entry.inventory_id] || 0) + 1;
        if (entry.quantity <= 0 && a.wielded === attack.id) a.wielded = null;
      }
      if (imbued) { // S-35
        f.radiantAllowed = true;
        X.removeEffect(ctx, f.pid, imbued.id, 'a arma foi arremessada');
        f.imbuedData = imbued.data;
      }
    } else if (attack.kind === 'unarmed') {
      // nao muda a arma empunhada
    } else {
      a.wielded = attack.id;
    }
    f.step = 1;
    X.push(ctx, {
      kind: 'd20', pid: f.pid, label: `ataque com ${attack.name}`,
      test: {
        kind: 'attack', mod: attack.attack_bonus, dc: f.ac, adv, dis, flat, bonusDice: dice,
        critRange: a.sheet.crit_range || rules().constants.NATURAL_HIT,
      },
    });
    f.modifiers = { adv, dis, cover };
  }

  const abilityModOf = (a, attack) => (attack.ability && a.sheet.abilities[attack.ability]
    ? a.sheet.abilities[attack.ability].mod : 0);

  function rollDamage(ctx, f, a, t, attack) {
    const state = ctx.state;
    const crit = f.crit;
    const parts = [];
    const texts = [];
    const entries = attack.damage && attack.damage.length ? attack.damage : [];
    const isUnarmed = attack.kind === 'unarmed';
    const mod = abilityModOf(a, attack);
    const imbued = X.imbued(a, attack);
    const radiant = f.damageType && ((imbued && f.damageType === imbued.data.damage_type_option)
      || (f.imbuedData && f.damageType === f.imbuedData.damage_type_option));

    entries.forEach((entry, index) => {
      let dice = entry.dice;
      let bonus = entry.bonus || 0;
      if (index === 0) {
        if (f.versatile && attack.versatile_dice) dice = attack.versatile_dice;
        const light = f.offhand && !X.hasSheetEffect(a, 'offhand_ability_damage');
        if ((light || f.cleave) && mod > 0) bonus -= mod; // p. 89-90
      }
      let type = entry.type;
      if (index === 0 && radiant) type = f.damageType;
      let rolled = 0;
      if (dice) {
        let minDie = 0;
        if (index === 0 && !isUnarmed && f.mode === 'melee' && attack.kind === 'melee'
          && (hasProp(attack, 'two_handed') || (hasProp(attack, 'versatile') && f.versatile))) {
          for (const e of X.sheetEffects(a, 'damage_die_min')) {
            if (e.filter === 'two_handed_melee') minDie = Math.max(minDie, e.min);
          }
        }
        let roll = X.roll(ctx, f.pid, `dano de ${attack.name}`, dice, { crit, minDie });
        // Atacante Selvagem: primeiro acerto com arma do turno, maior das duas rolagens (S-18).
        if (index === 0 && !isUnarmed && X.hasSheetEffect(a, 'savage_attacker') && !a.turn.once.savage_attacker) {
          a.turn.once.savage_attacker = true;
          const again = X.roll(ctx, f.pid, `Atacante Selvagem (${attack.name})`, dice, { crit, minDie });
          X.log(ctx, 'savage_attacker', f.pid,
            `Atacante Selvagem: ${X.diceText(roll)} ou ${X.diceText(again)}; usa ${Math.max(roll.total, again.total)}.`);
          if (again.total > roll.total) roll = again;
        }
        rolled = roll.total;
        texts.push(`${X.diceText(roll)}${bonus ? ` ${bonus > 0 ? '+' : '-'} ${Math.abs(bonus)}` : ''} ${X.damageName(type)}`);
      } else {
        texts.push(`${bonus} ${X.damageName(type)}`);
      }
      parts.push({ amount: Math.max(0, rolled + bonus), type });
    });

    const extra = (name, expr, type) => {
      const roll = X.roll(ctx, f.pid, name, expr, { crit });
      parts.push({ amount: roll.total, type });
      texts.push(`${name}: ${X.diceText(roll)} ${X.damageName(type)}`);
    };
    const meleeWeaponOrUnarmed = isUnarmed || attack.kind === 'melee';
    for (const e of X.sheetEffects(a, 'extra_damage')) {
      if (e.on === 'melee_weapon_or_unarmed_hit' && meleeWeaponOrUnarmed) extra(e.origin_name || 'Dano extra', e.dice, e.damage_type);
      else if (e.on === 'weapon_hit' && !isUnarmed) extra(e.origin_name || 'Dano extra', e.dice, e.damage_type);
    }
    for (const effect of a.effects) {
      const e = effect.data && effect.data.extra_damage;
      if (e && e.on === 'weapon_hit' && !isUnarmed) extra(effect.name, e.dice, e.damage_type);
    }
    if (f.smite) {
      const spell = X.row('spells', f.smite.spellId);
      for (const e of spell.effects.filter((x) => x.type === 'extra_damage')) {
        let expr = X.perSlotDice(e, spell, f.smite.slot);
        if (e.vs && e.vs.creature_types.includes(t.sheet.creature_type)) expr += ` + ${e.vs.dice}`;
        extra(spell.name, expr, e.damage_type);
      }
    }
    return { parts, text: texts.join('; ') };
  }

  function smiteOfProtection(ctx, a, spell) {
    const found = X.sheetEffects(a, 'aura_cover').find((e) => e.trigger === spell.id);
    if (!found) return;
    X.addEffect(ctx, a.id, {
      key: 'smite_of_protection', name: found.origin_name || 'Castigo Protetor', source_pid: a.id,
      data: { cover: found.cover }, expires: X.untilNextTurnStart(a.id),
    });
    X.log(ctx, 'effect_added', a.id, `${a.name} e aliados na aura têm meia cobertura até o próximo turno dele.`);
  }

  function smiteAftermath(ctx, f, a, t) {
    const spell = X.row('spells', f.smite.spellId);
    const concentrating = !f.smite.group || a.concentration === f.smite.group;
    if (!concentrating) return;
    if (!X.present(t)) { // sem alvo, nao ha o que manter
      if (f.smite.group) { a.concentration = null; a.concentration_name = null; }
      return;
    }
    const data = {};
    for (const e of spell.effects) {
      if (e.type === 'ongoing_damage') {
        data.ongoing = {
          dice: X.perSlotDice(e, spell, f.smite.slot), damage_type: e.damage_type, save: e.save.ability,
          dc: X.sheetSpell(a, spell.id).casting.save_dc,
        };
      }
      if (e.type === 'grant_advantage_against') data.grant_advantage_against = true;
    }
    if (!Object.keys(data).length) return;
    if (f.smite.group) data.group = f.smite.group;
    X.addEffect(ctx, f.target, {
      key: spell.id, name: spell.name, source_pid: f.pid, concentration: spell.duration.concentration,
      data, expires: X.lasting(f.pid, spell.duration.rounds),
    });
    X.log(ctx, 'effect_added', f.target, `${t.name} fica sob o efeito de ${spell.name}.`);
  }

  // Maestria usavel neste ataque.
  const masteryOf = (attack) => (attack.kind === 'unarmed' ? null : attack.mastery || null);
  const overrideOptions = (a, attack) => {
    if (!masteryOf(attack)) return [];
    const e = X.sheetEffects(a, 'mastery_override')[0];
    return e ? e.options : [];
  };

  function onMiss(ctx, f, a, t, attack) {
    // Rasgar de raspao: dano igual ao modificador do atributo (p. 90).
    if (masteryOf(attack) === 'graze' && X.present(t)) {
      const amount = abilityModOf(a, attack);
      if (amount > 0) {
        const imbued = X.imbued(a, attack);
        const type = imbued && f.damageType === imbued.data.damage_type_option ? f.damageType : attack.damage[0].type;
        f.studied = true;
        f.step = 10;
        applyStudied(ctx, f, a, t);
        X.push(ctx, {
          kind: 'damage', target: f.target, source: f.pid, parts: [{ amount, type }],
          melee: f.mode === 'melee', label: `maestria ${MASTERY_NAME('graze')}`,
        });
        return;
      }
    }
    applyStudied(ctx, f, a, t);
    f.step = 10;
  }

  function applyStudied(ctx, f, a, t) {
    const studied = X.sheetEffects(a, 'advantage_after_miss')[0];
    if (!studied || !X.present(t)) return;
    X.addEffect(ctx, f.pid, {
      key: `studied_attacks:${f.target}`, name: studied.origin_name || 'Ataques Estudados', source_pid: f.pid,
      data: { next_attack_advantage: true, target: f.target }, expires: X.untilNextTurnEnd(ctx.state, f.pid),
    });
  }

  function cleaveTargets(state, f, a, t, attack) {
    return Object.values(state.participants).filter((o) => o.id !== f.pid && o.id !== f.target && o.team !== a.team
      && X.present(o) && combat.grid.distance(o, t) <= rules().constants.ADJACENT_FEET
      && combat.grid.distance(a, o) <= attack.reach && combat.grid.cover(state, f.pid, o.id) !== 'total'
      && !X.charmedBy(state, f.pid, o.id)).map((o) => o.id);
  }

  // A maestria teria algum efeito agora?
  function masteryApplies(state, f, a, t, attack, mastery) {
    if (mastery === 'cleave') {
      return f.mode === 'melee' && !f.cleave && !a.turn.once.cleave && cleaveTargets(state, f, a, t, attack).length > 0;
    }
    if (!X.present(t)) return false;
    if (mastery === 'push') return X.sizeRank(t) <= 3;
    if (mastery === 'sap') return true;
    if (mastery === 'slow' || mastery === 'vex') return f.dealt > 0;
    if (mastery === 'topple') return !X.has(state, f.target, 'prone') && t.status === 'ok';
    return false;
  }

  function masteryOnHit(ctx, f, a, t, attack, answer) {
    const state = ctx.state;
    const native = masteryOf(attack);
    if (!native || a.status !== 'ok') { f.step = 10; return; }
    let chosen = native;
    if (!answer) {
      const overrides = overrideOptions(a, attack).filter((m) => m !== native && masteryApplies(state, f, a, t, attack, m));
      const nativeApplies = masteryApplies(state, f, a, t, attack, native);
      const optional = nativeApplies && (native === 'push' || native === 'topple');
      if (overrides.length || optional) {
        const options = [];
        if (nativeApplies && native !== 'cleave') options.push({ id: native, label: MASTERY_NAME(native) });
        if (nativeApplies && native === 'cleave') options.push({ id: 'cleave', label: MASTERY_NAME('cleave') });
        for (const m of overrides) options.push({ id: m, label: `${MASTERY_NAME(m)} (Mestre Tático)` });
        options.push({ id: 'skip', label: 'Nenhuma maestria' });
        X.ask(ctx, f, {
          type: 'mastery',
          pid: f.pid,
          prompt: `Qual maestria aplicar neste ataque com ${attack.name}?`,
          options,
          context: { targetId: f.target, native },
        });
        return;
      }
      if (!nativeApplies) { f.step = 10; return; }
    } else {
      chosen = answer.choice;
      if (chosen === 'skip') { f.step = 10; return; }
    }
    applyMastery(ctx, f, a, t, attack, chosen);
  }

  function applyMastery(ctx, f, a, t, attack, mastery) {
    const params = (X.row('weapon_masteries', mastery) || {}).params || {};
    const name = MASTERY_NAME(mastery);
    f.step = 10;
    if (mastery === 'cleave') { f.step = 9; return; }
    if (mastery === 'sap') {
      X.addEffect(ctx, f.target, {
        key: 'sap', name: `Maestria ${name}`, source_pid: f.pid,
        data: { next_attack_disadvantage: true }, expires: X.untilNextTurnStart(f.pid),
      });
      X.log(ctx, 'mastery', f.pid, `${name}: ${t.name} tem desvantagem no próximo ataque.`);
    } else if (mastery === 'slow') {
      X.addEffect(ctx, f.target, {
        key: 'slow', name: `Maestria ${name}`, source_pid: f.pid,
        data: { speed_reduction: params.speed_reduction }, expires: X.untilNextTurnStart(f.pid),
      });
      X.log(ctx, 'mastery', f.pid, `${name}: Deslocamento de ${t.name} reduzido em ${params.speed_reduction} pés.`);
    } else if (mastery === 'vex') {
      X.addEffect(ctx, f.pid, {
        key: `vex:${f.target}`, name: `Maestria ${name}`, source_pid: f.pid,
        data: { next_attack_advantage: true, target: f.target }, expires: X.untilNextTurnEnd(ctx.state, f.pid),
      });
      X.log(ctx, 'mastery', f.pid, `${name}: vantagem no próximo ataque de ${a.name} contra ${t.name}.`);
    } else if (mastery === 'push') {
      const moved = X.pushAway(ctx, f.pid, f.target, params.distance);
      X.log(ctx, 'mastery', f.pid, moved
        ? `${name}: ${t.name} é empurrado ${moved} pés.`
        : `${name}: ${t.name} não pode ser empurrado (há um obstáculo).`);
    } else if (mastery === 'topple') {
      const dc = params.dc_base + abilityModOf(a, attack) + a.sheet.proficiency_bonus;
      X.log(ctx, 'mastery', f.pid, `${name}: ${t.name} testa Constituição contra CD ${dc}.`);
      f.step = 8;
      X.push(ctx, {
        kind: 'save', pid: f.target, ability: params.save_ability, dc, source: f.pid,
        label: `resistência de ${X.abilityName(params.save_ability)} (${name})`,
      });
    }
  }

  // Empurrao em linha reta para longe, parando antes de obstaculos (S-8). Devolve os pes movidos.
  X.pushAway = (ctx, sourcePid, targetPid, feet) => {
    const state = ctx.state;
    const s = state.participants[sourcePid];
    const t = state.participants[targetPid];
    const dx = Math.sign(t.x - s.x);
    const dy = Math.sign(t.y - s.y);
    let moved = 0;
    for (let i = 0; i < Math.floor(feet / rules().constants.SQUARE_FEET); i++) {
      const next = { x: t.x + dx, y: t.y + dy };
      if (!X.inBounds(state, next.x, next.y) || X.isFilled(state, next.x, next.y)
        || X.occupantAt(state, next.x, next.y, targetPid)
        || ((dx && dy) && (X.isFilled(state, next.x, t.y) || X.isFilled(state, t.x, next.y)))) break;
      t.x = next.x;
      t.y = next.y;
      moved += rules().constants.SQUARE_FEET;
    }
    if (moved) {
      ctx.events.push({ type: 'forced_move', pid: targetPid, to: { x: t.x, y: t.y }, text: `${t.name} é empurrado.` });
      X.checkGrapples(ctx);
    }
    return moved;
  };

  // ---------------------------------------------------------------- reacao de oportunidade

  // Ataques corpo a corpo que alcancam o alvo na distancia dada.
  X.opportunityAttacks = (state, reactorPid, targetPid) => {
    const r = state.participants[reactorPid];
    const t = state.participants[targetPid];
    const distance = combat.grid.distance(r, t);
    const hands = X.shieldEntry(r) ? 1 : 2;
    return (r.sheet.attacks || []).filter((a) => (a.kind === 'melee' || a.kind === 'unarmed') && a.reach >= distance
      && (X.weaponStock(r, a) === null || X.weaponStock(r, a) > 0)
      && !(hasProp(a, 'two_handed') && (hands < 2 || X.draggedBy(state, reactorPid).length)));
  };

  // quadro: { pid (quem reage), target }
  F.opportunity = (ctx, f) => {
    const state = ctx.state;
    const r = state.participants[f.pid];
    const t = state.participants[f.target];
    const answer = X.take(f, 'answer');
    if (!answer) {
      const attacks = X.opportunityAttacks(state, f.pid, f.target);
      if (!X.conscious(r) || X.incapacitated(state, f.pid) || !r.turn.reaction_available || !X.present(t)
        || !attacks.length || combat.grid.cover(state, f.pid, f.target) === 'total'
        || X.restriction(state, f.pid, 'reaction')) {
        X.pop(ctx, f);
        return;
      }
      attacks.sort((x, y) => (y.id === r.wielded) - (x.id === r.wielded) || (x.kind === 'unarmed') - (y.kind === 'unarmed'));
      X.ask(ctx, f, {
        type: 'opportunity_attack',
        pid: f.pid,
        prompt: `${t.name} está saindo do alcance de ${r.name}. Fazer um Ataque de Oportunidade?`,
        options: [{ id: 'skip', label: 'Não reagir' }]
          .concat(attacks.map((x) => ({ id: x.id, label: `Atacar com ${x.name}` }))),
        context: { targetId: f.target },
      });
      return;
    }
    X.pop(ctx, f);
    if (answer.choice === 'skip') return;
    r.turn.reaction_available = false;
    const attack = X.findAttack(r, answer.choice);
    X.push(ctx, {
      kind: 'attack', pid: f.pid, target: f.target, attackId: attack.id, mode: 'melee', opportunity: true,
      versatile: Boolean(answer.data && answer.data.versatile) && X.canUseVersatile(state, f.pid, attack),
      damageType: answer.data ? answer.data.damageType : undefined,
    });
  };
})(globalThis.RPG = globalThis.RPG || {});
