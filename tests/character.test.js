'use strict';
// Ficha, rolagens, inventario e magias (src/character), com o RPG.core real.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadRPG } = require('./helpers/load');

const RPG = loadRPG();
const { derive, checks, inventory, spells, sync } = RPG.character;
const progression = RPG.character.progression;
const ABILITIES = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
const PAL = 'pc_paladin';
const FIG = 'pc_fighter';

const seed = () => RPG.store.seed();
const scripted = (...values) => ({ rng: RPG.core.rng.scripted(values) });
const row = (db, table, id) => db[table].find((r) => r.id === id);
const attack = (sheet, id) => sheet.attacks.find((a) => a.id === id);
const skill = (sheet, id) => sheet.skills.find((s) => s.skill_id === id);
const spell = (sheet, id) => sheet.spells.find((s) => s.spell_id === id);
const saves = (sheet) => ABILITIES.map((a) => sheet.abilities[a].save);
const invRow = (db, charId, itemId) => db.character_inventory.find((r) => r.character_id === charId && r.item_id === itemId);

function ok(result) {
  assert.equal(result.ok, true, result.reason);
  return result;
}
function refused(result, pattern) {
  assert.equal(result.ok, false);
  assert.equal(typeof result.reason, 'string');
  assert.ok(result.reason.length > 5);
  if (pattern) assert.match(result.reason, pattern);
}
const give = (db, charId, itemId, qty = 1) => {
  const result = ok(inventory.add(charId, itemId, qty, db));
  return { db: result.db, id: result.inventoryId };
};
const wear = (db, charId, itemId, { attune = false, slot } = {}) => {
  const added = give(db, charId, itemId);
  let next = ok(inventory.equip(charId, added.id, added.db, slot ? { slot } : undefined)).db;
  if (attune) next = ok(inventory.attune(charId, added.id, next)).db;
  return { db: next, id: added.id };
};
// Sobe ate o nivel pedido com a primeira opcao disponivel de cada escolha obrigatoria.
function raise(db, charId, level, overrides = {}) {
  let next = db;
  while (derive(charId, next).level < level) {
    const plan = ok(progression.preview(charId, next));
    const picks = {};
    for (const c of plan.choices.filter((x) => x.required)) {
      if (c.type === 'feat' || c.type === 'epic_boon') {
        const id = c.type === 'feat' ? 'ability_score_improvement' : 'boon_of_combat_prowess';
        const spec = c.options.find((o) => o.id === id).ability_increase;
        const abilities = {};
        let left = spec.total;
        for (const o of ['charisma', 'wisdom', 'constitution', 'dexterity', 'strength', 'intelligence']
          .map((a) => spec.options.find((x) => x.id === a))) {
          const add = Math.min(left, spec.max - o.score);
          if (add > 0) { abilities[o.id] = add; left -= add; }
        }
        picks[c.id] = { feat_id: id, abilities };
      } else {
        picks[c.id] = c.options.filter((o) => !o.disabled).slice(0, c.count).map((o) => o.id);
      }
    }
    Object.assign(picks, overrides[plan.level] || {});
    next = ok(progression.levelUp(charId, picks, next)).db;
  }
  return next;
}

test('S-31: valores de nível 1 do Paladino', () => {
  const s = derive(PAL, seed());
  assert.deepEqual([s.hp.current, s.hp.max, s.ac.value, s.initiative.mod], [11, 11, 18, 0]);
  assert.deepEqual(saves(s), [2, 0, 1, -1, 3, 5]);
  assert.equal(s.passive_perception, 13);
  assert.deepEqual([s.spellcasting.save_dc, s.spellcasting.attack_bonus, s.spellcasting.ability], [13, 5, 'charisma']);
  const sword = attack(s, `${PAL}:longsword`);
  assert.equal(sword.attack_bonus, 4);
  assert.deepEqual(sword.damage, [{ dice: '1d8', bonus: 2, type: 'slashing' }]);
  assert.equal(sword.versatile_dice, '1d10');
  assert.equal(sword.versatile_available, false, 'com escudo não há dado versátil (S-10)');
  assert.equal(sword.mastery, 'sap');
  const javelin = attack(s, `${PAL}:javelin`);
  assert.deepEqual([javelin.attack_bonus, javelin.damage[0].dice, javelin.damage[0].bonus], [4, '1d6', 2]);
  assert.deepEqual([javelin.kind, javelin.thrown, javelin.range.normal, javelin.range.long, javelin.quantity], ['melee', true, 30, 120, 6]);
  assert.equal(javelin.mastery, 'slow');
  const resources = Object.fromEntries(s.resources.map((r) => [r.key, `${r.current}/${r.max}`]));
  assert.deepEqual(resources, { lay_on_hands: '5/5', spell_slot_1: '2/2', magic_initiate_free: '1/1', heroic_inspiration: '1/1' });
  assert.deepEqual(s.slots, [{ level: 1, current: 2, max: 2 }]);
  assert.deepEqual(s.spells.map((x) => x.spell_id).sort(), ['bless', 'guidance', 'heroism', 'sacred_flame', 'searing_smite']);
  assert.ok(s.spells.every((x) => x.castable), JSON.stringify(s.spells.map((x) => x.reason)));
  assert.deepEqual([s.speed.value, s.speed.squares, s.attacks_per_action, s.crit_range], [30, 6, 1, 20]);
});

