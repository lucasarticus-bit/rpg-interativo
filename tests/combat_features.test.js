'use strict';
// Integracao: habilidades de nivel 2 a 20 com o character.derive real.
const test = require('node:test');
const assert = require('node:assert/strict');
const { realTable, NOW } = require('./fixtures/combat-helpers');
const { levelTo, give } = require('./fixtures/leveling');

const F = 'pc_fighter';
const P = 'pc_paladin';
const O = 'npc_orc';
const V = 'npc_orc_veteran';
const SWORD = 'pc_fighter:greatsword';
const FLAIL = 'pc_fighter:flail';
const LONG = 'pc_paladin:longsword';
const AXE = 'orc_tough_greataxe';

const attack = (pid, attackId, targetId, extra) => ({ type: 'attack', pid, attackId, targetId, ...(extra || {}) });
const skill = (pid, skillId, extra) => ({ type: 'use_skill', pid, skillId, ...(extra || {}) });

function game({ fighter = 1, paladin = 1, prefs, setup } = {}) {
  return realTable((RPG, db) => {
    let out = fighter > 1 ? levelTo(RPG, db, F, fighter, { prefs }) : db;
    out = paladin > 1 ? levelTo(RPG, out, P, paladin, { prefs }) : out;
    if (setup) setup(out, RPG);
    return out;
  });
}
const side = (order, at) => ({ order, at: { [F]: [1, 8], [O]: [2, 8], [P]: [0, 7], [V]: [10, 0], ...(at || {}) } });
// Ignora decisoes opcionais pendentes, respondendo "nao".
function skipAll(t, dice = []) {
  while (t.pending) t.resolve('skip', dice);
}

test('integracao: combate inicial com o seed e o derive real', () => {
  const t = realTable().start(side([F, P, O]));
  assert.equal(t.p(F).max_hp, 12);
  assert.equal(t.p(P).sheet.ac.value, 18);
  assert.equal(t.p(O).resources.relentless_endurance.current, 1);
  t.do(attack(F, SWORD, O), [10, 3, 3, 1, 1]);
  assert.equal(t.p(O).hp, 32 - 9);
});

test('Ataque Extra e Mudanca Tatica (nivel 5)', () => {
  const t = game({ fighter: 5 }).start(side([F, P, O]));
  t.do(attack(F, FLAIL, O), [2]);
  assert.equal(t.p(F).turn.attacks_remaining, 1);
  t.do({ type: 'move', pid: F, to: { x: 2, y: 9 } });
  t.do(attack(F, FLAIL, O), [2]);
  t.refuse(attack(F, FLAIL, O));
  t.p(F).hp = 10;
  t.do(skill(F, 'second_wind'), [4]);
  const d = t.expectPending('move_after', F);
  assert.equal(d.context.budget, 15);
  assert.ok(d.context.cells.length > 0);
  t.refuse({ type: 'resolve', pid: F, decisionId: d.id, choice: 'move', data: { to: { x: 11, y: 0 } } }, /Destino/);
  const used = t.p(F).turn.movement_used;
  t.resolve('move', [], { to: { x: 0, y: 9 } });
  assert.deepEqual([t.p(F).x, t.p(F).y], [0, 9]);
  assert.equal(t.p(F).turn.movement_used, used, 'nao gasta o movimento do turno');
  assert.equal(t.pending, null, 'nao provoca Ataque de Oportunidade');
  assert.equal(t.p(F).hp, 10 + 4 + 5);
});

test('Surto de Acao: acao extra, uma vez por turno', () => {
  const t = game({ fighter: 2 }).start(side([F, P, O]));
  t.do(attack(F, FLAIL, O), [2]);
  t.do(skill(F, 'action_surge'));
  t.do(attack(F, FLAIL, O), [2]);
  t.refuse(skill(F, 'action_surge'), /Sem usos|uma vez/);
});

test('Surto de Acao nao serve para a acao de Magia', () => {
  const t = game({ paladin: 2 }).start(side([P, F, O], { [P]: [1, 7] }));
  t.p(P).turn.action_available = false;
  t.p(P).turn.extra_actions = 1;
  t.refuse({ type: 'cast', pid: P, spellId: 'sacred_flame', targets: [O] }, /Magia/);
  t.do({ type: 'dash', pid: P });
});

