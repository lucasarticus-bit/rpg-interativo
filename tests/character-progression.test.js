'use strict';
// Evolucao de nivel (1 a 20), escolhas, descansos e reinicio, com o RPG.core real.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadRPG } = require('./helpers/load');

const RPG = loadRPG();
const { derive, progression, spells, sync, inventory } = RPG.character;
const PAL = 'pc_paladin';
const FIG = 'pc_fighter';
const seed = () => RPG.store.seed();
const row = (db, table, id) => db[table].find((r) => r.id === id);
const skill = (sheet, id) => sheet.skills.find((s) => s.skill_id === id);
const spell = (sheet, id) => sheet.spells.find((s) => s.spell_id === id);
const resource = (sheet, key) => sheet.resources.find((r) => r.key === key);
const max = (sheet, key) => (resource(sheet, key) ? resource(sheet, key).max : 0);
const scripted = (...values) => ({ rng: RPG.core.rng.scripted(values) });

function ok(result) {
  assert.equal(result.ok, true, result.reason);
  return result;
}
function refused(result, pattern) {
  assert.equal(result.ok, false);
  assert.ok(typeof result.reason === 'string' && result.reason.length > 5);
  if (pattern) assert.match(result.reason, pattern);
}

function increase(option, order) {
  const spec = option.ability_increase;
  const abilities = {};
  let left = spec.total;
  for (const id of order) {
    const found = spec.options.find((o) => o.id === id);
    if (!found) continue;
    const add = Math.min(left, spec.amount, spec.max - found.score);
    if (add > 0) { abilities[id] = add; left -= add; }
  }
  return abilities;
}

// Escolhe automaticamente a primeira opcao disponivel de cada escolha obrigatoria.
function autoPicks(plan, order = ['strength', 'constitution', 'charisma', 'dexterity', 'wisdom', 'intelligence']) {
  const picks = {};
  for (const c of plan.choices.filter((x) => x.required)) {
    if (c.type === 'feat' || c.type === 'epic_boon') {
      const id = c.type === 'feat' ? 'ability_score_improvement' : 'boon_of_combat_prowess';
      picks[c.id] = { feat_id: id, abilities: increase(c.options.find((o) => o.id === id), order) };
    } else {
      picks[c.id] = c.options.filter((o) => !o.disabled).slice(0, c.count).map((o) => o.id);
    }
  }
  return picks;
}

const step = (db, charId, extra = {}) => ok(progression.levelUp(charId, { ...autoPicks(ok(progression.preview(charId, db))), ...extra }, db)).db;
function raise(db, charId, level) {
  let next = db;
  while (derive(charId, next).level < level) next = step(next, charId);
  return next;
}

const XP = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
const PB = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6];

function commonChecks(db, charId, level, sheet) {
  assert.equal(sheet.level, level);
  assert.equal(sheet.proficiency_bonus, PB[level - 1], `BP no nível ${level}`);
  assert.equal(sheet.experience, XP[level - 1], `XP no nível ${level}`);
  assert.equal(sheet.next_level_xp, level < 20 ? XP[level] : null);
  const con = sheet.abilities.constitution.mod;
  assert.equal(sheet.hp.max, 10 + con + (level - 1) * (6 + con), `PV no nível ${level}`);
  assert.equal(sheet.hp.current, sheet.hp.max);
  assert.deepEqual(sheet.hit_dice, { die: 10, max: level, current: level });
  const c = row(db, 'characters', charId);
  assert.deepEqual([c.level, c.max_hp, c.armor_class, c.initiative, c.movement_speed, c.proficiency_bonus],
    [level, sheet.hp.max, sheet.ac.value, sheet.initiative.mod, sheet.speed.value, sheet.proficiency_bonus]);
  for (const s of sheet.skills) {
    const expected = s.required_level <= level && (s.origin !== 'subclass' || Boolean(sheet.subclass));
    assert.equal(s.unlocked, expected, `${s.skill_id} no nível ${level}`);
    if (!s.unlocked) assert.match(s.locked_reason, /Requer/);
    const saved = row(db, 'character_skills', `${charId}:${s.skill_id}`);
    assert.equal(saved.unlocked, s.unlocked, `character_skills ${s.skill_id}`);
  }
  for (const r of sheet.resources) {
    const saved = row(db, 'character_resources', `${charId}:${r.key}`);
    assert.deepEqual([saved.current, saved.max], [r.current, r.max], r.key);
  }
  assert.equal(db.character_resources.filter((r) => r.character_id === charId).length, sheet.resources.length);
  const tables = Object.fromEntries(RPG.store.tables.instance.map((t) => [t, db[t]]));
  assert.deepEqual(RPG.store.validate(tables, db), { ok: true });
  assert.deepEqual(sync(charId, db), db, 'sync idempotente');
  for (const table of RPG.store.tables.instance) {
    const ids = db[table].map((r) => r.id);
    assert.equal(new Set(ids).size, ids.length, `ids repetidos em ${table}`);
  }
}