test('S-31: valores de nível 1 do Guerreiro', () => {
  const db = seed();
  const s = derive(FIG, db);
  assert.deepEqual([s.hp.max, s.ac.value, s.initiative.mod], [12, 17, 2]);
  assert.deepEqual(saves(s), [5, 2, 4, -1, 0, 1]);
  assert.equal(s.passive_perception, 12);
  assert.equal(s.spellcasting, null);
  const sword = attack(s, `${FIG}:greatsword`);
  assert.deepEqual([sword.attack_bonus, sword.damage[0].dice, sword.damage[0].bonus, sword.mastery, sword.two_handed],
    [5, '2d6', 3, 'graze', true]);
  assert.equal(s.abilities[sword.ability].mod, 3, 'Graze 3');
  const javelin = attack(s, `${FIG}:javelin`);
  assert.deepEqual([javelin.attack_bonus, javelin.damage[0].dice, javelin.damage[0].bonus], [5, '1d6', 3]);
  assert.equal(attack(s, `${FIG}:spear`).mastery, null, 'sem maestria escolhida');
  const breath = skill(s, 'breath_weapon');
  assert.deepEqual([breath.save.dc, breath.damage_dice, breath.damage_type, breath.save.ability], [12, '1d10', 'fire', 'dexterity']);
  assert.equal(breath.damage_preview, '1d10 (Fogo)');
  const wind = skill(s, 'second_wind').effects[0];
  assert.deepEqual([wind.dice, wind.bonus], ['1d10', 1]);
  assert.deepEqual(s.resources.map((r) => [r.key, r.max]), [['second_wind', 2], ['breath_weapon', 2]]);
  assert.deepEqual(s.resistances, ['fire']);
  assert.ok(s.effects.some((e) => e.type === 'ac_bonus' && e.origin_id === 'defense' && e.origin_type === 'feat'));
  assert.equal(s.effects.filter((e) => e.origin_id === 'defense').length, 1, 'talento não é somado duas vezes');
  assert.deepEqual(attack(s, 'unarmed').damage, [{ dice: null, bonus: 4, type: 'bludgeoning' }]);
});

test('Orc e Orc Veterano vêm do modelo, sem somar atributo ou armadura', () => {
  let db = seed();
  const orc = derive('npc_orc', db);
  assert.deepEqual([orc.hp.max, orc.ac.value, orc.initiative.mod, orc.speed.value, orc.proficiency_bonus], [32, 12, 1, 30, 2]);
  assert.deepEqual([orc.is_npc, orc.class, orc.level, orc.cr, orc.xp, orc.next_level_xp], [true, null, 0, '1/2', 100, null]);
  const axe = attack(orc, 'orc_tough_greataxe');
  assert.deepEqual([axe.attack_bonus, axe.damage[0].dice, axe.damage[0].bonus, axe.inventory_id], [4, '1d12', 2, 'npc_orc:greataxe']);
  const javelin = attack(orc, 'orc_tough_javelin');
  assert.deepEqual([javelin.attack_bonus, javelin.damage[0].bonus, javelin.quantity, javelin.thrown], [4, 2, 4, true]);
  assert.deepEqual(orc.resources.map((r) => [r.key, r.max]), [['adrenaline_rush', 2], ['relentless_endurance', 1]]);
  assert.ok(orc.effects.some((e) => e.type === 'pack_tactics' && e.origin_type === 'monster'));
  assert.equal(orc.effects.find((e) => e.type === 'temp_hp').value, 2);

  db = ok(inventory.unequip('npc_orc', 'npc_orc:leather_armor', db)).db;
  assert.equal(derive('npc_orc', db).ac.value, 12);

  const veteran = derive('npc_orc_veteran', db);
  assert.deepEqual([veteran.hp.max, veteran.ac.value, veteran.initiative.mod, veteran.attacks_per_action], [65, 17, 3, 2]);
  assert.deepEqual([attack(veteran, 'orc_veteran_greatsword').attack_bonus, veteran.checks.athletics.mod, veteran.passive_perception], [5, 5, 12]);
  const bow = attack(veteran, 'orc_veteran_heavy_crossbow');
  assert.deepEqual([bow.attack_bonus, bow.damage[0].dice, bow.damage[0].bonus], [3, '2d10', 1]);
  assert.deepEqual(saves(veteran), [3, 1, 2, 0, 0, 0]);
});

