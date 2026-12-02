(function (RPG) {
  'use strict';

  // Rolagens da ficha, fora do motor de combate.
  const character = (RPG.character = RPG.character || {});
  const lib = (character.internal = character.internal || {});

  const PHYSICAL = ['strength', 'dexterity'];
  const NO_RNG = 'Gerador de dados (rng) não informado.';

  // Auras do proprio personagem que somam em resistencias (ele esta sempre dentro delas).
  function ownSaveAuras(sheet) {
    if (sheet.status !== 'ok') return [];
    return sheet.effects
      .filter((e) => e.type === 'aura' && e.effect && e.effect.type === 'save_bonus')
      .map((e) => {
        const value = Number(e.effect.value) || 0;
        return { label: e.origin_name, value: e.effect.min !== undefined ? Math.max(e.effect.min, value) : value };
      });
  }

  function prepare(sheet, spec) {
    const { kind, ability, skill, attackId } = spec;
    const physicalPenalty = (id) => Boolean(sheet.abilities[id].save_disadvantage) && PHYSICAL.includes(id);
    if (ability !== undefined && ability !== null && !sheet.abilities[ability]) return lib.refuse('Atributo inválido.');

    if (kind === 'check') {
      if (skill) {
        const check = sheet.checks[skill];
        if (!check) return lib.refuse('Perícia inválida.');
        const used = ability || check.ability;
        const standard = used === check.ability;
        return {
          ok: true,
          mod: standard ? check.mod : sheet.abilities[used].mod + (check.proficient ? sheet.proficiency_bonus : 0),
          adv: check.advantage,
          dis: standard ? check.disadvantage : physicalPenalty(used),
          label: `Teste de ${check.name} (${lib.abilityName(used)})`,
        };
      }
      if (!ability) return lib.refuse('Informe o atributo ou a perícia do teste.');
      return {
        ok: true, mod: sheet.abilities[ability].mod, adv: false, dis: physicalPenalty(ability),
        label: `Teste de ${lib.abilityName(ability)}`,
      };
    }
    if (kind === 'save') {
      if (!ability) return lib.refuse('Informe o atributo da resistência.');
      if (sheet.status !== 'ok' && PHYSICAL.includes(ability)) {
        return lib.refuse(`${sheet.name} está inconsciente e falha automaticamente em resistências de Força e Destreza.`);
      }
      return {
        ok: true, mod: sheet.abilities[ability].save, adv: false, dis: physicalPenalty(ability),
        flat: ownSaveAuras(sheet), label: `Resistência de ${lib.abilityName(ability)}`,
      };
    }
    if (kind === 'initiative') {
      const { mod, advantage, disadvantage } = sheet.initiative;
      return { ok: true, mod, adv: advantage, dis: disadvantage, label: 'Iniciativa' };
    }
    if (kind === 'attack') {
      const attack = sheet.attacks.find((a) => a.id === attackId);
      if (!attack) return lib.refuse('Ataque não encontrado na ficha.');
      return {
        ok: true, mod: attack.attack_bonus, adv: false, dis: attack.disadvantage,
        critRange: sheet.crit_range, label: `Ataque: ${attack.name}`,
      };
    }
    return lib.refuse('Tipo de rolagem desconhecido.');
  }

  function roll(charId, spec, db, opts) {
    if (!lib.find(db, 'characters', charId)) return lib.refuse('Personagem não encontrado.');
    const request = spec || {};
    const rng = opts && opts.rng;
    if (!rng) return lib.refuse(NO_RNG);
    const sheet = character.derive(charId, db);
    if (sheet.status === 'dead') return lib.refuse(`${sheet.name} está morto.`);
    if (request.kind !== 'save' && sheet.status !== 'ok') {
      return lib.refuse(`${sheet.name} está inconsciente e não pode agir.`);
    }
    const data = prepare(sheet, request);
    if (!data.ok) return data;
    const result = RPG.core.rules.d20Test({
      kind: request.kind,
      mod: data.mod,
      dc: request.dc === undefined ? null : request.dc,
      adv: Boolean(request.adv) || data.adv,
      dis: Boolean(request.dis) || data.dis,
      critRange: data.critRange,
      flat: data.flat || [],
      rng,
    });
    return { ok: true, result, label: data.label };
  }

  // Soma n vezes os dados de `extra` a `base`, juntando dados de mesmas faces.
  function addDice(base, extra, times) {
    if (!extra || times <= 0) return base;
    const parsed = RPG.core.dice.parse(base);
    const bonus = RPG.core.dice.parse(extra);
    for (const term of bonus.terms) {
      const same = parsed.terms.find((t) => t.sides === term.sides && t.sign === term.sign);
      if (same) same.count += term.count * times;
      else parsed.terms.push({ ...term, count: term.count * times });
    }
    const text = parsed.terms.map((t) => `${t.count}d${t.sides}`).join(' + ');
    return lib.damageExpression(text, parsed.flat + bonus.flat * times);
  }

  function attackParts(sheet, attack, versatile) {
    if (versatile && !attack.versatile_available) {
      return lib.refuse(attack.versatile_dice
        ? `Não é possível usar ${attack.name} com as duas mãos: a outra mão está ocupada.`
        : `${attack.name} não é uma arma Versátil.`);
    }
    const twoHanded = attack.kind === 'melee' && (attack.two_handed || Boolean(versatile));
    const floor = sheet.effects.find((e) => e.type === 'damage_die_min' && e.filter === 'two_handed_melee');
    const minDie = twoHanded && floor ? floor.min : 0;
    const parts = attack.damage.map((d, index) => ({
      expression: lib.damageExpression(index === 0 && versatile ? attack.versatile_dice : d.dice, d.bonus),
      damage_type: d.type,
      label: attack.name,
      minDie,
    }));
    for (const e of sheet.effects.filter((x) => x.type === 'extra_damage')) {
      const applies = (e.on === 'melee_weapon_or_unarmed_hit' && attack.kind !== 'ranged')
        || (e.on === 'weapon_hit' && attack.kind !== 'unarmed');
      if (applies) parts.push({ expression: e.dice, damage_type: e.damage_type, label: e.origin_name, minDie: 0 });
    }
    return { ok: true, label: attack.name, parts };
  }

  function skillParts(sheet, skillId) {
    const skill = sheet.skills.find((s) => s.skill_id === skillId);
    if (!skill) return lib.refuse('O personagem não possui essa habilidade.');
    if (!skill.unlocked) return lib.refuse(skill.locked_reason);
    const expression = skill.damage_dice || skill.damage;
    if (!expression) return lib.refuse(`${skill.name} não causa dano.`);
    return {
      ok: true, label: skill.name,
      parts: [{ expression, damage_type: skill.damage_type, label: skill.name, minDie: 0 }],
    };
  }

  function spellParts(sheet, db, spellId, slotLevel) {
    const known = sheet.spells.find((s) => s.spell_id === spellId);
    if (!known) return lib.refuse('Magia não preparada ou desconhecida por este personagem.');
    const spell = lib.find(db, 'spells', spellId);
    if (spell.automation === 'reference') return lib.refuse(`${spell.name} está disponível apenas para consulta neste MVP.`);
    let expression = spell.damage_dice || spell.damage;
    if (!expression) return lib.refuse(`${spell.name} não causa dano.`);
    let label = spell.name;
    if (spell.spell_level === 0) {
      const entry = lib.scalingEntry(spell.scaling, sheet.level);
      if (entry && entry.damage_dice) expression = entry.damage_dice;
    } else {
      const slot = slotLevel === undefined || slotLevel === null ? spell.spell_level : slotLevel;
      const highest = Math.max(spell.spell_level, 0, ...sheet.slots.map((s) => s.level));
      if (!Number.isInteger(slot) || slot < spell.spell_level) {
        return lib.refuse(`${spell.name} exige um espaço de ${spell.spell_level}º círculo ou superior.`);
      }
      if (slot > highest) return lib.refuse(`${sheet.name} não tem espaços de magia de ${slot}º círculo.`);
      const scaled = (spell.effects || []).find((e) => e.per_slot_dice
        && ['extra_damage', 'area_damage', 'save_damage'].includes(e.type));
      if (scaled) expression = addDice(expression, scaled.per_slot_dice, slot - spell.spell_level);
      label = `${spell.name} (${slot}º círculo)`;
    }
    return { ok: true, label, parts: [{ expression, damage_type: spell.damage_type, label: spell.name, minDie: 0 }] };
  }

  function damage(charId, spec, db, opts) {
    if (!lib.find(db, 'characters', charId)) return lib.refuse('Personagem não encontrado.');
    const request = spec || {};
    const rng = opts && opts.rng;
    if (!rng) return lib.refuse(NO_RNG);
    const sheet = character.derive(charId, db);
    let data;
    if (request.attackId) {
      const attack = sheet.attacks.find((a) => a.id === request.attackId);
      data = attack ? attackParts(sheet, attack, request.versatile) : lib.refuse('Ataque não encontrado na ficha.');
    } else if (request.skillId) {
      data = skillParts(sheet, request.skillId);
    } else if (request.spellId) {
      data = spellParts(sheet, db, request.spellId, request.slotLevel);
    } else if (request.inventoryId) {
      const attack = sheet.attacks.find((a) => a.inventory_id === request.inventoryId);
      if (attack) data = attackParts(sheet, attack, request.versatile);
      else {
        const entry = sheet.inventory.find((i) => i.inventory_id === request.inventoryId);
        data = lib.refuse(entry ? `${entry.name} não causa dano.` : 'Item não encontrado no inventário.');
      }
    } else {
      data = lib.refuse('Informe o ataque, a habilidade, a magia ou o item.');
    }
    if (!data.ok) return data;
    const rolls = data.parts.map((p) => {
      const result = RPG.core.dice.roll(p.expression, {
        rng, vars: sheet.vars, crit: Boolean(request.crit), minDie: p.minDie,
      });
      return { expression: result.expression, roll: result, damage_type: p.damage_type, label: p.label };
    });
    // Penalidades podem levar o dano a 0, nunca abaixo (p. 16).
    const total = rolls.reduce((acc, r) => acc + Math.max(0, r.roll.total), 0);
    const label = `Dano: ${data.label}${request.crit ? ' (crítico)' : ''}`;
    return { ok: true, label, rolls, total };
  }

  character.checks = { roll, damage };
})(globalThis.RPG = globalThis.RPG || {});
