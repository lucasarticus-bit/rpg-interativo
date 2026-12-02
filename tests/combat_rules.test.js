'use strict';
// Regras de combate com fichas fixas (nivel 1) e dados roteirizados.
const test = require('node:test');
const assert = require('node:assert/strict');
const { table, loadFixtures, NOW } = require('./fixtures/combat-helpers');

const F = 'pc_fighter';
const P = 'pc_paladin';
const O = 'npc_orc';
const V = 'npc_orc_veteran';
const SWORD = 'pc_fighter:greatsword';
const FLAIL = 'pc_fighter:flail';
const LONG = 'pc_paladin:longsword';
const AXE = 'orc_tough_greataxe';

const attack = (pid, attackId, targetId, extra) => ({ type: 'attack', pid, attackId, targetId, ...(extra || {}) });
// Lado a lado em terreno livre.
const duel = (over) => ({ order: [F, O, P], at: { [F]: [1, 8], [O]: [2, 8], [P]: [0, 0], ...(over || {}) } });

test('fichas fixas batem com a S-31', () => {
  const { bank } = loadFixtures();
  assert.deepEqual([bank[P].hp.max, bank[P].ac.value, bank[P].initiative.mod], [11, 18, 0]);
  assert.deepEqual([bank[F].hp.max, bank[F].ac.value, bank[F].initiative.mod], [12, 17, 2]);
  assert.deepEqual([bank[O].hp.max, bank[O].ac.value], [32, 12]);
});

test('inicio: iniciativa ordenada, desempate por Destreza e jogador antes do NPC (S-3)', () => {
  const { RPG, db } = loadFixtures();
  const config = {
    map_id: 'ruined_courtyard',
    participants: [{ character_id: P, team: 'players' }, { character_id: F, team: 'players' }, { character_id: O, team: 'enemies' }],
  };
  // Paladino 12+0, Guerreiro 10+2, Orc 11+1: todos 12. Destreza: Guerreiro (+2), Orc (+1), Paladino (+0).
  const rng = RPG.core.rng.scripted([12, 10, 11]);
  let r = RPG.combat.engine.start(config, db, { rng, now: NOW });
  assert.equal(r.pending.type, 'heroic_inspiration');
  r = RPG.combat.engine.dispatch(r.state, { type: 'resolve', pid: P, decisionId: r.pending.id, choice: 'skip' }, { rng, now: NOW });
  assert.deepEqual(r.state.order, [F, O, P]);
  assert.equal(r.state.round, 1);
  assert.equal(r.state.participants[O].x, 10);
  assert.equal(r.state.participants[P].y, 3);
});

test('inicio: empate entre personagens pergunta a ordem (initiative_tie)', () => {
  const { RPG, db } = loadFixtures((bank) => {
    bank[P].abilities.dexterity.mod = 2;
    bank[P].initiative.mod = 2;
    bank[P].resources = bank[P].resources.filter((x) => x.key !== 'heroic_inspiration');
  });
  const config = {
    map_id: 'ruined_courtyard',
    participants: [{ character_id: P, team: 'players' }, { character_id: F, team: 'players' }, { character_id: O, team: 'enemies' }],
  };
  let r = RPG.combat.engine.start(config, db, { rng: RPG.core.rng.scripted([10, 10, 2]), now: NOW });
  assert.equal(r.pending.type, 'initiative_tie');
  assert.deepEqual(r.pending.options.map((o) => o.id).sort(), [F, P]);
  r = RPG.combat.engine.dispatch(r.state, { type: 'resolve', pid: r.pending.pid, decisionId: r.pending.id, choice: F }, { now: NOW });
  assert.deepEqual(r.state.order, [F, P, O]);
});

test('inicio: monstros identicos fazem uma unica rolagem; recusas claras', () => {
  const { RPG, db } = loadFixtures((bank) => {
    bank.npc_orc_b = { ...structuredClone(bank[O]), id: 'npc_orc_b', name: 'Orc B' };
  });
  const rng = RPG.core.rng.scripted([5, 15]);
  const r = RPG.combat.engine.start({
    map_id: 'ruined_courtyard',
    participants: [{ character_id: F, team: 'players' }, { character_id: O, team: 'enemies' }, { character_id: 'npc_orc_b', team: 'enemies' }],
  }, db, { rng, now: NOW });
  assert.ok(r.ok, r.reason);
  assert.equal(rng.remaining(), 0);
  assert.equal(r.state.participants[O].initiative.total, r.state.participants.npc_orc_b.initiative.total);
  const bad = (cfg) => RPG.combat.engine.start({ map_id: 'ruined_courtyard', ...cfg }, db, { seed: 1, now: NOW });
  assert.equal(bad({ participants: [{ character_id: F, team: 'players' }] }).ok, false);
  assert.match(bad({ participants: [{ character_id: F, team: 'players', x: 5, y: 1 }, { character_id: O, team: 'enemies' }] }).reason, /Posição/);
  assert.equal(bad({ map_id: 'x', participants: [] }).ok, false);
});

test('turnos e rodadas avancam; fora do turno tudo e recusado', () => {
  const t = table().start(duel({ [O]: [10, 8] }));
  t.refuse({ type: 'end_turn', pid: O }, /Não é o seu turno/);
  assert.ok(t.actions(O).every((a) => !a.enabled && a.reason));
  t.end().end().end();
  assert.equal(t.state.round, 2);
  assert.equal(t.current(), F);
});

test('ataque: alcance, parede e cobertura total sao recusados', () => {
  const t = table().start({ at: { [F]: [4, 2], [P]: [0, 0], [O]: [6, 2] } });
  t.refuse(attack(F, SWORD, O), /Fora do alcance/);
  t.refuse(attack(F, 'pc_fighter:javelin', O), /cobertura total/);
  const javelin = t.action('attack:pc_fighter:javelin');
  assert.ok(javelin.targeting.invalidTargets.some((x) => x.pid === O && /cobertura total/.test(x.reason)));
  assert.equal(javelin.enabled, false);
  assert.match(t.action(`attack:${SWORD}`).reason, /Nenhum alvo válido/);
  t.refuse(attack(F, SWORD, P), /aliado/);
});

test('acerto, dano com Atacante Selvagem (uma vez por turno) e PV atualizados', () => {
  const t = table().start(duel());
  t.do(attack(F, SWORD, O), [10, 1, 2, 6, 5]); // 15 contra 12; 3 ou 11
  assert.equal(t.p(O).hp, 32 - (11 + 3));
  assert.ok(t.logged(/Atacante Selvagem/));
  assert.equal(t.p(F).turn.action_available, false);
  t.refuse(attack(F, SWORD, O), /ação deste turno já foi usada/);
});

test('critico dobra os dados; 1 natural erra e Graze causa o modificador', () => {
  const t = table().start(duel());
  t.do(attack(F, SWORD, O), [20, 1, 1, 1, 1, 2, 2, 2, 2]);
  assert.equal(t.p(O).hp, 32 - (8 + 3));
  const u = table().start(duel());
  u.do(attack(F, SWORD, O), [1]);
  assert.equal(u.p(O).hp, 29); // Graze 3 (S-31)
  assert.ok(u.logged(/maestria Rasgar|maestria/i));
});