test('a ficha traz todos os campos do contrato', () => {
  const db = seed();
  const fields = ['id', 'name', 'controller', 'is_npc', 'level', 'experience', 'next_level_xp', 'cr', 'xp', 'portrait',
    'race', 'class', 'subclass', 'background', 'npc_template_id', 'creature_type', 'size', 'proficiency_bonus', 'abilities',
    'checks', 'passive_perception', 'hp', 'status', 'death_saves', 'ac', 'initiative', 'speed', 'resistances', 'immunities',
    'vulnerabilities', 'condition_immunities', 'attacks_per_action', 'crit_range', 'attacks', 'spellcasting', 'spells',
    'slots', 'resources', 'skills', 'feats', 'effects', 'inventory', 'carried_weight', 'carrying_capacity', 'warnings'];
  const attackFields = ['id', 'inventory_id', 'item_id', 'name', 'kind', 'ability', 'attack_bonus', 'damage', 'reach', 'range',
    'thrown', 'properties', 'mastery', 'two_handed', 'quantity', 'versatile_dice', 'breakdown'];
  const skillFields = ['skill_id', 'name', 'name_en', 'description', 'origin', 'required_level', 'unlocked', 'locked_reason',
    'action_type', 'damage_preview', 'damage_type', 'range', 'resource_key', 'requirements', 'automation', 'automation_note'];
  for (const c of db.characters) {
    const s = derive(c.id, db);
    for (const f of fields) assert.notEqual(s[f], undefined, `${c.id}.${f}`);
    assert.equal(Object.keys(s.checks).length, 18);
    for (const a of s.attacks) for (const f of attackFields) assert.notEqual(a[f], undefined, `${a.id}.${f}`);
    for (const k of s.skills) for (const f of skillFields) assert.notEqual(k[f], undefined, `${k.skill_id}.${f}`);
    assert.ok(s.attacks.some((a) => a.id === 'unarmed'));
    assert.equal(s.inventory.length, db.character_inventory.filter((r) => r.character_id === c.id).length);
    assert.doesNotThrow(() => JSON.stringify(s));
  }
  assert.throws(() => derive('ninguem', db));
});

test('habilidades bloqueadas têm motivo legível', () => {
  const s = derive(FIG, seed());
  assert.equal(skill(s, 'fighter_extra_attack').locked_reason, 'Requer nível 5 de Guerreiro');
  assert.equal(skill(s, 'draconic_flight').locked_reason, 'Requer nível 5 de personagem');
  assert.match(skill(s, 'improved_critical').locked_reason, /Requer nível 3 de Guerreiro e a subclasse Campeão/);
  assert.equal(skill(s, 'improved_critical').origin, 'subclass');
  assert.ok(s.skills.every((k) => k.unlocked === (k.locked_reason === null)));
});

test('sync é idempotente sobre o seed e nenhuma função muta a entrada', () => {
  const db = seed();
  for (const t of RPG.store.tables.instance) assert.deepEqual(db[t], RPG.data[t], t);
  const before = structuredClone(db);
  for (const c of db.characters) {
    derive(c.id, db);
    sync(c.id, db);
    progression.preview(c.id, db);
    spells.options(c.id, db);
  }
  progression.levelUp(FIG, {}, db);
  progression.rest(FIG, 'long', db);
  inventory.unequip(PAL, `${PAL}:shield`, db);
  inventory.add(PAL, 'potion_healing', 1, db);
  inventory.remove(PAL, `${PAL}:javelin`, 2, db);
  checks.damage(FIG, { skillId: 'breath_weapon' }, db, scripted(5));
  spells.setPrepared(PAL, ['heroism'], db);
  assert.deepEqual(db, before);
  const sheet = derive(FIG, db);
  sheet.effects[0].type = 'x';
  sheet.skills[1].effects[0].dice = '9d9';
  assert.deepEqual(db, before);
});

test('sync recalcula caches e limita os PV atuais', () => {
  const db = seed();
  Object.assign(row(db, 'characters', FIG), { armor_class: 1, max_hp: 99, current_hp: 99, initiative: 9 });
  const next = sync(FIG, db);
  const c = row(next, 'characters', FIG);
  assert.deepEqual([c.armor_class, c.max_hp, c.current_hp, c.initiative], [17, 12, 12, 2]);
});

test('escudo: remover leva a CA de 18 para 16 e libera o dado versátil', () => {
  let db = seed();
  db = ok(inventory.unequip(PAL, `${PAL}:shield`, db)).db;
  let s = derive(PAL, db);
  assert.equal(s.ac.value, 16);
  assert.equal(row(db, 'characters', PAL).armor_class, 16);
  assert.equal(attack(s, `${PAL}:longsword`).versatile_available, true);
  refused(inventory.unequip(PAL, `${PAL}:shield`, db), /não está equipado/);
  db = ok(inventory.equip(PAL, `${PAL}:shield`, db)).db;
  assert.equal(derive(PAL, db).ac.value, 18);
  db = ok(inventory.unequip(PAL, `${PAL}:chain_mail`, db)).db;
  s = derive(PAL, db);
  assert.equal(s.ac.value, 12, '10 + Des 0 + escudo');
});