test('Guerreiro: níveis 1 a 20', () => {
  const secondWind = [2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
  const mastery = [3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6];
  const featLevels = [4, 6, 8, 12, 14, 16];
  let db = seed();
  for (let level = 1; level <= 20; level++) {
    if (level > 1) {
      const plan = ok(progression.preview(FIG, db));
      assert.equal(plan.level, level);
      const types = plan.choices.filter((c) => c.required).map((c) => c.type).sort();
      const expected = [];
      if (level === 3) expected.push('subclass');
      if (level === 7) expected.push('fighting_style');
      if (featLevels.includes(level)) expected.push('feat');
      if (level === 19) expected.push('epic_boon');
      if (mastery[level - 1] > mastery[level - 2]) expected.push('weapon_mastery');
      assert.deepEqual(types, expected.sort(), `escolhas do nível ${level}`);
      assert.ok(plan.choices.some((c) => c.id === 'fighting_style_replace' && !c.required));
      for (const c of plan.choices) {
        assert.ok(c.label && c.options.length, c.id);
        for (const o of c.options) assert.ok(o.id && o.label && (!o.disabled || o.reason), `${c.id}:${o.id}`);
      }
      if (level < 20 && expected.length) refused(progression.levelUp(FIG, {}, db), /Falta escolher/);
      const oldMax = derive(FIG, db).hp.max;
      const result = ok(progression.levelUp(FIG, autoPicks(plan), db));
      assert.ok(result.gains.some((g) => g.type === 'hp'));
      assert.ok(result.gains.every((g) => g.type && g.label && g.detail !== undefined));
      db = result.db;
      assert.ok(derive(FIG, db).hp.max - oldMax >= plan.hp_gain);
    }
    const s = derive(FIG, db);
    commonChecks(db, FIG, level, s);
    assert.equal(max(s, 'second_wind'), secondWind[level - 1], `Retomar o Fôlego ${level}`);
    assert.equal(max(s, 'action_surge'), level >= 17 ? 2 : level >= 2 ? 1 : 0, `Surto de Ação ${level}`);
    assert.equal(max(s, 'indomitable'), level >= 17 ? 3 : level >= 13 ? 2 : level >= 9 ? 1 : 0, `Indomável ${level}`);
    assert.equal(max(s, 'draconic_flight'), level >= 5 ? 1 : 0);
    assert.equal(max(s, 'breath_weapon'), PB[level - 1]);
    assert.equal(s.weapon_masteries.length, mastery[level - 1], `maestrias ${level}`);
    assert.equal(s.attacks_per_action, level >= 20 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1, `ataques ${level}`);
    assert.equal(s.crit_range, level >= 15 ? 18 : level >= 3 ? 19 : 20, `crítico ${level}`);
    assert.equal(s.initiative.advantage, level >= 3);
    assert.equal(s.checks.athletics.advantage, level >= 3);
    assert.equal(s.subclass && s.subclass.id, level >= 3 ? 'champion' : null);
    assert.deepEqual(s.slots, []);
    assert.equal(skill(s, 'second_wind').effects[0].bonus, level);
  }
  const s = derive(FIG, db);
  assert.equal(s.abilities.strength.score, 21, 'a Dádiva Épica passa de 20');
  assert.equal(s.feats.filter((f) => f.feat_id === 'ability_score_improvement').length, 6);
  assert.equal(new Set(s.feats.map((f) => f.id)).size, s.feats.length);
  assert.ok(s.effects.some((e) => e.type === 'miss_to_hit'));
  assert.equal(s.effects.find((e) => e.type === 'regen').amount, 5 + s.abilities.constitution.mod);
  assert.equal(s.effects.find((e) => e.type === 'reroll_save').bonus, 20);
  refused(progression.preview(FIG, db), /nível máximo/);
  refused(progression.levelUp(FIG, {}, db), /nível máximo/);
});

test('Paladino: níveis 1 a 20', () => {
  const prepared = [2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15];
  const slots = [[2], [2], [3], [3], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3, 2], [4, 3, 2], [4, 3, 3], [4, 3, 3],
    [4, 3, 3, 1], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2]];
  const oath = {
    3: ['protection_from_evil_and_good', 'shield_of_faith'], 5: ['aid', 'zone_of_truth'], 9: ['beacon_of_hope', 'dispel_magic'],
    13: ['freedom_of_movement', 'guardian_of_faith'], 17: ['commune', 'flame_strike'],
  };
  let db = seed();
  for (let level = 1; level <= 20; level++) {
    if (level > 1) {
      const plan = ok(progression.preview(PAL, db));
      const types = plan.choices.filter((c) => c.required).map((c) => c.type);
      assert.equal(types.includes('fighting_style'), level === 2);
      assert.equal(types.includes('subclass'), level === 3);
      assert.equal(types.includes('feat'), [4, 8, 12, 16].includes(level), `talento ${level}`);
      assert.equal(types.includes('epic_boon'), level === 19);
      assert.ok(!types.includes('weapon_mastery'));
      assert.ok(!plan.choices.some((c) => c.id === 'fighting_style_replace'));
      if (prepared[level - 1] > prepared[level - 2]) assert.ok(types.includes('prepared_spells'), `magias ${level}`);
      if (types.length) refused(progression.levelUp(PAL, {}, db), /Falta escolher/);
      db = ok(progression.levelUp(PAL, autoPicks(plan), db)).db;
    }
    const s = derive(PAL, db);
    commonChecks(db, PAL, level, s);
    assert.deepEqual(s.slots.map((x) => x.max), slots[level - 1], `espaços ${level}`);
    assert.equal(max(s, 'lay_on_hands'), 5 * level);
    assert.equal(max(s, 'channel_divinity'), level >= 11 ? 3 : level >= 3 ? 2 : 0);
    assert.equal(max(s, 'paladin_smite_free'), level >= 2 ? 1 : 0);
    assert.equal(max(s, 'faithful_steed_free'), level >= 5 ? 1 : 0);
    assert.equal(max(s, 'holy_nimbus'), level >= 20 ? 1 : 0);
    assert.equal(s.attacks_per_action, level >= 5 ? 2 : 1);
    assert.equal(s.crit_range, 20);
    const classPrepared = s.spells.filter((x) => x.origin === 'class' && !x.always_prepared);
    assert.equal(classPrepared.length, prepared[level - 1], `preparadas ${level}`);
    assert.equal(spells.options(PAL, db).limit, prepared[level - 1]);
    for (const [at, ids] of Object.entries(oath)) {
      for (const id of ids) {
        const found = spell(s, id);
        if (level >= Number(at)) {
          assert.ok(found && found.always_prepared && found.origin === 'subclass', `${id} ${level}`);
        } else if (found) {
          assert.equal(found.origin, 'class');
        }
      }
    }
    assert.equal(Boolean(spell(s, 'divine_smite')), level >= 2);
    assert.equal(Boolean(spell(s, 'find_steed')), level >= 5);
    assert.equal(new Set(s.spells.map((x) => x.spell_id)).size, s.spells.length);
    if (level >= 6) {
      const radius = level >= 18 ? 30 : 10;
      for (const e of s.effects.filter((x) => x.type === 'aura')) assert.equal(e.radius, radius, `${e.origin_id} ${level}`);
      assert.equal(skill(s, 'aura_of_protection').area[0].size, radius);
    }
    if (level >= 11) assert.ok(s.effects.some((e) => e.type === 'extra_damage' && e.dice === '1d8'));
  }
  const s = derive(PAL, db);
  assert.equal(s.effects.find((e) => e.type === 'nimbus').radius, 30);
  assert.equal(s.effects.find((e) => e.type === 'nimbus').damage, s.abilities.charisma.mod + 6);
  assert.deepEqual(resource(s, 'holy_nimbus').restore_with, { key: 'spell_slot_5', cost: 1 });
  assert.equal(spell(s, 'divine_smite').free_resource, 'paladin_smite_free');
});

