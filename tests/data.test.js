'use strict';
// Integridade dos dados iniciais (src/data), sem depender de character/combat.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadRPG } = require('./helpers/load');

const RPG = loadRPG();
const data = RPG.data;
const { catalog, instance } = RPG.store.tables;

const ABILITIES = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
const RESOURCE_KEYS = ['second_wind', 'action_surge', 'indomitable', 'lay_on_hands', 'channel_divinity', 'paladin_smite_free',
  'faithful_steed_free', 'holy_nimbus', 'breath_weapon', 'adrenaline_rush', 'relentless_endurance', 'draconic_flight',
  'heroic_inspiration', 'magic_initiate_free', 'spell_slot_1', 'spell_slot_2', 'spell_slot_3', 'spell_slot_4', 'spell_slot_5'];
const ACTION_TYPES = ['action', 'magic_action', 'bonus_action', 'reaction', 'no_action', 'passive', 'attack_replacement', 'triggered'];
const AUTOMATION = ['full', 'partial', 'reference'];
const CREATURE_TYPES = ['aberration', 'celestial', 'elemental', 'fey', 'fiend', 'undead', 'humanoid'];

const byId = (table) => new Map(data[table].map((row) => [row.id, row]));
const T = Object.fromEntries([...catalog, ...instance].map((t) => [t, byId(t)]));
const has = (table, id, where) => assert.ok(T[table].has(id), `${where}: "${id}" não existe em ${table}`);
const row = (table, id) => {
  has(table, id, 'consulta');
  return T[table].get(id);
};

test('todas as tabelas do contrato existem e são listas', () => {
  for (const table of [...catalog, ...instance]) assert.ok(Array.isArray(data[table]), table);
  assert.deepEqual(Object.keys(data).sort(), [...catalog, ...instance].sort());
  for (const table of ['combat_encounters', 'combat_participants', 'combat_logs', 'participant_conditions', 'active_effects', 'dice_rolls']) {
    assert.deepEqual(data[table], [], table);
  }
});

test('ids únicos, em texto, em todas as tabelas', () => {
  for (const [table, rows] of Object.entries(data)) {
    const seen = new Set();
    for (const r of rows) {
      assert.equal(typeof r.id, 'string', table);
      assert.match(r.id, /^[a-z0-9_]+(:[a-z0-9_]+)*$/, `${table}: ${r.id}`);
      assert.ok(!seen.has(r.id), `${table}: id repetido ${r.id}`);
      seen.add(r.id);
    }
  }
});

test('toda linha de catálogo tem source.page entre 1 e 364', () => {
  const check = (r, where) => {
    assert.ok(r.source && Number.isInteger(r.source.page), `${where} sem source.page`);
    assert.ok(r.source.page >= 1 && r.source.page <= 364, `${where}: página ${r.source.page}`);
  };
  for (const table of catalog) for (const r of data[table]) check(r, `${table}.${r.id}`);
  for (const tpl of data.npc_templates) for (const a of tpl.attacks) check(a, a.id);
});

test('automation válido, com automation_note quando não é full', () => {
  for (const table of ['skills', 'spells', 'feats', 'items']) {
    for (const r of data[table]) {
      assert.ok(AUTOMATION.includes(r.automation), `${table}.${r.id}`);
      if (r.automation === 'full') assert.equal(r.automation_note, null, `${table}.${r.id}`);
      else assert.ok(typeof r.automation_note === 'string' && r.automation_note.length > 5, `${table}.${r.id} sem nota`);
    }
  }
});