test('arma de duas mãos não combina com escudo nem com arma secundária', () => {
  const added = give(seed(), PAL, 'greatsword');
  refused(inventory.equip(PAL, added.id, added.db), /Escudo.*duas mãos/);
  refused(inventory.equip(PAL, added.id, added.db, { slot: 'off_hand' }), /duas mãos/);
  const entry = derive(PAL, added.db).inventory.find((i) => i.inventory_id === added.id);
  assert.equal(entry.can_equip, false);
  assert.match(entry.equip_reason, /duas mãos/);
  let db = ok(inventory.unequip(PAL, `${PAL}:shield`, added.db)).db;
  db = ok(inventory.equip(PAL, added.id, db)).db;
  assert.equal(invRow(db, PAL, 'longsword').equipped, false, 'a arma anterior é guardada');
  refused(inventory.equip(PAL, `${PAL}:shield`, db), /duas mãos/);
  refused(inventory.equip(PAL, `${PAL}:javelin`, db, { slot: 'off_hand' }), /duas mãos/);
  refused(inventory.equip(PAL, `${PAL}:holy_symbol`, db), /não pode ser equipado/);
  refused(inventory.equip(PAL, `${PAL}:chain_mail`, db), /já está equipado/);
  refused(inventory.equip(PAL, `${FIG}:flail`, db), /não encontrado/);
  refused(inventory.equip('x', `${PAL}:shield`, db), /Personagem/);
});

test('mão secundária divide a pilha quando necessário', () => {
  let db = ok(inventory.unequip(PAL, `${PAL}:shield`, seed())).db;
  const added = give(db, PAL, 'shortsword', 2);
  db = ok(inventory.equip(PAL, added.id, added.db)).db;
  const second = ok(inventory.equip(PAL, added.id, db, { slot: 'off_hand' }));
  db = second.db;
  const swords = db.character_inventory.filter((r) => r.item_id === 'shortsword');
  assert.deepEqual(swords.map((r) => [r.quantity, r.slot]).sort(), [[1, 'main_hand'], [1, 'off_hand']]);
  assert.notEqual(second.inventoryId, added.id);
  refused(inventory.equip(PAL, `${PAL}:shield`, db), /ocupada/);
  assert.equal(derive(PAL, db).attacks.find((a) => a.id === added.id).versatile_available, false);
});

test('itens +1 somam em ataque, dano e CA', () => {
  let db = wear(seed(), PAL, 'longsword_plus1').db;
  let s = derive(PAL, db);
  const sword = attack(s, `${PAL}:longsword_plus1`);
  assert.deepEqual([sword.attack_bonus, sword.damage[0].bonus, sword.mastery], [5, 3, 'sap']);
  db = wear(db, PAL, 'chain_mail_plus1').db;
  assert.equal(derive(PAL, db).ac.value, 19);
  db = wear(db, PAL, 'shield_plus1').db;
  s = derive(PAL, db);
  assert.equal(s.ac.value, 20);
  assert.equal(invRow(db, PAL, 'chain_mail').equipped, false, 'só uma armadura');
  assert.equal(invRow(db, PAL, 'shield').equipped, false, 'só um escudo');
});

test('anel e manto exigem sintonização e somam CA e resistências', () => {
  const ring = wear(seed(), PAL, 'ring_of_protection');
  let s = derive(PAL, ring.db);
  assert.equal(s.ac.value, 18, 'sem sintonização não há benefício');
  assert.ok(s.warnings.some((w) => /sem sintonização/.test(w)));
  let db = ok(inventory.attune(PAL, ring.id, ring.db)).db;
  s = derive(PAL, db);
  assert.equal(s.ac.value, 19);
  assert.deepEqual(saves(s), [3, 1, 2, 0, 4, 6]);
  const cloak = wear(db, PAL, 'cloak_of_protection', { attune: true });
  db = cloak.db;
  s = derive(PAL, db);
  assert.equal(s.ac.value, 20);
  assert.deepEqual(saves(s), [4, 2, 3, 1, 5, 7]);
  assert.equal(row(db, 'characters', PAL).armor_class, 20);
  db = ok(inventory.unattune(PAL, cloak.id, db)).db;
  assert.equal(derive(PAL, db).ac.value, 19);
  refused(inventory.unattune(PAL, cloak.id, db), /não está sintonizado/);
  db = ok(inventory.unequip(PAL, ring.id, db)).db;
  assert.equal(derive(PAL, db).ac.value, 18);
});

test('sintonização: no máximo 3, sem cópias e só em itens que exigem', () => {
  let db = seed();
  const ids = {};
  for (const item of ['ring_of_protection', 'cloak_of_protection', 'armor_resistance_fire_chain_mail', 'armor_resistance_cold_chain_mail']) {
    const added = give(db, PAL, item);
    db = added.db;
    ids[item] = added.id;
  }
  for (const item of ['ring_of_protection', 'cloak_of_protection', 'armor_resistance_fire_chain_mail']) {
    db = ok(inventory.attune(PAL, ids[item], db)).db;
  }
  refused(inventory.attune(PAL, ids.armor_resistance_cold_chain_mail, db), /Limite de 3/);
  refused(inventory.attune(PAL, ids.ring_of_protection, db), /já está sintonizado/);
  refused(inventory.attune(PAL, `${PAL}:shield`, db), /não exige/);
  const copy = give(db, PAL, 'ring_of_protection');
  assert.notEqual(copy.id, ids.ring_of_protection);
  db = ok(inventory.unattune(PAL, ids.cloak_of_protection, copy.db)).db;
  refused(inventory.attune(PAL, copy.id, db), /cópia/);
  row(db, 'characters', PAL).status = 'dead';
  refused(inventory.attune(PAL, ids.cloak_of_protection, db), /morto/);
});