test('Sap: desvantagem no proximo ataque do alvo, consumida', () => {
  const t = table().start(duel());
  t.do(attack(F, FLAIL, O), [10, 3, 2]);
  assert.ok(t.effect(O, 'sap'));
  t.end();
  t.do(attack(O, AXE, F), [18, 2]); // duas rolagens: usa 2
  assert.ok(!t.effect(O, 'sap'));
  assert.equal(t.p(F).hp, 12);
});

test('Slow: azagaia arremessada reduz 10 pes, sai do estoque e volta no fim (S-11)', () => {
  const t = table().start({ at: { [F]: [1, 8], [O]: [5, 8], [P]: [0, 0] } });
  t.do(attack(F, 'pc_fighter:javelin', O), [10, 3, 2]);
  assert.equal(t.effect(O, 'slow').data.speed_reduction, 10);
  assert.equal(t.p(F).inventory.find((i) => i.item_id === 'javelin').quantity, 7);
  const db = t.RPG.combat.engine.finish(t.state, t.db);
  assert.equal(db.character_inventory.find((i) => i.id === 'pc_fighter:javelin').quantity, 8);
  t.end();
  assert.equal(t.p(O).turn.movement_max, 20);
});

test('alcance longo e inimigo adjacente dao desvantagem a distancia', () => {
  const far = table().start({ at: { [F]: [0, 8], [O]: [11, 8], [P]: [0, 0] } });
  far.do(attack(F, 'pc_fighter:javelin', O), [15, 2]);
  assert.ok(far.logged(/desvantagem: Alcance longo/));
  const near = table().start(duel({ [P]: [1, 7] }));
  near.do(attack(F, 'pc_fighter:shortbow', O), [15, 2]);
  assert.ok(near.logged(/desvantagem: Inimigo adjacente/));
});

test('municao: arco gasta flecha e metade volta no fim (p. 89)', () => {
  const t = table().start({ at: { [F]: [1, 8], [O]: [5, 8], [P]: [0, 0] } });
  t.do(attack(F, 'pc_fighter:shortbow', O), [2]);
  assert.equal(t.p(F).inventory.find((i) => i.item_id === 'arrows').quantity, 19);
  const db = t.RPG.combat.engine.finish(t.state, t.db);
  assert.equal(db.character_inventory.find((i) => i.id === 'pc_fighter:arrows').quantity, 19);
});

test('cobertura soma na CA', () => {
  const t = table().start({ at: { [F]: [6, 4], [O]: [8, 4], [P]: [0, 0] } });
  t.do(attack(F, 'pc_fighter:javelin', O), [11]); // 16 contra 12 + 5
  assert.equal(t.p(O).hp, 32);
  assert.ok(t.logged(/CA 17 .*cobertura de três quartos/));
});

test('duas maos: Versatil sem escudo; escudo bloqueia; escudo e acao Usar', () => {
  const t = table().start({ order: [P, F, O], at: { [P]: [1, 8], [O]: [2, 8], [F]: [0, 0] } });
  t.refuse(attack(P, LONG, O, { versatile: true }), /duas mãos/);
  t.do({ type: 'use_item', pid: P, inventoryId: 'pc_paladin:shield' });
  assert.equal(t.RPG.combat.internal.armorClass(t.state, P).value, 16);
  assert.equal(t.p(P).turn.action_available, false);
  t.end().end().end();
  t.do(attack(P, LONG, O, { versatile: true }), [10]);
  t.resolve('skip', [7]);
  assert.equal(t.p(O).hp, 32 - 9);
  const f = table().start(duel());
  f.do(attack(F, 'pc_fighter:spear', O, { versatile: true }), [10, 8, 1]);
  assert.equal(f.p(O).hp, 32 - 11);
});

test('Disparada, Desengajar e Esquivar', () => {
  const t = table().start(duel());
  t.do({ type: 'dash', pid: F });
  assert.equal(t.p(F).turn.movement_max, 60);
  const u = table().start(duel());
  u.do({ type: 'disengage', pid: F });
  u.do({ type: 'move', pid: F, to: { x: 0, y: 8 } });
  assert.equal(u.pending, null);
  const d = table().start(duel());
  d.do({ type: 'dodge', pid: F }).end();
  d.do(attack(O, AXE, F), [19, 3]);
  assert.ok(d.logged(/desvantagem: Alvo esquivando/));
});

test('Ataque de Oportunidade: pendencia, resposta e reacao gasta', () => {
  const t = table().start(duel());
  t.do({ type: 'move', pid: F, to: { x: 0, y: 8 } });
  const d = t.expectPending('opportunity_attack', O);
  assert.ok(d.options.some((o) => o.id === 'skip'));
  assert.equal(t.p(F).x, 1, 'o ataque acontece antes de sair do alcance');
  t.refuse({ type: 'end_turn', pid: F }, /decisão pendente/);
  const ai = t.RPG.combat.ai.next(t.state);
  assert.equal(ai.choice, AXE);
  t.resolve(AXE, [15, 4]);
  assert.equal(t.p(F).hp, 12 - 6);
  assert.equal(t.p(F).x, 0);
  assert.equal(t.p(O).turn.reaction_available, false);
});

test('Ataque de Oportunidade que derruba interrompe o movimento', () => {
  const t = table().start(duel());
  t.p(F).hp = 3;
  t.do({ type: 'move', pid: F, to: { x: 0, y: 8 } });
  t.resolve(AXE, [15, 4]);
  assert.equal(t.p(F).x, 1);
  assert.equal(t.p(F).status, 'unconscious');
});

test('empurrao nao provoca Ataque de Oportunidade; Empurrar e Derrubar usam resistencia', () => {
  const t = table().start(duel({ [P]: [3, 8] }));
  t.do({ type: 'unarmed', pid: F, targetId: O, mode: 'shove_prone' }, [2]);
  assert.ok(t.has(O, 'prone'));
  const u = table().start(duel());
  u.do({ type: 'unarmed', pid: F, targetId: O, mode: 'shove_push' }, [2]);
  assert.deepEqual([u.p(O).x, u.p(O).y], [3, 8]);
  assert.equal(u.pending, null);
  const s = table().start(duel());
  s.do({ type: 'unarmed', pid: F, targetId: O, mode: 'shove_push' }, [18]);
  assert.equal(s.p(O).x, 2);
});

test('Ataque Desarmado causa 1 + For', () => {
  const t = table().start(duel());
  t.do({ type: 'unarmed', pid: F, targetId: O, mode: 'damage' }, [10]);
  assert.equal(t.p(O).hp, 32 - 4);
});

