'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { table } = require('./fixtures/combat-helpers');

const keys = (cells) => cells.map((c) => `${c.x},${c.y}`).sort();
const find = (cells, x, y) => cells.find((c) => c.x === x && c.y === y);

test('distancia: diagonal custa 5 pes (S-6)', () => {
  const t = table();
  const { distance } = t.RPG.combat.grid;
  assert.equal(distance({ x: 0, y: 0 }, { x: 3, y: 3 }), 15);
  assert.equal(distance({ x: 0, y: 0 }, { x: 1, y: 6 }), 30);
});

test('alcance de movimento: orcamento, paredes, objetos e ocupados', () => {
  const t = table().start({ at: { pc_fighter: [3, 4], pc_paladin: [2, 4], npc_orc: [3, 5] } });
  const cells = t.RPG.combat.grid.reachable(t.state, 'pc_fighter');
  assert.ok(cells.every((c) => c.cost <= 30 && c.path.length >= 1));
  for (const cell of t.state.map.cells.filter((c) => c.terrain !== 'difficult')) {
    assert.ok(!find(cells, cell.x, cell.y), `nao pode terminar em ${cell.terrain}`);
  }
  assert.ok(!find(cells, 2, 4), 'nao termina no espaco do aliado');
  assert.ok(!find(cells, 3, 5), 'nao entra no espaco do inimigo');
  assert.ok(find(cells, 1, 4), 'atravessa o aliado');
});

test('terreno dificil custa o dobro e nao acumula com criatura', () => {
  const t = table().start({ at: { pc_fighter: [3, 4], pc_paladin: [0, 0], npc_orc: [11, 9] } });
  const cells = t.RPG.combat.grid.reachable(t.state, 'pc_fighter');
  assert.equal(find(cells, 4, 4).cost, 10);
  assert.equal(find(cells, 3, 3).cost, 5);
});

test('atravessar aliado em caminho estreito custa normal; inimigo incapacitado vira terreno dificil', () => {
  // (4,0)-(6,0): corredor acima da parede em (5,1).
  const t = table().start({ at: { pc_fighter: [3, 0], pc_paladin: [4, 0], npc_orc: [11, 9] } });
  assert.equal(find(t.RPG.combat.grid.reachable(t.state, 'pc_fighter'), 5, 0).cost, 10);
  const orc = t.p('npc_orc');
  t.place('pc_paladin', 0, 5).place('npc_orc', 4, 0);
  const blocked = t.RPG.combat.grid.reachable(t.state, 'pc_fighter');
  assert.ok(!find(blocked, 4, 0));
  orc.status = 'ok';
  t.p('npc_orc').conditions.push({ id: 'stunned', source_pid: null, expires: null, data: {} });
  const open = t.RPG.combat.grid.reachable(t.state, 'pc_fighter');
  assert.ok(!find(open, 4, 0), 'nao termina em espaco ocupado');
  assert.equal(find(open, 5, 0).cost, 15);
});

test('nao corta quina de parede na diagonal (S-6)', () => {
  const t = table().start({ at: { pc_fighter: [4, 3], pc_paladin: [0, 0], npc_orc: [11, 9] } });
  // Parede em (5,3): o passo diagonal (4,3)->(5,4) cortaria a quina.
  const cell = find(t.RPG.combat.grid.reachable(t.state, 'pc_fighter'), 5, 4);
  assert.ok(cell.path.length >= 2);
});

test('caido rasteja: cada quadrado custa o dobro', () => {
  const t = table().start({ at: { pc_fighter: [1, 8], pc_paladin: [0, 0], npc_orc: [11, 9] } });
  t.p('pc_fighter').conditions.push({ id: 'prone', source_pid: null, expires: null, data: {} });
  const cells = t.RPG.combat.grid.reachable(t.state, 'pc_fighter');
  assert.equal(find(cells, 2, 8).cost, 10);
  assert.ok(!find(cells, 5, 8));
});

test('linha de visao e cobertura (S-1)', () => {
  const t = table().start({ at: { pc_fighter: [4, 2], pc_paladin: [0, 0], npc_orc: [6, 2] } });
  const { lineOfSight, cover } = t.RPG.combat.grid;
  assert.equal(lineOfSight(t.state, { x: 4, y: 2 }, { x: 6, y: 2 }), false);
  assert.equal(cover(t.state, 'pc_fighter', 'npc_orc'), 'total');
  // Meia cobertura por objeto em (3,2) e tres quartos em (7,4).
  t.place('pc_fighter', 2, 2).place('npc_orc', 4, 2);
  assert.equal(cover(t.state, 'pc_fighter', 'npc_orc'), 'half');
  t.place('pc_fighter', 6, 4).place('npc_orc', 8, 4);
  assert.equal(cover(t.state, 'pc_fighter', 'npc_orc'), 'three_quarters');
  // Criatura no meio da meia cobertura.
  t.place('pc_fighter', 0, 5).place('pc_paladin', 1, 5).place('npc_orc', 2, 5);
  assert.equal(cover(t.state, 'pc_fighter', 'npc_orc'), 'half');
  assert.equal(cover(t.state, { x: 0, y: 9 }, 'npc_orc'), 'none');
});