test('armadura de resistência só protege sintonizada; anel de resistência não exige', () => {
  const armor = wear(seed(), PAL, 'armor_resistance_fire_chain_mail');
  assert.deepEqual(derive(PAL, armor.db).resistances, []);
  assert.equal(derive(PAL, armor.db).ac.value, 18, 'a CA base vale sem sintonização');
  let db = ok(inventory.attune(PAL, armor.id, armor.db)).db;
  assert.deepEqual(derive(PAL, db).resistances, ['fire']);
  db = wear(db, PAL, 'ring_resistance_cold').db;
  db = wear(db, PAL, 'ring_resistance_acid').db;
  assert.deepEqual(derive(PAL, db).resistances.sort(), ['acid', 'cold', 'fire']);
  db = wear(db, PAL, 'cloak_of_protection').db;
  const second = wear(db, PAL, 'cloak_of_protection', { slot: 'cloak' });
  assert.equal(second.db.character_inventory.filter((r) => r.slot === 'cloak').length, 1, 'um manto por vez');
});

test('requisito de Força reduz o deslocamento; sem treino há penalidades', () => {
  const weak = seed();
  row(weak, 'attributes', FIG).strength = 12;
  const slow = derive(FIG, weak);
  assert.deepEqual([slow.speed.value, slow.speed.squares], [20, 4]);
  assert.ok(slow.warnings.some((w) => /deslocamento reduzido/.test(w)));
  assert.equal(derive(FIG, ok(inventory.unequip(FIG, `${FIG}:chain_mail`, weak)).db).speed.value, 30);

  const untrained = seed();
  row(untrained, 'classes', 'paladin').armor_training = ['light'];
  const s = derive(PAL, untrained);
  assert.equal(s.ac.value, 16, 'escudo sem treino não soma');
  assert.equal(s.abilities.strength.save_disadvantage, true);
  assert.equal(s.abilities.wisdom.save_disadvantage, false);
  assert.equal(s.checks.athletics.disadvantage, true);
  assert.equal(s.initiative.disadvantage, true);
  assert.equal(s.armor_penalty, true);
  assert.equal(attack(s, `${PAL}:longsword`).disadvantage, true);
  assert.match(spell(s, 'bless').reason, /armadura sem treinamento/);
  assert.equal(derive(PAL, seed()).checks.stealth.disadvantage, true, 'cota de malha atrapalha a Furtividade');
});

test('adicionar e remover com quantidade', () => {
  let db = ok(inventory.add(PAL, 'javelin', 2, seed())).db;
  assert.equal(invRow(db, PAL, 'javelin').quantity, 8);
  db = ok(inventory.remove(PAL, `${PAL}:javelin`, 3, db)).db;
  assert.equal(invRow(db, PAL, 'javelin').quantity, 5);
  refused(inventory.remove(PAL, `${PAL}:javelin`, 6, db), /Só há 5/);
  for (const qty of [0, -1, 1.5, '2']) {
    refused(inventory.remove(PAL, `${PAL}:javelin`, qty, db));
    refused(inventory.add(PAL, 'javelin', qty, db));
  }
  refused(inventory.add(PAL, 'excalibur', 1, db), /inexistente/);
  db = ok(inventory.remove(PAL, `${PAL}:javelin`, 5, db)).db;
  assert.equal(invRow(db, PAL, 'javelin'), undefined);
  assert.equal(derive(PAL, db).attacks.some((a) => a.item_id === 'javelin'), false);
  db = ok(inventory.remove(PAL, `${PAL}:shield`, 1, db)).db;
  assert.equal(derive(PAL, db).ac.value, 16);
  const before = derive(PAL, db).carried_weight;
  db = ok(inventory.add(PAL, 'rope', 2, db)).db;
  assert.equal(derive(PAL, db).carried_weight, before + 10);
});

test('poção de cura fora de combate', () => {
  const added = give(seed(), FIG, 'potion_healing', 2);
  refused(inventory.use(FIG, added.id, added.db, scripted(1, 1)), /máximo/);
  row(added.db, 'characters', FIG).current_hp = 1;
  const used = ok(inventory.use(FIG, added.id, added.db, scripted(3, 4)));
  assert.equal(row(used.db, 'characters', FIG).current_hp, 10, '1 + 3 + 4 + 2');
  assert.equal(row(used.db, 'character_inventory', added.id).quantity, 1);
  assert.match(used.log[0], /2d4 \+ 2 = 9/);
  const last = ok(inventory.use(FIG, added.id, used.db, scripted(4, 4)));
  assert.equal(row(last.db, 'characters', FIG).current_hp, 12);
  assert.equal(row(last.db, 'character_inventory', added.id), undefined);
});

