(function (RPG) {
  'use strict';

  // Integridade das tabelas de instancia (o papel das restricoes de um banco relacional).
  // As tabelas de combate pertencem ao motor: exige-se apenas linhas com id.
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isText = (v) => typeof v === 'string' && v.length > 0;
  const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
  const isCount = (v) => Number.isInteger(v) && v >= 0;
  const isBool = (v) => typeof v === 'boolean';
  const isScore = (v) => Number.isInteger(v) && v >= 1 && v <= 30;
  const oneOf = (...list) => (v) => list.includes(v);

  // fk: [campo, tabela, aceitaNulo]; checks: campo -> teste
  const RULES = {
    characters: {
      fk: [['race_id', 'races'], ['class_id', 'classes', true], ['subclass_id', 'subclasses', true],
        ['background_id', 'backgrounds', true], ['npc_template_id', 'npc_templates', true]],
      checks: {
        name: isText, level: (v) => Number.isInteger(v) && v >= 0 && v <= 20, experience: isCount,
        current_hp: isCount, max_hp: isCount, temp_hp: isCount, armor_class: isNumber, initiative: isNumber,
        movement_speed: isNumber, proficiency_bonus: isNumber, controller: oneOf('player', 'ai'),
        status: oneOf('ok', 'unconscious', 'stable', 'dead', 'fled'),
        death_saves: (v) => isObject(v) && isCount(v.successes) && isCount(v.failures),
      },
    },
    attributes: {
      fk: [['character_id', 'characters']],
      checks: { strength: isScore, dexterity: isScore, constitution: isScore, intelligence: isScore, wisdom: isScore, charisma: isScore },
    },
    character_skills: { fk: [['character_id', 'characters'], ['skill_id', 'skills']], checks: { unlocked: isBool, equipped: isBool } },
    character_choices: { fk: [['character_id', 'characters']], checks: { type: isText, value: (v) => v !== undefined && v !== null } },
    character_proficiencies: { fk: [['character_id', 'characters'], ['proficiency_id', 'proficiencies']], checks: {} },
    character_feats: { fk: [['character_id', 'characters'], ['feat_id', 'feats']], checks: {} },
    character_spells: { fk: [['character_id', 'characters'], ['spell_id', 'spells']], checks: { prepared: isBool, always_prepared: isBool } },
    character_resources: { fk: [['character_id', 'characters']], checks: { key: isText, current: isCount, max: isCount } },
    character_inventory: {
      fk: [['character_id', 'characters'], ['item_id', 'items']],
      checks: { quantity: isCount, equipped: isBool, slot: oneOf(undefined, null, 'main_hand', 'off_hand', 'armor', 'shield', 'ring', 'cloak') },
    },
  };

  const fail = (reason) => ({ ok: false, reason });

  // tables: { [tabelaDeInstancia]: linha[] }; db: fornece o catalogo.
  function validate(tables, db) {
    if (!isObject(tables)) return fail('Tabelas ausentes.');
    const names = RPG.store.tables.instance;
    for (const name of names) {
      if (!Array.isArray(tables[name])) return fail(`A tabela "${name}" está ausente ou não é uma lista.`);
    }
    const idCache = new Map();
    const idsOf = (name) => {
      if (!idCache.has(name)) {
        const rows = names.includes(name) ? tables[name] : db[name] || [];
        idCache.set(name, new Set(rows.filter(isObject).map((row) => row.id)));
      }
      return idCache.get(name);
    };
    for (const name of names) {
      const rule = RULES[name];
      const seen = new Set();
      for (const [index, row] of tables[name].entries()) {
        const where = `${name}, linha ${index + 1}`;
        if (!isObject(row)) return fail(`Linha inválida em ${where}.`);
        if (!rule) {
          if (!isText(row.id) && !isNumber(row.id)) return fail(`Linha sem id em ${where}.`);
          continue;
        }
        if (!isText(row.id)) return fail(`Linha sem id em ${where}.`);
        if (seen.has(row.id)) return fail(`Id repetido em ${name}: ${row.id}.`);
        seen.add(row.id);
        for (const [field, target, nullable] of rule.fk) {
          const value = row[field];
          if (nullable && (value === null || value === undefined)) continue;
          if (!idsOf(target).has(value)) return fail(`Referência inválida em ${where}: ${field} = ${String(value)}.`);
        }
        for (const [field, test] of Object.entries(rule.checks)) {
          if (!test(row[field])) return fail(`Valor inválido em ${where}: campo ${field}.`);
        }
      }
    }
    if (tables.characters.length === 0) return fail('Nenhum personagem encontrado.');
    const withAttributes = new Set(tables.attributes.map((row) => row.character_id));
    const missing = tables.characters.find((row) => !withAttributes.has(row.id));
    if (missing) return fail(`Personagem sem atributos: ${missing.id}.`);
    return { ok: true };
  }

  (RPG.store = RPG.store || {}).validate = validate;
})(globalThis.RPG = globalThis.RPG || {});