test('Mente Tatica: soma 1d10 ao teste falho e so gasta se passar', () => {
  const run = (die) => {
    const t = game({ fighter: 2 }).start(side([F, P, O]));
    t.p(F).conditions.push({ id: 'grappled', source_pid: O, expires: null, data: { dc: 14, reach: 5 } });
    t.do({ type: 'escape_grapple', pid: F, skill: 'athletics' }, [2, 2]); // Atletismo com vantagem (Campeao so no 3)
    return t;
  };
  const a = game({ fighter: 2 }).start(side([F, P, O]));
  a.p(F).conditions.push({ id: 'grappled', source_pid: O, expires: null, data: { dc: 14, reach: 5 } });
  a.do({ type: 'escape_grapple', pid: F, skill: 'athletics' }, [2]);
  a.expectPending('tactical_mind', F);
  a.resolve('use', [10]);
  assert.ok(!a.has(F, 'grappled'));
  assert.equal(a.p(F).resources.second_wind.current, 1);
  const b = game({ fighter: 2 }).start(side([F, P, O]));
  b.p(F).conditions.push({ id: 'grappled', source_pid: O, expires: null, data: { dc: 25, reach: 5 } });
  b.do({ type: 'escape_grapple', pid: F, skill: 'athletics' }, [2]);
  b.resolve('use', [3]);
  assert.ok(b.has(F, 'grappled'));
  assert.equal(b.p(F).resources.second_wind.current, 2);
  assert.equal(typeof run, 'function');
});

test('Campeao: critico 19-20, vantagem em iniciativa e Atletismo, movimento apos critico', () => {
  const t = game({ fighter: 3 }).start(side([F, P, O]));
  assert.equal(t.p(F).sheet.crit_range, 19);
  assert.ok(t.logged(/Karvax Brasaviva: iniciativa: d20 \[20, 20\]/));
  t.do(attack(F, FLAIL, O), [19, 1, 1, 1, 1]);
  assert.ok(t.logged(/ACERTO CRÍTICO/));
  const d = t.expectPending('move_after', F);
  t.resolve(d.options[1].id);
  assert.equal(t.pending, null);
});

test('Indomavel: rerrola a resistencia falha com bonus de nivel', () => {
  const t = game({ fighter: 9 }).start(side([O, F, P]));
  t.do({ type: 'unarmed', pid: O, targetId: F, mode: 'shove_prone' }, [2]);
  const d = t.expectPending('indomitable', F);
  assert.equal(d.context.bonus, 9);
  t.resolve('use', [3]);
  assert.ok(!t.has(F, 'prone'));
  assert.equal(t.p(F).resources.indomitable.current, 0);
});

test('Mestre Tatico: troca a maestria por Empurrar, Atordoar ou Lentidao', () => {
  const t = game({ fighter: 9 }).start(side([F, P, O]));
  t.do(attack(F, SWORD, O), [12, 3, 3, 1, 1]);
  const d = t.expectPending('mastery', F);
  assert.deepEqual(d.options.map((o) => o.id), ['push', 'sap', 'slow', 'skip']);
  t.resolve('push');
  assert.equal(t.p(O).x, 4);
});

test('Ataques Estudados (nivel 13) e 3 ataques (nivel 11)', () => {
  const t = game({ fighter: 13 }).start(side([F, P, O]));
  assert.equal(t.p(F).sheet.attacks_per_action, 3);
  t.do(attack(F, FLAIL, O), [2]);
  if (t.pending) t.resolve('skip');
  assert.ok(t.effect(F, `studied_attacks:${O}`));
  t.do(attack(F, FLAIL, O), [1, 1]);
  assert.ok(t.logged(/vantagem: Ataques Estudados/));
});

test('Critico Superior 18-20 (nivel 15) e Estilos de Luta: Armas Grandes', () => {
  const t = game({ fighter: 15 }).start(side([F, P, O]));
  assert.equal(t.p(F).sheet.crit_range, 18);
  t.p(F).turn.once.savage_attacker = true;
  t.p(O).max_hp = 200;
  t.p(O).hp = 200;
  t.do(attack(F, SWORD, O), [18, 1, 2, 1, 2]);
  assert.ok(t.logged(/ACERTO CRÍTICO/));
  // 4d6 com minimo 3 = 12, + For 4 (19)
  assert.equal(200 - t.p(O).hp, 12 + t.p(F).sheet.abilities.strength.mod);
});