test('integridade referencial do catálogo', () => {
  for (const s of data.subclasses) {
    has('classes', s.class_id, s.id);
    Object.values(s.spells_by_level).flat().forEach((id) => has('spells', id, s.id));
  }
  for (const c of data.classes) {
    c.weapon_proficiencies.forEach((id) => assert.equal(row('proficiencies', id).type, 'weapon'));
    c.armor_training.forEach((id) => assert.equal(row('proficiencies', id).type, 'armor'));
    c.skill_choices.from.forEach((id) => assert.equal(row('proficiencies', id).type, 'skill'));
    [...c.saving_throws, ...c.primary_attributes].forEach((a) => assert.ok(ABILITIES.includes(a), c.id));
    if (c.spellcasting) assert.ok(ABILITIES.includes(c.spellcasting.ability));
    assert.equal(c.progression_table, 'class_levels');
    assert.equal(data.class_levels.some((l) => l.class_id === c.id), c.playable, c.id);
  }
  for (const l of data.class_levels) {
    has('classes', l.class_id, l.id);
    for (const id of l.features) {
      has('skills', id, l.id);
      assert.equal(row('skills', id).class_id, l.class_id, `${l.id}: ${id}`);
    }
  }
  for (const r of data.races) {
    for (const id of r.racial_traits) assert.equal(row('skills', id).race_id, r.id, `${r.id}: ${id}`);
    (r.ancestries || []).forEach((a) => has('damage_types', a.damage_type, a.id));
    assert.deepEqual(r.attribute_bonuses, {});
  }
  for (const b of data.backgrounds) {
    has('feats', b.feat_id, b.id);
    [...b.skill_proficiencies, ...b.tool_proficiencies].forEach((id) => has('proficiencies', id, b.id));
    b.ability_options.forEach((a) => assert.ok(ABILITIES.includes(a)));
  }
  for (const s of data.skills) {
    if (s.class_id) has('classes', s.class_id, s.id);
    if (s.subclass_id) assert.equal(row('subclasses', s.subclass_id).class_id, s.class_id, s.id);
    if (s.race_id) assert.ok(row('races', s.race_id).racial_traits.includes(s.id), s.id);
    if (s.damage_type && s.damage_type !== 'ancestry') has('damage_types', s.damage_type, s.id);
  }
  for (const s of data.spells) {
    s.classes.forEach((id) => has('classes', id, s.id));
    assert.ok(s.classes.includes(s.class_id), s.id);
    assert.equal(s.class_id === 'paladin', s.classes.includes('paladin'), s.id);
    if (s.material) has('items', s.material.item_id, s.id);
    if (s.damage_type) has('damage_types', s.damage_type, s.id);
  }
  for (const w of data.weapons) {
    assert.equal(w.id, w.item_id);
    assert.equal(row('items', w.item_id).item_type, 'weapon', w.id);
    has('weapons', w.base_item_id, w.id);
    has('weapon_masteries', w.mastery, w.id);
    has('damage_types', w.damage_type, w.id);
    if (w.ammunition_item_id) has('items', w.ammunition_item_id, w.id);
    assert.equal(w.properties.includes('versatile'), Boolean(w.versatile_dice), w.id);
    assert.equal(w.properties.includes('ammunition'), Boolean(w.ammunition_item_id), w.id);
    if (w.kind === 'ranged' || w.properties.includes('thrown')) assert.ok(w.range && w.range.long > w.range.normal, w.id);
    else assert.equal(w.range, null, w.id);
    assert.match(w.damage_dice, /^(\d+d\d+|\d+)$/);
  }
  for (const a of data.armors) {
    assert.equal(a.id, a.item_id);
    const item = row('items', a.item_id);
    assert.equal(item.item_type, a.category === 'shield' ? 'shield' : 'armor', a.id);
    has('proficiencies', a.category, a.id);
    assert.ok([null, 0, 2].includes(a.dex_cap), a.id);
  }
  for (const i of data.items) {
    if (i.item_type === 'weapon') has('weapons', i.id, 'items');
    if (i.item_type === 'armor' || i.item_type === 'shield') has('armors', i.id, 'items');
  }
  for (const t of data.npc_templates) {
    has('races', t.race_id, t.id);
    t.traits.forEach((id) => has('skills', id, t.id));
    for (const a of t.attacks) {
      has('items', a.item_id, a.id);
      has('damage_types', a.damage_type, a.id);
      assert.ok(['melee', 'ranged'].includes(a.kind));
    }
    for (const field of ['ac', 'hp', 'speed', 'abilities', 'attacks', 'traits']) assert.ok(t.value_origins[field], `${t.id}: origem de ${field}`);
    assert.equal(t.ac_breakdown.reduce((sum, p) => sum + p.value, 0), t.ac, t.id);
  }
});

test('integridade referencial das tabelas de instância', () => {
  const check = RPG.store.validate(Object.fromEntries(instance.map((t) => [t, data[t]])), data);
  assert.deepEqual(check, { ok: true });
  for (const c of data.characters) {
    if (c.ancestry) assert.ok(row('races', c.race_id).ancestries.some((a) => a.id === c.ancestry), c.id);
    if (c.npc_template_id) {
      assert.equal(c.class_id, null);
      assert.equal(c.level, 0);
      assert.equal(c.controller, 'ai');
      assert.equal(c.race_id, row('npc_templates', c.npc_template_id).race_id);
    }
    assert.equal(data.attributes.filter((a) => a.character_id === c.id && a.id === c.id).length, 1);
  }
  for (const table of ['character_skills', 'character_choices', 'character_proficiencies', 'character_feats', 'character_spells', 'character_inventory', 'character_resources']) {
    for (const r of data[table]) assert.ok(r.id.startsWith(`${r.character_id}:`), `${table}: ${r.id}`);
  }
  for (const ch of data.character_choices) {
    const values = [].concat(ch.value);
    const target = { skill: 'proficiencies', weapon_mastery: 'weapons', prepared_spells: 'spells', fighting_style: 'feats', feat: 'feats', subclass: 'subclasses' }[ch.type];
    assert.ok(target, ch.type);
    values.forEach((v) => has(target, v, ch.id));
  }
  for (const f of data.character_feats) {
    const o = f.options || {};
    (o.cantrips || []).forEach((id) => assert.equal(row('spells', id).spell_level, 0));
    if (o.spell_id) assert.equal(row('spells', o.spell_id).spell_level, 1);
    (o.skills || []).forEach((id) => has('proficiencies', id, f.id));
  }
  for (const r of data.character_resources) assert.ok(RESOURCE_KEYS.includes(r.key), r.id);
  for (const s of data.character_spells) {
    if (s.free_resource) assert.ok(data.character_resources.some((r) => r.character_id === s.character_id && r.key === s.free_resource), s.id);
  }
});

