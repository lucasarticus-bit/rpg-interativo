(function (RPG) {
  'use strict';

  // Copia profunda de RPG.data. Se o modulo de personagem existir, recalcula cada ficha.
  function seed() {
    const data = RPG.data || {};
    const { catalog, instance } = RPG.store.tables;
    let db = {};
    for (const table of new Set([...catalog, ...instance, ...Object.keys(data)])) {
      db[table] = structuredClone(data[table] || []);
    }
    if (RPG.character && typeof RPG.character.sync === 'function') {
      for (const id of db.characters.map((row) => row.id)) {
        db = RPG.character.sync(id, db) || db;
      }
    }
    return db;
  }

  (RPG.store = RPG.store || {}).seed = seed;
})(globalThis.RPG = globalThis.RPG || {});
