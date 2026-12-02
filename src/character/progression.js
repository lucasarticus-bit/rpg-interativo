(function (RPG) {
  'use strict';

  // Evolucao de nivel, reinicio, descansos e recuperacao. Orientado pelas tabelas.
  const character = (RPG.character = RPG.character || {});
  const lib = (character.internal = character.internal || {});

  const CHARACTER_TABLES = Object.freeze(['attributes', 'character_skills', 'character_choices', 'character_proficiencies',
    'character_feats', 'character_spells', 'character_resources', 'character_inventory']);
  const FEAT_CHOICES = Object.freeze(['feat', 'epic_boon', 'origin_feat']);
  const APPLY_ORDER = Object.freeze(['subclass', 'fighting_style_replace', 'fighting_style', 'skill', 'origin_feat',
    'feat', 'epic_boon', 'weapon_mastery', 'prepared_spells']);

  const text = (value) => typeof value === 'string' && value.length > 0;
  const asList = (value) => (value === undefined || value === null || value === '' ? [] : [].concat(value));

  // ---------- opcoes ----------

  const hasChoiceFeature = (m, choice) => m.skills.some((s) => s.unlocked
    && (s.skill.effects || []).some((e) => e.type === 'choice' && e.choice === choice));

  function increaseSpec(m, feat) {
    const increase = feat.ability_increase;
    if (!increase) return null;
    return {
      amount: increase.amount,
      count: increase.count,
      max: increase.max,
      total: increase.amount * increase.count,
      options: increase.options.map((id) => ({
        id,
        label: lib.abilityName(id),
        score: m.scores[id],
        disabled: m.scores[id] >= increase.max,
        reason: m.scores[id] >= increase.max ? `${lib.abilityName(id)} já está em ${m.scores[id]} (limite ${increase.max}).` : null,
      })),
    };
  }

  const option = (id, label, extra) => ({ id, label, ...extra });

  const spellOption = (spell, lists, reason) => option(spell.id, spell.name, {
    description: spell.description, lists, disabled: Boolean(reason), reason, automation: spell.automation,
  });

  // Campos extras de um talento (pericias; listas e magias do Iniciado em Magia).
  function featFields(m, feat) {
    const fields = [];
    let reason = null;
    for (const effect of feat.effects || []) {
      if (effect.type !== 'choice' || effect.choice !== 'skill') continue;
      const options = lib.rows(m.db, 'proficiencies')
        .filter((p) => p.type === 'skill' || (effect.include_tools && p.type === 'tool'))
        .map((p) => {
          const owned = m.proficiencies.has(p.id);
          return option(p.id, p.name, { disabled: owned, reason: owned ? 'Você já é proficiente.' : null });
        });
      const count = effect.count || 1;
      if (options.filter((o) => !o.disabled).length < count) reason = 'Não há perícias suficientes para escolher.';
      fields.push({ key: 'skills', label: 'Perícias ou ferramentas', count, options });
    }
    const spec = feat.options;
    if (spec && spec.spell_lists) {
      const spells = lib.rows(m.db, 'spells');
      const known = new Set(m.spellRows.map((r) => r.spell_id));
      const always = new Set(m.spellRows.filter((r) => r.always_prepared).map((r) => r.spell_id));
      const used = new Set(m.feats.filter((f) => f.feat.id === feat.id).map((f) => (f.row.options || {}).spell_list));
      const cantrips = spells.filter((s) => s.spell_level === 0 && s.classes.some((c) => spec.spell_lists.includes(c)));
      const leveled = spells.filter((s) => s.spell_level === spec.spell_level
        && s.classes.some((c) => spec.spell_lists.includes(c)));
      const lists = spec.spell_lists.map((id) => {
        const klass = lib.find(m.db, 'classes', id);
        const freeCantrips = cantrips.filter((s) => s.classes.includes(id) && !known.has(s.id)).length;
        const freeSpells = leveled.filter((s) => s.classes.includes(id) && !always.has(s.id)).length;
        let why = null;
        if (used.has(id)) why = 'Você já escolheu este talento com essa lista.';
        else if (freeCantrips < spec.cantrip_count || freeSpells < spec.spell_count) {
          why = 'O catálogo deste MVP não tem magias novas suficientes nessa lista.';
        }
        return option(id, klass ? klass.name : id, { disabled: Boolean(why), reason: why });
      });
      if (lists.every((l) => l.disabled)) reason = 'Não há lista de magias disponível para este talento neste MVP.';
      const listsOf = (s) => s.classes.filter((c) => spec.spell_lists.includes(c));
      fields.push({ key: 'spell_list', label: 'Lista de magias', count: 1, options: lists });
      fields.push({
        key: 'spellcasting_ability', label: 'Atributo de conjuração', count: 1,
        options: spec.spellcasting_abilities.map((id) => option(id, lib.abilityName(id), { disabled: false, reason: null })),
      });
      fields.push({
        key: 'cantrips', label: 'Truques', count: spec.cantrip_count,
        options: cantrips.map((s) => spellOption(s, listsOf(s), known.has(s.id) ? 'Você já conhece este truque.' : null)),
      });
      fields.push({
        key: 'spell_id', label: `Magia de ${spec.spell_level}º círculo`, count: spec.spell_count,
        options: leveled.map((s) => spellOption(s, listsOf(s), always.has(s.id) ? 'Já está sempre preparada.' : null)),
      });
    }
    return { fields, reason };
  }

  // Motivo que impede o personagem de ter o talento, ou null (p. 87).
  function featBlock(m, feat) {
    if (!feat.repeatable && m.feats.some((f) => f.feat.id === feat.id)) return 'Você já possui este talento.';
    const need = feat.prerequisite || {};
    if (need.level && m.level < need.level) return `Requer nível ${need.level}.`;
    if (need.feature === 'fighting_style' && !hasChoiceFeature(m, 'fighting_style')) {
      return 'Requer a habilidade Estilo de Luta.';
    }
    if (need.feature === 'spellcasting' && !(m.klass && m.klass.spellcasting)) return 'Requer a habilidade Conjuração.';
    if (need.abilities) {
      const entries = Object.entries(need.abilities);
      const meets = ([id, min]) => m.scores[id] >= min;
      const any = need.abilities_mode === 'any';
      if (!(any ? entries.some(meets) : entries.every(meets))) {
        const list = entries.map(([id, min]) => `${lib.abilityName(id)} ${min}+`).join(any ? ' ou ' : ' e ');
        return `Requer ${list}.`;
      }
    }
    const increase = feat.ability_increase;
    if (increase) {
      const room = increase.options.reduce((acc, id) => acc
        + Math.max(0, Math.min(increase.amount, increase.max - m.scores[id])), 0);
      if (room < increase.amount * increase.count) return `Os atributos deste talento já estão no limite de ${increase.max}.`;
    }
    return null;
  }

  function featOption(m, feat, recommended) {
    const extra = featFields(m, feat);
    const reason = featBlock(m, feat) || extra.reason;
    return option(feat.id, feat.name, {
      description: feat.description,
      category: feat.category,
      recommended: feat.id === recommended,
      disabled: Boolean(reason),
      reason,
      needsAbilities: Boolean(feat.ability_increase),
      ability_increase: increaseSpec(m, feat),
      fields: extra.fields,
      automation: feat.automation,
      automation_note: feat.automation_note || null,
    });
  }

  function featOptions(m, choice, recommended) {
    const first = choice === 'epic_boon' ? 'epic_boon' : choice === 'origin_feat' ? 'origin' : 'general';
    return lib.rows(m.db, 'feats')
      .filter((f) => choice !== 'origin_feat' || f.category === 'origin')
      .map((f) => featOption(m, f, recommended))
      .sort((a, b) => Number(b.recommended) - Number(a.recommended)
        || Number(a.category !== first) - Number(b.category !== first)
        || Number(a.disabled) - Number(b.disabled));
  }

  // Habilidade oferecida como alternativa a um talento de Estilo de Luta (Guerreiro Abencoado).
  function skillStyleOption(m, id, recommended) {
    const skill = lib.find(m.db, 'skills', id);
    if (!skill) return null;
    const known = new Set(m.spellRows.map((r) => r.spell_id));
    const spells = (skill.effects || []).filter((e) => e.type === 'grant_spell').map((e) => e.spell_id);
    let reason = null;
    if (m.skills.some((s) => s.unlocked && s.skill.id === id)) reason = 'Você já possui esta opção.';
    else if (spells.length && spells.every((s) => known.has(s))) {
      reason = 'Você já conhece todos os truques que ela concede neste MVP.';
    }
    return option(id, skill.name, {
      description: skill.description, recommended: id === recommended, disabled: Boolean(reason), reason,
      automation: skill.automation, automation_note: skill.automation_note || null,
    });
  }

  function styleOptions(m, effect) {
    const feats = lib.rows(m.db, 'feats').filter((f) => f.category === 'fighting_style')
      .map((f) => featOption(m, f, effect.recommended));
    const extra = (effect.extra_options || []).map((id) => skillStyleOption(m, id, effect.recommended)).filter(Boolean);
    return [...feats, ...extra];
  }

  function skillOptions(m) {
    return lib.rows(m.db, 'proficiencies').filter((p) => p.type === 'skill').map((p) => {
      const owned = m.proficiencies.has(p.id);
      return option(p.id, p.name, { disabled: owned, reason: owned ? 'Você já é proficiente.' : null });
    });
  }

  const subclassOptions = (m) => lib.rows(m.db, 'subclasses').filter((s) => s.class_id === m.klass.id).map((s) => {
    const early = s.required_level > m.level;
    return option(s.id, s.name, {
      description: s.description, disabled: early, reason: early ? `Requer nível ${s.required_level}.` : null,
    });
  });

  const masteredIds = (m) => new Set(m.choices.filter((c) => c.type === 'weapon_mastery').flatMap((c) => asList(c.value)));

  // Quantas armas novas podem ser escolhidas e quais.
  function masteryChoice(m) {
    const limit = (m.classLevel.columns && m.classLevel.columns.weapon_mastery) || 0;
    if (!m.effects.some((e) => e.type === 'weapon_mastery')) return { count: 0, options: [] };
    const owned = masteredIds(m);
    const options = lib.rows(m.db, 'weapons')
      .filter((w) => w.id === w.base_item_id && lib.weaponProficient(m.klass, w) && !owned.has(w.id))
      .map((w) => {
        const item = lib.find(m.db, 'items', w.item_id);
        const mastery = lib.find(m.db, 'weapon_masteries', w.mastery);
        return option(w.id, item ? item.name : w.id, {
          description: mastery ? `Maestria ${mastery.name}: ${mastery.description}` : '',
          mastery: w.mastery, disabled: false, reason: null,
        });
      });
    return { count: Math.min(Math.max(0, limit - owned.size), options.length), options };
  }

  function preparedChoice(m) {
    if (!m.klass.spellcasting) return { count: 0, free: 0, options: [] };
    const taken = new Set(m.spellRows.filter(lib.isClassPrepared).map((r) => r.spell_id));
    const options = lib.eligibleSpells(m).filter((s) => !taken.has(s.id)).map((s) => ({
      ...lib.spellInfo(s), id: s.id, label: s.name, disabled: false, reason: null,
    }));
    const free = Math.max(0, lib.preparedLimit(m) - taken.size);
    return { count: Math.min(free, options.length), free, options };
  }

  // Habilidades que a tabela entrega (ou melhora) no nivel atual do modelo.
  function levelFeatures(m) {
    const ids = new Set(m.classLevel.features);
    for (const item of m.skills) {
      if (item.unlocked && item.source.required_level === m.level) ids.add(item.skill.id);
    }
    return [...ids].map((id) => m.skills.find((s) => s.skill.id === id)).filter((s) => s && s.unlocked);
  }

  // Escolha de Estilo de Luta que pode ser trocada a cada nivel (p. 47).
  function replaceableStyle(current) {
    const feature = current.skills.find((s) => s.unlocked && (s.skill.effects || [])
      .some((e) => e.type === 'choice' && e.choice === 'fighting_style' && e.replace_on_level_up));
    if (!feature) return null;
    const first = current.choices.filter((c) => c.type === 'fighting_style')
      .sort((a, b) => a.class_level - b.class_level)[0];
    if (!first) return null;
    return { feature, choice: first, effect: feature.skill.effects.find((e) => e.choice === 'fighting_style') };
  }

  function replaceOptions(m, style) {
    const current = asList(style.choice.value)[0];
    return styleOptions(m, style.effect).filter((o) => o.id !== current);
  }

  function buildChoices(current, m) {
    const choices = [];
    const push = (type, label, count, required, options, extra) => {
      const repeated = choices.filter((c) => c.type === type).length;
      choices.push({
        id: repeated ? `${type}_${repeated + 1}` : type, type, label, count, required, options, ...(extra || {}),
      });
    };
    const style = replaceableStyle(current);
    for (const { skill } of levelFeatures(m)) {
      for (const effect of skill.effects || []) {
        if (effect.type !== 'choice') continue;
        const count = effect.count || 1;
        if (effect.choice === 'subclass') {
          if (!current.row.subclass_id) push('subclass', skill.name, count, true, subclassOptions(m));
        } else if (effect.choice === 'fighting_style') {
          push('fighting_style', skill.name, count, true, styleOptions(m, effect));
        } else if (FEAT_CHOICES.includes(effect.choice)) {
          push(effect.choice, effect.choice === 'epic_boon' ? `${skill.name}: escolha um talento`
            : `${skill.name} ou outro talento`, count, true,
          featOptions(m, effect.choice, effect.recommended), { needsAbilities: true });
        } else if (effect.choice === 'skill') {
          push('skill', skill.name, count, true, skillOptions(m));
        }
      }
    }
    if (style) {
      const options = replaceOptions(m, style);
      if (options.some((o) => !o.disabled)) {
        const old = asList(style.choice.value)[0];
        const oldRow = lib.find(m.db, 'feats', old) || lib.find(m.db, 'skills', old);
        push('fighting_style_replace', `Trocar o Estilo de Luta ${oldRow ? oldRow.name : old} (opcional)`, 1, false,
          options, { current: old });
      }
    }
    const mastery = masteryChoice(m);
    if (mastery.count) {
      push('weapon_mastery', `Maestria em Armas: escolha ${mastery.count} arma(s)`, mastery.count, true, mastery.options);
    }
    const prepared = preparedChoice(m);
    if (prepared.count) {
      push('prepared_spells', `Magias preparadas: escolha ${prepared.count}`, prepared.count, true, prepared.options);
    }
    return choices.sort((a, b) => APPLY_ORDER.indexOf(a.type) - APPLY_ORDER.indexOf(b.type));
  }

  // ---------- ganhos ----------

  function gainList(db, before, after, features) {
    const gains = [];
    const add = (type, label, detail) => gains.push({ type, label, detail });
    const change = (type, label, a, b, unit) => {
      if (a !== b) add(type, label, `${a} → ${b}${unit || ''}`);
    };
    if (before.level !== after.level) add('level', 'Nível', `${before.level} → ${after.level}`);
    change('hp', 'Pontos de Vida máximos', before.hp.max, after.hp.max);
    change('proficiency_bonus', 'Bônus de proficiência', lib.signed(before.proficiency_bonus), lib.signed(after.proficiency_bonus));
    for (const id of lib.ABILITIES) change('ability', lib.abilityName(id), before.abilities[id].score, after.abilities[id].score);
    if (!before.subclass && after.subclass) add('subclass', 'Subclasse', after.subclass.name);

    const had = new Set(before.skills.filter((s) => s.unlocked).map((s) => s.skill_id));
    for (const skill of after.skills.filter((s) => s.unlocked)) {
      if (!had.has(skill.skill_id)) add('feature', skill.name, skill.description);
      else if (features.includes(skill.skill_id)) add('feature', `${skill.name} (novo benefício)`, skill.description);
    }
    const featIds = new Set(before.feats.map((f) => f.id));
    for (const feat of after.feats) if (!featIds.has(feat.id)) add('feat', feat.name, feat.description);

    for (const res of after.resources.filter((r) => !r.key.startsWith('spell_slot_'))) {
      const old = before.resources.find((r) => r.key === res.key);
      if (!old) add('resource', res.name, `Novo recurso: ${res.max}`);
      else change('resource', res.name, old.max, res.max);
    }
    for (const slot of after.slots) {
      const old = before.slots.find((s) => s.level === slot.level);
      change('spell_slots', `Espaços de magia de ${slot.level}º círculo`, old ? old.max : 0, slot.max);
    }
    if (after.class) {
      const column = (level, key) => {
        const row = lib.classLevelRow(db, after.class.id, level);
        return (row && row.columns && row.columns[key]) || 0;
      };
      change('prepared_spells', 'Magias preparadas', column(before.level, 'prepared_spells'), column(after.level, 'prepared_spells'));
      change('weapon_mastery', 'Armas com maestria', column(before.level, 'weapon_mastery'), column(after.level, 'weapon_mastery'));
    }
    for (const spell of after.spells) {
      const old = before.spells.find((s) => s.spell_id === spell.spell_id);
      if (!old) add('spell', spell.name, spell.always_prepared ? 'Sempre preparada' : 'Preparada');
      else if (!old.always_prepared && spell.always_prepared) add('spell', spell.name, 'Agora sempre preparada');
    }
    for (const skill of after.skills.filter((s) => s.unlocked && had.has(s.skill_id))) {
      const old = before.skills.find((s) => s.skill_id === skill.skill_id);
      if (old.damage_preview !== skill.damage_preview) {
        add('scaling', skill.name, `${old.damage_preview} → ${skill.damage_preview}`);
      }
      const size = (s) => (s.area ? s.area.map((a) => a.size).join('/') : null);
      if (size(old) !== size(skill)) add('scaling', skill.name, `Área: ${size(old)} → ${size(skill)} pés`);
    }
    for (const spell of after.spells) {
      const old = before.spells.find((s) => s.spell_id === spell.spell_id);
      if (old && old.damage_preview !== spell.damage_preview) {
        add('scaling', spell.name, `${old.damage_preview} → ${spell.damage_preview}`);
      }
    }
    change('attacks', 'Ataques por ação Atacar', before.attacks_per_action, after.attacks_per_action);
    change('crit_range', 'Crítico a partir de', before.crit_range, after.crit_range);
    change('armor_class', 'Classe de Armadura', before.ac.value, after.ac.value);
    change('initiative', 'Iniciativa', lib.signed(before.initiative.mod), lib.signed(after.initiative.mod));
    if (!before.initiative.advantage && after.initiative.advantage) add('initiative', 'Iniciativa', 'Passa a rolar com vantagem');
    change('speed', 'Deslocamento', before.speed.value, after.speed.value, ' pés');
    return gains;
  }

  // ---------- preview e levelUp ----------

  function blockLevelUp(m) {
    if (!m) return 'Personagem não encontrado.';
    if (m.isNpc || !m.klass) return 'Monstros não sobem de nível.';
    const max = lib.constant('MAX_LEVEL');
    if (m.level >= max) return `${m.row.name} já está no nível máximo (${max}).`;
    if (m.row.status === 'dead') return 'Um personagem morto não pode subir de nível.';
    if (m.row.current_hp < 1) return 'Recupere o personagem (ao menos 1 PV) antes de subir de nível.';
    if (!lib.classLevelRow(m.db, m.klass.id, m.level + 1)) return 'Não há dados de progressão para o próximo nível.';
    return null;
  }

  // Estado hipotetico no proximo nivel, ainda sem as escolhas.
  function tentative(current) {
    const next = structuredClone(current.db);
    const row = lib.find(next, 'characters', current.row.id);
    row.level = current.level + 1;
    if (!row.subclass_id) {
      const options = lib.rows(next, 'subclasses')
        .filter((s) => s.class_id === row.class_id && s.required_level <= row.level);
      if (options.length === 1) row.subclass_id = options[0].id;
    }
    return character.sync(row.id, next);
  }

  function preview(charId, db) {
    const current = lib.model(charId, db);
    const reason = blockLevelUp(current);
    if (reason) return lib.refuse(reason);
    const hypothetical = tentative(current);
    const m = lib.model(charId, hypothetical);
    const before = character.derive(charId, db);
    const after = character.derive(charId, hypothetical);
    const features = levelFeatures(m).map((s) => s.skill.id);
    return {
      ok: true,
      level: m.level,
      hp_gain: after.hp.max - before.hp.max,
      gains: gainList(db, before, after, features),
      choices: buildChoices(current, m),
    };
  }

  function pick(values, options, count, label) {
    const list = asList(values);
    if (list.length !== count) return { reason: `${label}: escolha exatamente ${count}.` };
    if (list.some((v) => !text(v))) return { reason: `${label}: valor inválido.` };
    if (lib.unique(list).length !== list.length) return { reason: `${label}: há escolhas repetidas.` };
    for (const id of list) {
      const found = options.find((o) => o.id === id);
      if (!found) return { reason: `${label}: opção indisponível (${id}).` };
      if (found.disabled) return { reason: `${found.label}: ${found.reason}` };
    }
    return { list };
  }

  function addChoice(db, charId, level, type, value) {
    db.character_choices.push({
      id: lib.uniqueRowId(db.character_choices, `${charId}:${type}:${level}`),
      character_id: charId, class_level: level, type, value,
    });
  }

  function addFeat(db, charId, level, featId, options) {
    db.character_feats.push({
      id: lib.uniqueRowId(db.character_feats, `${charId}:${featId}`),
      character_id: charId, feat_id: featId, level, options,
    });
  }

  function addProficiencies(db, charId, ids, origin) {
    for (const id of ids) {
      db.character_proficiencies.push({
        id: lib.uniqueRowId(db.character_proficiencies, `${charId}:${id}`),
        character_id: charId, proficiency_id: id, origin,
      });
    }
  }

  function checkAbilities(m, feat, abilities) {
    const spec = feat.ability_increase;
    const given = abilities || {};
    const entries = Object.entries(given).filter(([, v]) => v !== 0);
    if (!spec) return entries.length ? { reason: `${feat.name} não aumenta atributos.` } : { abilities: null };
    const total = spec.amount * spec.count;
    const how = spec.amount > spec.count
      ? `+${spec.amount} em um atributo ou +1 em ${spec.amount} atributos`
      : `+${spec.amount} em ${spec.count} atributo(s)`;
    let sum = 0;
    for (const [id, value] of entries) {
      if (!spec.options.includes(id)) return { reason: `${feat.name} não pode aumentar ${lib.abilityName(id)}.` };
      if (!Number.isInteger(value) || value < 1 || value > spec.amount) {
        return { reason: `${feat.name}: distribua ${how}.` };
      }
      if (m.scores[id] + value > spec.max) {
        return { reason: `${lib.abilityName(id)} não pode passar de ${spec.max} com ${feat.name}.` };
      }
      sum += value;
    }
    if (sum !== total) return { reason: `${feat.name}: distribua ${how}.` };
    return { abilities: Object.fromEntries(entries) };
  }

  function applyFeat(db, charId, m, choice, value) {
    const input = typeof value === 'string' ? { feat_id: value }
      : (Array.isArray(value) ? { feat_id: value[0] } : value || {});
    const feat = lib.find(db, 'feats', input.feat_id);
    if (!feat) return `${choice.label}: escolha um talento.`;
    const offered = featOptions(m, choice.type).find((o) => o.id === feat.id);
    if (!offered) return `${choice.label}: talento indisponível.`;
    if (offered.disabled) return `${feat.name}: ${offered.reason}`;
    const increase = checkAbilities(m, feat, input.abilities);
    if (increase.reason) return increase.reason;
    const options = increase.abilities ? { abilities: increase.abilities } : {};
    const provided = input.options || {};
    let list = null;
    for (const field of offered.fields) {
      const picked = pick(provided[field.key], field.options, field.count, `${feat.name} (${field.label})`);
      if (picked.reason) return picked.reason;
      if (field.key === 'spell_list') list = picked.list[0];
      if (list && (field.key === 'cantrips' || field.key === 'spell_id')) {
        const wrong = picked.list.find((id) => !field.options.find((o) => o.id === id).lists.includes(list));
        if (wrong) return `${feat.name}: ${field.options.find((o) => o.id === wrong).label} não pertence à lista escolhida.`;
      }
      const single = ['spell_list', 'spellcasting_ability', 'spell_id'].includes(field.key);
      options[field.key] = single ? picked.list[0] : picked.list;
    }
    addFeat(db, charId, m.level, feat.id, options);
    addChoice(db, charId, m.level, 'feat', feat.id);
    if (options.skills) addProficiencies(db, charId, options.skills, 'feat');
    return null;
  }

  function applyStyle(db, charId, m, choice, value, effect) {
    const picked = pick(value, styleOptions(m, effect), choice.count, choice.label);
    if (picked.reason) return picked.reason;
    for (const id of picked.list) {
      addChoice(db, charId, m.level, 'fighting_style', id);
      if (lib.find(db, 'feats', id)) addFeat(db, charId, m.level, id, {});
    }
    return null;
  }

  function applyReplace(db, charId, current, m, choice, value) {
    if (!asList(value).length) return null;
    const style = replaceableStyle(current);
    if (!style) return 'Não há Estilo de Luta para trocar.';
    const picked = pick(value, replaceOptions(m, style), 1, choice.label);
    if (picked.reason) return picked.reason;
    const old = asList(style.choice.value)[0];
    const row = db.character_choices.find((c) => c.id === style.choice.id);
    row.value = picked.list[0];
    db.character_feats = db.character_feats.filter((f) => !(f.character_id === charId && f.feat_id === old));
    if (lib.find(db, 'feats', picked.list[0])) addFeat(db, charId, m.level, picked.list[0], {});
    return null;
  }

  // Aplica uma escolha (exceto magias) sobre o db. Devolve o motivo da recusa ou null.
  function applyChoice(db, charId, current, choice, value) {
    const m = lib.model(charId, db);
    if (choice.type === 'subclass') {
      const picked = pick(value, subclassOptions(m), 1, choice.label);
      if (picked.reason) return picked.reason;
      lib.find(db, 'characters', charId).subclass_id = picked.list[0];
      addChoice(db, charId, m.level, 'subclass', picked.list[0]);
      return null;
    }
    if (choice.type === 'fighting_style_replace') return applyReplace(db, charId, current, m, choice, value);
    if (choice.type === 'fighting_style') {
      const effect = levelFeatures(m).flatMap((s) => s.skill.effects || [])
        .filter((e) => e.type === 'choice' && e.choice === 'fighting_style')[Number(choice.id.split('_')[2] || 1) - 1];
      return applyStyle(db, charId, m, choice, value, effect || {});
    }
    if (FEAT_CHOICES.includes(choice.type)) return applyFeat(db, charId, m, choice, value);
    if (choice.type === 'skill') {
      const picked = pick(value, skillOptions(m), choice.count, choice.label);
      if (picked.reason) return picked.reason;
      addProficiencies(db, charId, picked.list, 'species');
      addChoice(db, charId, m.level, 'skill', picked.list);
      return null;
    }
    if (choice.type === 'weapon_mastery') {
      const mastery = masteryChoice(m);
      const picked = pick(value, mastery.options, mastery.count, 'Maestria em Armas');
      if (picked.reason) return picked.reason;
      addChoice(db, charId, m.level, 'weapon_mastery', picked.list);
      return null;
    }
    return `Escolha não suportada: ${choice.type}.`;
  }

  // Magias novas: validadas depois que as demais escolhas ja concederam as suas.
  function applyPrepared(db, charId, choice, value) {
    const m = lib.model(charId, db);
    const prepared = preparedChoice(m);
    const list = asList(value);
    for (const id of list) {
      const reason = text(id) ? lib.prepareBlock(m, id) : 'Magia inválida.';
      if (reason) return reason;
    }
    // Um talento escolhido agora pode liberar mais uma vaga; ela pode ficar para depois.
    const count = list.length > choice.count ? prepared.count : Math.min(choice.count, prepared.count);
    const picked = pick(list, prepared.options, count, 'Magias preparadas');
    if (picked.reason) return picked.reason;
    for (const id of picked.list) db.character_spells.push(lib.preparedRow(m, id));
    addChoice(db, charId, m.level, 'prepared_spells', picked.list);
    return null;
  }

  function levelUp(charId, selections, db) {
    const plan = preview(charId, db);
    if (!plan.ok) return plan;
    const given = selections || {};
    if (typeof given !== 'object' || Array.isArray(given)) return lib.refuse('Escolhas em formato inválido.');
    const unknown = Object.keys(given).find((key) => !plan.choices.some((c) => c.id === key));
    if (unknown) return lib.refuse(`Escolha desconhecida para este nível: ${unknown}.`);
    const missing = plan.choices.find((c) => c.required && !asList(given[c.id]).length);
    if (missing) return lib.refuse(`Falta escolher: ${missing.label}.`);

    const current = lib.model(charId, db);
    const before = character.derive(charId, db);
    let next = structuredClone(db);
    lib.find(next, 'characters', charId).level = plan.level;

    for (const choice of plan.choices.filter((c) => c.type !== 'prepared_spells')) {
      if (!asList(given[choice.id]).length) continue;
      const reason = applyChoice(next, charId, current, choice, given[choice.id]);
      if (reason) return lib.refuse(reason);
    }
    next = character.sync(charId, next);
    for (const choice of plan.choices.filter((c) => c.type === 'prepared_spells')) {
      const reason = applyPrepared(next, charId, choice, given[choice.id]);
      if (reason) return lib.refuse(reason);
    }
    next = character.sync(charId, next);

    const row = lib.find(next, 'characters', charId);
    // O ganho de PV maximo (inclusive o retroativo de Constituicao) tambem entra nos PV atuais.
    row.current_hp = Math.min(row.max_hp, current.row.current_hp + Math.max(0, row.max_hp - before.hp.max));
    const levelRow = lib.rows(next, 'levels').find((r) => r.level === plan.level);
    if (levelRow) row.experience = Math.max(row.experience, levelRow.experience);
    const after = character.derive(charId, next);
    const features = levelFeatures(lib.model(charId, next)).map((s) => s.skill.id);
    return { ok: true, db: next, gains: gainList(next, before, after, features) };
  }

  // ---------- reinicio e descansos ----------

  function reset(charId, db) {
    const data = RPG.data || {};
    const seedRow = (data.characters || []).find((c) => c.id === charId);
    if (!seedRow) return lib.refuse('Não há dados iniciais para este personagem.');
    const next = structuredClone(db);
    const index = next.characters.findIndex((c) => c.id === charId);
    if (index >= 0) next.characters[index] = structuredClone(seedRow);
    else next.characters.push(structuredClone(seedRow));
    for (const table of CHARACTER_TABLES) {
      const list = lib.rows(next, table);
      const at = list.findIndex((r) => r.character_id === charId);
      const others = list.filter((r) => r.character_id !== charId);
      const original = structuredClone((data[table] || []).filter((r) => r.character_id === charId));
      others.splice(at < 0 ? others.length : at, 0, ...original);
      next[table] = others;
    }
    return { ok: true, db: character.sync(charId, next) };
  }

  // Recurso de simulacao (S-50): prepara o personagem para outra luta sem perder nivel nem escolhas.
  // Monstros voltam ao estado inicial, inclusive itens consumidos.
  function restore(charId, db) {
    const row = lib.find(db, 'characters', charId);
    if (!row) return lib.refuse('Personagem não encontrado.');
    if (row.npc_template_id) return reset(charId, db);
    const next = structuredClone(db);
    const saved = lib.find(next, 'characters', charId);
    saved.status = 'ok';
    saved.current_hp = Math.max(saved.current_hp, lib.constant('MIN_HP_TO_REST'));
    const result = rest(charId, 'long', next);
    if (!result.ok) return result;
    result.log = [`${row.name} é preparado para uma nova luta: PV ${row.current_hp} → ${lib.find(result.db, 'characters', charId).current_hp}.`,
      ...result.log.filter((line) => !/^PV restaurados|termina um Descanso/.test(line))];
    return result;
  }

  function spendHitDice(m, row, count, maxHp, rng, log) {
    let spent = 0;
    const con = m.mods.constitution;
    for (let i = 0; i < count; i++) {
      if (row.current_hp >= maxHp) {
        log.push(`PV no máximo: ${count - spent} Dado(s) de Vida não foram gastos.`);
        break;
      }
      const roll = RPG.core.dice.roll(lib.damageExpression(`1d${m.klass.hit_die}`, con), { rng });
      // Cada Dado de Vida recupera no minimo 1 PV (p. 187).
      const amount = Math.max(1, roll.total);
      const result = RPG.core.rules.heal({ hp: row.current_hp, max_hp: maxHp }, amount);
      row.current_hp = result.hp;
      spent += 1;
      log.push(`Dado de Vida: ${roll.expression} = ${amount}; recupera ${result.healed} PV (${result.hp}/${maxHp}).`);
    }
    return spent;
  }

  function rest(charId, kind, db, opts) {
    const { rng, hitDice = 0 } = opts || {};
    if (kind !== 'short' && kind !== 'long') return lib.refuse('Tipo de descanso inválido.');
    const next = character.sync(charId, db);
    const m = lib.model(charId, next);
    if (!m) return lib.refuse('Personagem não encontrado.');
    const row = m.row;
    if (row.status === 'dead') return lib.refuse('Um personagem morto não pode descansar.');
    const minimum = lib.constant('MIN_HP_TO_REST');
    if (row.current_hp < minimum) return lib.refuse(`É preciso ter pelo menos ${minimum} PV para começar um descanso.`);

    const log = [];
    const maxHp = lib.maxHp(m);
    if (kind === 'short') {
      if (!Number.isInteger(hitDice) || hitDice < 0) return lib.refuse('Quantidade de Dados de Vida inválida.');
      const available = m.klass ? Math.max(0, m.level - (row.hit_dice_spent || 0)) : 0;
      if (hitDice > available) return lib.refuse(`Só há ${available} Dado(s) de Vida disponível(is).`);
      if (hitDice > 0 && !rng) return lib.refuse('Gerador de dados (rng) não informado.');
      log.push(`${row.name} termina um Descanso Curto.`);
      if (hitDice > 0) {
        const spent = spendHitDice(m, row, hitDice, maxHp, rng, log);
        row.hit_dice_spent = (row.hit_dice_spent || 0) + spent;
      }
    } else {
      log.push(`${row.name} termina um Descanso Longo.`);
      if (row.current_hp < maxHp) log.push(`PV restaurados: ${row.current_hp} → ${maxHp}.`);
      if (row.temp_hp > 0) log.push('PV temporários encerrados.');
      row.current_hp = maxHp;
      row.temp_hp = 0;
      row.hit_dice_spent = 0;
      if (m.klass && m.klass.spellcasting) {
        row.spell_swap_available = true;
        log.push('É possível trocar uma magia preparada.');
      }
    }
    for (const res of m.resources) {
      const gain = res.recharge[kind];
      const current = gain === 'all' ? res.max : Math.min(res.max, res.current + (gain || 0));
      if (current === res.current) continue;
      const saved = next.character_resources.find((r) => r.character_id === charId && r.key === res.key);
      saved.current = current;
      log.push(`${res.name}: ${res.current} → ${current} (máx. ${res.max}).`);
    }
    // Nocaute termina com o descanso (S-24); descansar tambem zera os testes contra a morte.
    if (row.status !== 'ok') {
      row.status = 'ok';
      log.push(`${row.name} recupera a consciência.`);
    }
    row.death_saves = { successes: 0, failures: 0 };
    return { ok: true, db: character.sync(charId, next), log };
  }

  function recover(charId, db, opts) {
    const rng = opts && opts.rng;
    const next = structuredClone(db);
    const row = lib.find(next, 'characters', charId);
    if (!row) return lib.refuse('Personagem não encontrado.');
    if (row.status !== 'stable' || row.current_hp > 0) {
      return lib.refuse('Só um personagem estável com 0 PV pode aguardar a recuperação.');
    }
    if (!rng) return lib.refuse('Gerador de dados (rng) não informado.');
    const roll = RPG.core.dice.roll(lib.constant('STABLE_RECOVERY_DICE'), { rng });
    row.current_hp = lib.constant('STABLE_RECOVERY_HP');
    row.status = 'ok';
    row.death_saves = { successes: 0, failures: 0 };
    const log = [`${row.name} aguarda ${roll.total} hora(s) (${roll.expression}) e recupera ${row.current_hp} PV.`];
    return { ok: true, db: character.sync(charId, next), log, roll };
  }

  character.progression = { preview, levelUp, reset, restore, rest, recover };
})(globalThis.RPG = globalThis.RPG || {});
