(function (RPG) {
  'use strict';

  // character.derive(charId, db) -> Ficha (CONTRATOS secao 4). Pura.
  const character = (RPG.character = RPG.character || {});
  const lib = (character.internal = character.internal || {});

  const PHYSICAL = ['strength', 'dexterity'];
  const part = (label, value) => ({ label, value });
  const sum = (breakdown) => breakdown.reduce((acc, b) => acc + b.value, 0);
  const effectsOf = (m, type) => m.effects.filter((e) => e.type === type);
  const hasAdvantage = (m, on) => effectsOf(m, 'advantage').some((e) => e.on === on);

  function untrainedPenalty(m, ability) {
    return m.untrainedArmor && PHYSICAL.includes(ability);
  }

  function saveBonuses(m) {
    return effectsOf(m, 'save_bonus').map((e) => {
      const value = lib.evaluate(e.value, m.vars) || 0;
      return part(e.origin_name, e.min !== undefined ? Math.max(e.min, value) : value);
    });
  }

  function abilityBlock(m) {
    const bonuses = saveBonuses(m);
    const out = {};
    for (const id of lib.ABILITIES) {
      const proficient = m.isNpc
        ? m.template.save_bonuses[id] !== m.mods[id]
        : Boolean(m.klass && m.klass.saving_throws.includes(id));
      const base = m.isNpc ? m.template.save_bonuses[id] : m.mods[id] + (proficient ? m.pb : 0);
      out[id] = {
        score: m.scores[id],
        mod: m.mods[id],
        save: base + sum(bonuses),
        save_proficient: proficient,
        save_disadvantage: untrainedPenalty(m, id),
        save_breakdown: [
          ...(m.isNpc ? [part('Ficha do monstro', base)]
            : [part(lib.abilityName(id), m.mods[id]), ...(proficient ? [part('Proficiência', m.pb)] : [])]),
          ...bonuses,
        ],
      };
    }
    return out;
  }

  function checkBlock(m) {
    const out = {};
    const armor = !m.isNpc && m.worn.armor ? m.worn.armor : null;
    for (const prof of lib.rows(m.db, 'proficiencies').filter((p) => p.type === 'skill')) {
      const fixed = m.isNpc ? (m.template.skill_bonuses || {})[prof.id] : undefined;
      const proficient = m.isNpc ? fixed !== undefined : m.proficiencies.has(prof.id);
      let mod = m.mods[prof.ability] + (proficient ? m.pb : 0);
      if (m.isNpc && fixed !== undefined) mod = fixed;
      const reasons = [];
      if (untrainedPenalty(m, prof.ability)) reasons.push('Armadura sem treinamento');
      if (prof.id === 'stealth' && armor && armor.armor && armor.armor.stealth_disadvantage) reasons.push(armor.item.name);
      out[prof.id] = {
        name: prof.name,
        ability: prof.ability,
        mod,
        proficient,
        advantage: hasAdvantage(m, `check:${prof.id}`),
        disadvantage: reasons.length > 0,
        disadvantage_reasons: reasons,
      };
    }
    return out;
  }

  function passivePerception(m, checks) {
    if (m.isNpc) return m.template.passive_perception;
    const check = checks.perception;
    let value = lib.constant('PASSIVE_BASE') + check.mod;
    if (check.advantage && !check.disadvantage) value += lib.constant('PASSIVE_MODE_BONUS');
    if (check.disadvantage && !check.advantage) value -= lib.constant('PASSIVE_MODE_BONUS');
    return value;
  }

  function armorClass(m) {
    const breakdown = [];
    const { armor, shield } = m.worn;
    if (m.isNpc) {
      breakdown.push(...structuredClone(m.template.ac_breakdown || [part('Ficha do monstro', m.template.ac)]));
    } else if (armor && armor.armor) {
      const a = armor.armor;
      breakdown.push(part(armor.item.name, a.base_ac));
      if (a.dex_cap !== 0) {
        const dex = a.dex_cap === null || a.dex_cap === undefined ? m.mods.dexterity : Math.min(m.mods.dexterity, a.dex_cap);
        breakdown.push(part('Modificador de Destreza', dex));
      }
      if (armor.item.magic_bonus && lib.isActive(armor)) breakdown.push(part('Armadura mágica', armor.item.magic_bonus));
    } else {
      breakdown.push(part('Base sem armadura', lib.constant('BASE_ARMOR_CLASS')));
      breakdown.push(part('Modificador de Destreza', m.mods.dexterity));
    }
    if (!m.isNpc && shield && shield.armor && m.shieldTrained) {
      breakdown.push(part(shield.item.name, shield.armor.base_ac + (lib.isActive(shield) ? shield.item.magic_bonus || 0 : 0)));
    }
    for (const e of effectsOf(m, 'ac_bonus')) {
      if (e.duration_rounds) continue;
      if (e.condition === 'wearing_armor' && !armor) continue;
      breakdown.push(part(e.origin_name, lib.evaluate(e.value, m.vars) || 0));
    }
    return { value: sum(breakdown), breakdown };
  }

  function initiative(m) {
    const breakdown = m.isNpc
      ? [part('Ficha do monstro', m.template.initiative_bonus)]
      : [part('Modificador de Destreza', m.mods.dexterity)];
    for (const e of effectsOf(m, 'initiative_bonus')) breakdown.push(part(e.origin_name, lib.evaluate(e.value, m.vars) || 0));
    return {
      mod: sum(breakdown),
      advantage: hasAdvantage(m, 'initiative'),
      disadvantage: untrainedPenalty(m, 'dexterity'),
      breakdown,
    };
  }

  function speed(m) {
    const base = m.isNpc ? m.template.speed : (m.race ? m.race.speed : 0);
    const breakdown = [part(m.isNpc ? 'Ficha do monstro' : `Espécie: ${m.race ? m.race.name : '-'}`, base)];
    const armor = m.worn.armor;
    if (!m.isNpc && armor && armor.armor && armor.armor.strength_required
      && m.scores.strength < armor.armor.strength_required && armor.armor.speed_penalty) {
      breakdown.push(part(`Força abaixo de ${armor.armor.strength_required} (${armor.item.name})`, -armor.armor.speed_penalty));
    }
    const value = Math.max(0, sum(breakdown));
    return { value, squares: RPG.core.rules.squares(value), breakdown };
  }

  function weaponProficient(klass, weapon) {
    const list = (klass && klass.weapon_proficiencies) || [];
    if (list.includes(weapon.category)) return true;
    if (weapon.category !== 'martial') return false;
    const light = weapon.properties.includes('light');
    if (list.includes('martial_light') && light) return true;
    return list.includes('martial_finesse_or_light') && (light || weapon.properties.includes('finesse'));
  }

  function masteredWeapons(m) {
    const set = new Set();
    if (!effectsOf(m, 'weapon_mastery').length) return set;
    for (const choice of m.choices) {
      if (choice.type === 'weapon_mastery') for (const id of [].concat(choice.value)) set.add(id);
    }
    return set;
  }

  const stock = (m, itemId) => m.inventory.filter((e) => e.item.id === itemId).reduce((acc, e) => acc + e.row.quantity, 0);

  function weaponAttack(m, entry, mastered) {
    const { row, item, weapon } = entry;
    const props = weapon.properties;
    const ranged = weapon.kind === 'ranged';
    let ability = ranged ? 'dexterity' : 'strength';
    if (props.includes('finesse')) {
      const other = ability === 'strength' ? 'dexterity' : 'strength';
      if (m.mods[other] > m.mods[ability]) ability = other;
    }
    const proficient = weaponProficient(m.klass, weapon);
    const magic = !item.requires_attunement || row.attuned ? item.magic_bonus || 0 : 0;
    const breakdown = [part(lib.abilityName(ability), m.mods[ability])];
    if (proficient) breakdown.push(part('Proficiência', m.pb));
    if (magic) breakdown.push(part('Arma mágica', magic));
    for (const e of effectsOf(m, 'attack_bonus')) {
      if (e.filter === 'ranged_weapon' && !ranged) continue;
      breakdown.push(part(e.origin_name, lib.evaluate(e.value, m.vars) || 0));
    }
    const reasons = [];
    if (untrainedPenalty(m, ability)) reasons.push('Armadura sem treinamento');
    if (props.includes('heavy')) {
      const needed = ranged ? 'dexterity' : 'strength';
      const minimum = lib.constant('HEAVY_MIN_SCORE');
      if (m.scores[needed] < minimum) reasons.push(`Arma Pesada exige ${lib.abilityName(needed)} ${minimum}`);
    }
    const offOther = m.worn.off && m.worn.off.row.id !== row.id;
    const handsFree = !m.worn.shield && !offOther && row.slot !== 'off_hand';
    const thrown = props.includes('thrown');
    return {
      id: row.id,
      inventory_id: row.id,
      item_id: item.id,
      name: item.name,
      kind: weapon.kind,
      ability,
      attack_bonus: sum(breakdown),
      damage: [{ dice: weapon.damage_dice, bonus: m.mods[ability] + magic, type: weapon.damage_type }],
      reach: lib.constant('MELEE_REACH') + (props.includes('reach') ? lib.constant('SQUARE_FEET') : 0),
      range: weapon.range ? { ...weapon.range } : null,
      thrown,
      properties: [...props],
      mastery: mastered.has(weapon.base_item_id) ? weapon.mastery : null,
      two_handed: props.includes('two_handed'),
      quantity: thrown ? row.quantity : null,
      // O dado maior fica informado; so vale com a outra mao livre (S-10).
      versatile_dice: weapon.versatile_dice || null,
      versatile_available: Boolean(weapon.versatile_dice) && handsFree,
      ammunition: weapon.ammunition_item_id
        ? { item_id: weapon.ammunition_item_id, quantity: stock(m, weapon.ammunition_item_id) } : null,
      proficient,
      magic_bonus: magic,
      equipped: row.equipped,
      slot: row.slot,
      disadvantage: reasons.length > 0,
      disadvantage_reasons: reasons,
      breakdown,
    };
  }

  // Ataques de monstro: numeros prontos do modelo, sem somar atributo nem arma do inventario.
  function monsterAttack(m, source) {
    const entry = m.inventory.find((e) => e.item.id === source.item_id) || null;
    return {
      id: source.id,
      inventory_id: entry ? entry.row.id : null,
      item_id: source.item_id || null,
      name: source.name,
      kind: source.kind,
      ability: source.kind === 'ranged' ? 'dexterity' : 'strength',
      attack_bonus: source.attack_bonus,
      damage: [{ dice: source.damage_dice, bonus: source.damage_bonus, type: source.damage_type }],
      reach: source.reach,
      range: source.range ? { ...source.range } : null,
      thrown: Boolean(source.thrown),
      properties: [...(source.properties || [])],
      mastery: null,
      two_handed: (source.properties || []).includes('two_handed'),
      quantity: source.thrown ? stock(m, source.item_id) : null,
      versatile_dice: null,
      versatile_available: false,
      ammunition: null,
      proficient: true,
      magic_bonus: 0,
      equipped: Boolean(entry && entry.row.equipped),
      slot: entry ? entry.row.slot : null,
      disadvantage: false,
      disadvantage_reasons: [],
      breakdown: [part('Ficha do monstro', source.attack_bonus)],
    };
  }

  function unarmedAttack(m) {
    const mod = m.mods.strength;
    const breakdown = [part('Força', mod), part('Proficiência', m.pb)];
    const reasons = untrainedPenalty(m, 'strength') ? ['Armadura sem treinamento'] : [];
    return {
      id: 'unarmed', inventory_id: null, item_id: null, name: 'Ataque Desarmado', kind: 'unarmed', ability: 'strength',
      attack_bonus: sum(breakdown),
      damage: [{ dice: null, bonus: Math.max(0, lib.constant('UNARMED_DAMAGE_BASE') + mod), type: 'bludgeoning' }],
      reach: lib.constant('MELEE_REACH'), range: null, thrown: false, properties: [], mastery: null, two_handed: false,
      quantity: null, versatile_dice: null, versatile_available: false, ammunition: null, proficient: true, magic_bonus: 0,
      equipped: false, slot: null, disadvantage: reasons.length > 0, disadvantage_reasons: reasons, breakdown,
    };
  }

  function attackList(m, mastered) {
    if (m.isNpc) return [...m.template.attacks.map((a) => monsterAttack(m, a)), unarmedAttack(m)];
    const order = (e) => (e.row.slot === 'main_hand' ? 0 : e.row.slot === 'off_hand' ? 1 : 2);
    const weapons = m.inventory.filter((e) => e.weapon && e.row.quantity > 0).sort((a, b) => order(a) - order(b));
    return [...weapons.map((e) => weaponAttack(m, e, mastered)), unarmedAttack(m)];
  }

  // Dado de dano de uma magia no circulo base (truques escalam pelo nivel do personagem).
  function spellBaseDice(m, spell) {
    if (spell.spell_level === 0) {
      const entry = lib.scalingEntry(spell.scaling, m.level);
      if (entry && entry.damage_dice) return entry.damage_dice;
    }
    return spell.damage_dice || spell.damage || null;
  }

  function castReason(m, row, spell, resources) {
    const status = m.row.status;
    if (status !== 'ok') return `${m.row.name} não pode conjurar agora (inconsciente ou fora de ação).`;
    if (spell.automation === 'reference') return 'Magia apenas para consulta neste MVP.';
    if (m.untrainedArmor) return 'Não é possível conjurar usando armadura sem treinamento.';
    if (!row.prepared && !row.always_prepared) return 'Magia não preparada.';
    if (spell.spell_level > 0) {
      const free = row.free_resource && resources.some((r) => r.key === row.free_resource && r.current > 0);
      const slot = resources.some((r) => r.key.startsWith('spell_slot_')
        && Number(r.key.slice('spell_slot_'.length)) >= spell.spell_level && r.current > 0);
      if (!free && !slot) {
        return `Sem espaço de magia de ${spell.spell_level}º círculo ou superior${row.free_resource ? ' nem uso gratuito' : ''}.`;
      }
    }
    if (spell.material && spell.material.item_id && stock(m, spell.material.item_id) < 1) {
      const item = lib.find(m.db, 'items', spell.material.item_id);
      return `Falta o componente material: ${item ? item.name : spell.material.item_id}.`;
    }
    return null;
  }

  function spellList(m, resources) {
    const classAbility = m.klass && m.klass.spellcasting ? m.klass.spellcasting.ability : null;
    return m.spellRows.map((row) => {
      const spell = lib.find(m.db, 'spells', row.spell_id);
      if (!spell) return null;
      const ability = row.casting_ability || classAbility;
      const mod = ability ? m.mods[ability] : 0;
      const reason = castReason(m, row, spell, resources);
      return {
        spell_id: spell.id,
        name: spell.name,
        name_en: spell.name_en,
        description: spell.description,
        spell_level: spell.spell_level,
        prepared: row.prepared,
        always_prepared: row.always_prepared,
        origin: row.origin,
        free_resource: row.free_resource || null,
        casting: {
          ability, mod, save_dc: lib.constant('SAVE_DC_BASE') + mod + m.pb, attack_bonus: mod + m.pb,
        },
        castable: !reason,
        reason,
        damage_preview: lib.damagePreview(m.db, spellBaseDice(m, spell), spell.damage_type, m.vars),
        automation: spell.automation,
        automation_note: spell.automation_note || null,
      };
    }).filter(Boolean).sort((a, b) => a.spell_level - b.spell_level || a.name.localeCompare(b.name, 'pt-BR'));
  }

  function skillEntries(m) {
    return m.skills.map(({ skill, origin, unlocked, locked_reason: reason }) => ({
      skill_id: skill.id,
      name: skill.name,
      name_en: skill.name_en,
      description: skill.description,
      origin,
      required_level: skill.required_level,
      unlocked,
      locked_reason: reason,
      action_type: skill.action_type,
      trigger: skill.trigger || null,
      damage: skill.damage || null,
      damage_dice: skill.damage_dice || null,
      damage_type: skill.damage_type || null,
      damage_preview: lib.damagePreview(m.db, skill.damage_dice || skill.damage, skill.damage_type, m.vars),
      range: skill.range === undefined ? null : skill.range,
      area: skill.area ? structuredClone(skill.area) : null,
      save: skill.save ? { ...skill.save } : null,
      effects: structuredClone(skill.effects || []),
      resource: skill.resource ? { ...skill.resource } : null,
      resource_key: skill.resource ? skill.resource.key : (skill.grants_resource ? skill.grants_resource.key : null),
      requirements: [...(skill.requirements || [])],
      automation: skill.automation,
      automation_note: skill.automation_note || null,
      source: skill.source ? { ...skill.source } : null,
    }));
  }

  function resistanceText(m, effect) {
    return `Resistência a ${lib.damageTypeName(m.db, effect.damage_type)}`;
  }

  function itemSummary(m, entry) {
    const { item, weapon, armor } = entry;
    const parts = [];
    if (weapon) {
      parts.push(`${weapon.damage_dice} ${lib.damageTypeName(m.db, weapon.damage_type)}`);
      const props = weapon.properties.map((p) => {
        const name = lib.PROPERTY_NAMES[p] || p;
        if (p === 'versatile') return `${name} (${weapon.versatile_dice})`;
        if ((p === 'thrown' || p === 'ammunition') && weapon.range) return `${name} (${weapon.range.normal}/${weapon.range.long} pés)`;
        return name;
      });
      if (props.length) parts.push(props.join(', '));
      const mastery = lib.find(m.db, 'weapon_masteries', weapon.mastery);
      if (mastery) parts.push(`Maestria: ${mastery.name}`);
      if (item.magic_bonus) parts.push(`${lib.signed(item.magic_bonus)} em ataque e dano`);
    } else if (armor) {
      const total = armor.base_ac + (item.magic_bonus || 0);
      if (armor.category === 'shield') parts.push(`${lib.signed(total)} CA`);
      else {
        let text = `CA ${total}`;
        if (armor.dex_cap === null || armor.dex_cap === undefined) text += ' + Des';
        else if (armor.dex_cap > 0) text += ` + Des (máx. ${armor.dex_cap})`;
        parts.push(text, `Armadura ${lib.ARMOR_CATEGORY_NAMES[armor.category] || armor.category}`);
        if (armor.strength_required) parts.push(`Força ${armor.strength_required}`);
        if (armor.stealth_disadvantage) parts.push('Desvantagem em Furtividade');
      }
    }
    for (const e of item.effects || []) {
      if (e.type === 'heal') parts.push(`Recupera ${lib.damageExpression(e.dice, lib.evaluate(e.bonus, m.vars))} PV`);
      if (e.type === 'resistance') {
        const hours = item.duration_hours;
        parts.push(resistanceText(m, e) + (hours ? ` por ${hours} ${hours === 1 ? 'hora' : 'horas'}` : ''));
      }
      if (e.type === 'ac_bonus') parts.push(`${lib.signed(e.value)} CA`);
      if (e.type === 'save_bonus') parts.push(`${lib.signed(e.value)} em resistências`);
    }
    if (item.requires_attunement) parts.push('Exige sintonização');
    return parts.length ? parts.join(' · ') : item.description;
  }

  function inventoryEntries(m) {
    return m.inventory.map((entry) => {
      const { row, item } = entry;
      const slots = lib.slotsFor(entry);
      // Primeiro espaco livre de impedimento diferente do atual.
      const options = slots.filter((s) => !(row.equipped && row.slot === s))
        .map((s) => ({ slot: s, reason: lib.equipBlock(m, entry, s) }));
      const open = options.filter((o) => !o.reason);
      let equipReason = null;
      if (!slots.length) equipReason = `${item.name} não pode ser equipado.`;
      else if (!open.length) equipReason = row.equipped ? `${item.name} já está equipado.` : options[0].reason;
      const attuneReason = lib.attuneBlock(m, entry);
      const useReason = lib.useBlock(m, entry);
      return {
        inventory_id: row.id,
        item_id: item.id,
        name: item.name,
        name_en: item.name_en,
        description: item.description,
        item_type: item.item_type,
        rarity: item.rarity,
        quantity: row.quantity,
        equipped: row.equipped,
        slot: row.slot,
        attuned: row.attuned,
        requires_attunement: item.requires_attunement,
        weight: item.weight === undefined ? null : item.weight,
        value: item.value === undefined ? null : item.value,
        consumable: Boolean(item.consumable),
        effects: structuredClone(item.effects || []),
        automation: item.automation,
        automation_note: item.automation_note || null,
        summary: itemSummary(m, entry),
        equippable_slots: slots,
        open_slots: open.map((o) => o.slot),
        can_equip: open.length > 0,
        equip_reason: equipReason,
        can_attune: !attuneReason,
        attune_reason: attuneReason,
        can_use: !useReason,
        use_reason: useReason,
      };
    });
  }

  function warnings(m, carried, capacity) {
    const list = [];
    const { armor, shield } = m.worn;
    if (m.untrainedArmor) {
      list.push(`Sem treinamento em ${armor.item.name}: desvantagem em testes de d20 de Força e Destreza e não pode conjurar.`);
    }
    if (!m.isNpc && shield && !m.shieldTrained) list.push(`Sem treinamento em escudos: ${shield.item.name} não soma à CA.`);
    if (!m.isNpc && armor && armor.armor && armor.armor.strength_required && m.scores.strength < armor.armor.strength_required) {
      list.push(`Força abaixo de ${armor.armor.strength_required} para ${armor.item.name}: deslocamento reduzido em ${armor.armor.speed_penalty} pés.`);
    }
    for (const entry of m.inventory) {
      if (lib.isWorn(entry) && entry.item.requires_attunement && !entry.row.attuned) {
        list.push(`${entry.item.name} está equipado sem sintonização: o benefício mágico não se aplica.`);
      }
    }
    if (!m.isNpc && carried > capacity) list.push(`Carga acima da capacidade (${carried} de ${capacity} lb). Aviso apenas informativo.`);
    return list;
  }

  function sheet(m) {
    const abilities = abilityBlock(m);
    const checks = checkBlock(m);
    const hpMax = lib.maxHp(m);
    const mastered = masteredWeapons(m);
    const resources = structuredClone(m.resources);
    const attacksPerAction = Math.max(1, m.isNpc ? m.template.attacks_per_action : 1,
      ...effectsOf(m, 'attacks_per_action').map((e) => e.value));
    const critRange = Math.min(lib.constant('NATURAL_HIT'), ...effectsOf(m, 'crit_range').map((e) => e.value));
    const carried = Math.round(m.inventory.reduce((acc, e) => acc + (e.item.weight || 0) * e.row.quantity, 0) * 100) / 100;
    const size = m.isNpc ? m.template.size : (m.race ? m.race.size : 'medium');
    const capacity = m.scores.strength * (lib.constant('CARRY_MULTIPLIER')[size] || 0);
    const nextLevel = m.isNpc ? null : lib.rows(m.db, 'levels').find((r) => r.level === m.level + 1);
    const named = (r) => (r ? { id: r.id, name: r.name } : null);
    const casting = m.klass && m.klass.spellcasting ? {
      ability: m.klass.spellcasting.ability,
      mod: m.vars.spell_mod,
      save_dc: m.vars.spell_dc,
      attack_bonus: m.vars.spell_mod + m.pb,
    } : null;
    const hitDice = m.klass ? {
      die: m.klass.hit_die,
      max: m.level,
      current: Math.max(0, m.level - (m.row.hit_dice_spent || 0)),
    } : null;

    return {
      id: m.row.id,
      name: m.row.name,
      controller: m.row.controller,
      is_npc: m.isNpc,
      level: m.level,
      experience: m.row.experience,
      next_level_xp: nextLevel ? nextLevel.experience : null,
      cr: m.isNpc ? m.template.cr : null,
      xp: m.isNpc ? m.template.xp : null,
      portrait: m.row.portrait || null,
      race: m.race
        ? { id: m.race.id, name: m.race.name, ancestry: m.ancestry ? { ...m.ancestry } : null }
        : null,
      class: m.klass ? { id: m.klass.id, name: m.klass.name, hit_die: m.klass.hit_die } : null,
      subclass: named(m.subclass),
      background: named(m.background),
      npc_template_id: m.row.npc_template_id || null,
      creature_type: m.isNpc ? m.template.creature_type : (m.race ? m.race.creature_type : 'humanoid'),
      size,
      darkvision: m.isNpc ? m.template.darkvision : (m.race ? m.race.darkvision : 0),
      proficiency_bonus: m.pb,
      abilities,
      checks,
      passive_perception: passivePerception(m, checks),
      hp: { current: Math.max(0, Math.min(m.row.current_hp, hpMax)), max: hpMax, temp: m.row.temp_hp || 0 },
      hit_dice: hitDice,
      status: m.row.status,
      death_saves: { ...m.row.death_saves },
      ac: armorClass(m),
      initiative: initiative(m),
      speed: speed(m),
      resistances: lib.unique(effectsOf(m, 'resistance')
        .filter((e) => !e.duration_rounds && e.damage_type !== 'ancestry').map((e) => e.damage_type)),
      immunities: [],
      vulnerabilities: [],
      condition_immunities: lib.unique(effectsOf(m, 'condition_immunity')
        .filter((e) => !e.vs_creature_types).map((e) => e.condition)),
      armor_penalty: m.untrainedArmor,
      attacks_per_action: attacksPerAction,
      crit_range: critRange,
      weapon_masteries: [...mastered],
      attacks: attackList(m, mastered),
      spellcasting: casting,
      spells: spellList(m, resources),
      spell_swap_available: Boolean(m.row.spell_swap_available),
      slots: resources.filter((r) => r.key.startsWith('spell_slot_'))
        .map((r) => ({ level: Number(r.key.slice('spell_slot_'.length)), current: r.current, max: r.max }))
        .sort((a, b) => a.level - b.level),
      resources,
      skills: skillEntries(m),
      feats: m.feats.map(({ row, feat }) => ({
        id: row.id, feat_id: feat.id, name: feat.name, name_en: feat.name_en, description: feat.description,
        category: feat.category, level: row.level, options: structuredClone(row.options || {}),
        automation: feat.automation, automation_note: feat.automation_note || null,
      })),
      effects: structuredClone(m.effects),
      vars: { ...m.vars },
      inventory: inventoryEntries(m),
      carried_weight: carried,
      carrying_capacity: capacity,
      warnings: warnings(m, carried, capacity),
    };
  }

  // PV maximo: dado de vida cheio no nivel 1 e valor fixo (metade do dado + 1) nos demais (p. 22-23).
  lib.maxHp = function maxHp(m) {
    if (m.isNpc) return m.template.hp;
    if (!m.klass) return m.row.max_hp;
    const con = m.mods.constitution;
    const minimum = lib.constant('MIN_HP_PER_LEVEL');
    const fixed = Math.floor(m.klass.hit_die / 2) + 1;
    return Math.max(minimum, m.klass.hit_die + con) + (m.level - 1) * Math.max(minimum, fixed + con);
  };
  lib.weaponProficient = weaponProficient;
  lib.armorClass = armorClass;
  lib.initiative = initiative;
  lib.speed = speed;
  lib.spellBaseDice = spellBaseDice;

  // Erro de programacao (id inexistente) lanca excecao.
  character.derive = function derive(charId, db) {
    const m = lib.model(charId, db);
    if (!m) throw new Error(`character.derive: personagem inexistente (${charId})`);
    return sheet(m);
  };
})(globalThis.RPG = globalThis.RPG || {});