test('agarrar, arrastar, escapar e soltar', () => {
  const t = table().start(duel());
  t.do({ type: 'unarmed', pid: F, targetId: O, mode: 'grapple' }, [2]);
  assert.ok(t.has(O, 'grappled'));
  t.refuse(attack(F, SWORD, O), /duas mãos|ação/);
  t.do({ type: 'move', pid: F, to: { x: 1, y: 6 } });
  assert.equal(t.p(F).turn.movement_used, 20, 'arrastar custa o dobro');
  assert.equal(t.RPG.combat.grid.distance(t.p(F), t.p(O)), 5);
  assert.ok(t.has(O, 'grappled'));
  t.end();
  assert.equal(t.p(O).turn.movement_max, 0);
  assert.equal(t.action(`escape_grapple:${F}`).enabled, true);
  t.do({ type: 'escape_grapple', pid: O, skill: 'athletics' }, [19]);
  assert.ok(!t.has(O, 'grappled'));
  const r = table().start(duel());
  r.do({ type: 'unarmed', pid: F, targetId: O, mode: 'grapple' }, [2]);
  r.do({ type: 'release_grapple', pid: F, targetId: O });
  assert.ok(!r.has(O, 'grappled'));
});

test('Paladino com escudo e espada nao tem mao livre para agarrar', () => {
  const t = table().start({ order: [P, F, O], at: { [P]: [1, 8], [O]: [2, 8], [F]: [0, 0] } });
  t.refuse({ type: 'unarmed', pid: P, targetId: O, mode: 'grapple' }, /mão livre/);
});

test('Sopro de fogo no Orc: sem resistencia leva tudo; falha na resistencia', () => {
  const t = table().start({ at: { [F]: [1, 8], [O]: [3, 8], [P]: [0, 0] } });
  const intent = { type: 'use_skill', pid: F, skillId: 'breath_weapon', options: { shape: 'cone', direction: { x: 1, y: 0 } } };
  t.do(intent, [7, 3]); // dano 7; resistencia de Des 3 + 1 contra CD 12
  assert.equal(t.p(O).hp, 25);
  assert.equal(t.p(F).resources.breath_weapon.current, 1);
});

test('Sopro de fogo no Orc com Pocao de Resistencia: metade para baixo, e S-20 no sucesso', () => {
  const t = table().start({ at: { [F]: [1, 8], [O]: [3, 8], [P]: [0, 0] }, options: { npcPotion: 'start' } });
  assert.ok(t.effect(O, 'potion_resistance:fire'));
  assert.equal(t.p(O).inventory.find((i) => i.item_id === 'potion_resistance_fire').quantity, 0);
  const intent = { type: 'use_skill', pid: F, skillId: 'breath_weapon', options: { shape: 'line', direction: { x: 1, y: 0 } } };
  t.do(intent, [7, 3]);
  assert.equal(t.p(O).hp, 32 - 3);
  const u = table().start({ at: { [F]: [1, 8], [O]: [3, 8], [P]: [0, 0] }, options: { npcPotion: 'start' } });
  u.do(intent, [7, 19]); // sucesso: 7 -> 3, resistencia -> 1
  assert.equal(u.p(O).hp, 31);
});

test('Sopro substitui um ataque, atinge aliados e para na parede', () => {
  const t = table().start({ at: { [F]: [1, 8], [O]: [3, 8], [P]: [3, 9] } });
  t.do({ type: 'use_skill', pid: F, skillId: 'breath_weapon', options: { shape: 'cone', direction: { x: 1, y: 0 } } }, [4, 2, 2]);
  assert.equal(t.p(P).hp, 7);
  assert.equal(t.p(O).hp, 28);
  assert.equal(t.p(F).turn.action_available, false);
  t.refuse({ type: 'use_skill', pid: F, skillId: 'breath_weapon', options: { shape: 'cone', direction: { x: 1, y: 0 } } }, /ação/);
  const area = t.action('skill:breath_weapon').targeting;
  assert.equal(area.kind, 'area');
  assert.deepEqual(area.shapes.map((s) => s.id), ['cone', 'line']);
});

test('Resistencia Implacavel: pendencia, 1 PV, uma vez; depois o monstro morre e ha vitoria', () => {
  const t = table().start(duel());
  t.p(O).hp = 5;
  t.do(attack(F, SWORD, O), [15, 6, 6, 1, 1]);
  t.expectPending('relentless_endurance', O);
  assert.equal(t.RPG.combat.ai.next(t.state).choice, 'use');
  t.resolve('use');
  assert.equal(t.pending, null, 'nao oferece nocaute depois');
  assert.equal(t.p(O).hp, 1);
  t.end().end().end();
  t.do(attack(F, SWORD, O), [15, 3, 3, 1, 1]);
  t.expectPending('knockout', F);
  t.resolve('skip');
  assert.equal(t.p(O).status, 'dead');
  assert.equal(t.state.status, 'victory');
  const db = t.RPG.combat.engine.finish(t.state, t.db);
  assert.equal(db.characters.find((c) => c.id === F).experience, 50);
  assert.equal(db.character_resources.find((r) => r.id === 'npc_orc:relentless_endurance').current, 0);
  assert.equal(db.combat_encounters.length, 1);
  const again = t.RPG.combat.engine.finish(t.state, db);
  assert.equal(again.characters.find((c) => c.id === F).experience, 50, 'finish repetido nao soma XP');
  assert.equal(again.combat_logs.length, db.combat_logs.length);
  t.refuse({ type: 'end_turn', pid: F }, /terminou/);
});

test('nocaute: alvo fica com 1 PV e Inconsciente e conta como derrotado (S-24)', () => {
  const t = table().start(duel());
  t.p(O).hp = 4;
  t.p(O).resources.relentless_endurance.current = 0;
  t.do(attack(F, SWORD, O), [15, 6, 6, 1, 1]);
  t.expectPending('knockout', F);
  t.resolve('knockout');
  assert.equal(t.p(O).hp, 1);
  assert.equal(t.p(O).status, 'unconscious');
  assert.equal(t.state.status, 'victory');
});

test('dano massivo mata o Orc sem Resistencia Implacavel', () => {
  const t = table().start(duel());
  t.p(O).hp = 1;
  t.p(O).max_hp = 5;
  t.do(attack(F, SWORD, O), [15, 6, 6, 1, 1]);
  t.expectPending('knockout', F);
  t.resolve('skip');
  assert.equal(t.p(O).status, 'dead');
});

test('personagem a 0 PV fica Inconsciente e Caido; ataque adjacente e critico', () => {
  const t = table().start({ order: [O, F, P], at: { [O]: [2, 8], [F]: [1, 8], [P]: [0, 0] } });
  t.p(F).hp = 5;
  t.do(attack(O, AXE, F), [15, 9]);
  assert.equal(t.p(F).status, 'unconscious');
  assert.ok(t.has(F, 'unconscious') && t.has(F, 'prone'));
  assert.equal(t.state.status, 'active');
  t.end([5]); // teste contra a morte no inicio do turno
  assert.equal(t.current(), P);
  assert.equal(t.p(F).death_saves.failures, 1);
});

