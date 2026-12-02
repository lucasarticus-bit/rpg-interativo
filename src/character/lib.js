(function (RPG) {
  'use strict';

  // Utilitarios internos do modulo de personagem (RPG.character.internal).
  const character = (RPG.character = RPG.character || {});
  const lib = (character.internal = character.internal || {});

  const ABILITIES = Object.freeze(['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma']);
  const ABILITY_SHORT = Object.freeze({
    strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha',
  });
  const ABILITY_NAMES = Object.freeze({
    strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição',
    intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma',
  });
  const PROPERTY_NAMES = Object.freeze({
    ammunition: 'Munição', finesse: 'Acuidade', heavy: 'Pesada', light: 'Leve', loading: 'Recarga',
    reach: 'Alcance', thrown: 'Arremesso', two_handed: 'Duas Mãos', versatile: 'Versátil',
  });
  const ARMOR_CATEGORY_NAMES = Object.freeze({ light: 'leve', medium: 'média', heavy: 'pesada', shield: 'escudo' });

  // Constantes universais do SRD 5.2.1. core.rules.constants tem prioridade;
  // as demais (ainda ausentes no core) ficam aqui, com a pagina.
  const DEFAULTS = Object.freeze({
    SQUARE_FEET: 5,
    MELEE_REACH: 5,
    UNARMED_DAMAGE_BASE: 1,
    HEAVY_MIN_SCORE: 13,
    ATTUNEMENT_LIMIT: 3,
    MAX_LEVEL: 20,
    NATURAL_HIT: 20,
    BASE_ARMOR_CLASS: 10, // p. 7
    PASSIVE_BASE: 10, // p. 22
    PASSIVE_MODE_BONUS: 5, // p. 186
    SAVE_DC_BASE: 8, // p. 23
    MAX_ABILITY_SCORE: 30, // p. 5
    MIN_HP_PER_LEVEL: 1, // p. 23
    CARRY_MULTIPLIER: Object.freeze({ tiny: 7.5, small: 15, medium: 15, large: 30, huge: 60, gargantuan: 120 }), // p. 178
    STABLE_RECOVERY_DICE: '1d4', // p. 18
    STABLE_RECOVERY_HP: 1, // p. 18
    MIN_HP_TO_REST: 1, // p. 185 e 187
  });

  function constant(name) {
    const fromCore = RPG.core && RPG.core.rules && RPG.core.rules.constants;
    return fromCore && fromCore[name] !== undefined ? fromCore[name] : DEFAULTS[name];
  }

  const rows = (db, table) => (db && db[table]) || [];
  const find = (db, table, id) => rows(db, table).find((r) => r.id === id) || null;
  const ownRows = (db, table, charId) => rows(db, table).filter((r) => r.character_id === charId);
  const refuse = (reason) => ({ ok: false, reason });
  const unique = (list) => [...new Set(list)];
  const signed = (n) => (n >= 0 ? `+${n}` : String(n));
  const abilityName = (id) => ABILITY_NAMES[id] || id;
  const damageTypeName = (db, id) => {
    const row = find(db, 'damage_types', id);
    return row ? row.name : id;
  };
  const classLevelRow = (db, classId, level) => rows(db, 'class_levels')
    .find((r) => r.class_id === classId && r.level === level) || null;

  // Formula sem dados -> numero; com dados, vazia ou desconhecida -> null.
  function evaluate(value, vars) {
    if (typeof value === 'number') return value;
    if (typeof value !== 'string' || value === '') return null;
    try {
      const parsed = RPG.core.dice.parse(value, vars);
      return parsed.terms.length ? null : Math.floor(parsed.flat);
    } catch (error) {
      return null;
    }
  }

  // "1d8" + 3 -> "1d8 + 3"; dice null -> "3".
  function damageExpression(dice, bonus) {
    const extra = bonus || 0;
    if (!dice) return String(extra);
    if (!extra) return String(dice);
    return extra > 0 ? `${dice} + ${extra}` : `${dice} - ${-extra}`;
  }

  function damagePreview(db, expression, damageType, vars) {
    if (expression === null || expression === undefined || expression === '') return null;
    let text;
    try {
      text = RPG.core.dice.format(expression, vars);
    } catch (error) {
      return null;
    }
    return damageType ? `${text} (${damageTypeName(db, damageType)})` : text;
  }

  // Entrada de escalonamento de maior nivel <= nivel (ou null).
  function scalingEntry(scaling, level) {
    let best = null;
    for (const entry of scaling || []) {
      if (entry.level <= level && (!best || entry.level > best.level)) best = entry;
    }
    return best;
  }

  function uniqueRowId(list, base) {
    const used = new Set(list.map((r) => r.id));
    if (!used.has(base)) return base;
    let n = 2;
    while (used.has(`${base}:${n}`)) n += 1;
    return `${base}:${n}`;
  }

  Object.assign(lib, {
    ABILITIES, ABILITY_SHORT, ABILITY_NAMES, PROPERTY_NAMES, ARMOR_CATEGORY_NAMES,
    constant, rows, find, ownRows, refuse, unique, signed, abilityName, damageTypeName,
    classLevelRow, evaluate, damageExpression, damagePreview, scalingEntry, uniqueRowId,
  });
})(globalThis.RPG = globalThis.RPG || {});
