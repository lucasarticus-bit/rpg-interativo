(function (RPG) {
  'use strict';

  // Magias preparadas da classe (p. 54, S-41).
  const character = (RPG.character = RPG.character || {});
  const lib = (character.internal = character.internal || {});

  const isClassPrepared = (row) => row.origin === 'class' && !row.always_prepared;
  const caster = (m) => Boolean(m && !m.isNpc && m.klass && m.klass.spellcasting);
  const preparedLimit = (m) => (m.classLevel && m.classLevel.columns && m.classLevel.columns.prepared_spells) || 0;

  function maxSpellLevel(m) {
    const slots = (m.classLevel && m.classLevel.spell_slots) || [];
    return slots.reduce((best, count, index) => (count > 0 ? index + 1 : best), 0);
  }

  function info(spell) {
    return {
      spell_id: spell.id,
      name: spell.name,
      name_en: spell.name_en,
      description: spell.description,
      spell_level: spell.spell_level,
      automation: spell.automation,
      automation_note: spell.automation_note || null,
    };
  }

  const bySpellOrder = (a, b) => a.spell_level - b.spell_level || a.name.localeCompare(b.name, 'pt-BR');

  // Magias da lista da classe que podem ocupar uma vaga (sem contar as ja concedidas).
  function eligibleSpells(m) {
    if (!caster(m)) return [];
    const max = maxSpellLevel(m);
    const always = new Set(m.spellRows.filter((r) => r.always_prepared).map((r) => r.spell_id));
    return lib.rows(m.db, 'spells')
      .filter((s) => s.classes.includes(m.klass.id) && s.spell_level >= 1 && s.spell_level <= max && !always.has(s.id))
      .sort(bySpellOrder);
  }

  // Motivo que impede preparar a magia, ou null.
  function prepareBlock(m, spellId) {
    const spell = lib.find(m.db, 'spells', spellId);
    if (!spell) return 'Magia inexistente.';
    if (m.spellRows.some((r) => r.spell_id === spellId && r.always_prepared)) {
      return `${spell.name} já está sempre preparada e não ocupa vaga.`;
    }
    if (!spell.classes.includes(m.klass.id) || spell.spell_level < 1) {
      return `${spell.name} não é uma magia de círculo da lista de ${m.klass.name}.`;
    }
    if (spell.spell_level > maxSpellLevel(m)) {
      return `${spell.name} é de ${spell.spell_level}º círculo: ainda não há espaços desse nível.`;
    }
    return null;
  }

  function preparedRow(m, spellId) {
    return {
      id: `${m.row.id}:${spellId}`, character_id: m.row.id, spell_id: spellId, prepared: true, always_prepared: false,
      origin: 'class', casting_ability: m.klass.spellcasting.ability, free_resource: null,
    };
  }

  function options(charId, db) {
    const m = lib.model(charId, db);
    const empty = {
      limit: 0, free: 0, prepared: [], available: [], always_prepared: [], can_swap: false, max_spell_level: 0,
    };
    if (!m) return { ...empty, ok: false, reason: 'Personagem não encontrado.' };
    const describe = (row) => {
      const spell = lib.find(db, 'spells', row.spell_id);
      return spell ? { ...info(spell), origin: row.origin, free_resource: row.free_resource || null } : null;
    };
    const always = m.spellRows.filter((r) => r.always_prepared).map(describe).filter(Boolean).sort(bySpellOrder);
    if (!caster(m)) {
      return { ...empty, ok: false, reason: 'Este personagem não prepara magias de classe.', always_prepared: always };
    }
    const prepared = m.spellRows.filter(isClassPrepared).map(describe).filter(Boolean).sort(bySpellOrder);
    const taken = new Set(prepared.map((s) => s.spell_id));
    const limit = preparedLimit(m);
    return {
      ok: true,
      limit,
      free: Math.max(0, limit - prepared.length),
      prepared,
      available: eligibleSpells(m).filter((s) => !taken.has(s.id)).map(info),
      always_prepared: always,
      can_swap: Boolean(m.row.spell_swap_available),
      max_spell_level: maxSpellLevel(m),
    };
  }

  function setPrepared(charId, spellIds, db) {
    const next = structuredClone(db);
    const m = lib.model(charId, next);
    if (!m) return lib.refuse('Personagem não encontrado.');
    if (!caster(m)) return lib.refuse('Este personagem não prepara magias de classe.');
    if (m.row.status === 'dead') return lib.refuse('Um personagem morto não prepara magias.');
    if (!Array.isArray(spellIds) || spellIds.some((id) => typeof id !== 'string')) {
      return lib.refuse('Informe a lista de magias preparadas.');
    }
    if (lib.unique(spellIds).length !== spellIds.length) return lib.refuse('A lista tem magias repetidas.');
    for (const id of spellIds) {
      const reason = prepareBlock(m, id);
      if (reason) return lib.refuse(reason);
    }
    const limit = preparedLimit(m);
    if (spellIds.length > limit) return lib.refuse(`É possível preparar no máximo ${limit} magias.`);
    const current = m.spellRows.filter(isClassPrepared).map((r) => r.spell_id);
    const removed = current.filter((id) => !spellIds.includes(id));
    const added = spellIds.filter((id) => !current.includes(id));
    if (removed.length) {
      if (!m.row.spell_swap_available) {
        return lib.refuse('A troca de uma magia preparada só é permitida após um Descanso Longo.');
      }
      if (removed.length > 1) return lib.refuse('Só é possível trocar 1 magia por Descanso Longo.');
      if (spellIds.length < current.length) return lib.refuse('Para trocar uma magia, escolha outra no lugar.');
      m.row.spell_swap_available = false;
    }
    if (added.length || removed.length) {
      next.character_spells = next.character_spells
        .filter((r) => !(r.character_id === charId && removed.includes(r.spell_id)));
      for (const id of added) next.character_spells.push(preparedRow(m, id));
    }
    return { ok: true, db: character.sync(charId, next) };
  }

  Object.assign(lib, {
    isClassPrepared, preparedLimit, eligibleSpells, prepareBlock, preparedRow, spellInfo: info,
  });
  character.spells = { options, setPrepared };
})(globalThis.RPG = globalThis.RPG || {});