test('testes contra a morte: 1 = duas falhas, 20 = 1 PV, tres sucessos = estavel', () => {
  const setup = () => {
    const t = table().start({ order: [P, F, O], at: { [P]: [0, 0], [F]: [1, 8], [O]: [10, 0] } });
    t.p(F).hp = 0;
    t.p(F).status = 'unconscious';
    t.p(F).conditions.push({ id: 'unconscious', source_pid: null, expires: null, data: {} },
      { id: 'prone', source_pid: null, expires: null, data: {} });
    return t;
  };
  const one = setup().end([1]);
  assert.equal(one.p(F).death_saves.failures, 2);
  assert.equal(one.current(), O, 'turno do inconsciente passa sozinho');
  const nat = setup().end([20]);
  assert.equal(nat.p(F).hp, 1);
  assert.equal(nat.p(F).status, 'ok');
  assert.equal(nat.current(), F);
  assert.ok(nat.has(F, 'prone') && !nat.has(F, 'unconscious'));
  const ok = setup();
  ok.p(F).death_saves.successes = 2;
  ok.end([12]);
  assert.equal(ok.p(F).status, 'stable');
  ok.end().end(); // estavel nao rola
  assert.equal(ok.p(F).status, 'stable');
  const dead = setup();
  dead.p(F).death_saves.failures = 2;
  dead.end([4]);
  assert.equal(dead.p(F).status, 'dead');
});

test('dano com 0 PV gera falha; critico gera duas; dano maior que o maximo mata', () => {
  const t = table().start({ order: [O, P, F], at: { [O]: [2, 8], [F]: [1, 8], [P]: [0, 0] } });
  t.p(F).hp = 0;
  t.p(F).status = 'stable';
  t.p(F).conditions.push({ id: 'unconscious', source_pid: null, expires: null, data: {} });
  t.do(attack(O, AXE, F), [15, 12, 2, 3]); // vantagem; adjacente: critico (2d12)
  assert.equal(t.p(F).death_saves.failures, 2);
  assert.equal(t.p(F).status, 'unconscious');
  const u = table().start({ order: [O, P, F], at: { [O]: [2, 8], [F]: [1, 8], [P]: [0, 0] } });
  u.p(F).hp = 0;
  u.p(F).status = 'unconscious';
  u.p(F).conditions.push({ id: 'unconscious', source_pid: null, expires: null, data: {} });
  u.do(attack(O, AXE, F), [15, 15, 12, 12]);
  assert.equal(u.p(F).status, 'dead');
});

test('todos os jogadores caidos: derrota; inimigo caido com aliado morrendo: turnos continuam (S-15)', () => {
  const t = table().start(duel({ [P]: [0, 7] }));
  t.p(P).hp = 0;
  t.p(P).status = 'unconscious';
  t.p(O).hp = 1;
  t.p(O).resources.relentless_endurance.current = 0;
  t.do(attack(F, SWORD, O), [15, 6, 6, 1, 1]);
  t.resolve('skip');
  assert.equal(t.state.status, 'active');
  t.p(P).death_saves.successes = 2;
  t.end([15]);
  assert.equal(t.state.status, 'victory');
  const u = table().start({ order: [O, F, P], at: { [O]: [2, 8], [F]: [1, 8], [P]: [3, 8] } });
  u.p(P).hp = 0;
  u.p(P).status = 'unconscious';
  u.p(F).hp = 1;
  u.do(attack(O, AXE, F), [15, 12]);
  assert.equal(u.state.status, 'defeat');
});

test('estabilizar: Medicina CD 10, adjacente', () => {
  const t = table().start({ order: [P, F, O], at: { [P]: [1, 8], [F]: [2, 8], [O]: [10, 0] } });
  assert.equal(t.action('stabilize').enabled, false);
  t.p(F).hp = 0;
  t.p(F).status = 'unconscious';
  t.do({ type: 'stabilize', pid: P, targetId: F }, [7]);
  assert.equal(t.p(F).status, 'stable');
});

test('Pocao de Cura: Acao Bonus, em si ou aliado adjacente, desperta', () => {
  const t = table((bank) => {
    bank[P].inventory.push({
      inventory_id: 'pc_paladin:potion', item_id: 'potion_healing', name: 'Poção de Cura', item_type: 'potion',
      quantity: 2, equipped: false, slot: null, effects: [{ type: 'heal', dice: '2d4', bonus: 2 }],
    });
  }).start({ order: [P, F, O], at: { [P]: [1, 8], [F]: [2, 8], [O]: [10, 0] } });
  t.p(F).hp = 0;
  t.p(F).status = 'unconscious';
  t.p(F).conditions.push({ id: 'unconscious', source_pid: null, expires: null, data: {} });
  t.do({ type: 'use_item', pid: P, inventoryId: 'pc_paladin:potion', targetId: F }, [3, 4]);
  assert.equal(t.p(F).hp, 9);
  assert.equal(t.p(F).status, 'ok');
  assert.equal(t.p(P).turn.bonus_available, false);
  t.refuse({ type: 'use_item', pid: P, inventoryId: 'pc_paladin:potion' }, /Ação Bônus/);
});

test('Second Wind: Acao Bonus, 1d10 + nivel, gasta uso', () => {
  const t = table().start(duel());
  t.p(F).hp = 2;
  t.do({ type: 'use_skill', pid: F, skillId: 'second_wind' }, [6]);
  assert.equal(t.p(F).hp, 9);
  assert.equal(t.p(F).resources.second_wind.current, 1);
  assert.equal(t.action('skill:second_wind').enabled, false);
});

test('Surto de Adrenalina: Disparada bonus e PV temporarios; PV temporarios absorvem', () => {
  const t = table().start({ order: [O, F, P], at: { [O]: [2, 8], [F]: [1, 8], [P]: [0, 0] } });
  t.do({ type: 'use_skill', pid: O, skillId: 'adrenaline_rush' });
  assert.equal(t.p(O).temp_hp, 2);
  assert.equal(t.p(O).turn.movement_max, 60);
  t.end();
  t.do({ type: 'unarmed', pid: F, targetId: O, mode: 'damage' }, [10]);
  assert.equal(t.p(O).temp_hp, 0);
  assert.equal(t.p(O).hp, 30);
});

test('Inspiracao Heroica: oferecida na falha, escolhe o dado e gasta', () => {
  const t = table().start({ order: [P, F, O], at: { [P]: [1, 8], [O]: [2, 8], [F]: [0, 0] }, inspiration: true });
  t.do(attack(P, LONG, O), [2]);
  const d = t.expectPending('heroic_inspiration', P);
  assert.deepEqual(d.options.map((o) => o.id), ['skip', 'die:0']);
  t.resolve('die:0', [15]);
  t.expectPending('on_hit', P);
  t.resolve('skip', [5]);
  assert.equal(t.p(P).resources.heroic_inspiration.current, 0);
  assert.equal(t.p(O).hp, 32 - 7);
});

