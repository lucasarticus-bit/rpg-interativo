(function (RPG) {
  'use strict';

  // Magias e habilidades com resolucao propria (areas, testes, curas e efeitos).
  const combat = (RPG.combat = RPG.combat || {});
  const X = (combat.internal = combat.internal || {});
  const F = (X.frames = X.frames || {});

  const rules = () => RPG.core.rules;

  // Entrada de escalonamento de maior nivel <= nivel (truques usam o nivel do personagem).
  X.scaled = (row, level, key) => {
    let value = row[key];
    let best = -1;
    for (const entry of row.scaling || []) {
      if (entry.level <= level && entry.level > best && entry[key] !== undefined) {
        best = entry.level;
        value = entry[key];
      }
    }
    return value;
  };

  const HARMFUL = ['save_damage', 'command'];
  X.isHarmfulSpell = (spell) => spell.effects.some((e) => HARMFUL.includes(e.type));

  X.maxTargets = (spell, slot) => {
    const t = spell.targets || { count: 1, per_slot: 0 };
    const extra = spell.spell_level > 0 ? Math.max(0, slot - spell.spell_level) : 0;
    return t.count + (t.per_slot || 0) * extra;
  };

  X.commandOptions = (spell) => {
    const e = spell.effects.find((x) => x.type === 'command');
    return e ? e.options.concat(e.log_only_options || []) : [];
  };

  // Dados de efeito continuado construidos a partir do vocabulario de efeitos.
  function buffData(ctx, f, spell, casterVars) {
    const data = {};
    for (const e of spell.effects) {
      if (e.type === 'bonus_die') { data.bonus_die = e.die; data.applies_to = e.applies_to.slice(); }
      if (e.type === 'check_bonus_die') { data.check_die = e.die; data.skill = f.option; }
      if (e.type === 'condition_immunity') {
        (data.immunities = data.immunities || []).push({ condition: e.condition, vs_creature_types: e.vs_creature_types || null });
      }
      if (e.type === 'temp_hp_each_turn') data.temp_hp_each_turn = rules().evalFormula(e.value, casterVars);
      if (e.type === 'attackers_disadvantage') data.attackers_disadvantage = e.creature_types.slice();
      if (e.type === 'ac_bonus') data.ac_bonus = e.value;
      if (e.type === 'extra_damage' && e.on === 'weapon_hit') {
        data.extra_damage = { dice: X.perSlotDice(e, spell, f.slot), damage_type: e.damage_type, on: e.on };
      }
    }
    return data;
  }

  // quadro: { pid, spellId, slot, targets, option, group }
  F.spell = (ctx, f) => {
    const state = ctx.state;
    const caster = state.participants[f.pid];
    const spell = X.row('spells', f.spellId);
    const entry = X.sheetSpell(caster, f.spellId);
    const casting = entry.casting;
    const vars = X.vars(state, f.pid, { spell_mod: casting.mod, spell_dc: casting.save_dc, slot_level: f.slot });
    const ret = X.take(f, 'ret');
    if (f.step === 0) { f.index = 0; f.step = 1; return; }

    const targetPid = f.targets[f.index];
    if (targetPid === undefined) { X.pop(ctx, f); return; }
    const target = state.participants[targetPid];
    const advance = () => { f.index += 1; f.step = 1; };
    const types = spell.effects.map((e) => e.type);

    if (types.includes('save_damage') || types.includes('command')) {
      if (f.step === 1) {
        if (!X.present(target)) { advance(); return; }
        const effect = spell.effects.find((e) => e.type === 'save_damage');
        f.step = 2;
        X.push(ctx, {
          kind: 'save', pid: targetPid, ability: spell.save.ability, dc: casting.save_dc, source: f.pid,
          cover: effect && effect.ignore_cover ? 'none' : combat.grid.cover(state, f.pid, targetPid),
          label: `resistência de ${X.abilityName(spell.save.ability)} (${spell.name})`,
        });
        return;
      }
      if (f.step === 2) {
        if (ret.success) { advance(); return; }
        if (types.includes('command')) {
          if (X.present(target)) {
            X.addEffect(ctx, targetPid, {
              key: 'command', name: `${spell.name}: ${X.commandLabel(f.option)}`, source_pid: f.pid,
              data: { option: f.option }, expires: { when: 'end', pid: targetPid, remaining: 1 },
            });
          }
          advance();
          return;
        }
        const dice = X.scaled(spell, caster.sheet.level, 'damage_dice');
        const roll = X.roll(ctx, f.pid, spell.name, dice);
        f.step = 3;
        X.push(ctx, {
          kind: 'damage', target: targetPid, source: f.pid, label: `${spell.name}: ${X.diceText(roll)}`,
          parts: [{ amount: roll.total, type: spell.damage_type }],
        });
        return;
      }
      advance();
      return;
    }

    if (!X.present(target)) { advance(); return; }
    let buff = true;
    for (const e of spell.effects) {
      if (e.type === 'heal') {
        buff = false;
        const base = X.perSlotDice(e, spell, f.slot);
        const roll = X.roll(ctx, f.pid, spell.name, e.bonus ? `${base} + ${e.bonus}` : base, { vars });
        X.heal(ctx, targetPid, roll.total, `${spell.name}: ${X.diceText(roll)}`);
      }
      if (e.type === 'remove_condition') {
        buff = false;
        X.removeConditions(ctx, targetPid, (c) => c.id === f.option, spell.name);
      }
      if (e.type === 'hp_max_increase') {
        buff = false;
        const amount = e.value + e.per_slot * Math.max(0, f.slot - spell.spell_level);
        const effect = X.addEffect(ctx, targetPid, {
          key: spell.id, name: spell.name, source_pid: f.pid, data: { endable: true }, expires: X.lasting(f.pid, spell.duration.rounds),
        });
        effect.data.hp_max = amount;
        target.max_hp += amount;
        X.log(ctx, 'effect_added', targetPid, `${target.name} ganha +${amount} de PV máximo (${spell.name}).`);
        X.heal(ctx, targetPid, amount, spell.name);
      }
    }
    if (buff) {
      const concentrating = spell.duration.concentration;
      // Se a Concentracao se perdeu antes de aplicar, o efeito nao entra.
      if (!concentrating || caster.concentration === f.group) {
        const data = buffData(ctx, f, spell, vars);
        if (concentrating) data.group = f.group;
        else data.endable = true;
        X.addEffect(ctx, targetPid, {
          key: spell.id, name: spell.name, source_pid: f.pid, concentration: concentrating,
          data, expires: X.lasting(f.pid, spell.duration.rounds),
        });
        X.log(ctx, 'effect_added', targetPid, `${target.name} fica sob o efeito de ${spell.name}.`);
      }
    }
    advance();
  };

  // Sopro: dano rolado uma vez; cada criatura na area testa Destreza (p. 16, p. 84).
  F.breath = (ctx, f) => {
    const state = ctx.state;
    const ret = X.take(f, 'ret');
    if (f.step === 0) {
      const roll = X.roll(ctx, f.pid, f.name, f.dice);
      f.amount = roll.total;
      X.log(ctx, 'breath', f.pid, `${f.name}: ${X.diceText(roll)} de dano ${X.damageName(f.type)}.`, { dice_result: roll.total, cells: f.cells });
      f.index = 0;
      f.step = 1;
      return;
    }
    const targetPid = f.targets[f.index];
    if (targetPid === undefined) { X.pop(ctx, f); return; }
    const target = state.participants[targetPid];
    if (f.step === 1) {
      if (!X.present(target)) { f.index += 1; return; }
      const cover = combat.grid.cover(state, f.pid, targetPid);
      f.step = 2;
      X.push(ctx, {
        kind: 'save', pid: targetPid, ability: f.ability, dc: f.dc, source: f.pid, cover,
        label: `resistência de ${X.abilityName(f.ability)} (${f.name})`,
      });
      return;
    }
    if (f.step === 2) {
      f.step = 3;
      X.push(ctx, {
        kind: 'damage', target: targetPid, source: f.pid, label: f.name,
        parts: [{ amount: f.amount, type: f.type }], half: Boolean(ret.success && f.onSuccess === 'half'),
      });
      return;
    }
    f.index += 1;
    f.step = 1;
  };

  // Repelir Inimigos (p. 55).
  F.abjure = (ctx, f) => {
    const ret = X.take(f, 'ret');
    if (f.step === 0) { f.index = 0; f.step = 1; return; }
    const targetPid = f.targets[f.index];
    if (targetPid === undefined) { X.pop(ctx, f); return; }
    if (f.step === 1) {
      if (!X.present(ctx.state.participants[targetPid])) { f.index += 1; return; }
      f.step = 2;
      X.push(ctx, {
        kind: 'save', pid: targetPid, ability: f.ability, dc: f.dc, source: f.pid,
        label: `resistência de ${X.abilityName(f.ability)} (${f.name})`,
      });
      return;
    }
    if (!ret.success && X.present(ctx.state.participants[targetPid])) {
      X.addCondition(ctx, targetPid, f.condition, {
        source_pid: f.pid, expires: X.lasting(f.pid, f.rounds),
        data: { ends_on_damage: f.endsOnDamage, one_of: f.oneOf },
      });
    }
    f.index += 1;
    f.step = 1;
  };

  // Primeiros socorros (p. 18).
  F.help = (ctx, f) => {
    const ret = X.take(f, 'ret');
    if (f.step === 0) {
      f.step = 1;
      X.push(ctx, { kind: 'check', pid: f.pid, skill: 'medicine', dc: rules().constants.STABILIZE_DC });
      return;
    }
    const t = ctx.state.participants[f.target];
    if (ret.success && t.status === 'unconscious') X.stabilize(ctx, f.target);
    X.pop(ctx, f);
  };

  F.escape = (ctx, f) => {
    const ret = X.take(f, 'ret');
    if (f.step === 0) {
      f.step = 1;
      X.push(ctx, { kind: 'check', pid: f.pid, skill: f.skill, dc: f.dc });
      return;
    }
    if (ret.success) X.releaseGrapple(ctx, f.pid, f.source, 'escapou');
    X.pop(ctx, f);
  };

  // Agarrar e Empurrar: o alvo escolhe Forca ou Destreza (a melhor) (p. 190).
  F.unarmed = (ctx, f) => {
    const state = ctx.state;
    const ret = X.take(f, 'ret');
    const t = state.participants[f.target];
    const a = state.participants[f.pid];
    if (f.step === 0) {
      if (!X.present(t)) { X.pop(ctx, f); return; }
      const dc = rules().constants.UNARMED_DC_BASE + a.sheet.abilities.strength.mod + a.sheet.proficiency_bonus;
      const str = t.sheet.abilities.strength.save;
      const dex = t.sheet.abilities.dexterity.save;
      const ability = dex > str ? 'dexterity' : 'strength';
      f.dc = dc;
      f.step = 1;
      X.push(ctx, {
        kind: 'save', pid: f.target, ability, dc, source: f.pid,
        label: `resistência de ${X.abilityName(ability)} (${f.mode === 'grapple' ? 'Agarrar' : 'Empurrar'})`,
      });
      return;
    }
    X.pop(ctx, f);
    if (ret.success || !X.present(t) || a.status !== 'ok') return;
    if (f.mode === 'grapple') {
      X.addCondition(ctx, f.target, 'grappled', {
        source_pid: f.pid, data: { dc: f.dc, reach: rules().constants.MELEE_REACH },
      });
    } else if (f.mode === 'shove_prone') {
      X.addCondition(ctx, f.target, 'prone', { source_pid: f.pid });
    } else {
      const moved = X.pushAway(ctx, f.pid, f.target, rules().constants.SHOVE_DISTANCE);
      X.log(ctx, 'shove', f.pid, moved ? `${t.name} é empurrado ${moved} pés.` : `${t.name} não pode ser empurrado (há um obstáculo).`);
    }
  };
})(globalThis.RPG = globalThis.RPG || {});