// ---------------- efeitos ----------------
// tipo: [obrigatorios, opcionais]
const VOCABULARY = {
  heal: [[], ['dice', 'bonus', 'target', 'per_slot_dice']],
  temp_hp: [['value'], []],
  temp_hp_each_turn: [['value'], []],
  dash: [[], []],
  extra_action: [['exclude', 'per_turn'], []],
  add_die_to_check: [['die', 'resource', 'refund_on_fail'], []],
  move_after: [['trigger', 'fraction', 'no_opportunity_attacks'], []],
  advantage: [['on'], []],
  crit_range: [['value'], []],
  attacks_per_action: [['value'], []],
  choice: [['choice'], ['count', 'extra_options', 'recommended', 'replace_on_level_up', 'include_tools']],
  weapon_mastery: [['column'], []],
  reroll_save: [['bonus'], []],
  mastery_override: [['options'], []],
  gain_inspiration: [['timing'], []],
  advantage_after_miss: [[], []],
  death_save_crit_range: [['value'], []],
  regen: [['amount', 'timing', 'when'], []],
  healing_pool: [['resource', 'cure'], []],
  extend_cure: [['conditions', 'cost'], []],
  grant_spell: [['spell_id', 'free_resource'], ['from_option', 'casting_ability']],
  weapon_imbue: [['attack_bonus', 'min', 'damage_type_option', 'duration_rounds'], []],
  save_condition: [['condition', 'targets', 'duration_rounds', 'ends_on_damage', 'one_of_move_action_bonus'], ['min_targets']],
  aura: [['radius', 'effect'], []],
  aura_radius: [['value'], []],
  aura_cover: [['cover', 'trigger'], ['until']],
  nimbus: [['damage', 'damage_type', 'duration_rounds', 'advantage_vs'], ['radius']],
  extra_damage: [['dice', 'damage_type', 'on'], ['per_slot_dice', 'vs']],
  ongoing_damage: [['dice', 'damage_type', 'per_slot_dice', 'save', 'timing'], []],
  grant_advantage_against: [[], []],
  attackers_disadvantage: [['creature_types'], []],
  bonus_die: [['die', 'applies_to'], []],
  check_bonus_die: [['die'], []],
  command: [['options'], ['log_only_options']],
  hp_max_increase: [['value', 'per_slot'], []],
  remove_condition: [['conditions', 'count'], []],
  area_damage: [[], []],
  save_damage: [[], ['ignore_cover']],
  survive_at_1: [[], ['hp']],
  pack_tactics: [['range'], []],
  parry: [['ac_bonus'], []],
  ac_bonus: [['value'], ['condition']],
  save_bonus: [['value'], ['min']],
  attack_bonus: [['value', 'filter'], []],
  damage_die_min: [['min', 'filter'], []],
  offhand_ability_damage: [[], []],
  savage_attacker: [[], ['once_per']],
  miss_to_hit: [['once_per'], []],
  initiative_bonus: [['value'], []],
  resistance: [['damage_type'], ['duration_rounds']],
  condition_immunity: [['condition'], ['vs_creature_types']],
};

const FORMULA_VARS = new Set(['str_mod', 'dex_mod', 'con_mod', 'int_mod', 'wis_mod', 'cha_mod', 'pb', 'level', 'class_level', 'spell_mod', 'spell_dc', 'slot_level']);
function checkFormula(value, where) {
  if (typeof value === 'number') return assert.ok(Number.isFinite(value), where);
  assert.equal(typeof value, 'string', where);
  const rest = value.replace(/\b\d+d\d+\b/g, '0').replace(/\b[a-z_]+\b/g, (word) => {
    assert.ok(FORMULA_VARS.has(word), `${where}: variável desconhecida "${word}"`);
    return '0';
  });
  assert.match(rest, /^[0-9+\-* ]+$/, `${where}: fórmula "${value}"`);
}