test('Magia: um espaco por turno; truque continua permitido; sem material nao conjura', () => {
  const t = table().start({ order: [P, F, O], at: { [P]: [1, 8], [F]: [2, 8], [O]: [3, 8] } });
  t.do({ type: 'cast', pid: P, spellId: 'heroism', slotLevel: 1, targets: [F] });
  assert.equal(t.p(P).resources.spell_slot_1.current, 1);
  t.refuse({ type: 'cast', pid: P, spellId: 'bless', slotLevel: 1, targets: [F] }, /ação|espaço/i);
  t.refuse({ type: 'cast', pid: P, spellId: 'sacred_flame', targets: [O] }, /ação/);
  const smite = t.actions().filter((a) => a.id === 'cast:searing_smite');
  assert.equal(smite.length, 1);
  assert.equal(smite[0].enabled, false);
  assert.match(smite[0].reason, /ao acertar/);
});

test('Bless: 3 alvos, +1d4 em ataques e resistencias, Concentracao', () => {
  const t = table().start({ order: [P, F, O], at: { [P]: [1, 8], [F]: [2, 8], [O]: [3, 8] } });
  t.refuse({ type: 'cast', pid: P, spellId: 'bless', free: true, targets: [F, P, O] }, /aliados/);
  t.do({ type: 'cast', pid: P, spellId: 'bless', free: true, targets: [F, P] });
  assert.equal(t.p(P).resources.magic_initiate_free.current, 0);
  assert.equal(t.p(P).resources.spell_slot_1.current, 2);
  assert.ok(t.p(P).concentration);
  t.end();
  t.do(attack(F, FLAIL, O), [5, 2, 3, 1]); // 5 + 5 + 2 = 12
  assert.equal(t.p(O).hp, 32 - 6);
});

test('Concentracao: dano exige resistencia de Con; falha encerra os efeitos', () => {
  const t = table().start({ order: [P, O, F], at: { [P]: [1, 8], [O]: [2, 8], [F]: [3, 8] } });
  t.do({ type: 'cast', pid: P, spellId: 'bless', slotLevel: 1, targets: [F, P] });
  t.end();
  t.do(attack(O, AXE, P), [18, 3, 5, 2]); // dano 5; Con 5 + 1 + 1d4(2) < 10
  assert.equal(t.p(P).concentration, null);
  assert.equal(t.effect(F, 'bless'), null);
});

test('Concentracao: nova magia de Concentracao derruba a anterior; incapacitado perde', () => {
  const t = table().start({ order: [P, F, O], at: { [P]: [1, 8], [F]: [2, 8], [O]: [3, 8] } });
  t.do({ type: 'cast', pid: P, spellId: 'bless', slotLevel: 1, targets: [F] });
  t.end().end().end();
  t.do({ type: 'cast', pid: P, spellId: 'guidance', targets: [F], option: 'athletics' });
  assert.equal(t.effect(F, 'bless'), null);
  assert.ok(t.effect(F, 'guidance'));
  t.do({ type: 'drop_concentration', pid: P });
  assert.equal(t.effect(F, 'guidance'), null);
});

test('Guidance: +1d4 no teste da pericia escolhida', () => {
  const t = table().start({ order: [P, F, O], at: { [P]: [1, 8], [F]: [2, 8], [O]: [3, 8] } });
  t.do({ type: 'cast', pid: P, spellId: 'guidance', targets: [F], option: 'athletics' });
  t.end();
  t.p(F).conditions.push({ id: 'grappled', source_pid: O, expires: null, data: { dc: 12, reach: 5 } });
  t.do({ type: 'escape_grapple', pid: F, skill: 'athletics' }, [5, 3]); // 5 + 5 + 3 = 13
  assert.ok(!t.has(F, 'grappled'));
});

test('Sacred Flame: resistencia de Des, ignora cobertura, 1d8 radiante', () => {
  const t = table().start({ order: [P, F, O], at: { [P]: [6, 4], [F]: [0, 0], [O]: [8, 4] } });
  t.do({ type: 'cast', pid: P, spellId: 'sacred_flame', targets: [O] }, [11, 6]); // 11 + 1 = 12 < 13
  assert.equal(t.p(O).hp, 26);
  assert.ok(!t.logged(/Cobertura/));
  const u = table().start({ order: [P, F, O], at: { [P]: [4, 8], [F]: [0, 0], [O]: [8, 8] } });
  u.do({ type: 'cast', pid: P, spellId: 'sacred_flame', targets: [O] }, [12]);
  assert.equal(u.p(O).hp, 32);
});

test('Command: Deite-se, Pare, Aproxime-se e Fuja no turno do alvo', () => {
  const prepared = (bank) => {
    bank[P].spells.push({
      spell_id: 'command', prepared: true, always_prepared: false, free_resource: null,
      casting: { ability: 'charisma', mod: 3, save_dc: 13, attack_bonus: 5 },
    });
  };
  const run = (option, at = { [P]: [0, 9], [F]: [0, 0], [O]: [6, 9] }) => {
    const t = table(prepared).start({ order: [P, O, F], at });
    t.do({ type: 'cast', pid: P, spellId: 'command', slotLevel: 1, targets: [O], option }, [2]);
    return t;
  };
  const grovel = run('grovel').end();
  assert.ok(grovel.has(O, 'prone'));
  assert.equal(grovel.current(), F);
  const halt = run('halt').end();
  assert.equal(halt.current(), F);
  assert.equal(halt.p(O).x, 6);
  const approach = run('approach').end();
  assert.equal(approach.RPG.combat.grid.distance(approach.p(O), approach.p(P)), 5);
  assert.equal(approach.current(), F);
  const flee = run('flee', { [P]: [0, 9], [F]: [0, 0], [O]: [3, 9] }).end();
  assert.ok(flee.RPG.combat.grid.distance(flee.p(O), flee.p(P)) > 15);
  assert.equal(flee.current(), F);
  const drop = run('drop').end();
  assert.equal(drop.current(), F);
  const t = table(prepared).start({ order: [P, O, F], at: { [P]: [0, 9], [F]: [0, 0], [O]: [6, 9] } });
  t.refuse({ type: 'cast', pid: P, spellId: 'command', slotLevel: 1, targets: [O] }, /ordem/);
});

const learn = (spellId, extra) => (bank) => {
  bank[P].spells.push({
    spell_id: spellId, prepared: true, always_prepared: false, free_resource: null,
    casting: { ability: 'charisma', mod: 3, save_dc: 13, attack_bonus: 5 },
  });
  if (extra) extra(bank);
};
const slot = (level, n) => (bank) => {
  bank[P].resources.push({ key: `spell_slot_${level}`, name: `Espaço ${level}`, current: n, max: n });
};
const spellTable = (patch, at) => table(patch).start({
  order: [P, F, O], at: at || { [P]: [1, 8], [F]: [2, 8], [O]: [1, 7] },
});

test('Cure Wounds: 2d8 + mod; upcast soma 2d8', () => {
  const t = spellTable(learn('cure_wounds', slot(2, 2)));
  t.p(F).hp = 1;
  t.p(F).max_hp = 60;
  t.do({ type: 'cast', pid: P, spellId: 'cure_wounds', slotLevel: 2, targets: [F] }, [1, 2, 3, 4]);
  assert.equal(t.p(F).hp, 1 + 10 + 3);
  assert.equal(t.p(P).resources.spell_slot_2.current, 1);
});