test('poção em aliado caído acorda; recusas de uso', () => {
  const added = give(seed(), PAL, 'potion_healing');
  Object.assign(row(added.db, 'characters', FIG), { current_hp: 0, status: 'stable', death_saves: { successes: 3, failures: 1 } });
  const used = ok(inventory.use(PAL, added.id, added.db, { ...scripted(1, 1), targetId: FIG }));
  const target = row(used.db, 'characters', FIG);
  assert.deepEqual([target.current_hp, target.status, target.death_saves], [4, 'ok', { successes: 0, failures: 0 }]);
  assert.equal(invRow(used.db, PAL, 'potion_healing'), undefined);
  row(added.db, 'characters', FIG).status = 'dead';
  refused(inventory.use(PAL, added.id, added.db, { ...scripted(1, 1), targetId: FIG }), /morto/);
  refused(inventory.use(PAL, `${PAL}:holy_water`, seed(), scripted(1)), /não tem uso/);
  refused(inventory.use('npc_orc', 'npc_orc:potion_resistance_fire', seed(), scripted(1)), /combate/);
});

test('componentes materiais condicionam a conjuração', () => {
  let db = seed();
  db = ok(inventory.remove(PAL, `${PAL}:holy_symbol`, 2, db)).db;
  assert.match(spell(derive(PAL, db), 'bless').reason, /Símbolo Sagrado/);
  const empty = seed();
  for (const r of empty.character_resources) if (r.character_id === PAL && r.key.startsWith('spell_slot')) r.current = 0;
  const s = derive(PAL, empty);
  assert.match(spell(s, 'heroism').reason, /Sem espaço/);
  assert.equal(spell(s, 'bless').castable, true, 'ainda há o uso gratuito');
  assert.equal(spell(s, 'sacred_flame').castable, true, 'truque não gasta espaço');
});

test('rolagens: teste, resistência, iniciativa e ataque com rng roteirizado', () => {
  const db = seed();
  const check = ok(checks.roll(FIG, { kind: 'check', skill: 'athletics', dc: 15 }, db, scripted(10)));
  assert.deepEqual([check.result.natural, check.result.mod, check.result.total, check.result.success], [10, 5, 15, true]);
  assert.match(check.label, /Atletismo/);
  const other = ok(checks.roll(FIG, { kind: 'check', skill: 'intimidation', ability: 'strength' }, db, scripted(10)));
  assert.equal(other.result.total, 15, 'For +3 e proficiência +2');
  assert.equal(ok(checks.roll(FIG, { kind: 'check', ability: 'dexterity' }, db, scripted(5))).result.total, 7);
  const save = ok(checks.roll(PAL, { kind: 'save', ability: 'charisma', dc: 10, adv: true }, db, scripted(2, 9)));
  assert.deepEqual([save.result.mode, save.result.total], ['advantage', 14]);
  const dis = ok(checks.roll(PAL, { kind: 'save', ability: 'charisma', dis: true }, db, scripted(2, 9)));
  assert.equal(dis.result.total, 7);
  assert.equal(ok(checks.roll(FIG, { kind: 'initiative' }, db, scripted(10))).result.total, 12);
  const miss = ok(checks.roll(FIG, { kind: 'attack', attackId: `${FIG}:greatsword`, dc: 2 }, db, scripted(1)));
  assert.deepEqual([miss.result.success, miss.result.autoMiss], [false, true]);
  const crit = ok(checks.roll(FIG, { kind: 'attack', attackId: `${FIG}:greatsword`, dc: 40 }, db, scripted(20)));
  assert.deepEqual([crit.result.success, crit.result.crit], [true, true]);
  const nineteen = ok(checks.roll(FIG, { kind: 'attack', attackId: `${FIG}:greatsword`, dc: 10 }, db, scripted(19)));
  assert.equal(nineteen.result.crit, false);

  refused(checks.roll(FIG, { kind: 'check', skill: 'voo' }, db, scripted(1)), /Perícia/);
  refused(checks.roll(FIG, { kind: 'save' }, db, scripted(1)));
  refused(checks.roll(FIG, { kind: 'save', ability: 'sorte' }, db, scripted(1)), /Atributo/);
  refused(checks.roll(FIG, { kind: 'attack', attackId: 'x' }, db, scripted(1)), /Ataque/);
  refused(checks.roll(FIG, { kind: 'dança' }, db, scripted(1)));
  refused(checks.roll(FIG, { kind: 'check', ability: 'strength' }, db), /rng/);
  row(db, 'characters', FIG).status = 'unconscious';
  refused(checks.roll(FIG, { kind: 'check', ability: 'strength' }, db, scripted(1)), /inconsciente/);
  refused(checks.roll(FIG, { kind: 'save', ability: 'strength' }, db, scripted(1)), /falha automaticamente/);
  ok(checks.roll(FIG, { kind: 'save', ability: 'wisdom' }, db, scripted(1)));
});