function checkEffect(effect, where) {
  const spec = VOCABULARY[effect.type];
  assert.ok(spec, `${where}: tipo de efeito desconhecido "${effect.type}"`);
  const [required, optional] = spec;
  for (const key of required) assert.ok(effect[key] !== undefined, `${where} (${effect.type}): falta ${key}`);
  for (const key of Object.keys(effect)) assert.ok(key === 'type' || required.includes(key) || optional.includes(key), `${where} (${effect.type}): parâmetro inesperado ${key}`);
  for (const key of ['dice', 'die', 'per_slot_dice']) if (effect[key] !== undefined) assert.match(effect[key], /^\d+d\d+$/, where);
  for (const key of ['bonus', 'amount', 'damage', 'targets']) if (effect[key] !== undefined) checkFormula(effect[key], where);
  if (effect.type !== 'weapon_imbue' && effect.value !== undefined) checkFormula(effect.value, where);
  if (effect.type === 'weapon_imbue') checkFormula(effect.attack_bonus, where);
  if (effect.damage_type && effect.damage_type !== 'ancestry') has('damage_types', effect.damage_type, where);
  if (effect.damage_type_option) has('damage_types', effect.damage_type_option, where);
  if (effect.condition && effect.type !== 'ac_bonus') has('conditions', effect.condition, where);
  (effect.conditions || []).forEach((c) => has('conditions', c, where));
  (effect.cure || []).forEach((c) => {
    has('conditions', c.condition, where);
    assert.ok(c.cost > 0);
  });
  for (const key of ['creature_types', 'vs_creature_types', 'advantage_vs']) (effect[key] || []).forEach((c) => assert.ok(CREATURE_TYPES.includes(c), where));
  if (effect.spell_id) has('spells', effect.spell_id, where);
  if (effect.type === 'grant_spell') assert.ok(effect.spell_id || effect.from_option, where);
  for (const key of ['resource', 'free_resource']) if (effect[key]) assert.ok(RESOURCE_KEYS.includes(effect[key]), where);
  if (effect.type === 'heal') assert.ok(effect.dice || effect.bonus !== undefined, where);
  if (effect.type === 'choice') assert.ok(['fighting_style', 'subclass', 'feat', 'epic_boon', 'skill', 'origin_feat'].includes(effect.choice), where);
  (effect.extra_options || []).forEach((id) => has('skills', id, where));
  if (effect.recommended) has('feats', effect.recommended, where);
  if (effect.type === 'mastery_override') effect.options.forEach((m) => has('weapon_masteries', m, where));
  if (effect.column) assert.ok(data.class_levels.some((l) => effect.column in l.columns), where);
  if (effect.type === 'aura') {
    assert.ok(effect.radius === 'protection' || effect.radius > 0, where);
    checkEffect(effect.effect, `${where} > aura`);
  }
}

test('todos os efeitos usam o vocabulário e têm os parâmetros exigidos', () => {
  let total = 0;
  for (const table of ['skills', 'spells', 'feats', 'items']) {
    for (const r of data[table]) {
      assert.ok(Array.isArray(r.effects), `${table}.${r.id}`);
      for (const e of r.effects) {
        checkEffect(e, `${table}.${r.id}`);
        total += 1;
      }
    }
  }
  assert.ok(total > 80);
});

test('habilidades têm todos os campos e valores coerentes', () => {
  const fields = ['id', 'name', 'name_en', 'description', 'class_id', 'subclass_id', 'race_id', 'required_level', 'action_type', 'trigger',
    'damage', 'damage_dice', 'damage_type', 'range', 'area', 'save', 'resource', 'grants_resource', 'scaling', 'scaling_basis', 'requirements', 'effects', 'automation'];
  const granted = new Set([...data.skills, ...data.feats].map((r) => r.grants_resource && r.grants_resource.key).filter(Boolean));
  for (const s of data.skills) {
    for (const f of fields) assert.ok(s[f] !== undefined, `${s.id}: falta ${f}`);
    assert.ok(ACTION_TYPES.includes(s.action_type), s.id);
    assert.ok(['class', 'character'].includes(s.scaling_basis), s.id);
    assert.ok(s.required_level >= 0 && s.required_level <= 20, s.id);
    if (s.damage) checkFormula(s.damage, s.id);
    if (s.damage_dice) assert.match(s.damage_dice, /^\d+d\d+$/);
    if (s.save) {
      assert.ok(ABILITIES.includes(s.save.ability));
      assert.ok(['half', 'none'].includes(s.save.on_success));
      checkFormula(s.save.dc, s.id);
    }
    for (const a of s.area || []) assert.ok(['cone', 'line', 'emanation', 'cube', 'sphere'].includes(a.shape) && a.size > 0, s.id);
    if (s.resource) {
      assert.ok(RESOURCE_KEYS.includes(s.resource.key), s.id);
      assert.ok(s.resource.cost >= 1, s.id);
      assert.ok(granted.has(s.resource.key), `${s.id}: ninguém concede ${s.resource.key}`);
    }
    const g = s.grants_resource;
    if (g) {
      assert.ok(RESOURCE_KEYS.includes(g.key), s.id);
      if (typeof g.max === 'object') assert.ok(data.class_levels.some((l) => l.class_id === s.class_id && g.max.column in l.columns), s.id);
      else checkFormula(g.max, s.id);
      assert.ok('short' in g.recharge && 'long' in g.recharge, s.id);
      if (g.scaling) assert.deepEqual(g.scaling, s.scaling, `${s.id}: scaling divergente`);
    }
    const levels = s.scaling.map((x) => x.level);
    assert.deepEqual(levels, [...levels].sort((a, b) => a - b), s.id);
  }
});