test('PV: ganho fixo e mudança retroativa quando a Constituição sobe', () => {
  let db = raise(seed(), FIG, 3);
  assert.equal(derive(FIG, db).hp.max, 28);
  const plan = ok(progression.preview(FIG, db));
  assert.equal(plan.hp_gain, 8);
  const mastery = plan.choices.find((c) => c.type === 'weapon_mastery').options[0].id;
  row(db, 'characters', FIG).current_hp = 20;
  const result = ok(progression.levelUp(FIG, {
    feat: { feat_id: 'ability_score_improvement', abilities: { constitution: 2 } }, weapon_mastery: [mastery],
  }, db));
  const s = derive(FIG, result.db);
  assert.equal(s.abilities.constitution.score, 16);
  assert.equal(s.hp.max, 40, '28 + 9 do nível + 3 retroativos');
  assert.equal(s.hp.current, 32);
  assert.equal(row(result.db, 'attributes', FIG).constitution, 14, 'o aumento fica em character_feats');
  assert.ok(result.gains.some((g) => g.type === 'ability' && g.detail === '14 → 16'));
  assert.ok(result.gains.some((g) => g.type === 'hp' && g.detail === '28 → 40'));
});

test('Aumento de Atributo: distribuição, limite 20 e pré-requisitos', () => {
  const db = raise(seed(), FIG, 3);
  const plan = ok(progression.preview(FIG, db));
  const feat = plan.choices.find((c) => c.id === 'feat');
  assert.equal(feat.needsAbilities, true);
  const options = Object.fromEntries(feat.options.map((o) => [o.id, o]));
  assert.match(options.boon_of_combat_prowess.reason, /Requer nível 19/);
  assert.match(options.defense.reason, /já possui/);
  assert.equal(options.archery.disabled, false, 'Estilo de Luta é talento elegível');
  assert.equal(options.grappler.disabled, false);
  assert.match(options.savage_attacker.reason, /já possui/);
  const base = autoPicks(plan);
  const tryFeat = (value) => progression.levelUp(FIG, { ...base, feat: value }, db);
  refused(tryFeat({ feat_id: 'ability_score_improvement' }), /distribua/);
  refused(tryFeat({ feat_id: 'ability_score_improvement', abilities: { strength: 1 } }), /distribua/);
  refused(tryFeat({ feat_id: 'ability_score_improvement', abilities: { strength: 3 } }), /distribua/);
  refused(tryFeat({ feat_id: 'ability_score_improvement', abilities: { strength: 2, dexterity: 1 } }), /distribua/);
  refused(tryFeat({ feat_id: 'ability_score_improvement', abilities: { sorte: 2 } }), /não pode aumentar/);
  refused(tryFeat('boon_of_fate'), /Requer nível 19/);
  refused(tryFeat('nada'), /escolha um talento/);
  refused(tryFeat({ feat_id: 'grappler', abilities: { charisma: 1 } }), /não pode aumentar/);
  refused(tryFeat({ feat_id: 'archery', abilities: { strength: 2 } }), /não aumenta/);
  ok(tryFeat({ feat_id: 'ability_score_improvement', abilities: { strength: 1, dexterity: 1 } }));
  const archer = ok(tryFeat('archery')).db;
  assert.equal(derive(FIG, archer).attacks.find((a) => a.item_id === 'shortbow').attack_bonus, 2 + 2 + 2);

  const high = structuredClone(db);
  row(high, 'attributes', FIG).strength = 19;
  const over = progression.levelUp(FIG, { ...base, feat: { feat_id: 'ability_score_improvement', abilities: { strength: 2 } } }, high);
  refused(over, /não pode passar de 20/);
  ok(progression.levelUp(FIG, { ...base, feat: { feat_id: 'ability_score_improvement', abilities: { strength: 1, wisdom: 1 } } }, high));
  const weak = structuredClone(db);
  Object.assign(row(weak, 'attributes', FIG), { strength: 12, dexterity: 12 });
  const blocked = ok(progression.preview(FIG, weak)).choices.find((c) => c.id === 'feat').options.find((o) => o.id === 'grappler');
  assert.match(blocked.reason, /Força 13\+ ou Destreza 13\+/);
});