test('Champion: crítico ampliado só se acertar e vantagem de Atleta Notável', () => {
  const db = raise(seed(), FIG, 3);
  const id = `${FIG}:greatsword`;
  const hit = ok(checks.roll(FIG, { kind: 'attack', attackId: id, dc: 10 }, db, scripted(19)));
  assert.deepEqual([hit.result.crit, hit.result.success], [true, true]);
  const miss = ok(checks.roll(FIG, { kind: 'attack', attackId: id, dc: 40 }, db, scripted(19)));
  assert.deepEqual([miss.result.crit, miss.result.success], [false, false]);
  const athletics = ok(checks.roll(FIG, { kind: 'check', skill: 'athletics' }, db, scripted(3, 15)));
  assert.deepEqual([athletics.result.mode, athletics.result.natural], ['advantage', 15]);
  assert.equal(ok(checks.roll(FIG, { kind: 'initiative' }, db, scripted(3, 15))).result.mode, 'advantage');
});

test('Aura de Proteção entra nas resistências roladas do próprio Paladino', () => {
  const db = raise(seed(), PAL, 6);
  const s = derive(PAL, db);
  const aura = s.effects.find((e) => e.type === 'aura' && e.origin_id === 'aura_of_protection');
  assert.deepEqual([aura.radius, aura.effect.value, aura.effect.min], [10, s.abilities.charisma.mod, 1]);
  const result = ok(checks.roll(PAL, { kind: 'save', ability: 'wisdom' }, db, scripted(10))).result;
  assert.equal(result.total, 10 + s.abilities.wisdom.save + s.abilities.charisma.mod);
});

test('dano de ataque: normal, crítico, versátil, desarmado e Great Weapon Fighting', () => {
  let db = seed();
  const id = `${FIG}:greatsword`;
  const normal = ok(checks.damage(FIG, { attackId: id }, db, scripted(3, 4)));
  assert.deepEqual([normal.total, normal.rolls[0].expression, normal.rolls[0].damage_type], [10, '2d6 + 3', 'slashing']);
  const crit = ok(checks.damage(FIG, { attackId: id, crit: true }, db, scripted(1, 2, 3, 4)));
  assert.deepEqual([crit.total, crit.rolls[0].expression], [13, '4d6 + 3']);
  assert.equal(ok(checks.damage(FIG, { inventoryId: id }, db, scripted(1, 1))).total, 5);
  assert.equal(ok(checks.damage(FIG, { attackId: 'unarmed' }, db, scripted())).total, 4);
  refused(checks.damage(PAL, { attackId: `${PAL}:longsword`, versatile: true }, db, scripted(1)), /ocupada/);
  refused(checks.damage(FIG, { attackId: id, versatile: true }, db, scripted(1)), /Versátil/);
  const free = ok(inventory.unequip(PAL, `${PAL}:shield`, db)).db;
  const two = ok(checks.damage(PAL, { attackId: `${PAL}:longsword`, versatile: true }, free, scripted(10)));
  assert.equal(two.total, 12);
  refused(checks.damage(FIG, { inventoryId: `${FIG}:rope` }, db, scripted(1)), /não causa dano/);
  refused(checks.damage(FIG, {}, db, scripted(1)), /Informe/);
  refused(checks.damage(FIG, { attackId: id }, db), /rng/);

  const plan = ok(progression.preview(FIG, db));
  assert.ok(plan.choices.some((c) => c.id === 'fighting_style_replace'));
  db = ok(progression.levelUp(FIG, { fighting_style_replace: 'great_weapon_fighting' }, db)).db;
  const big = ok(checks.damage(FIG, { attackId: id }, db, scripted(1, 2)));
  assert.equal(big.total, 9, '1 e 2 valem 3');
  assert.equal(ok(checks.damage(FIG, { attackId: `${FIG}:javelin` }, db, scripted(1))).total, 4, 'só duas mãos');
});

test('Sopro Dracônico escala nos níveis 5, 11 e 17 e usa o BP', () => {
  let db = seed();
  const expected = { 1: ['1d10', 2], 4: ['1d10', 2], 5: ['2d10', 3], 10: ['2d10', 4], 11: ['3d10', 4], 16: ['3d10', 5], 17: ['4d10', 6], 20: ['4d10', 6] };
  for (const [level, [dice, uses]] of Object.entries(expected)) {
    db = raise(db, FIG, Number(level));
    const s = derive(FIG, db);
    assert.equal(skill(s, 'breath_weapon').damage_dice, dice, `nível ${level}`);
    assert.equal(s.resources.find((r) => r.key === 'breath_weapon').max, uses, `usos no nível ${level}`);
    assert.equal(skill(s, 'breath_weapon').save.dc, 8 + s.abilities.constitution.mod + s.proficiency_bonus);
    const count = Number(dice.split('d')[0]);
    const roll = ok(checks.damage(FIG, { skillId: 'breath_weapon' }, db, scripted(...Array(count).fill(7))));
    assert.equal(roll.total, 7 * count);
    assert.equal(roll.rolls[0].damage_type, 'fire');
  }
});