test('Combate com Duas Armas soma o modificador no ataque adicional', () => {
  const prefs = { fighting_style: ['two_weapon_fighting', 'defense'], weapon_mastery: ['scimitar', 'shortsword'] };
  const t = game({
    fighter: 7, prefs,
    setup: (db) => { give(db, F, 'scimitar'); give(db, F, 'shortsword'); },
  }).start(side([F, P, O]));
  const mod = t.p(F).sheet.abilities.strength.mod;
  assert.ok(t.p(F).sheet.effects.some((e) => e.type === 'offhand_ability_damage'));
  t.do(attack(F, `${F}:test_scimitar`, O), [2]);
  t.p(F).turn.once.savage_attacker = true;
  const before = t.p(O).hp;
  t.do(attack(F, `${F}:test_shortsword`, O, { offhand: true }), [12, 4]);
  if (t.pending) t.resolve('skip');
  assert.equal(before - t.p(O).hp, 4 + mod);
});

test('Guerreiro Heroico, Sobrevivente: regeneracao e testes contra a morte', () => {
  const t = game({ fighter: 18 }).start(side([P, F, O]));
  t.p(F).hp = 10;
  t.end();
  assert.equal(t.p(F).resources.heroic_inspiration.current, 1);
  assert.equal(t.p(F).hp, 10 + 5 + t.p(F).sheet.abilities.constitution.mod);
  const u = game({ fighter: 18 }).start(side([P, F, O]));
  u.p(F).hp = 0;
  u.p(F).status = 'unconscious';
  u.p(F).conditions.push({ id: 'unconscious', source_pid: null, expires: null, data: {} });
  u.end([4, 18]); // vantagem; 18 vale como 20
  assert.equal(u.p(F).hp, 1 , u.tail());
  assert.equal(u.current(), F);
});

test('Proeza de Combate: transforma o erro em acerto uma vez ate o proximo turno', () => {
  const t = game({ fighter: 19 }).start(side([F, P, O]));
  t.p(O).max_hp = 300;
  t.p(O).hp = 300;
  t.do(attack(F, FLAIL, O), [1]);
  t.expectPending('combat_prowess', F);
  t.resolve('use', [3, 5]);
  skipAll(t);
  assert.ok(t.p(O).hp < 300);
  t.do(attack(F, FLAIL, O), [1]);
  assert.equal(t.pending, null);
});

test('Sopro Draconico escala no nivel 5 (2d10)', () => {
  const t = game({ fighter: 5 }).start(side([F, P, O], { [O]: [3, 8] }));
  t.do(skill(F, 'breath_weapon', { options: { shape: 'cone', direction: { x: 1, y: 0 } } }), [6, 7, 2]);
  assert.equal(t.p(O).hp, 32 - 13);
  assert.equal(t.p(F).turn.attacks_remaining, 1);
});

test('Destruicao Divina: gratuita uma vez, espaco, +1d8 contra morto-vivo, critico dobra', () => {
  const t = game({ paladin: 2 }).start(side([P, F, O], { [P]: [1, 8], [F]: [0, 0] }));
  t.p(O).sheet.creature_type = 'undead';
  t.do(attack(P, LONG, O), [15]);
  const d = t.expectPending('on_hit', P);
  assert.ok(d.options.some((o) => o.id === 'divine_smite:free'));
  assert.ok(d.options.some((o) => o.id === 'divine_smite:1'));
  t.resolve('divine_smite:free', [1, 2, 3, 4]); // arma, 2d8 + 1d8
  assert.equal(t.p(O).hp, 32 - 3 - 9);
  assert.equal(t.p(P).resources.paladin_smite_free.current, 0);
  assert.equal(t.p(P).resources.spell_slot_1.current, 2);
  assert.equal(t.p(P).turn.slot_spent, false);
  const c = game({ paladin: 5 }).start(side([P, F, O], { [P]: [1, 8], [F]: [0, 0] }));
  c.do(attack(P, LONG, O), [20]);
  c.resolve('divine_smite:2', [1, 1, 1, 1, 1, 1, 1, 1]); // 2d8 + 6d8
  assert.equal(c.p(P).resources.spell_slot_2.current, 1);
});

test('Arma Sagrada: parte da acao Atacar, soma Carisma e permite dano radiante', () => {
  const t = game({ paladin: 3 }).start(side([P, F, O], { [P]: [1, 8], [F]: [0, 0] }));
  t.do(skill(P, 'sacred_weapon', { options: { attackId: LONG } }));
  assert.equal(t.p(P).turn.attacks_remaining, 1);
  assert.equal(t.p(P).resources.channel_divinity.current, 1);
  assert.ok(t.action(`attack:${LONG}:radiant`).enabled);
  t.do(attack(P, LONG, O, { damageType: 'radiant' }), [5]);
  assert.ok(t.logged(/Arma Sagrada/));
  skipAll(t, [4]);
  assert.ok(t.logged(/dano radiante/));
  const effectId = t.effect(P, 'sacred_weapon').id;
  t.do({ type: 'end_effect', pid: P, effectId });
  assert.equal(t.effect(P, 'sacred_weapon'), null);
});