test('Dádiva Épica: limite 30 e talento obrigatório', () => {
  const db = raise(seed(), PAL, 18);
  row(db, 'attributes', PAL).strength = 20;
  const plan = ok(progression.preview(PAL, db));
  const boon = plan.choices.find((c) => c.id === 'epic_boon');
  assert.equal(boon.options[0].id, 'boon_of_truesight');
  assert.equal(boon.options[0].recommended, true);
  const picks = autoPicks(plan);
  const result = ok(progression.levelUp(PAL, { ...picks, epic_boon: { feat_id: 'boon_of_truesight', abilities: { strength: 1 } } }, db));
  assert.equal(derive(PAL, result.db).abilities.strength.score, 21);
  const capped = structuredClone(db);
  row(capped, 'attributes', PAL).strength = 30;
  refused(progression.levelUp(PAL, { ...picks, epic_boon: { feat_id: 'boon_of_truesight', abilities: { strength: 1 } } }, capped), /30/);
  ok(progression.levelUp(PAL, { ...picks, epic_boon: { feat_id: 'boon_of_spell_recall', abilities: { charisma: 1 } } }, db));
});

test('talentos com campos extras: Habilidoso e Iniciado em Magia', () => {
  const db = raise(seed(), FIG, 3);
  const plan = ok(progression.preview(FIG, db));
  const options = plan.choices.find((c) => c.id === 'feat').options;
  const skilled = options.find((o) => o.id === 'skilled');
  assert.deepEqual(skilled.fields.map((f) => [f.key, f.count]), [['skills', 3]]);
  const base = autoPicks(plan);
  const tryFeat = (value) => progression.levelUp(FIG, { ...base, feat: value }, db);
  refused(tryFeat('skilled'), /exatamente 3/);
  refused(tryFeat({ feat_id: 'skilled', options: { skills: ['athletics', 'arcana', 'history'] } }), /já é proficiente/);
  const learned = ok(tryFeat({ feat_id: 'skilled', options: { skills: ['arcana', 'history', 'stealth'] } })).db;
  assert.equal(derive(FIG, learned).checks.arcana.proficient, true);

  const initiate = options.find((o) => o.id === 'magic_initiate');
  assert.equal(initiate.disabled, false, initiate.reason);
  const choice = {
    spell_list: 'cleric', spellcasting_ability: 'wisdom', cantrips: ['sacred_flame', 'guidance'], spell_id: 'cure_wounds',
  };
  refused(tryFeat({ feat_id: 'magic_initiate', options: { ...choice, spell_list: 'wizard' } }));
  refused(tryFeat({ feat_id: 'magic_initiate', options: { ...choice, cantrips: ['guidance'] } }), /exatamente 2/);
  const mage = ok(tryFeat({ feat_id: 'magic_initiate', options: choice })).db;
  const s = derive(FIG, mage);
  assert.deepEqual(s.spells.map((x) => x.spell_id).sort(), ['cure_wounds', 'guidance', 'sacred_flame']);
  assert.deepEqual([spell(s, 'cure_wounds').casting.ability, spell(s, 'cure_wounds').free_resource], ['wisdom', 'magic_initiate_free']);
  assert.equal(spell(s, 'cure_wounds').castable, true);
  assert.equal(max(s, 'magic_initiate_free'), 1);
  assert.equal(s.spellcasting, null);

  const pal = raise(seed(), PAL, 3);
  const again = ok(progression.preview(PAL, pal)).choices.find((c) => c.id === 'feat').options.find((o) => o.id === 'magic_initiate');
  assert.equal(again.disabled, true);
  assert.ok(again.reason);
});

