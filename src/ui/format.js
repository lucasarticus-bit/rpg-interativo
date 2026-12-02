(function (RPG) {
  'use strict';

  // Textos e formatacao. Nenhuma regra de jogo aqui.
  const ABILITIES = Object.freeze([
    { key: 'strength', label: 'Força', short: 'For', name_en: 'Strength' },
    { key: 'dexterity', label: 'Destreza', short: 'Des', name_en: 'Dexterity' },
    { key: 'constitution', label: 'Constituição', short: 'Con', name_en: 'Constitution' },
    { key: 'intelligence', label: 'Inteligência', short: 'Int', name_en: 'Intelligence' },
    { key: 'wisdom', label: 'Sabedoria', short: 'Sab', name_en: 'Wisdom' },
    { key: 'charisma', label: 'Carisma', short: 'Car', name_en: 'Charisma' },
  ]);

  const STATUS = Object.freeze({
    ok: { label: 'Pronto', tone: 'success' },
    unconscious: { label: 'Inconsciente', tone: 'warn' },
    stable: { label: 'Estável', tone: 'info' },
    dead: { label: 'Morto', tone: 'danger' },
    fled: { label: 'Fugiu', tone: 'muted' },
  });

  const status = (key) => STATUS[key] || { label: String(key || 'Desconhecido'), tone: 'muted' };

  function signed(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
    return value >= 0 ? `+${value}` : String(value);
  }

  const known = (value, suffix) => (value === null || value === undefined || value === ''
    ? '—' : `${value}${suffix || ''}`);

  function dateTime(iso) {
    const date = new Date(iso);
    if (!iso || Number.isNaN(date.getTime())) return '';
    const two = (n) => String(n).padStart(2, '0');
    return `${two(date.getDate())}/${two(date.getMonth() + 1)} ${two(date.getHours())}:${two(date.getMinutes())}`;
  }

  // Nome visivel de um recurso, tirado do catalogo.
  function resourceName(db, key) {
    const slot = /^spell_slot_(\d+)$/.exec(String(key));
    if (slot) return `Espaços de magia de ${slot[1]}º círculo`;
    for (const table of ['skills', 'feats', 'items', 'spells']) {
      const row = ((db && db[table]) || []).find((r) => r.grants_resource && r.grants_resource.key === key);
      if (row) return row.grants_resource.name || row.name;
    }
    return String(key);
  }

  function find(db, table, id) {
    if (id === null || id === undefined) return null;
    return ((db && db[table]) || []).find((row) => row.id === id) || null;
  }

  (RPG.ui = RPG.ui || {}).format = { ABILITIES, status, signed, known, dateTime, resourceName, find };
})(globalThis.RPG = globalThis.RPG || {});