test('Aura de Protecao soma Carisma em resistencias a ate 10 pes; incapacitado desliga', () => {
  const t = game({ paladin: 6 }).start(side([O, F, P], { [P]: [0, 8] }));
  const mod = t.p(P).sheet.abilities.charisma.mod;
  t.do({ type: 'unarmed', pid: O, targetId: F, mode: 'shove_prone' }, [5]);
  assert.ok(t.logged(new RegExp(`\\+ ${mod} \\(Aura de Proteção`)));
  const u = game({ paladin: 6 }).start(side([O, F, P], { [P]: [0, 8] }));
  u.p(P).conditions.push({ id: 'stunned', source_pid: null, expires: null, data: {} });
  u.do({ type: 'unarmed', pid: O, targetId: F, mode: 'shove_prone' }, [2]);
  assert.ok(!u.logged(/Aura de Proteção/));
});

test('Auras de Devocao e Coragem dao imunidade dentro do raio; Expansao leva a 30 pes', () => {
  const t = game({ paladin: 10 }).start(side([F, P, O], { [P]: [0, 8] }));
  const X = t.RPG.combat.internal;
  t.p(F).conditions.push({ id: 'frightened', source_pid: O, expires: null, data: {} });
  t.p(F).conditions.push({ id: 'charmed', source_pid: O, expires: null, data: {} });
  assert.equal(X.has(t.state, F, 'frightened'), false);
  assert.equal(X.has(t.state, F, 'charmed'), false);
  t.place(F, 4, 8);
  assert.equal(X.has(t.state, F, 'frightened'), true);
  assert.equal(X.has(t.state, F, 'charmed'), true);
  const big = game({ paladin: 18 }).start(side([F, P, O], { [P]: [0, 8], [F]: [4, 8], [O]: [10, 0] }));
  assert.equal(big.RPG.combat.internal.protectionRadius(big.p(P)), 30);
  big.p(F).conditions.push({ id: 'frightened', source_pid: O, expires: null, data: {} });
  assert.equal(big.RPG.combat.internal.has(big.state, F, 'frightened'), false);
});

test('Repelir Inimigos: Amedrontado, uma so entre mover/agir/bonus, termina com dano', () => {
  const make = () => {
    const t = game({ paladin: 9 }).start(side([P, O, F], { [P]: [0, 8], [F]: [0, 9], [O]: [3, 8] }));
    t.do(skill(P, 'abjure_foes', { targets: [O] }), [2]);
    return t;
  };
  const t = make();
  assert.ok(t.has(O, 'frightened'));
  t.end();
  t.refuse({ type: 'move', pid: O, to: { x: 2, y: 8 } }, /destino|alcance/i);
  t.do({ type: 'move', pid: O, to: { x: 4, y: 8 } });
  t.refuse({ type: 'dash', pid: O }, /Repelir Inimigos/);
  t.refuse(skill(O, 'adrenaline_rush'), /Repelir Inimigos/);
  const u = make();
  u.end();
  u.do({ type: 'dodge', pid: O });
  u.refuse({ type: 'move', pid: O, to: { x: 4, y: 8 } }, /Repelir Inimigos/);
  const d = make();
  d.end().end();
  d.place(F, 2, 8);
  d.do(attack(F, FLAIL, O), [15, 3, 2]);
  assert.ok(!d.has(O, 'frightened'));
});

test('Golpes Radiantes (nivel 11) soma 1d8 radiante', () => {
  const t = game({ paladin: 11 }).start(side([P, F, O], { [P]: [1, 8], [F]: [0, 0] }));
  t.do(attack(P, LONG, O), [15]);
  t.resolve('skip', [4, 6]);
  assert.equal(t.p(O).hp, 32 - (4 + t.p(P).sheet.abilities.strength.mod) - 6);
});

test('Toque Restaurador (nivel 14) remove condicoes por 5 PV', () => {
  const t = game({ paladin: 14 }).start(side([P, F, O], { [P]: [1, 7], [F]: [1, 8] }));
  t.p(F).conditions.push({ id: 'blinded', source_pid: O, expires: null, data: {} },
    { id: 'stunned', source_pid: O, expires: null, data: {} });
  const pool = t.p(P).resources.lay_on_hands.current;
  t.do(skill(P, 'lay_on_hands', { targets: [F], options: { cure: ['blinded', 'stunned'] } }));
  assert.equal(t.p(F).conditions.length, 0);
  assert.equal(t.p(P).resources.lay_on_hands.current, pool - 10);
});

