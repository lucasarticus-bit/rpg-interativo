'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadRPG } = require('./helpers/load');

const RPG = loadRPG();
const { rng, dice, rules } = RPG.core;

test('rng semeado: deterministico, serializavel e dentro das faces', () => {
  const a = rng.seeded(123);
  const first = [a.die(20), a.die(6), a.die(8)];
  const state = a.getState();
  assert.equal(typeof state, 'number');
  const next = [a.die(20), a.die(20)];
  const b = rng.seeded(123);
  assert.deepEqual([b.die(20), b.die(6), b.die(8)], first);
  const c = rng.seeded(123, JSON.parse(JSON.stringify(state)));
  assert.deepEqual([c.die(20), c.die(20)], next);
  const d = rng.seeded(7);
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const v = d.die(20);
    assert.ok(v >= 1 && v <= 20);
    seen.add(v);
  }
  assert.equal(seen.size, 20);
  assert.equal(typeof rng.seeded('abc').die(4), 'number');
});

test('rng roteirizado: devolve a sequencia e lanca se esgotar ou valor invalido', () => {
  const r = rng.scripted([5, 20]);
  assert.equal(r.die(6), 5);
  assert.equal(r.die(20), 20);
  assert.throws(() => r.die(20), /esgotados/);
  assert.throws(() => rng.scripted([7]).die(6), /invalido/);
});

test('dice.parse: dados, variaveis, produtos e sinais', () => {
  assert.deepEqual(dice.parse('2d6 + 3'), { terms: [{ count: 2, sides: 6, sign: 1 }], flat: 3 });
  assert.deepEqual(dice.parse('d20-1'), { terms: [{ count: 1, sides: 20, sign: 1 }], flat: -1 });
  assert.equal(dice.parse('5 * class_level', { class_level: 3 }).flat, 15);
  assert.equal(dice.parse('8 + con_mod + pb', { con_mod: 2, pb: 2 }).flat, 12);
  assert.throws(() => dice.parse('1d6 + foo'), /variavel/);
  assert.throws(() => dice.parse('2d6 +'), /incompleta/);
});

test('dice.roll: mostra cada dado, modificador, critico e minimo por dado', () => {
  const r = dice.roll('2d6 + 3', { rng: rng.scripted([2, 5]) });
  assert.deepEqual(r.dice.map((x) => x.value), [2, 5]);
  assert.equal(r.modifier, 3);
  assert.equal(r.total, 10);
  assert.equal(r.expression, '2d6 + 3');
  const crit = dice.roll('1d8 + 2', { rng: rng.scripted([8, 1]), crit: true });
  assert.equal(crit.total, 11);
  assert.equal(crit.expression, '2d8 + 2');
  const gwf = dice.roll('2d6', { rng: rng.scripted([1, 2]), minDie: 3 });
  assert.equal(gwf.total, 6);
  assert.equal(gwf.dice[0].raw, 1);
  const vars = dice.roll('1d10 + class_level', { rng: rng.scripted([7]), vars: { class_level: 4 } });
  assert.equal(vars.total, 11);
});

test('dice.average e format', () => {
  assert.equal(dice.average('2d6 + 3'), 10);
  assert.equal(dice.average('1d12 + 2'), 8.5);
  assert.equal(dice.format('1d10 + con_mod', { con_mod: 3 }), '1d10 + 3');
  assert.equal(dice.format('1d4 - 1'), '1d4 - 1');
  assert.equal(dice.format('5'), '5');
});

test('modificadores, proficiencia e quadrados (p. 6, p. 8, p. 13)', () => {
  assert.equal(rules.abilityMod(1), -5);
  assert.equal(rules.abilityMod(15), 2);
  assert.equal(rules.abilityMod(30), 10);
  assert.deepEqual([1, 4, 5, 9, 13, 17, 20].map(rules.proficiencyBonus), [2, 2, 3, 4, 5, 6, 6]);
  assert.equal(rules.squares(30), 6);
  assert.equal(rules.squares(7.5), 1);
  assert.equal(rules.evalFormula('cha_mod + pb', { cha_mod: 3, pb: 2 }), 5);
  assert.throws(() => rules.evalFormula('1d6', {}));
});

test('d20: vantagem e desvantagem nao acumulam e se anulam', () => {
  const adv = rules.d20Test({ kind: 'check', adv: ['a', 'b'], rng: rng.scripted([3, 15]) });
  assert.equal(adv.natural, 15);
  assert.equal(adv.mode, 'advantage');
  const dis = rules.d20Test({ kind: 'check', dis: true, rng: rng.scripted([3, 15]) });
  assert.equal(dis.natural, 3);
  const both = rules.d20Test({ kind: 'check', adv: ['a', 'b'], dis: ['c'], rng: rng.scripted([9]) });
  assert.equal(both.mode, 'normal');
  assert.deepEqual(both.rolls, [9]);
});