test('magias: campos, lista do Paladino, automação e escalonamento', () => {
  const paladinList = data.spells.filter((s) => s.classes.includes('paladin'));
  assert.equal(paladinList.length, 38);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => paladinList.filter((s) => s.spell_level === n).length), [13, 11, 6, 4, 4]);
  assert.equal(data.spells.length, 45);
  const automated = ['bless', 'command', 'cure_wounds', 'divine_favor', 'divine_smite', 'heroism', 'searing_smite', 'shield_of_faith',
    'protection_from_evil_and_good', 'aid', 'shining_smite', 'lesser_restoration', 'sacred_flame', 'guidance'];
  assert.deepEqual(data.spells.filter((s) => s.automation !== 'reference').map((s) => s.id).sort(), automated.sort());
  for (const s of data.spells) {
    assert.equal(s.effects.length > 0, s.automation !== 'reference', s.id);
    assert.equal(s.required_level, [1, 1, 5, 9, 13, 17][s.spell_level], s.id);
    assert.ok(['action', 'bonus_action', 'reaction', 'long'].includes(s.casting_time.type), s.id);
    assert.ok(typeof s.range === 'number' || ['touch', 'self'].includes(s.range), s.id);
    assert.ok(['self', 'ally', 'enemy', 'creature'].includes(s.targets.kind), s.id);
    assert.ok(s.duration.label && typeof s.duration.concentration === 'boolean', s.id);
    s.components.forEach((c) => assert.ok(['V', 'S', 'M'].includes(c)));
    if (s.save) assert.equal(s.save.dc, 'spell_dc');
  }
  const conc = data.spells.filter((s) => s.automation !== 'reference' && s.duration.concentration).map((s) => s.id).sort();
  assert.deepEqual(conc, ['bless', 'guidance', 'heroism', 'protection_from_evil_and_good', 'shield_of_faith', 'shining_smite']);
  assert.deepEqual(row('spells', 'sacred_flame').scaling.map((x) => [x.level, x.damage_dice]), [[1, '1d8'], [5, '2d8'], [11, '3d8'], [17, '4d8']]);
  assert.deepEqual(row('spells', 'bless').material, { item_id: 'holy_symbol', consumed: false });
  assert.deepEqual(row('spells', 'protection_from_evil_and_good').material, { item_id: 'holy_water', consumed: true });
});

test('progressão completa de Guerreiro e Paladino, níveis 1-20', () => {
  assert.equal(data.levels.length, 20);
  data.levels.forEach((l, i) => {
    assert.equal(l.level, i + 1);
    if (i) assert.ok(l.experience > data.levels[i - 1].experience);
  });
  for (const classId of ['fighter', 'paladin']) {
    const rows = data.class_levels.filter((l) => l.class_id === classId);
    assert.deepEqual(rows.map((l) => l.level), Array.from({ length: 20 }, (_, i) => i + 1));
    rows.forEach((l, i) => {
      assert.equal(l.id, `${classId}_${l.level}`);
      assert.equal(l.proficiency_bonus, data.levels[i].proficiency_bonus);
      assert.equal(l.spell_slots.length, 5);
      if (i) {
        l.spell_slots.forEach((n, c) => assert.ok(n >= rows[i - 1].spell_slots[c], l.id));
        for (const [k, v] of Object.entries(rows[i - 1].columns)) assert.ok(l.columns[k] >= v, `${l.id}: ${k}`);
      }
    });
    // cada habilidade de classe aparece pela primeira vez no seu nivel exigido
    for (const s of data.skills.filter((x) => x.class_id === classId && !x.subclass_id)) {
      const first = rows.find((l) => l.features.includes(s.id));
      assert.ok(first, `${s.id} fora da tabela`);
      assert.equal(first.level, s.required_level, s.id);
    }
    for (const s of data.skills.filter((x) => x.class_id === classId && x.subclass_id)) {
      assert.ok(rows[s.required_level - 1].subclass_feature, `${s.id}: nível ${s.required_level}`);
    }
  }
  const asi = (c) => data.class_levels.filter((l) => l.class_id === c && l.asi).map((l) => l.level);
  assert.deepEqual(asi('fighter'), [4, 6, 8, 12, 14, 16]);
  assert.deepEqual(asi('paladin'), [4, 8, 12, 16]);
});

