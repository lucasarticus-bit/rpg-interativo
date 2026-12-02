(function (RPG) {
  'use strict';

  // Lista canonica de tabelas (um src/data/<tabela>.json para cada uma).
  const catalog = Object.freeze([
    'meta', 'classes', 'subclasses', 'class_levels', 'levels', 'races', 'backgrounds', 'proficiencies',
    'damage_types', 'weapon_masteries', 'conditions', 'skills', 'feats', 'spells', 'items', 'weapons',
    'armors', 'npc_templates', 'maps', 'map_cells',
  ]);
  // Somente estas sao persistidas; o catalogo vem sempre de RPG.data.
  const instance = Object.freeze([
    'characters', 'attributes', 'character_skills', 'character_choices', 'character_proficiencies',
    'character_feats', 'character_spells', 'character_resources', 'character_inventory',
    'combat_encounters', 'combat_participants', 'combat_logs', 'participant_conditions',
    'active_effects', 'dice_rolls',
  ]);

  (RPG.store = RPG.store || {}).tables = Object.freeze({ catalog, instance });
})(globalThis.RPG = globalThis.RPG || {});