test('Estilo de Luta: troca opcional do Guerreiro e estilo adicional do Champion', () => {
  let db = seed();
  const plan = ok(progression.preview(FIG, db));
  const replace = plan.choices.find((c) => c.id === 'fighting_style_replace');
  assert.equal(replace.current, 'defense');
  assert.ok(!replace.options.some((o) => o.id === 'defense'));
  db = ok(progression.levelUp(FIG, { fighting_style_replace: 'archery' }, db)).db;
  let s = derive(FIG, db);
  assert.equal(s.ac.value, 16);
  assert.deepEqual(s.feats.map((f) => f.feat_id).sort(), ['archery', 'savage_attacker']);
  assert.equal(row(db, 'character_choices', `${FIG}:fighting_style`).value, 'archery');
  db = raise(db, FIG, 6);
  const seven = ok(progression.preview(FIG, db));
  const extra = seven.choices.find((c) => c.id === 'fighting_style');
  assert.match(extra.options.find((o) => o.id === 'archery').reason, /já possui/);
  refused(progression.levelUp(FIG, { fighting_style: 'archery' }, db), /já possui/);
  refused(progression.levelUp(FIG, { fighting_style_replace: 'defense', fighting_style: 'defense' }, db), /já possui/);
  db = ok(progression.levelUp(FIG, { fighting_style: 'defense' }, db)).db;
  s = derive(FIG, db);
  assert.equal(s.ac.value, 17);
  assert.deepEqual(s.feats.filter((f) => f.feat_id !== 'ability_score_improvement').map((f) => f.feat_id).sort(),
    ['archery', 'defense', 'savage_attacker']);
});