test('Divine Favor: Acao Bonus, +1d4 radiante em ataques com arma', () => {
  const t = spellTable(learn('divine_favor'));
  t.do({ type: 'cast', pid: P, spellId: 'divine_favor', slotLevel: 1 });
  t.do(attack(P, LONG, O), [15, 4, 3]);
  assert.equal(t.p(O).hp, 32 - (6 + 3));
  assert.equal(t.p(P).concentration, null);
});

test('Shield of Faith: +2 CA com Concentracao', () => {
  const t = spellTable(learn('shield_of_faith'));
  t.do({ type: 'cast', pid: P, spellId: 'shield_of_faith', slotLevel: 1, targets: [F] });
  assert.equal(t.RPG.combat.internal.armorClass(t.state, F).value, 19);
});

test('Heroism: imunidade a Amedrontado e PV temporarios no inicio de cada turno', () => {
  const t = spellTable();
  t.p(F).conditions.push({ id: 'frightened', source_pid: O, expires: null, data: {} });
  t.do({ type: 'cast', pid: P, spellId: 'heroism', slotLevel: 1, targets: [F] });
  t.end();
  assert.equal(t.p(F).temp_hp, 3);
  assert.equal(t.RPG.combat.internal.has(t.state, F, 'frightened'), false);
});

test('Protection from Evil and Good: consome Agua Benta e da desvantagem a mortos-vivos', () => {
  const t = table(learn('protection_from_evil_and_good', (bank) => { bank[O].creature_type = 'undead'; }))
    .start({ order: [P, O, F], at: { [P]: [1, 8], [F]: [2, 8], [O]: [3, 8] } });
  t.do({ type: 'cast', pid: P, spellId: 'protection_from_evil_and_good', slotLevel: 1, targets: [F] });
  assert.equal(t.p(P).inventory.find((i) => i.item_id === 'holy_water').quantity, 0);
  t.end();
  t.do(attack(O, AXE, F), [19, 2]);
  assert.ok(t.logged(/desvantagem: Proteção contra o Bem e o Mal/));
  const u = spellTable(learn('protection_from_evil_and_good'));
  u.p(P).inventory = u.p(P).inventory.filter((i) => i.item_id !== 'holy_water');
  u.refuse({ type: 'cast', pid: P, spellId: 'protection_from_evil_and_good', slotLevel: 1, targets: [F] }, /material/);
});

test('Aid: +5 de PV maximo e atual por criatura, +5 por circulo; termina com o combate', () => {
  const t = spellTable(learn('aid', slot(3, 1)));
  t.p(F).hp = 0;
  t.p(F).status = 'unconscious';
  t.do({ type: 'cast', pid: P, spellId: 'aid', slotLevel: 3, targets: [P, F] });
  assert.deepEqual([t.p(F).hp, t.p(F).max_hp, t.p(F).status], [10, 22, 'ok']);
  assert.deepEqual([t.p(P).hp, t.p(P).max_hp], [21, 21]);
  const db = t.RPG.combat.engine.finish(t.state, t.db);
  assert.equal(db.characters.find((c) => c.id === P).current_hp, 11);
});

test('Lesser Restoration: remove a condicao escolhida', () => {
  const t = spellTable(learn('lesser_restoration', slot(2, 1)));
  assert.equal(t.action('cast:lesser_restoration').enabled, false);
  t.p(F).conditions.push({ id: 'poisoned', source_pid: O, expires: null, data: {} });
  assert.deepEqual(t.action('cast:lesser_restoration').optionsByTarget[F], ['poisoned']);
  t.do({ type: 'cast', pid: P, spellId: 'lesser_restoration', slotLevel: 2, targets: [F], option: 'poisoned' });
  assert.ok(!t.has(F, 'poisoned'));
});

test('Searing Smite: decisao apos o acerto, +1d6 e dano no inicio do turno com resistencia', () => {
  const t = table().start({ order: [P, O, F], at: { [P]: [1, 8], [O]: [2, 8], [F]: [0, 0] } });
  t.do(attack(P, LONG, O), [15]);
  const d = t.expectPending('on_hit', P);
  assert.deepEqual(d.options.map((o) => o.id), ['skip', 'searing_smite:1']);
  t.resolve('searing_smite:1', [4, 5]);
  assert.equal(t.p(O).hp, 32 - 6 - 5);
  assert.equal(t.p(P).turn.bonus_available, false);
  assert.equal(t.p(P).resources.spell_slot_1.current, 1);
  t.end([3, 5]); // dano de fogo 3, depois resistencia 5 + 2 < 13
  assert.equal(t.p(O).hp, 21 - 3);
  assert.ok(t.effect(O, 'searing_smite'));
  t.end().end();
  t.end([2, 19]);
  assert.equal(t.effect(O, 'searing_smite'), null);
});

test('castigo: critico dobra os dados; nao oferecido fora do proprio turno', () => {
  const t = table().start({ order: [P, O, F], at: { [P]: [1, 8], [O]: [2, 8], [F]: [0, 0] } });
  t.do(attack(P, LONG, O), [20]);
  t.resolve('searing_smite:1', [1, 1, 2, 2]);
  assert.equal(t.p(O).hp, 32 - 4 - 4);
  t.end([1, 19]);
  t.do({ type: 'move', pid: O, to: { x: 3, y: 8 } });
  t.expectPending('opportunity_attack', P);
  t.resolve(LONG, [15, 2]);
  assert.equal(t.pending, null);
});

test('Shining Smite: dano, Concentracao e vantagem contra o alvo', () => {
  const t = table(learn('shining_smite', slot(2, 1))).start({ order: [P, F, O], at: { [P]: [1, 8], [O]: [2, 8], [F]: [3, 8] } });
  t.do(attack(P, LONG, O), [15]);
  t.resolve('shining_smite:2', [1, 2, 3]);
  assert.equal(t.p(O).hp, 32 - 3 - 5);
  assert.ok(t.p(P).concentration);
  t.end();
  t.do(attack(F, FLAIL, O), [2, 15, 1, 1]);
  assert.ok(t.logged(/vantagem: Destruição Reluzente/));
});

test('Lay On Hands: cura da reserva, remove Envenenado por 5, valida o limite', () => {
  const t = spellTable();
  t.p(F).hp = 3;
  t.refuse({ type: 'use_skill', pid: P, skillId: 'lay_on_hands', targets: [F], options: { amount: 6 } }, /apenas 5/);
  t.do({ type: 'use_skill', pid: P, skillId: 'lay_on_hands', targets: [F], options: { amount: 3 } });
  assert.equal(t.p(F).hp, 6);
  assert.equal(t.p(P).resources.lay_on_hands.current, 2);
  const u = spellTable();
  u.p(F).conditions.push({ id: 'poisoned', source_pid: O, expires: null, data: {} });
  assert.deepEqual(u.action('skill:lay_on_hands').cureByTarget[F], ['poisoned']);
  u.do({ type: 'use_skill', pid: P, skillId: 'lay_on_hands', targets: [F], options: { cure: ['poisoned'] } });
  assert.ok(!u.has(F, 'poisoned'));
  assert.equal(u.p(P).resources.lay_on_hands.current, 0);
});