test('ataque: 1 natural sempre erra, 20 sempre acerta e e critico', () => {
  const one = rules.d20Test({ kind: 'attack', mod: 30, dc: 5, rng: rng.scripted([1]) });
  assert.equal(one.success, false);
  assert.equal(one.autoMiss, true);
  const twenty = rules.d20Test({ kind: 'attack', mod: -10, dc: 40, rng: rng.scripted([20]) });
  assert.equal(twenty.success, true);
  assert.equal(twenty.crit, true);
});

test('critico ampliado so vale se o ataque acertar (S-16)', () => {
  const hit = rules.d20Test({ kind: 'attack', mod: 5, dc: 20, critRange: 18, rng: rng.scripted([18]) });
  assert.equal(hit.success, true);
  assert.equal(hit.crit, true);
  const miss = rules.d20Test({ kind: 'attack', mod: 1, dc: 25, critRange: 18, rng: rng.scripted([19]) });
  assert.equal(miss.success, false);
  assert.equal(miss.crit, false);
});

test('teste e resistencia nao tem sucesso automatico; bonus fixos e dados somam', () => {
  const save = rules.d20Test({ kind: 'save', mod: 0, dc: 25, rng: rng.scripted([20]) });
  assert.equal(save.success, false);
  assert.equal(save.crit, false);
  const blessed = rules.d20Test({
    kind: 'save', mod: 1, dc: 12, flat: [{ value: 3, label: 'Aura' }],
    bonusDice: [{ expr: '1d4', label: 'Bênção' }], rng: rng.scripted([5, 3]),
  });
  assert.equal(blessed.total, 12);
  assert.equal(blessed.success, true);
  assert.deepEqual(blessed.bonus.map((b) => b.value), [3, 3]);
});

test('teste contra a morte: CD 10, 1 e 20 (e 18-20 com Desafiar a Morte)', () => {
  const ok = rules.d20Test({ kind: 'death', rng: rng.scripted([10]) });
  assert.equal(ok.success, true);
  assert.equal(ok.crit, false);
  assert.equal(rules.d20Test({ kind: 'death', rng: rng.scripted([1]) }).autoMiss, true);
  assert.equal(rules.d20Test({ kind: 'death', critRange: 18, rng: rng.scripted([18]) }).crit, true);
  assert.equal(rules.d20Test({ kind: 'death', rng: rng.scripted([18]) }).crit, false);
});

test('dano: ajustes, depois resistencia, depois vulnerabilidade (exemplo da p. 17)', () => {
  const r = rules.applyDamage(
    { hp: 100, max_hp: 100, resistances: ['fire'], vulnerabilities: ['fire'] },
    [{ amount: 28, type: 'fire' }],
    { adjust: [{ value: -5, label: 'Redução' }] },
  );
  assert.equal(r.final, 22);
  assert.deepEqual(r.steps.map((s) => s.after), [28, 23, 11, 22]);
});

test('dano: metade da resistencia bem-sucedida antes da Resistencia (S-20)', () => {
  const r = rules.applyDamage({ hp: 20, max_hp: 20, resistances: ['fire'] }, [{ amount: 7, type: 'fire' }], { half: true });
  assert.equal(r.final, 1);
  assert.equal(r.hp, 19);
});

test('dano: tipos separados, imunidade, PV temporarios e excedente', () => {
  const target = { hp: 5, max_hp: 12, temp_hp: 4, resistances: ['slashing'], immunities: ['poison'] };
  const copy = JSON.stringify(target);
  const r = rules.applyDamage(target, [
    { amount: 5, type: 'slashing' }, { amount: 4, type: 'slashing' },
    { amount: 20, type: 'poison' }, { amount: 17, type: 'fire' },
  ]);
  assert.equal(r.final, 4 + 0 + 17);
  assert.equal(r.temp_hp, 0);
  assert.equal(r.hp, 0);
  assert.equal(r.overflow, 12);
  assert.ok(r.events.some((e) => e.type === 'massive_damage'));
  assert.equal(JSON.stringify(target), copy, 'nao muta a entrada');
});

test('cura nao passa do maximo e CD de concentracao fica entre 10 e 30', () => {
  assert.deepEqual(rules.heal({ hp: 5, max_hp: 12 }, 20), { hp: 12, healed: 7 });
  assert.equal(rules.concentrationDC(3), 10);
  assert.equal(rules.concentrationDC(25), 12);
  assert.equal(rules.concentrationDC(200), 30);
});
