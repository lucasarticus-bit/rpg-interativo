(function (RPG) {
  'use strict';

  // character.sync(charId, db) -> db novo: caches, character_skills, recursos e magias concedidas.
  const character = (RPG.character = RPG.character || {});
  const lib = (character.internal = character.internal || {});

  // Substitui as linhas do personagem em uma tabela, preservando a posicao das existentes.
  function replaceRows(db, table, charId, next) {
    const pending = new Map(next.map((r) => [r.id, r]));
    const result = [];
    let lastOwn = -1;
    for (const row of lib.rows(db, table)) {
      if (row.character_id !== charId) {
        result.push(row);
        continue;
      }
      if (!pending.has(row.id)) continue;
      result.push(pending.get(row.id));
      pending.delete(row.id);
      lastOwn = result.length - 1;
    }
    const added = [...pending.values()];
    if (lastOwn >= 0) result.splice(lastOwn + 1, 0, ...added);
    else result.push(...added);
    db[table] = result;
  }

  function skillRows(m) {
    const saved = new Map(lib.ownRows(m.db, 'character_skills', m.row.id).map((r) => [r.skill_id, r]));
    return m.skills.map(({ skill, unlocked }) => {
      const prior = saved.get(skill.id);
      let equipped = unlocked;
      if (prior && prior.unlocked && unlocked) equipped = prior.equipped;
      return {
        ...(prior || { id: `${m.row.id}:${skill.id}`, character_id: m.row.id, skill_id: skill.id }),
        unlocked,
        equipped,
      };
    });
  }

  function resourceRows(m) {
    const saved = new Map(lib.ownRows(m.db, 'character_resources', m.row.id).map((r) => [r.key, r]));
    return m.resources.map((r) => ({
      ...(saved.get(r.key) || { id: `${m.row.id}:${r.key}`, character_id: m.row.id, key: r.key }),
      current: r.current,
      max: r.max,
    }));
  }

  character.sync = function sync(charId, db) {
    const next = structuredClone(db);
    const m = lib.model(charId, next);
    if (!m) return next;
    const maxHp = lib.maxHp(m);
    const skills = skillRows(m);
    const resources = resourceRows(m);
    Object.assign(m.row, {
      max_hp: maxHp,
      current_hp: Math.max(0, Math.min(m.row.current_hp, maxHp)),
      armor_class: lib.armorClass(m).value,
      initiative: lib.initiative(m).mod,
      movement_speed: lib.speed(m).value,
      proficiency_bonus: m.pb,
    });
    replaceRows(next, 'character_skills', charId, skills);
    replaceRows(next, 'character_resources', charId, resources);
    replaceRows(next, 'character_spells', charId, m.spellRows);
    return next;
  };

  lib.replaceRows = replaceRows;
})(globalThis.RPG = globalThis.RPG || {});