test('amostra de valores conferidos no SRD', () => {
  const f = (n) => row('class_levels', `fighter_${n}`);
  const p = (n) => row('class_levels', `paladin_${n}`);
  assert.deepEqual([1, 4, 10].map((n) => f(n).columns.second_wind), [2, 3, 4]);
  assert.deepEqual([1, 4, 10, 16].map((n) => f(n).columns.weapon_mastery), [3, 4, 5, 6]);
  assert.deepEqual(f(17).features, ['action_surge', 'indomitable']);
  assert.deepEqual(p(1).spell_slots, [2, 0, 0, 0, 0]);
  assert.deepEqual(p(5).spell_slots, [4, 2, 0, 0, 0]);
  assert.deepEqual(p(17).spell_slots, [4, 3, 3, 3, 1]);
  assert.deepEqual(p(20).spell_slots, [4, 3, 3, 3, 2]);
  assert.deepEqual([1, 5, 9, 13, 17, 20].map((n) => p(n).columns.prepared_spells), [2, 6, 9, 11, 14, 15]);
  assert.equal(p(2).columns.channel_divinity, undefined);
  assert.equal(p(3).columns.channel_divinity, 2);
  assert.equal(p(11).columns.channel_divinity, 3);
  assert.deepEqual([5, 20].map((n) => row('levels', `level_${n}`).experience), [6500, 355000]);

  const sw = row('skills', 'second_wind');
  assert.deepEqual(sw.effects[0], { type: 'heal', dice: '1d10', bonus: 'class_level', target: 'self' });
  assert.deepEqual(sw.grants_resource.recharge, { short: 1, long: 'all' });
  assert.deepEqual(row('skills', 'breath_weapon').scaling.map((x) => x.damage_dice), ['1d10', '2d10', '3d10', '4d10']);
  assert.equal(row('skills', 'breath_weapon').save.dc, '8 + con_mod + pb');
  assert.equal(row('skills', 'lay_on_hands').grants_resource.max, '5 * class_level');
  assert.equal(row('skills', 'improved_critical').effects[0].value, 19);
  assert.equal(row('skills', 'superior_critical').effects[0].value, 18);
  assert.deepEqual(['fighter_extra_attack', 'two_extra_attacks', 'three_extra_attacks'].map((id) => row('skills', id).effects[0].value), [2, 3, 4]);
  assert.equal(row('skills', 'aura_expansion').effects[0].value, 30);

  const weapon = (id) => row('weapons', id);
  assert.equal(weapon('longsword').versatile_dice, '1d10');
  assert.equal(weapon('greatsword').damage_dice, '2d6');
  assert.equal(weapon('greatsword').mastery, 'graze');
  assert.deepEqual(weapon('javelin').range, { normal: 30, long: 120 });
  assert.deepEqual(weapon('heavy_crossbow').range, { normal: 100, long: 400 });
  assert.equal(data.weapons.filter((w) => w.id === w.base_item_id).length, 38);
  assert.equal(data.armors.filter((a) => !/plus1|resistance/.test(a.id)).length, 13);
  assert.equal(row('armors', 'chain_mail').base_ac, 16);
  assert.equal(row('armors', 'chain_mail').strength_required, 13);
  assert.equal(row('items', 'chain_mail').weight, 55);
  assert.deepEqual(row('items', 'potion_healing').effects[0], { type: 'heal', dice: '2d4', bonus: 2 });
  assert.equal(data.items.filter((i) => i.id.startsWith('potion_resistance_')).length, 10);
  assert.equal(data.items.filter((i) => i.id.startsWith('ring_resistance_')).length, 10);
  for (const id of ['longsword_plus1', 'greatsword_plus1', 'javelin_plus1', 'chain_mail_plus1', 'shield_plus1']) assert.equal(row('items', id).magic_bonus, 1, id);
  assert.equal(row('items', 'armor_resistance_fire_chain_mail').requires_attunement, true);
  assert.equal(row('items', 'ring_resistance_fire').requires_attunement, false);

  const tough = row('npc_templates', 'orc_tough');
  assert.deepEqual([tough.ac, tough.hp, tough.xp, tough.proficiency_bonus, tough.initiative_bonus], [12, 32, 100, 2, 1]);
  assert.deepEqual(tough.attacks.map((a) => [a.attack_bonus, a.damage_dice, a.damage_bonus]), [[4, '1d12', 2], [4, '1d6', 2]]);
  const veteran = row('npc_templates', 'orc_veteran');
  assert.deepEqual([veteran.ac, veteran.hp, veteran.xp, veteran.attacks_per_action, veteran.initiative_bonus], [17, 65, 700, 2, 3]);
  assert.deepEqual(veteran.attacks.map((a) => [a.attack_bonus, a.damage_dice, a.damage_bonus]), [[5, '2d6', 3], [3, '2d10', 1]]);
  assert.ok(!veteran.traits.includes('pack_tactics'));

  assert.equal(data.classes.length, 12);
  assert.deepEqual(data.classes.filter((c) => c.playable).map((c) => c.id), ['fighter', 'paladin']);
  assert.equal(data.conditions.length, 15);
  assert.equal(data.damage_types.length, 13);
  assert.equal(data.weapon_masteries.length, 8);
  assert.equal(data.proficiencies.filter((x) => x.type === 'skill').length, 18);
  assert.equal(data.feats.length, 17);
  assert.deepEqual(row('subclasses', 'oath_of_devotion').spells_by_level['5'], ['aid', 'zone_of_truth']);
});