test('Pack Tactics: vantagem com aliado adjacente ao alvo', () => {
  const t = table((bank) => {
    bank.npc_orc_b = { ...structuredClone(bank[O]), id: 'npc_orc_b', name: 'Orc B' };
  });
  t.start({ order: [O, 'npc_orc_b', F], at: { [O]: [2, 8], npc_orc_b: [1, 7], [F]: [1, 8] } });
  t.do(attack(O, AXE, F), [2, 3]);
  assert.ok(t.logged(/vantagem: Táticas de Matilha/));
});

test('Veterano: Multiataque e Aparar', () => {
  const t = table().start({ order: [V, F, P], at: { [V]: [2, 8], [F]: [1, 8], [P]: [0, 0] } });
  t.do(attack(V, 'orc_veteran_greatsword', F), [3]);
  assert.equal(t.p(V).turn.attacks_remaining, 1);
  t.do(attack(V, 'orc_veteran_greatsword', F), [3]);
  t.refuse(attack(V, 'orc_veteran_greatsword', F));
  t.end();
  t.do(attack(F, FLAIL, V), [13]); // 18 contra 17: Aparar -> 19
  t.expectPending('parry', V);
  assert.equal(t.RPG.combat.ai.next(t.state).choice, 'use');
  t.resolve('use');
  assert.equal(t.p(V).hp, 65);
  assert.equal(t.p(V).turn.reaction_available, false);
  assert.ok(t.logged(/CA 19 — erro/));
});

test('maestrias Vex, Topple, Push, Cleave e Nick/Leve', () => {
  const weapon = (id, itemId, mastery, damage, extra) => ({
    id, inventory_id: id, item_id: itemId, name: id, kind: 'melee', ability: 'strength', attack_bonus: 5,
    damage: [{ dice: damage, bonus: 3, type: 'slashing' }], reach: 5, range: null, thrown: false, properties: [],
    mastery, two_handed: false, quantity: null, versatile_dice: null, disadvantage: false, ...(extra || {}),
  });
  const patch = (bank) => {
    bank[F].attacks.push(
      weapon('vex', 'shortsword', 'vex', '1d6', { properties: ['light'] }),
      weapon('nick', 'scimitar', 'nick', '1d6', { properties: ['light'] }),
      weapon('dagger', 'club', 'sap', '1d4', { properties: ['light'] }),
      weapon('topple', 'maul', 'topple', '2d6'),
      weapon('push', 'warhammer', 'push', '1d8'),
      weapon('cleave', 'greataxe', 'cleave', '1d12'),
    );
    for (const [id, item] of [['vex', 'shortsword'], ['nick', 'scimitar'], ['dagger', 'club'], ['topple', 'maul'], ['push', 'warhammer'], ['cleave', 'greataxe']]) {
      bank[F].inventory.push({ inventory_id: id, item_id: item, quantity: 1, equipped: false, slot: null });
    }
    bank[F].effects = bank[F].effects.filter((e) => e.type !== 'savage_attacker');
    bank.npc_orc_b = { ...structuredClone(bank[O]), id: 'npc_orc_b', name: 'Orc B' };
  };
  const start = () => table(patch).start({ order: [F, O, 'npc_orc_b'], at: { [F]: [1, 8], [O]: [2, 8], npc_orc_b: [2, 7] } });

  const v = start();
  v.do(attack(F, 'vex', O), [10, 4]);
  assert.ok(v.effect(F, `vex:${O}`));
  // Nick: ataque adicional sem gastar a Acao Bonus e sem modificador no dano.
  v.refuse(attack(F, 'vex', O, { offhand: true }), /outra arma Leve/);
  assert.equal(v.action('offhand:nick').cost, 'free');
  v.do(attack(F, 'nick', O, { offhand: true }), [10, 3, 5]);
  assert.equal(v.p(O).hp, 32 - 7 - 5);
  assert.equal(v.p(F).turn.bonus_available, true);
  v.refuse(attack(F, 'dagger', O, { offhand: true }), /já foi usado/);

  const light = start();
  light.do(attack(F, 'dagger', O), [10, 2]);
  light.do(attack(F, 'vex', O, { offhand: true }), [10, 4]); // sem Nick: Acao Bonus
  assert.equal(light.p(F).turn.bonus_available, false);

  const top = start();
  top.do(attack(F, 'topple', O), [10, 1, 1]);
  top.expectPending('mastery', F);
  top.resolve('topple', [2]);
  assert.ok(top.has(O, 'prone'));

  const push = start();
  push.do(attack(F, 'push', O), [10, 1]);
  push.resolve('push');
  assert.deepEqual([push.p(O).x, push.p(O).y], [4, 8]);

  const cleave = start();
  cleave.do(attack(F, 'cleave', O), [10, 5]);
  const d = cleave.expectPending('mastery', F);
  assert.deepEqual(d.context.targets, ['npc_orc_b']);
  cleave.resolve('cleave:npc_orc_b', [10, 7]);
  assert.equal(cleave.p('npc_orc_b').hp, 32 - 7);
});

test('estado salvo em JSON no meio de uma decisao continua igual', () => {
  const make = () => table().start({ order: [P, O, F], at: { [P]: [1, 8], [O]: [2, 8], [F]: [0, 0] } });
  const t = make();
  t.do(attack(P, LONG, O), [15]);
  const saved = JSON.parse(JSON.stringify(t.state));
  const intent = { type: 'resolve', pid: P, decisionId: saved.pending.id, choice: 'searing_smite:1' };
  const a = t.RPG.combat.engine.dispatch(t.state, intent, { now: NOW });
  const b = t.RPG.combat.engine.dispatch(saved, intent, { now: NOW });
  assert.deepEqual(a.state, b.state);
  assert.ok(a.state.rng.state !== t.state.rng.state, 'o gerador proprio avanca');
});

test('persist.toTables gera as linhas das tabelas', () => {
  const t = table().start(duel());
  t.do(attack(F, FLAIL, O), [10, 3, 2]);
  const rows = t.RPG.combat.persist.toTables(t.state);
  assert.deepEqual(Object.keys(rows), ['combat_encounters', 'combat_participants', 'combat_logs', 'participant_conditions', 'active_effects', 'dice_rolls']);
  assert.equal(rows.combat_participants.length, 3);
  assert.equal(rows.active_effects[0].key, 'sap');
  assert.ok(rows.dice_rolls.every((r) => r.encounter_id === t.state.id && r.expression));
  assert.ok(rows.combat_logs.every((r) => r.action_description));
  assert.deepEqual(rows.combat_encounters[0].state, t.state);
});

