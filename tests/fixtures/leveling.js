'use strict';
// Sobe um personagem real ate um nivel, com escolhas preferidas (para testes de combate).

const DEFAULT_PREFS = {
  subclass: ['champion', 'oath_of_devotion'],
  fighting_style: ['defense', 'great_weapon_fighting', 'two_weapon_fighting', 'archery'],
  epic_boon: ['boon_of_combat_prowess'],
  feat: ['ability_score_improvement'],
  prepared_spells: ['command', 'cure_wounds', 'shield_of_faith', 'divine_favor', 'protection_from_evil_and_good',
    'lesser_restoration', 'shining_smite', 'searing_smite', 'heroism', 'bless'],
  weapon_mastery: ['greataxe', 'maul', 'warhammer', 'shortsword', 'scimitar', 'greatsword', 'flail', 'javelin'],
};

const ABILITY_PICKS = [
  { strength: 2 }, { constitution: 2 }, { dexterity: 2 }, { charisma: 2 }, { wisdom: 2 },
  { strength: 1, constitution: 1 }, { dexterity: 1, wisdom: 1 }, { strength: 1 }, { constitution: 1 }, { charisma: 1 },
];

function pickList(choice, prefs, shuffle) {
  let open = choice.options.filter((o) => !o.disabled).map((o) => o.id);
  if (shuffle) open = shuffle(open);
  const first = (prefs[choice.type] || []).filter((id) => open.includes(id));
  return shuffle ? open : first.concat(open.filter((id) => !first.includes(id)));
}

function levelUpOnce(RPG, db, charId, prefs, shuffle) {
  const preview = RPG.character.progression.preview(charId, db);
  if (!preview.ok) throw new Error(preview.reason);
  const required = preview.choices.filter((c) => c.required);
  let reason = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const answers = {};
    const used = new Set();
    for (const choice of required) {
      const list = pickList(choice, prefs, shuffle).filter((id) => !used.has(`${choice.type}:${id}`));
      const offset = shuffle ? 0 : Math.floor(attempt / ABILITY_PICKS.length);
      const rotated = list.slice(offset).concat(list.slice(0, offset));
      if (choice.type === 'feat' || choice.type === 'epic_boon') {
        const feat = rotated[0];
        answers[choice.id] = { feat_id: feat, abilities: ABILITY_PICKS[attempt % ABILITY_PICKS.length] };
      } else {
        const picked = rotated.slice(0, choice.count);
        for (const id of picked) used.add(`${choice.type}:${id}`);
        answers[choice.id] = choice.count > 1 || choice.type === 'prepared_spells' ? picked : picked[0];
      }
    }
    const result = RPG.character.progression.levelUp(charId, answers, db);
    if (result.ok) return result.db;
    reason = result.reason;
  }
  throw new Error(`Nao subiu ${charId}: ${reason}`);
}

function levelTo(RPG, db, charId, level, options) {
  const { prefs = {}, shuffle = null } = options || {};
  const merged = { ...DEFAULT_PREFS, ...prefs };
  let current = db;
  while (current.characters.find((c) => c.id === charId).level < level) {
    current = levelUpOnce(RPG, current, charId, merged, shuffle);
  }
  // Descanso longo para recursos cheios.
  const rested = RPG.character.progression.rest(charId, 'long', current, { rng: RPG.core.rng.seeded(1) });
  return rested.ok ? rested.db : current;
}

function give(db, charId, itemId, quantity = 1, extra) {
  db.character_inventory.push({
    id: `${charId}:test_${itemId}`, character_id: charId, item_id: itemId, quantity, equipped: false, slot: null,
    attuned: false, ...(extra || {}),
  });
  return db;
}

module.exports = { levelTo, give, DEFAULT_PREFS };