test('dano de habilidade e de magia, com escalonamento e recusas', () => {
  let db = seed();
  assert.equal(ok(checks.damage(PAL, { spellId: 'sacred_flame' }, db, scripted(8))).total, 8);
  assert.equal(ok(checks.damage(PAL, { spellId: 'searing_smite' }, db, scripted(6))).total, 6);
  refused(checks.damage(PAL, { spellId: 'searing_smite', slotLevel: 2 }, db, scripted(6)), /2º círculo/);
  refused(checks.damage(PAL, { spellId: 'bless' }, db, scripted(6)), /não causa dano/);
  refused(checks.damage(PAL, { spellId: 'divine_smite' }, db, scripted(6)), /não preparada/i);
  refused(checks.damage(PAL, { skillId: 'radiant_strikes' }, db, scripted(6)), /Requer nível 11/);
  refused(checks.damage(PAL, { skillId: 'lay_on_hands' }, db, scripted(6)), /não causa dano/);
  refused(checks.damage(PAL, { skillId: 'breath_weapon' }, db, scripted(6)), /não possui/);

  db = raise(db, PAL, 5);
  assert.equal(derive(PAL, db).attacks_per_action, 2);
  assert.equal(ok(checks.damage(PAL, { spellId: 'sacred_flame' }, db, scripted(4, 5))).total, 9);
  const smite = ok(checks.damage(PAL, { spellId: 'divine_smite', slotLevel: 2 }, db, scripted(1, 2, 3)));
  assert.deepEqual([smite.total, smite.rolls[0].expression], [6, '3d8']);
  const sear = ok(checks.damage(PAL, { spellId: 'searing_smite', slotLevel: 2, crit: true }, db, scripted(1, 2, 3, 4)));
  assert.deepEqual([sear.total, sear.rolls[0].expression], [10, '4d6']);
  refused(checks.damage(PAL, { spellId: 'divine_smite', slotLevel: 3 }, db, scripted(1)), /3º círculo/);

  db = raise(db, PAL, 11);
  const strike = ok(checks.damage(PAL, { attackId: `${PAL}:longsword` }, db, scripted(5, 7)));
  assert.equal(strike.rolls.length, 2);
  assert.deepEqual([strike.rolls[1].expression, strike.rolls[1].damage_type], ['1d8', 'radiant']);
  assert.equal(strike.total, 5 + 2 + 7);
  db = raise(db, PAL, 20);
  const nimbus = ok(checks.damage(PAL, { skillId: 'holy_nimbus' }, db, scripted()));
  const s = derive(PAL, db);
  assert.equal(nimbus.total, s.abilities.charisma.mod + s.proficiency_bonus);
  const reference = s.spells.find((x) => x.spell_id === 'flame_strike');
  assert.equal(reference.castable, false);
  refused(checks.damage(PAL, { spellId: 'flame_strike' }, db, scripted(1)), /consulta/);
});

test('magias preparadas: troca de 1 após Descanso Longo', () => {
  let db = seed();
  const options = spells.options(PAL, db);
  assert.deepEqual([options.limit, options.prepared.map((s) => s.spell_id).sort(), options.can_swap], [2, ['heroism', 'searing_smite'], false]);
  assert.ok(options.available.some((s) => s.spell_id === 'cure_wounds'));
  assert.ok(!options.available.some((s) => ['bless', 'heroism', 'aid'].includes(s.spell_id)));
  refused(spells.setPrepared(PAL, ['heroism', 'cure_wounds'], db), /Descanso Longo/);
  assert.deepEqual(ok(spells.setPrepared(PAL, ['searing_smite', 'heroism'], db)).db, sync(PAL, db));

  db = ok(progression.rest(PAL, 'long', db)).db;
  assert.equal(spells.options(PAL, db).can_swap, true);
  refused(spells.setPrepared(PAL, ['cure_wounds', 'command'], db), /1 magia/);
  refused(spells.setPrepared(PAL, ['heroism'], db), /outra no lugar/);
  refused(spells.setPrepared(PAL, ['heroism', 'searing_smite', 'command'], db), /no máximo 2/);
  refused(spells.setPrepared(PAL, ['heroism', 'bless'], db), /sempre preparada/);
  refused(spells.setPrepared(PAL, ['heroism', 'aid'], db), /2º círculo/);
  refused(spells.setPrepared(PAL, ['heroism', 'sacred_flame'], db), /sempre preparada/);
  refused(spells.setPrepared(PAL, ['heroism', 'heroism'], db), /repetidas/);
  refused(spells.setPrepared(PAL, ['heroism', 'nada'], db), /inexistente/);
  db = ok(spells.setPrepared(PAL, ['heroism', 'cure_wounds'], db)).db;
  assert.equal(spell(derive(PAL, db), 'cure_wounds').castable, true);
  assert.equal(spell(derive(PAL, db), 'searing_smite'), undefined);
  refused(spells.setPrepared(PAL, ['heroism', 'command'], db), /Descanso Longo/);
  assert.deepEqual(spells.options(FIG, db).prepared, []);
  assert.equal(spells.options(FIG, db).limit, 0);
  refused(spells.setPrepared(FIG, [], db), /não prepara/);
});