test('canto exato so bloqueia quando os dois quadrados sao parede', () => {
  const t = table().start({ at: { pc_fighter: [0, 0], pc_paladin: [0, 1], npc_orc: [11, 9] } });
  const { lineOfSight } = t.RPG.combat.grid;
  t.state.map.cells = [{ x: 3, y: 2, terrain: 'wall' }];
  assert.equal(lineOfSight(t.state, { x: 2, y: 2 }, { x: 3, y: 3 }), true);
  t.state.map.cells.push({ x: 2, y: 3, terrain: 'wall' });
  assert.equal(lineOfSight(t.state, { x: 2, y: 2 }, { x: 3, y: 3 }), false);
});

test('moldes de area do Sopro (S-2) e rotacoes', () => {
  const t = table().start({ at: { pc_fighter: [1, 8], pc_paladin: [0, 0], npc_orc: [11, 9] } });
  t.state.map.cells = [];
  const { areaCells } = t.RPG.combat.grid;
  const origin = { x: 5, y: 5 };
  const shift = (list) => list.map(([dx, dy]) => `${5 + dx},${5 + dy}`).sort();
  assert.deepEqual(keys(areaCells(t.state, origin, { shape: 'cone', size: 15 }, { x: 1, y: 0 })),
    shift([[1, 0], [2, -1], [2, 0], [2, 1], [3, -1], [3, 0], [3, 1]]));
  assert.deepEqual(keys(areaCells(t.state, origin, { shape: 'cone', size: 15 }, { x: 1, y: 1 })),
    shift([[1, 1], [2, 1], [1, 2], [2, 2], [3, 1], [1, 3]]));
  assert.deepEqual(keys(areaCells(t.state, origin, { shape: 'cone', size: 15 }, { x: 0, y: -1 })),
    shift([[0, -1], [-1, -2], [0, -2], [1, -2], [-1, -3], [0, -3], [1, -3]]));
  assert.deepEqual(keys(areaCells(t.state, origin, { shape: 'cone', size: 15 }, { x: -1, y: -1 })),
    shift([[-1, -1], [-2, -1], [-1, -2], [-2, -2], [-3, -1], [-1, -3]]));
  t.state.map.width = 20;
  t.state.map.height = 20;
  assert.deepEqual(keys(areaCells(t.state, origin, { shape: 'line', size: 30, width: 5 }, { x: 1, y: 0 })),
    shift([[1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]]));
  assert.deepEqual(keys(areaCells(t.state, origin, { shape: 'line', size: 30, width: 5 }, { x: 1, y: 1 })),
    shift([[1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6]]));
  t.state.map.cells = [{ x: 7, y: 5, terrain: 'wall' }];
  assert.deepEqual(keys(areaCells(t.state, origin, { shape: 'line', size: 30, width: 5 }, { x: 1, y: 0 })), ['6,5']);
});

test('movimento alem do alcance e recusado; movimento valido gasta o saldo e pode ser dividido', () => {
  const t = table().start({ at: { pc_fighter: [0, 8], pc_paladin: [0, 0], npc_orc: [11, 0] } });
  t.refuse({ type: 'move', pid: 'pc_fighter', to: { x: 7, y: 9 } }, /fora do alcance/);
  t.refuse({ type: 'move', pid: 'pc_fighter', to: { x: 5, y: 1 } }, /fora do alcance|inválido/);
  t.do({ type: 'move', pid: 'pc_fighter', to: { x: 2, y: 8 } });
  assert.equal(t.p('pc_fighter').turn.movement_used, 10);
  t.do({ type: 'move', pid: 'pc_fighter', to: { x: 2, y: 4 } });
  assert.equal(t.p('pc_fighter').turn.movement_used, 30);
  t.refuse({ type: 'move', pid: 'pc_fighter', to: { x: 2, y: 3 } });
  assert.equal(t.action('move').enabled, false);
  assert.ok(t.action('move').reason);
});

test('levantar custa metade do deslocamento; deslocamento 0 impede', () => {
  const t = table().start({ at: { pc_fighter: [1, 8], pc_paladin: [0, 0], npc_orc: [11, 9] } });
  t.refuse({ type: 'stand_up', pid: 'pc_fighter' }, /Não está Caído/);
  t.do({ type: 'drop_prone', pid: 'pc_fighter' });
  assert.ok(t.has('pc_fighter', 'prone'));
  t.do({ type: 'stand_up', pid: 'pc_fighter' });
  assert.equal(t.p('pc_fighter').turn.movement_used, 15);
  assert.ok(!t.has('pc_fighter', 'prone'));
  t.p('pc_fighter').conditions.push({ id: 'grappled', source_pid: null, expires: null, data: { dc: 12 } });
  t.refuse({ type: 'move', pid: 'pc_fighter', to: { x: 2, y: 8 } }, /Deslocamento 0/);
});