test('Paladino nível 2: Defesa, magia nova e Castigo Divino', () => {
  const db = seed();
  const plan = ok(progression.preview(PAL, db));
  const style = plan.choices.find((c) => c.id === 'fighting_style');
  assert.match(style.options.find((o) => o.id === 'blessed_warrior').reason, /já conhece/);
  const prepared = plan.choices.find((c) => c.id === 'prepared_spells');
  assert.equal(prepared.count, 1);
  assert.ok(!prepared.options.some((o) => ['divine_smite', 'bless', 'heroism'].includes(o.id)));
  refused(progression.levelUp(PAL, { fighting_style: 'defense' }, db), /Falta escolher/);
  refused(progression.levelUp(PAL, { fighting_style: 'defense', prepared_spells: ['divine_smite'] }, db), /sempre preparada/);
  refused(progression.levelUp(PAL, { fighting_style: 'defense', prepared_spells: ['cure_wounds', 'command'] }, db), /exatamente 1/);
  refused(progression.levelUp(PAL, { fighting_style: 'defense', prepared_spells: ['aid'] }, db), /2º círculo/);
  refused(progression.levelUp(PAL, { fighting_style: 'defense', prepared_spells: ['cure_wounds'], subclass: 'champion' }, db), /desconhecida/);
  const next = ok(progression.levelUp(PAL, { fighting_style: 'defense', prepared_spells: ['cure_wounds'] }, db)).db;
  const s = derive(PAL, next);
  assert.equal(s.ac.value, 19);
  assert.equal(s.hp.max, 18);
  assert.equal(s.experience, 300);
  assert.equal(spell(s, 'divine_smite').casting.ability, 'charisma');
  assert.equal(max(s, 'paladin_smite_free'), 1);
});

test('Guerreiro Abençoado concede os truques com Carisma', () => {
  const db = seed();
  db.character_feats = db.character_feats.filter((f) => f.id !== `${PAL}:magic_initiate`);
  const clean = sync(PAL, db);
  assert.equal(spell(derive(PAL, clean), 'guidance'), undefined);
  assert.equal(max(derive(PAL, clean), 'magic_initiate_free'), 0);
  const next = ok(progression.levelUp(PAL, { fighting_style: 'blessed_warrior', prepared_spells: ['cure_wounds'] }, clean)).db;
  const s = derive(PAL, next);
  for (const id of ['guidance', 'sacred_flame']) {
    assert.deepEqual([spell(s, id).origin, spell(s, id).casting.ability, spell(s, id).always_prepared], ['feature', 'charisma', true]);
  }
  assert.equal(skill(s, 'blessed_warrior').unlocked, true);
  assert.ok(!s.feats.some((f) => f.feat_id === 'blessed_warrior'));
});

test('magia preparada que vira de juramento libera uma vaga', () => {
  let db = seed();
  db = ok(progression.levelUp(PAL, { fighting_style: 'defense', prepared_spells: ['shield_of_faith'] }, db)).db;
  const plan = ok(progression.preview(PAL, db));
  assert.equal(plan.choices.find((c) => c.id === 'prepared_spells').count, 2);
  assert.ok(plan.gains.some((g) => g.type === 'spell' && /sempre preparada/i.test(g.detail)));
  db = ok(progression.levelUp(PAL, { subclass: 'oath_of_devotion', prepared_spells: ['cure_wounds', 'command'] }, db)).db;
  const s = derive(PAL, db);
  assert.equal(spell(s, 'shield_of_faith').origin, 'subclass');
  assert.equal(s.spells.filter((x) => x.origin === 'class' && !x.always_prepared).length, 4);
});

