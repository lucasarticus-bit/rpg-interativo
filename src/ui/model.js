(function (RPG) {
  'use strict';

  // Resumo de personagem para as telas. Usa character.derive quando existir;
  // sem ele, mostra apenas o que esta salvo (nenhum valor e calculado aqui).
  function summary(db, characterId) {
    const { find, ABILITIES, resourceName } = RPG.ui.format;
    const row = find(db, 'characters', characterId);
    if (!row) return null;

    let sheet = null;
    let warning = null;
    if (RPG.character && typeof RPG.character.derive === 'function') {
      try {
        sheet = RPG.character.derive(characterId, db) || null;
      } catch (error) {
        warning = `Não foi possível calcular a ficha (${(error && error.message) || error}). Exibindo os valores salvos.`;
      }
    }

    const pick = (fromSheet, fromRow) => (fromSheet === null || fromSheet === undefined ? fromRow : fromSheet);
    const part = (key) => (sheet && sheet[key]) || {};
    const race = find(db, 'races', row.race_id);
    const cls = find(db, 'classes', row.class_id);
    const subclass = find(db, 'subclasses', row.subclass_id);
    const background = find(db, 'backgrounds', row.background_id);
    const template = find(db, 'npc_templates', row.npc_template_id);
    const ancestry = race && Array.isArray(race.ancestries)
      ? race.ancestries.find((a) => a.id === row.ancestry) || null : null;
    const base = (db.attributes || []).find((a) => a.character_id === characterId) || {};
    const modOf = RPG.core && RPG.core.rules && RPG.core.rules.abilityMod;

    const abilities = ABILITIES.map((info) => {
      const derived = sheet && sheet.abilities && sheet.abilities[info.key];
      if (derived) {
        return {
          ...info, score: derived.score, mod: derived.mod, save: derived.save,
          saveProficient: Boolean(derived.save_proficient),
        };
      }
      const score = base[info.key];
      return {
        ...info, score: score === undefined ? null : score,
        mod: modOf && typeof score === 'number' ? modOf(score) : null,
        save: null, saveProficient: false,
      };
    });

    const resources = sheet && Array.isArray(sheet.resources)
      ? sheet.resources.map((r) => ({ ...r, name: r.name || resourceName(db, r.key) }))
      : (db.character_resources || []).filter((r) => r.character_id === characterId)
        .map((r) => ({ key: r.key, name: resourceName(db, r.key), current: r.current, max: r.max }));

    return {
      id: row.id,
      name: row.name,
      row,
      controller: row.controller,
      isNpc: !row.class_id,
      inDefaultEncounter: Boolean(row.in_default_encounter),
      portrait: row.portrait,
      race, cls, subclass, background, ancestry, template,
      level: row.level,
      experience: row.experience,
      cr: template ? template.cr : null,
      status: row.status,
      hp: {
        current: pick(part('hp').current, row.current_hp),
        max: pick(part('hp').max, row.max_hp),
        temp: pick(part('hp').temp, row.temp_hp),
      },
      ac: pick(part('ac').value, row.armor_class),
      initiative: pick(part('initiative').mod, row.initiative),
      speed: pick(part('speed').value, row.movement_speed),
      proficiencyBonus: pick(sheet && sheet.proficiency_bonus, row.proficiency_bonus),
      abilities,
      resources,
      sheet,
      derived: Boolean(sheet),
      warning,
    };
  }

  // Jogadores primeiro; a ordem salva e mantida dentro de cada grupo.
  function characters(db) {
    const rows = (db && db.characters) || [];
    return [...rows.filter((r) => r.controller === 'player'), ...rows.filter((r) => r.controller !== 'player')];
  }

  // "Humano · Paladino 1" ou "Orc · ND 1/2"
  function subtitle(s) {
    const species = s.race ? s.race.name : 'Espécie desconhecida';
    if (s.cls) return `${species} · ${s.cls.name} ${s.level}`;
    return s.cr ? `${species} · ND ${s.cr}` : species;
  }

  (RPG.ui = RPG.ui || {}).model = { summary, characters, subtitle };
})(globalThis.RPG = globalThis.RPG || {});