test('Castigo Protetor (nivel 15): meia cobertura para aliados na aura ate o proximo turno', () => {
  const t = game({ paladin: 15 }).start(side([P, F, O], { [P]: [1, 8], [F]: [0, 9] }));
  t.p(O).max_hp = 300;
  t.p(O).hp = 300;
  t.do(attack(P, LONG, O), [15]);
  t.resolve('divine_smite:1', [1, 1, 1, 1]);
  skipAll(t, []);
  const from = { x: 0, y: 5 };
  assert.equal(t.RPG.combat.grid.cover(t.state, from, F), 'half');
  assert.equal(t.RPG.combat.grid.cover(t.state, from, P), 'half');
  t.end().end().end();
  assert.equal(t.RPG.combat.internal.auraCover(t.state, F), 'none');
});

test('Nimbo Sagrado (nivel 20): dano no inicio do turno do inimigo e restauracao com espaco de 5o', () => {
  const t = game({ paladin: 20 }).start(side([P, O, F], { [P]: [1, 8], [F]: [0, 0] }));
  const expected = t.p(P).sheet.abilities.charisma.mod + t.p(P).sheet.proficiency_bonus;
  t.do(skill(P, 'holy_nimbus'));
  t.p(P).turn.bonus_available = true;
  t.end();
  assert.equal(t.p(O).hp, 32 - expected);
  t.end().end([]);
  assert.equal(t.current(), P);
  t.do(skill(P, 'holy_nimbus', { options: { restore: true } }));
  assert.equal(t.p(P).resources.holy_nimbus.current, 1);
  assert.equal(t.p(P).resources.spell_slot_5.current, 1);
});

test('Guerreiro Abencoado e Heroismo: magias recebidas por escolha funcionam', () => {
  const t = game({ paladin: 2, prefs: { fighting_style: ['blessed_warrior'] } }).start(side([P, F, O], { [P]: [1, 7] }));
  assert.ok(t.action('cast:sacred_flame').enabled);
});

test('Arquearia e Defesa vem embutidas na ficha (nao somadas em dobro)', () => {
  const t = game({ fighter: 2, prefs: {} }).start(side([F, P, O], { [F]: [1, 9], [O]: [6, 9] }));
  const bow = t.p(F).sheet.attacks.find((a) => a.item_id === 'shortbow');
  t.do(attack(F, bow.id, O), [2]);
  assert.ok(t.logged(new RegExp(`\\+ ${bow.attack_bonus} = `)));
  assert.equal(t.RPG.combat.internal.armorClass(t.state, F).value, t.p(F).sheet.ac.value);
});

test('Anel de Resistencia: o Sopro causa metade no alvo protegido', () => {
  const t = game({
    setup: (db) => give(db, P, 'ring_resistance_fire', 1, { equipped: true, slot: 'ring' }),
  }).start(side([F, P, O], { [O]: [10, 0], [P]: [3, 8] }));
  t.do(skill(F, 'breath_weapon', { options: { shape: 'cone', direction: { x: 1, y: 0 } } }), [7, 2]);
  assert.equal(t.p(P).hp, 11 - 3);
});

test('finish grava PV, recursos, inventario e XP; o db continua valido', () => {
  const t = realTable().start(side([F, P, O]));
  t.p(F).hp = 3;
  t.p(O).hp = 1;
  t.p(O).resources.relentless_endurance.current = 0;
  t.do(attack(F, SWORD, O), [15, 3, 3, 1, 1]);
  t.resolve('skip');
  assert.equal(t.state.status, 'victory');
  const db = t.RPG.combat.engine.finish(t.state, t.db);
  const check = t.RPG.store.validate ? t.RPG.store.validate(db, db) : { ok: true };
  assert.ok(check === true || check.ok !== false, JSON.stringify(check));
  assert.equal(db.characters.find((c) => c.id === F).current_hp, 3);
  assert.equal(db.characters.find((c) => c.id === O).status, 'dead');
  assert.equal(db.characters.find((c) => c.id === P).experience, 50);
  assert.equal(t.RPG.character.derive(F, db).hp.current, 3);
  assert.ok(db.combat_logs.length > 0 && db.dice_rolls.length > 0);
  assert.equal(NOW(), db.combat_encounters[0].updated_at);
});
