(function (RPG) {
  'use strict';

  // Modelo intermediario de um personagem: tudo que derive e sync precisam,
  // calculado a partir do db sem mutar nada.
  const character = (RPG.character = RPG.character || {});
  const lib = (character.internal = character.internal || {});

  // Campos de efeito que podem trazer formula (resolvidos com as variaveis do dono).
  const FORMULA_KEYS = ['bonus', 'value', 'amount', 'targets', 'attack_bonus', 'damage'];
  const GRANT_PRIORITY = ['feature', 'subclass', 'feat'];

  function abilityScores(base, feats) {
    const scores = {};
    for (const id of lib.ABILITIES) scores[id] = base[id];
    const ordered = [...feats].sort((a, b) => (a.row.level || 0) - (b.row.level || 0));
    for (const { row, feat } of ordered) {
      const increases = (row.options && row.options.abilities) || {};
      const max = (feat.ability_increase && feat.ability_increase.max) || lib.constant('MAX_ABILITY_SCORE');
      for (const [id, amount] of Object.entries(increases)) {
        if (scores[id] === undefined) continue;
        // Um aumento nunca passa do limite do talento, nem reduz um valor ja maior.
        scores[id] = Math.min(scores[id] + amount, Math.max(max, scores[id]));
      }
    }
    return scores;
  }

  function lockedReason(m, skill, origin) {
    if (m.isNpc) return null;
    const needsLevel = m.level < skill.required_level;
    if (origin === 'subclass') {
      const sub = lib.find(m.db, 'subclasses', skill.subclass_id);
      const subName = sub ? sub.name : skill.subclass_id;
      const chosen = m.row.subclass_id === skill.subclass_id;
      if (needsLevel) {
        return chosen
          ? `Requer nível ${skill.required_level} de ${m.klass.name}`
          : `Requer nível ${skill.required_level} de ${m.klass.name} e a subclasse ${subName}`;
      }
      return chosen ? null : `Requer a subclasse ${subName}`;
    }
    if (!needsLevel) return null;
    if (origin === 'class') return `Requer nível ${skill.required_level} de ${m.klass.name}`;
    return `Requer nível ${skill.required_level} de personagem`;
  }

  // Lista de habilidades do personagem (linhas do catalogo + origem + bloqueio).
  function skillList(m) {
    const catalog = lib.rows(m.db, 'skills');
    const list = [];
    const seen = new Set();
    const push = (skill, origin, forced) => {
      if (!skill || seen.has(skill.id)) return;
      seen.add(skill.id);
      const reason = forced ? null : lockedReason(m, skill, origin);
      list.push({ source: skill, origin, unlocked: !reason, locked_reason: reason });
    };
    if (m.isNpc) {
      for (const id of m.template.traits || []) {
        const skill = lib.find(m.db, 'skills', id);
        if (skill) push(skill, skill.race_id ? 'race' : 'monster', true);
      }
      return list;
    }
    const byLevel = (a, b) => a.required_level - b.required_level;
    if (m.klass) {
      catalog.filter((s) => s.class_id === m.klass.id && !s.subclass_id).sort(byLevel)
        .forEach((s) => push(s, 'class'));
      catalog.filter((s) => s.subclass_id && s.class_id === m.klass.id
        && (!m.row.subclass_id || s.subclass_id === m.row.subclass_id)).sort(byLevel)
        .forEach((s) => push(s, 'subclass'));
    }
    for (const id of (m.race && m.race.racial_traits) || []) push(lib.find(m.db, 'skills', id), 'race');
    // Opcoes extras escolhidas (ex.: Guerreiro Abencoado), que sao habilidades e nao talentos.
    for (const choice of m.choices) {
      if (choice.type !== 'fighting_style') continue;
      for (const value of [].concat(choice.value)) push(lib.find(m.db, 'skills', value), 'feat', true);
    }
    return list;
  }

  function applyScaling(skill, level) {
    const copy = structuredClone(skill);
    const entry = lib.scalingEntry(skill.scaling, level);
    if (!entry) return copy;
    for (const [key, value] of Object.entries(entry)) {
      if (key === 'level') continue;
      if (key === 'damage_dice') {
        if (copy.damage === copy.damage_dice) copy.damage = value;
        copy.damage_dice = value;
        for (const effect of copy.effects || []) if (effect.dice !== undefined) effect.dice = value;
      } else if (key === 'max') {
        if (copy.grants_resource) copy.grants_resource.max = value;
      } else if (key === 'radius') {
        for (const effect of copy.effects || []) if (effect.radius !== undefined) effect.radius = value;
        for (const area of copy.area || []) area.size = value;
      } else {
        for (const effect of copy.effects || []) if (effect[key] !== undefined) effect[key] = value;
        if (copy[key] !== undefined) copy[key] = value;
      }
    }
    return copy;
  }

  // Resolve "ancestry", raio "protection" e formulas de um efeito (altera a copia recebida).
  function resolveEffect(m, effect, protectionRadius) {
    if (effect.damage_type === 'ancestry' && m.ancestryType) effect.damage_type = m.ancestryType;
    if (effect.radius === 'protection' && protectionRadius) effect.radius = protectionRadius;
    for (const key of FORMULA_KEYS) {
      if (typeof effect[key] !== 'string') continue;
      const value = lib.evaluate(effect[key], m.vars);
      if (value !== null) effect[key] = value;
    }
    if (effect.effect) effect.effect = resolveEffect(m, effect.effect, protectionRadius);
    return effect;
  }

  function resolveSkills(m, list) {
    const resolved = list.map((item) => ({ ...item, skill: applyScaling(item.source, m.level) }));
    let radius = 0;
    for (const item of resolved) {
      if (!item.unlocked) continue;
      for (const effect of item.skill.effects || []) {
        if (effect.type === 'aura' && typeof effect.radius === 'number') radius = Math.max(radius, effect.radius);
        if (effect.type === 'aura_radius') radius = Math.max(radius, effect.value);
      }
    }
    for (const item of resolved) {
      const skill = item.skill;
      if (skill.damage_type === 'ancestry' && m.ancestryType) skill.damage_type = m.ancestryType;
      for (const effect of skill.effects || []) {
        // A aura-base passa a usar o raio expandido.
        if (item.unlocked && effect.type === 'aura' && typeof effect.radius === 'number' && radius > effect.radius) {
          effect.radius = radius;
          for (const area of skill.area || []) if (area.shape === 'emanation') area.size = radius;
        }
        resolveEffect(m, effect, radius);
      }
      if (skill.save) {
        const dc = lib.evaluate(skill.save.dc, m.vars);
        if (dc !== null) skill.save = { ...skill.save, dc, dc_formula: skill.save.dc };
      }
    }
    return { skills: resolved, protectionRadius: radius };
  }

  function inventoryList(db, charId) {
    return lib.ownRows(db, 'character_inventory', charId).map((row) => ({
      row,
      item: lib.find(db, 'items', row.item_id),
      weapon: lib.find(db, 'weapons', row.item_id),
      armor: lib.find(db, 'armors', row.item_id),
    })).filter((entry) => entry.item);
  }

  const isWorn = (entry) => entry.row.equipped && entry.row.quantity > 0;
  // Beneficio magico: equipado e, se exigir, sintonizado.
  const isActive = (entry) => isWorn(entry) && (!entry.item.requires_attunement || entry.row.attuned);

  function wornSlots(inventory) {
    const inSlot = (slot) => inventory.find((e) => isWorn(e) && e.row.slot === slot) || null;
    return { armor: inSlot('armor'), shield: inSlot('shield'), main: inSlot('main_hand'), off: inSlot('off_hand') };
  }

  function featEffect(m, featRow, effect) {
    const copy = structuredClone(effect);
    const options = featRow.options || {};
    if (copy.type === 'grant_spell' && !copy.spell_id && copy.from_option) {
      const ids = [].concat(options[copy.from_option] || []);
      if (ids.length === 1) copy.spell_id = ids[0];
      copy.spell_ids = ids;
      if (options.spellcasting_ability) copy.casting_ability = options.spellcasting_ability;
    }
    return copy;
  }

  function effectList(m) {
    const effects = [];
    for (const item of m.skills) {
      if (!item.unlocked) continue;
      const originType = m.isNpc && !item.source.race_id ? 'monster' : 'skill';
      for (const effect of item.skill.effects || []) {
        effects.push({ ...structuredClone(effect), origin_id: item.skill.id, origin_name: item.skill.name, origin_type: originType });
      }
    }
    for (const { row, feat } of m.feats) {
      for (const effect of feat.effects || []) {
        const copy = resolveEffect(m, featEffect(m, row, effect), m.protectionRadius);
        effects.push({ ...copy, origin_id: feat.id, origin_name: feat.name, origin_type: 'feat' });
      }
    }
    const seenItems = new Set();
    for (const entry of m.inventory) {
      if (!isActive(entry) || seenItems.has(entry.item.id)) continue;
      seenItems.add(entry.item.id);
      for (const effect of entry.item.effects || []) {
        const copy = resolveEffect(m, structuredClone(effect), m.protectionRadius);
        effects.push({
          ...copy, origin_id: entry.item.id, origin_name: entry.item.name, origin_type: 'item', inventory_id: entry.row.id,
        });
      }
    }
    return effects;
  }

  function resourceMax(m, grant) {
    const scaled = lib.scalingEntry(grant.scaling, m.level);
    const max = scaled && scaled.max !== undefined ? scaled.max : grant.max;
    if (max && typeof max === 'object') {
      return (m.classLevel && m.classLevel.columns && m.classLevel.columns[max.column]) || 0;
    }
    return lib.evaluate(max, m.vars) || 0;
  }

  const bigger = (a, b) => {
    if (a === 'all' || b === 'all') return 'all';
    return Math.max(a || 0, b || 0);
  };

  // current = max - usos gastos (segundo a linha salva). Recurso novo comeca cheio,
  // salvo se nenhum descanso o recarrega (ex.: inspiracao ganha em combate).
  function resourceCurrent(def, saved) {
    if (saved) {
      const used = Math.max(0, saved.max - saved.current);
      return Math.max(0, Math.min(def.max, def.max - used));
    }
    return def.recharge.long === 0 && def.recharge.short === 0 ? 0 : def.max;
  }

  function resourceList(m) {
    const defs = new Map();
    const add = (def) => {
      if (def.max <= 0) return;
      const prior = defs.get(def.key);
      if (!prior) {
        defs.set(def.key, def);
        return;
      }
      prior.max = Math.max(prior.max, def.max);
      prior.recharge = { short: bigger(prior.recharge.short, def.recharge.short), long: bigger(prior.recharge.long, def.recharge.long) };
    };
    const grant = (g) => add({
      key: g.key,
      name: g.name,
      max: resourceMax(m, g),
      recharge: { short: g.recharge.short, long: g.recharge.long },
      ...(g.restore_with ? { restore_with: { ...g.restore_with } } : {}),
    });
    for (const item of m.skills) if (item.unlocked && item.skill.grants_resource) grant(item.skill.grants_resource);
    for (const { feat } of m.feats) if (feat.grants_resource) grant(feat.grants_resource);
    ((m.classLevel && m.classLevel.spell_slots) || []).forEach((max, index) => add({
      key: `spell_slot_${index + 1}`,
      name: `Espaços de magia de ${index + 1}º círculo`,
      max,
      recharge: { short: 0, long: 'all' },
    }));
    const saved = new Map(lib.ownRows(m.db, 'character_resources', m.row.id).map((r) => [r.key, r]));
    return [...defs.values()].map((def) => ({
      key: def.key,
      name: def.name,
      current: resourceCurrent(def, saved.get(def.key)),
      max: def.max,
      recharge: def.recharge,
      ...(def.restore_with ? { restore_with: def.restore_with } : {}),
    }));
  }

  function spellGrants(m) {
    const grants = [];
    const classAbility = m.klass && m.klass.spellcasting ? m.klass.spellcasting.ability : null;
    const add = (spellId, origin, castingAbility, freeResource, sourceName) => {
      if (!spellId || !lib.find(m.db, 'spells', spellId)) return;
      grants.push({ spell_id: spellId, origin, casting_ability: castingAbility || null, free_resource: freeResource || null, source_name: sourceName });
    };
    if (m.subclass) {
      for (const [level, ids] of Object.entries(m.subclass.spells_by_level || {})) {
        if (Number(level) <= m.level) for (const id of ids) add(id, 'subclass', classAbility, null, m.subclass.name);
      }
    }
    for (const effect of m.effects) {
      if (effect.type !== 'grant_spell') continue;
      if (effect.origin_type === 'feat') {
        for (const id of effect.spell_ids || [effect.spell_id]) {
          add(id, 'feat', effect.casting_ability || classAbility, effect.free_resource, effect.origin_name);
        }
      } else {
        add(effect.spell_id, 'feature', effect.casting_ability || classAbility, effect.free_resource, effect.origin_name);
      }
    }
    const bySpell = new Map();
    for (const g of grants) {
      if (!bySpell.has(g.spell_id)) bySpell.set(g.spell_id, []);
      bySpell.get(g.spell_id).push(g);
    }
    const chosen = new Map();
    for (const [id, list] of bySpell) {
      list.sort((a, b) => GRANT_PRIORITY.indexOf(a.origin) - GRANT_PRIORITY.indexOf(b.origin));
      chosen.set(id, list.find((g) => g.free_resource) || list[0]);
    }
    return chosen;
  }

  // Linhas de character_spells como devem ficar: preparadas pela classe + concedidas.
  function spellRows(m, grants) {
    const result = [];
    const present = new Set();
    for (const row of lib.ownRows(m.db, 'character_spells', m.row.id)) {
      if (present.has(row.spell_id)) continue;
      const g = grants.get(row.spell_id);
      if (g) {
        result.push({
          ...row, prepared: true, always_prepared: true, origin: g.origin,
          casting_ability: g.casting_ability, free_resource: g.free_resource,
        });
      } else if (row.origin === 'class' && !row.always_prepared) {
        result.push({ ...row });
      } else {
        continue;
      }
      present.add(row.spell_id);
    }
    for (const [spellId, g] of grants) {
      if (present.has(spellId)) continue;
      result.push({
        id: `${m.row.id}:${spellId}`, character_id: m.row.id, spell_id: spellId, prepared: true, always_prepared: true,
        origin: g.origin, casting_ability: g.casting_ability, free_resource: g.free_resource,
      });
    }
    return result;
  }

  // Devolve null se o personagem nao existir.
  function model(charId, db) {
    const row = lib.find(db, 'characters', charId);
    if (!row) return null;
    const template = row.npc_template_id ? lib.find(db, 'npc_templates', row.npc_template_id) : null;
    const isNpc = Boolean(template);
    const klass = !isNpc && row.class_id ? lib.find(db, 'classes', row.class_id) : null;
    const subclass = klass && row.subclass_id ? lib.find(db, 'subclasses', row.subclass_id) : null;
    const race = row.race_id ? lib.find(db, 'races', row.race_id) : null;
    const background = row.background_id ? lib.find(db, 'backgrounds', row.background_id) : null;
    const level = row.level || 0;
    const classLevel = klass ? lib.classLevelRow(db, klass.id, level) : null;
    const levelRow = lib.rows(db, 'levels').find((r) => r.level === level);
    let pb;
    if (isNpc) pb = template.proficiency_bonus;
    else if (classLevel) pb = classLevel.proficiency_bonus;
    else pb = levelRow ? levelRow.proficiency_bonus : RPG.core.rules.proficiencyBonus(level);

    const feats = lib.ownRows(db, 'character_feats', charId)
      .map((r) => ({ row: r, feat: lib.find(db, 'feats', r.feat_id) }))
      .filter((f) => f.feat);
    const base = isNpc ? template.abilities : db.attributes.find((a) => a.character_id === charId);
    if (!base) throw new Error(`character: personagem sem atributos (${charId})`);
    const scores = abilityScores(base, feats);
    const mods = {};
    const vars = { pb, level, class_level: klass ? level : 0, spell_mod: 0, spell_dc: 0 };
    for (const id of lib.ABILITIES) {
      mods[id] = RPG.core.rules.abilityMod(scores[id]);
      vars[`${lib.ABILITY_SHORT[id]}_mod`] = mods[id];
    }
    if (klass && klass.spellcasting) {
      vars.spell_mod = mods[klass.spellcasting.ability];
      vars.spell_dc = lib.constant('SAVE_DC_BASE') + vars.spell_mod + pb;
    }
    const ancestry = race && race.ancestries ? race.ancestries.find((a) => a.id === row.ancestry) || null : null;

    const m = {
      db, row, template, isNpc, klass, subclass, race, background, level, classLevel, pb, feats,
      scores, mods, vars, ancestry, ancestryType: ancestry ? ancestry.damage_type : null,
      choices: lib.ownRows(db, 'character_choices', charId),
      proficiencies: new Set(lib.ownRows(db, 'character_proficiencies', charId).map((p) => p.proficiency_id)),
    };
    Object.assign(m, resolveSkills(m, skillList(m)));
    m.inventory = inventoryList(db, charId);
    m.worn = wornSlots(m.inventory);
    const training = (category) => isNpc || Boolean(klass && klass.armor_training.includes(category));
    m.untrainedArmor = Boolean(m.worn.armor && m.worn.armor.armor && !training(m.worn.armor.armor.category));
    m.shieldTrained = training('shield');
    m.effects = effectList(m);
    m.resources = resourceList(m);
    m.spellGrants = spellGrants(m);
    m.spellRows = spellRows(m, m.spellGrants);
    return m;
  }

  Object.assign(lib, { model, isWorn, isActive });
})(globalThis.RPG = globalThis.RPG || {});