test('recursos mantêm os usos gastos ao subir de nível', () => {
  let db = raise(seed(), FIG, 3);
  row(db, 'character_resources', `${FIG}:second_wind`).current = 0;
  row(db, 'character_resources', `${FIG}:action_surge`).current = 0;
  db = step(db, FIG);
  const s = derive(FIG, db);
  assert.deepEqual([resource(s, 'second_wind').current, resource(s, 'second_wind').max], [1, 3]);
  assert.equal(resource(s, 'action_surge').current, 0);
  const pal = seed();
  row(pal, 'character_resources', `${PAL}:lay_on_hands`).current = 2;
  row(pal, 'character_resources', `${PAL}:spell_slot_1`).current = 0;
  const two = derive(PAL, step(pal, PAL));
  assert.equal(resource(two, 'lay_on_hands').current, 7);
  assert.equal(resource(two, 'spell_slot_1').current, 0);
});

test('Inspiração Heroica do Champion começa vazia e não volta com descanso', () => {
  let db = raise(seed(), FIG, 9);
  assert.equal(resource(derive(FIG, db), 'heroic_inspiration'), undefined);
  db = step(db, FIG);
  assert.equal(resource(derive(FIG, db), 'heroic_inspiration').current, 0);
  db = ok(progression.rest(FIG, 'long', db)).db;
  assert.equal(resource(derive(FIG, db), 'heroic_inspiration').current, 0);
});

test('previa não muta e recusa monstros, mortos e caídos', () => {
  const db = seed();
  const before = structuredClone(db);
  ok(progression.preview(PAL, db));
  assert.deepEqual(db, before);
  refused(progression.preview('npc_orc', db), /Monstros/);
  refused(progression.levelUp('npc_orc', {}, db), /Monstros/);
  refused(progression.preview('x', db), /não encontrado/);
  row(db, 'characters', FIG).current_hp = 0;
  refused(progression.preview(FIG, db), /1 PV/);
  row(db, 'characters', FIG).status = 'dead';
  refused(progression.preview(FIG, db), /morto/);
});

test('XP maior que o mínimo é preservado', () => {
  const db = seed();
  row(db, 'characters', FIG).experience = 500;
  assert.equal(derive(FIG, step(db, FIG)).experience, 500);
});

test('descanso curto: Dados de Vida e recargas parciais', () => {
  let db = raise(seed(), FIG, 3);
  Object.assign(row(db, 'characters', FIG), { current_hp: 5 });
  for (const key of ['second_wind', 'action_surge', 'breath_weapon']) row(db, 'character_resources', `${FIG}:${key}`).current = 0;
  refused(progression.rest(FIG, 'short', db, { ...scripted(1), hitDice: 4 }), /3 Dado/);
  refused(progression.rest(FIG, 'short', db, { ...scripted(1), hitDice: -1 }), /inválida/);
  refused(progression.rest(FIG, 'short', db, { hitDice: 1 }), /rng/);
  refused(progression.rest(FIG, 'cochilo', db), /inválido/);
  const result = ok(progression.rest(FIG, 'short', db, { ...scripted(6, 4), hitDice: 2 }));
  const s = derive(FIG, result.db);
  assert.equal(s.hp.current, 5 + 8 + 6);
  assert.equal(s.hit_dice.current, 1);
  assert.deepEqual(['second_wind', 'action_surge', 'breath_weapon'].map((k) => resource(s, k).current), [1, 1, 0]);
  assert.ok(result.log.some((l) => /Dado de Vida/.test(l)));
  refused(progression.rest(FIG, 'short', result.db, { ...scripted(1, 1), hitDice: 2 }), /1 Dado/);
  const full = structuredClone(result.db);
  row(full, 'characters', FIG).current_hp = s.hp.max;
  const none = ok(progression.rest(FIG, 'short', full, { ...scripted(), hitDice: 1 }));
  assert.equal(derive(FIG, none.db).hit_dice.current, 1);
  const long = ok(progression.rest(FIG, 'long', result.db));
  const rested = derive(FIG, long.db);
  assert.deepEqual([rested.hp.current, rested.hit_dice.current, resource(rested, 'breath_weapon').current], [28, 3, 2]);
});