test('atribuição literal da p. 1', () => {
  assert.equal(row('meta', 'attribution').value, 'This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.');
  assert.equal(row('meta', 'compatibility').value, 'Compatível com 5E');
});

test('personagens iniciais batem com S-30 e S-31 usando apenas os dados', () => {
  const mod = (score) => Math.floor((score - 10) / 2);
  const expected = {
    pc_paladin: { hp: 11, ac: 18, init: 0, saves: [2, 0, 1, -1, 3, 5], passive: 13 },
    pc_fighter: { hp: 12, ac: 17, init: 2, saves: [5, 2, 4, -1, 0, 1], passive: 12 },
  };
  for (const [id, want] of Object.entries(expected)) {
    const c = row('characters', id);
    const a = row('attributes', id);
    const klass = row('classes', c.class_id);
    const pb = row('class_levels', `${c.class_id}_${c.level}`).proficiency_bonus;
    const profs = new Set(data.character_proficiencies.filter((p) => p.character_id === id).map((p) => p.proficiency_id));
    const worn = data.character_inventory.filter((i) => i.character_id === id && i.equipped);
    let ac = 10 + mod(a.dexterity);
    let shield = 0;
    for (const entry of worn) {
      const armor = T.armors.get(entry.item_id);
      if (!armor) continue;
      assert.ok(klass.armor_training.includes(armor.category));
      if (armor.category === 'shield') shield = armor.base_ac;
      else ac = armor.base_ac + (armor.dex_cap === null ? mod(a.dexterity) : Math.min(mod(a.dexterity), armor.dex_cap));
    }
    const feats = data.character_feats.filter((f) => f.character_id === id).flatMap((f) => row('feats', f.feat_id).effects);
    ac += shield + feats.filter((e) => e.type === 'ac_bonus').reduce((s, e) => s + e.value, 0);
    assert.equal(klass.hit_die + mod(a.constitution), want.hp, `${id} PV`);
    assert.equal(c.max_hp, want.hp);
    assert.equal(c.current_hp, want.hp);
    assert.equal(ac, want.ac, `${id} CA`);
    assert.equal(c.armor_class, want.ac);
    assert.equal(mod(a.dexterity), want.init);
    assert.equal(c.initiative, want.init);
    assert.deepEqual(ABILITIES.map((k) => mod(a[k]) + (klass.saving_throws.includes(k) ? pb : 0)), want.saves, `${id} resistências`);
    assert.equal(10 + mod(a.wisdom) + (profs.has('perception') ? pb : 0), want.passive, `${id} percepção passiva`);
  }
  const paladin = row('attributes', 'pc_paladin');
  assert.equal(8 + mod(paladin.charisma) + 2, 13);
  assert.deepEqual(ABILITIES.map((k) => paladin[k]), [15, 10, 13, 8, 13, 16]);
  assert.deepEqual(ABILITIES.map((k) => row('attributes', 'pc_fighter')[k]), [17, 14, 14, 8, 10, 12]);
  assert.deepEqual(ABILITIES.map((k) => row('attributes', 'npc_orc')[k]), [15, 12, 14, 10, 10, 11]);

  const profsOf = (id) => data.character_proficiencies.filter((p) => p.character_id === id && row('proficiencies', p.proficiency_id).type === 'skill').map((p) => p.proficiency_id).sort();
  assert.deepEqual(profsOf('pc_paladin'), ['athletics', 'insight', 'intimidation', 'medicine', 'perception', 'persuasion', 'religion', 'survival']);
  assert.deepEqual(profsOf('pc_fighter'), ['athletics', 'intimidation', 'perception', 'survival']);
  assert.deepEqual(row('character_choices', 'pc_paladin:weapon_mastery').value, ['longsword', 'javelin']);
  assert.deepEqual(row('character_choices', 'pc_fighter:weapon_mastery').value, ['greatsword', 'flail', 'javelin']);
  assert.equal(row('character_choices', 'pc_fighter:fighting_style').value, 'defense');
  assert.equal(row('characters', 'pc_fighter').ancestry, 'red');
  assert.equal(row('characters', 'npc_orc_veteran').in_default_encounter, false);
});