test('jogada invalida nunca lanca excecao', () => {
  const t = table().start(duel());
  const bad = [
    null, {}, { type: 'x', pid: F }, { type: 'constructor', pid: F }, { type: 'attack', pid: 'constructor' },
    { type: 'attack', pid: F }, { type: 'attack', pid: F, attackId: SWORD, targetId: 'constructor' },
    { type: 'move', pid: F }, { type: 'cast', pid: F, spellId: 'bless' }, { type: 'use_skill', pid: F, skillId: 'nada' },
    { type: 'use_item', pid: F, inventoryId: 'nada' }, { type: 'unarmed', pid: F, mode: 'x', targetId: O },
    { type: 'resolve', pid: F, decisionId: 'x', choice: 'skip' }, { type: 'use_item', pid: F, inventoryId: 'pc_fighter:chain_mail' },
  ];
  for (const intent of bad) t.refuse(intent);
});

test('Incapacitado (Atordoado) nao age nem reage, mas pode se mover', () => {
  const t = table().start(duel());
  t.p(F).conditions.push({ id: 'stunned', source_pid: null, expires: null, data: {} });
  t.refuse(attack(F, SWORD, O), /Incapacitado/);
  t.do({ type: 'move', pid: F, to: { x: 1, y: 9 } });
  assert.equal(t.p(F).y, 9);
  const u = table().start(duel());
  u.p(O).conditions.push({ id: 'stunned', source_pid: null, expires: null, data: {} });
  u.do({ type: 'move', pid: F, to: { x: 0, y: 8 } });
  assert.equal(u.pending, null);
});

test('Recarga: personagens disparam a besta uma vez por acao e gastam virotes', () => {
  const t = table((bank) => {
    bank[F].attacks_per_action = 2;
    bank[F].attacks.push({
      id: 'xbow', inventory_id: 'xbow', item_id: 'light_crossbow', name: 'Besta leve', kind: 'ranged', ability: 'dexterity',
      attack_bonus: 4, damage: [{ dice: '1d8', bonus: 2, type: 'piercing' }], reach: 5, range: { normal: 80, long: 320 },
      thrown: false, properties: ['ammunition', 'loading', 'two_handed'], mastery: null, two_handed: true, disadvantage: false,
    });
    bank[F].inventory.push({ inventory_id: 'xbow', item_id: 'light_crossbow', quantity: 1 }, { inventory_id: 'bolts', item_id: 'bolts', quantity: 1 });
  }).start({ order: [F, O, P], at: { [F]: [1, 9], [O]: [6, 9], [P]: [0, 0] } });
  t.do(attack(F, 'xbow', O), [2]);
  t.refuse(attack(F, 'xbow', O), /Recarga|munição/);
  t.p(F).inventory.find((i) => i.item_id === 'bolts').quantity = 5;
  t.refuse(attack(F, 'xbow', O), /Recarga/);
  t.do(attack(F, 'pc_fighter:javelin', O), [2]);
});

test('Prone: ataque corpo a corpo adjacente tem vantagem; a distancia, desvantagem; atacante caido, desvantagem', () => {
  const t = table().start(duel());
  t.p(O).conditions.push({ id: 'prone', source_pid: null, expires: null, data: {} });
  t.do(attack(F, FLAIL, O), [2, 3]);
  assert.ok(t.logged(/vantagem: Alvo caído/));
  const u = table().start(duel({ [O]: [5, 8] }));
  u.p(O).conditions.push({ id: 'prone', source_pid: null, expires: null, data: {} });
  u.do(attack(F, 'pc_fighter:javelin', O), [2, 3]);
  assert.ok(u.logged(/desvantagem: Alvo caído e distante/));
});

test('encerrar o combate nao muta o db recebido e o estado continua serializavel', () => {
  const t = table().start(duel());
  const copy = JSON.stringify(t.db);
  t.RPG.combat.engine.finish(t.state, t.db);
  assert.equal(JSON.stringify(t.db), copy);
  assert.deepEqual(JSON.parse(JSON.stringify(t.state)), t.state);
});

test('ids de encontro nao colidem com os ja gravados', () => {
  const { RPG, db } = loadFixtures();
  const config = { map_id: 'ruined_courtyard', participants: [{ character_id: F, team: 'players' }, { character_id: O, team: 'enemies' }] };
  const first = RPG.combat.engine.start(config, db, { seed: 5, now: NOW });
  const saved = RPG.combat.engine.finish(first.state, db);
  const second = RPG.combat.engine.start(config, saved, { seed: 5, now: NOW });
  assert.notEqual(second.state.id, first.state.id);
});

test('Amedrontado nao se aproxima da fonte; Enfeiticado nao ataca o encantador', () => {
  const t = table().start({ order: [F, O, P], at: { [F]: [1, 9], [O]: [5, 9], [P]: [0, 0] } });
  t.p(F).conditions.push({ id: 'frightened', source_pid: O, expires: null, data: {} });
  t.refuse({ type: 'move', pid: F, to: { x: 2, y: 9 } }, /inválido|alcance/);
  t.do({ type: 'move', pid: F, to: { x: 0, y: 9 } });
  const u = table().start(duel());
  u.p(F).conditions.push({ id: 'charmed', source_pid: O, expires: null, data: {} });
  u.refuse(attack(F, SWORD, O), /Enfeitiçado/);
});

test('empurrao para antes de obstaculo (S-8)', () => {
  const t = table().start(duel({ [F]: [1, 7], [O]: [2, 7] }));
  t.do({ type: 'unarmed', pid: F, targetId: O, mode: 'shove_push' }, [2]);
  assert.deepEqual([t.p(O).x, t.p(O).y], [2, 7]); // (3,7) tem um objeto
  assert.ok(t.logged(/não pode ser empurrado/));
});

test('duracao de 1 minuto expira no inicio do turno do criador, 10 rodadas depois (S-13)', () => {
  const t = table().start({ order: [P, F, O], at: { [P]: [1, 9], [F]: [2, 9], [O]: [11, 0] } });
  t.do({ type: 'cast', pid: P, spellId: 'bless', slotLevel: 1, targets: [F] });
  for (let turn = 0; turn < 29; turn++) t.end();
  assert.ok(t.effect(F, 'bless'), 'ainda ativo na rodada 10');
  t.end();
  assert.equal(t.state.round, 11);
  assert.equal(t.effect(F, 'bless'), null);
  assert.equal(t.p(P).concentration, null);
});

test('Inspiracao Heroica tambem vale no teste contra a morte', () => {
  const t = table().start({ order: [F, P, O], at: { [F]: [1, 9], [P]: [2, 9], [O]: [11, 0] }, inspiration: true });
  t.p(P).hp = 0;
  t.p(P).status = 'unconscious';
  t.end([4]);
  t.expectPending('heroic_inspiration', P);
  t.resolve('die:0', [14]);
  assert.equal(t.p(P).death_saves.successes, 1);
  assert.equal(t.current(), O);
});

test('acoes desabilitadas explicam o motivo util', () => {
  const t = table().start(duel({ [F]: [1, 9], [O]: [8, 9] }));
  assert.match(t.action(`attack:${SWORD}`).reason, /Fora do alcance \(35 pés; alcance 5 pés\)\)\.$/);
});