test('Dado de Vida recupera no mínimo 1 PV', () => {
  const db = seed();
  row(db, 'attributes', FIG).constitution = 1;
  row(db, 'characters', FIG).current_hp = 1;
  const result = ok(progression.rest(FIG, 'short', db, { ...scripted(1), hitDice: 1 }));
  assert.equal(row(result.db, 'characters', FIG).current_hp, 2);
});

test('descanso longo do Paladino restaura tudo e libera troca de magia', () => {
  const db = seed();
  Object.assign(row(db, 'characters', PAL), { current_hp: 3, temp_hp: 4, death_saves: { successes: 1, failures: 2 } });
  for (const r of db.character_resources) if (r.character_id === PAL) r.current = 0;
  const short = ok(progression.rest(PAL, 'short', db));
  assert.equal(derive(PAL, short.db).resources.every((r) => r.current === 0), true);
  const result = ok(progression.rest(PAL, 'long', db));
  const s = derive(PAL, result.db);
  assert.deepEqual(s.hp, { current: 11, max: 11, temp: 0 });
  assert.ok(s.resources.every((r) => r.current === r.max));
  assert.equal(s.spell_swap_available, true);
  assert.deepEqual(s.death_saves, { successes: 0, failures: 0 });
});

test('descanso exige 1 PV; nocaute termina; estável usa recover', () => {
  const db = seed();
  Object.assign(row(db, 'characters', FIG), { current_hp: 0, status: 'stable' });
  refused(progression.rest(FIG, 'short', db), /1 PV/);
  refused(progression.rest(FIG, 'long', db), /1 PV/);
  const result = ok(progression.recover(FIG, db, scripted(3)));
  const c = row(result.db, 'characters', FIG);
  assert.deepEqual([c.current_hp, c.status], [1, 'ok']);
  assert.match(result.log[0], /3 hora/);
  refused(progression.recover(FIG, result.db, scripted(1)), /estável/);
  refused(progression.recover(FIG, db), /rng/);
  Object.assign(row(db, 'characters', FIG), { current_hp: 1, status: 'unconscious' });
  assert.equal(row(ok(progression.rest(FIG, 'short', db)).db, 'characters', FIG).status, 'ok');
  row(db, 'characters', FIG).status = 'dead';
  refused(progression.rest(FIG, 'long', db), /morto/);
  refused(progression.rest('x', 'long', db), /não encontrado/);
  const npc = seed();
  row(npc, 'character_resources', 'npc_orc:adrenaline_rush').current = 0;
  assert.equal(row(ok(progression.rest('npc_orc', 'short', npc)).db, 'character_resources', 'npc_orc:adrenaline_rush').current, 2);
});

test('reset volta o personagem ao seed sem mexer nos outros', () => {
  let db = raise(seed(), PAL, 5);
  db = ok(inventory.add(PAL, 'potion_healing', 3, db)).db;
  db = raise(db, FIG, 2);
  const fighter = derive(FIG, db);
  db.dice_rolls.push({ id: 'r1' });
  const result = ok(progression.reset(PAL, db));
  const original = seed();
  for (const table of RPG.store.tables.instance) {
    const mine = (list) => list.filter((r) => (table === 'characters' ? r.id === PAL : r.character_id === PAL));
    assert.deepEqual(mine(result.db[table]), mine(original[table]), table);
  }
  assert.deepEqual(derive(FIG, result.db), fighter);
  assert.equal(result.db.dice_rolls.length, 1);
  assert.deepEqual(ok(progression.reset(PAL, original)).db, original);
  refused(progression.reset('x', db), /dados iniciais/);
});

test('o db evoluído sobrevive ao repositório', async () => {
  const adapter = RPG.store.memoryAdapter();
  const repo = RPG.store.createRepository(adapter, { now: () => '2026-01-01T00:00:00.000Z' });
  let db = await repo.load();
  db = raise(db, PAL, 7);
  assert.deepEqual(await repo.commit(db), { ok: true });
  const again = await RPG.store.createRepository(adapter).load();
  assert.deepEqual(derive(PAL, again), derive(PAL, db));
});