test('recursos, magias e inventário iniciais', () => {
  const resources = (id) => Object.fromEntries(data.character_resources.filter((r) => r.character_id === id).map((r) => {
    assert.equal(r.current, r.max);
    return [r.key, r.max];
  }));
  assert.deepEqual(resources('pc_paladin'), { lay_on_hands: 5, spell_slot_1: 2, magic_initiate_free: 1, heroic_inspiration: 1 });
  assert.deepEqual(resources('pc_fighter'), { second_wind: 2, breath_weapon: 2 });
  assert.deepEqual(resources('npc_orc'), { adrenaline_rush: 2, relentless_endurance: 1 });
  assert.deepEqual(resources('npc_orc_veteran'), { adrenaline_rush: 2, relentless_endurance: 1 });
  assert.deepEqual(data.character_spells.map((s) => s.spell_id).sort(), ['bless', 'guidance', 'heroism', 'sacred_flame', 'searing_smite']);
  const inv = (id) => Object.fromEntries(data.character_inventory.filter((r) => r.character_id === id).map((r) => [r.item_id, r.quantity]));
  assert.equal(inv('pc_paladin').javelin, 6);
  assert.equal(inv('pc_paladin').holy_water, 1);
  assert.ok(inv('pc_paladin').holy_symbol >= 1);
  assert.equal(inv('pc_fighter').javelin, 8);
  assert.equal(inv('pc_fighter').arrows, 20);
  assert.deepEqual(inv('npc_orc'), { greataxe: 1, javelin: 4, leather_armor: 1, potion_resistance_fire: 1 });
  for (const entry of data.character_inventory) assert.equal(entry.equipped, entry.slot !== null, entry.id);
});

test('character_skills iniciais refletem o nível e os traços', () => {
  const unlocked = (id) => data.character_skills.filter((s) => s.character_id === id && s.unlocked).map((s) => s.skill_id).sort();
  assert.deepEqual(unlocked('pc_paladin'), ['lay_on_hands', 'paladin_spellcasting', 'paladin_weapon_mastery', 'resourceful', 'skillful', 'versatile'].sort());
  assert.deepEqual(unlocked('pc_fighter'), ['fighter_fighting_style', 'second_wind', 'fighter_weapon_mastery', 'draconic_ancestry', 'breath_weapon', 'draconic_resistance', 'dragonborn_darkvision'].sort());
  assert.deepEqual(unlocked('npc_orc'), [...row('npc_templates', 'orc_tough').traits].sort());
  const fighterAll = data.skills.filter((s) => s.class_id === 'fighter').length + row('races', 'dragonborn').racial_traits.length;
  assert.equal(data.character_skills.filter((s) => s.character_id === 'pc_fighter').length, fighterAll);
});

test('mapa ruined_courtyard: válido, com obstáculos e jogável', () => {
  const map = row('maps', 'ruined_courtyard');
  assert.deepEqual([map.width, map.height], [12, 10]);
  const cells = data.map_cells.filter((c) => c.map_id === map.id);
  const at = new Map(cells.map((c) => [`${c.x},${c.y}`, c.terrain]));
  assert.equal(at.size, cells.length, 'célula repetida');
  for (const c of data.map_cells) {
    has('maps', c.map_id, c.id);
    assert.ok(c.x >= 0 && c.x < map.width && c.y >= 0 && c.y < map.height, c.id);
  }
  for (const terrain of ['wall', 'difficult', 'half_cover', 'three_quarters_cover']) assert.ok(cells.some((c) => c.terrain === terrain), terrain);
  const blocked = (x, y) => ['wall', 'half_cover', 'three_quarters_cover'].includes(at.get(`${x},${y}`));
  const spawn = (id) => map.spawns.find((s) => s.character_id === id);
  assert.equal(new Set(map.spawns.map((s) => `${s.x},${s.y}`)).size, map.spawns.length);
  for (const s of map.spawns) {
    has('characters', s.character_id, map.id);
    assert.equal(at.get(`${s.x},${s.y}`), undefined, `${s.character_id} nasce em obstáculo`);
  }
  for (const pc of ['pc_paladin', 'pc_fighter']) {
    for (const orc of ['npc_orc', 'npc_orc_veteran']) {
      const a = spawn(pc);
      const b = spawn(orc);
      assert.ok(a.x < b.x);
      assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= 7, `${pc} perto de ${orc}`);
    }
  }
  const wallBetween = (a, b) => Array.from({ length: 999 }, (_, i) => (i + 1) / 1000).some((t) => {
    const x = Math.floor(a.x + 0.5 + (b.x - a.x) * t);
    const y = Math.floor(a.y + 0.5 + (b.y - a.y) * t);
    return at.get(`${x},${y}`) === 'wall';
  });
  assert.ok(wallBetween(spawn('pc_paladin'), spawn('npc_orc')), 'a parede precisa bloquear alguma linha de visão');
  assert.ok(!wallBetween(spawn('pc_fighter'), spawn('npc_orc')), 'alguém precisa ver o Orc no início');
  // todos os quadrados livres sao alcancaveis, sem cortar quinas (S-6)
  const start = spawn('pc_paladin');
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [start];
  while (queue.length) {
    const { x, y } = queue.shift();
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height || seen.has(`${nx},${ny}`) || blocked(nx, ny)) continue;
        if (dx && dy && (blocked(x + dx, y) || blocked(x, y + dy))) continue;
        seen.add(`${nx},${ny}`);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  const free = map.width * map.height - cells.filter((c) => c.terrain !== 'difficult').length;
  assert.equal(seen.size, free);
});
