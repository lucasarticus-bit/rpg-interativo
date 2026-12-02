'use strict';
// Simulacao: jogadores escolhem ao acaso entre as acoes habilitadas; inimigos usam a IA.
// COMBAT_SIM_SCALE=5 multiplica o numero de combates.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadReal, loadFixtures, NOW } = require('./fixtures/combat-helpers');
const { levelTo, give } = require('./fixtures/leveling');

const SCALE = Number(process.env.COMBAT_SIM_SCALE || 1);
const F = 'pc_fighter';
const P = 'pc_paladin';
const MAX_STEPS = 6000;
const opts = { now: NOW };

function chooser(RPG, seed) {
  const rng = RPG.core.rng.seeded(seed);
  const int = (n) => rng.die(n) - 1;
  const pick = (list) => list[int(list.length)];
  const some = (list, max) => {
    const pool = list.slice();
    const count = 1 + int(Math.min(max, pool.length));
    const out = [];
    while (out.length < count) out.push(pool.splice(int(pool.length), 1)[0]);
    return out;
  };
  return { int, pick, some, chance: (p) => rng.die(100) <= p };
}

// Completa a intencao base de uma acao habilitada, como a interface faria.
function fill(c, state, a) {
  const intent = structuredClone(a.intent);
  const t = a.targeting;
  if (a.type === 'move') {
    const cell = c.pick(a.cells);
    intent.to = { x: cell.x, y: cell.y };
    return intent;
  }
  if (t.kind === 'area') {
    const d = c.pick(t.directions);
    intent.options = { shape: c.pick(t.shapes).id, direction: { x: d.x, y: d.y } };
    return intent;
  }
  if (a.type === 'cast') {
    if (a.slotOptions.length) {
      const slot = c.pick(a.slotOptions);
      delete intent.free;
      delete intent.slotLevel;
      if (slot.free) intent.free = true;
      else intent.slotLevel = slot.slotLevel;
      if (t.kind === 'creature') intent.targets = c.some(t.validTargets, slot.maxTargets);
    } else if (t.kind === 'creature') {
      intent.targets = c.some(t.validTargets, t.count);
    }
    if (a.optionKey === 'option') {
      if (a.optionsByTarget) {
        intent.targets = [intent.targets[0]];
        intent.option = c.pick(a.optionsByTarget[intent.targets[0]]);
      } else {
        intent.option = c.pick(a.optionList).id;
      }
    }
    return intent;
  }
  if (a.type === 'use_skill') {
    if (a.optionKey === 'attackId') intent.options = { attackId: c.pick(a.optionList).id };
    if (a.optionKey === 'cure') {
      const id = c.pick(t.validTargets);
      const target = state.participants[id];
      const pool = a.amountRange.max;
      const costs = new Map(a.optionList.map((o) => [o.id, o.cost]));
      let left = pool;
      const cure = [];
      for (const condition of a.cureByTarget[id]) {
        if (c.chance(60) && costs.get(condition) <= left) {
          cure.push(condition);
          left -= costs.get(condition);
        }
      }
      let amount = Math.min(left, target.max_hp - target.hp);
      if (amount > 0) amount = 1 + c.int(amount);
      if (!cure.length && amount === 0) {
        const first = a.cureByTarget[id].find((x) => costs.get(x) <= pool);
        cure.push(first);
      }
      intent.targets = [id];
      intent.options = { cure, amount };
    } else if (t.kind === 'creature') {
      intent.targets = c.some(t.validTargets, t.count);
    }
    return intent;
  }
  if (t.kind === 'creature') {
    intent.targetId = c.pick(t.validTargets);
    if (a.optionKey === 'mode' && c.chance(25)) {
      const me = state.participants[intent.pid];
      const far = RPG_distance(me, state.participants[intent.targetId]) > 5;
      intent.mode = far ? 'thrown' : c.pick(['melee', 'thrown']);
    }
    if (a.optionKey === 'skill') intent.skill = c.pick(a.optionList).id;
    return intent;
  }
  if (a.optionKey === 'skill') intent.skill = c.pick(a.optionList).id;
  return intent;
}
const RPG_distance = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 5;

const WEIGHTS = { end_turn: 0, drop_prone: 1, end_effect: 1, drop_concentration: 1, release_grapple: 4, move: 25 };

function playerIntent(RPG, c, state, stats) {
  if (state.pending) {
    const d = state.pending;
    const useful = d.options.filter((o) => o.id !== 'skip');
    const option = useful.length && c.chance(75) ? c.pick(useful) : c.pick(d.options);
    return { type: 'resolve', pid: d.pid, decisionId: d.id, choice: option.id };
  }
  const pid = RPG.combat.engine.current(state);
  const actions = RPG.combat.engine.legalActions(state, pid);
  for (const a of actions) {
    assert.ok(a.enabled ? a.reason === null : typeof a.reason === 'string' && a.reason.length > 0, a.id);
    assert.ok(a.label && a.intent && a.targeting, a.id);
    if (a.enabled && a.targeting.kind === 'creature') assert.ok(a.targeting.validTargets.length, a.id);
  }
  // Coerencia: acao desabilitada e alvo invalido sao recusados.
  if (c.chance(6)) {
    const off = actions.filter((a) => !a.enabled);
    if (off.length) {
      const a = c.pick(off);
      assert.equal(RPG.combat.engine.dispatch(state, a.intent, opts).ok, false, `${a.id} desabilitada foi aceita`);
    }
    const bad = actions.filter((a) => a.enabled && a.type === 'attack' && a.targeting.invalidTargets.length);
    if (bad.length) {
      const a = c.pick(bad);
      const x = c.pick(a.targeting.invalidTargets);
      assert.equal(RPG.combat.engine.dispatch(state, { ...a.intent, targetId: x.pid }, opts).ok, false, `${a.id} ${x.pid}`);
    }
  }
  const enabled = actions.filter((a) => a.enabled);
  const end = enabled.find((a) => a.type === 'end_turn');
  const turn = state.participants[pid].turn;
  const acted = !turn.action_available && turn.attacks_remaining === 0;
  let pool = [];
  for (const a of enabled) {
    let weight = WEIGHTS[a.type] === undefined ? 12 : WEIGHTS[a.type];
    if (a.group === 'attack' || a.group === 'magic') weight = 30;
    if (a.group === 'skill') weight = 25;
    if (a.type === 'dash' || a.type === 'dodge' || a.type === 'disengage') weight = 4;
    for (let i = 0; i < weight; i++) pool.push(a);
  }
  if (!pool.length || (acted && c.chance(35)) || c.chance(4)) return structuredClone(end.intent);
  const a = c.pick(pool);
  stats.actions.add(a.id.split(':').slice(0, 2).join(':').replace(/:pc_.*|:fx.*|:npc.*/, ''));
  return fill(c, state, a);
}

function invariants(state, context) {
  const taken = new Set();
  const moving = state.stack.some((f) => f.kind === 'move');
  for (const p of Object.values(state.participants)) {
    assert.ok(Number.isInteger(p.hp) && p.hp >= 0 && p.hp <= p.max_hp, `${context}: PV ${p.id} ${p.hp}/${p.max_hp}`);
    assert.ok(p.temp_hp >= 0, `${context}: PV temporarios`);
    assert.ok(['ok', 'unconscious', 'stable', 'dead', 'fled'].includes(p.status));
    for (const [key, r] of Object.entries(p.resources)) assert.ok(r.current >= 0 && r.current <= r.max, `${context}: recurso ${key} ${r.current}/${r.max}`);
    for (const i of p.inventory) assert.ok(i.quantity >= 0, `${context}: item ${i.inventory_id}`);
    assert.ok(p.x >= 0 && p.y >= 0 && p.x < state.map.width && p.y < state.map.height, `${context}: fora do mapa`);
    const cell = state.map.cells.find((k) => k.x === p.x && k.y === p.y);
    assert.ok(!cell || cell.terrain === 'difficult', `${context}: ${p.id} dentro de ${cell && cell.terrain}`);
    assert.ok(p.turn.movement_used >= 0 && p.death_saves.failures <= 3 && p.death_saves.successes <= 3);
    if (p.status === 'dead') assert.equal(p.hp, 0);
    if (p.concentration) {
      assert.ok(p.status === 'ok', `${context}: concentracao inconsciente`);
    }
    // Durante um movimento, quem se move pode estar de passagem no quadrado de um aliado.
    if (!moving && p.status !== 'dead' && p.status !== 'fled') {
      const k = `${p.x},${p.y}`;
      assert.ok(!taken.has(k), `${context}: sobreposicao em ${k}`);
      taken.add(k);
    }
  }
  if (state.status !== 'active') assert.equal(state.pending, null);
  if (state.status === 'active' && !state.pending) {
    assert.equal(state.stack.length, 0, `${context}: pilha parada sem decisao`);
    assert.equal(state.participants[state.order[state.turnIndex]].status, 'ok', `${context}: turno de quem nao age`);
  }
}

function fight(RPG, db, config, seed, stats) {
  const c = chooser(RPG, seed * 31 + 7);
  const started = RPG.combat.engine.start(config, db, { seed, now: NOW });
  assert.ok(started.ok, started.reason);
  let state = started.state;
  let steps = 0;
  // Condicoes sem fonte no encontro padrao, para exercitar Restauracao Menor e Toque Restaurador.
  for (const p of Object.values(state.participants)) {
    if (p.team === 'players' && c.chance(15)) {
      const id = c.pick(['poisoned', 'blinded', 'poisoned', 'stunned']);
      const expires = id === 'stunned' ? { when: 'start', pid: p.id, remaining: 2 } : null;
      if (id !== 'stunned') p.conditions.push({ id, source_pid: null, expires, data: {} });
    }
  }
  while (state.status === 'active') {
    const context = `semente ${seed}, passo ${steps}`;
    invariants(state, context);
    if (state.pending) stats.pending.add(state.pending.type);
    // Agarrao imposto de vez em quando (CD alta) para provocar testes falhos e escapes.
    const actor = state.participants[RPG.combat.engine.current(state)];
    if (!state.pending && actor.id === F && c.chance(15) && !actor.conditions.some((x) => x.id === 'grappled')) {
      const foe = Object.values(state.participants).find((p) => p.team === 'enemies' && p.status === 'ok'
        && RPG.combat.grid.distance(p, actor) <= 5);
      if (foe) actor.conditions.push({ id: 'grappled', source_pid: foe.id, expires: null, data: { dc: 19, reach: 5 } });
    }
    let intent = RPG.combat.ai.next(state);
    // Inimigos as vezes agarram ou derrubam, para os jogadores terem de escapar e levantar.
    if (intent && !state.pending && c.chance(12)) {
      const wrestle = RPG.combat.engine.legalActions(state, intent.pid)
        .filter((a) => a.enabled && ['unarmed:grapple', 'unarmed:shove_prone', 'unarmed:shove_push'].includes(a.id));
      if (wrestle.length) {
        const a = c.pick(wrestle);
        intent = { ...a.intent, targetId: c.pick(a.targeting.validTargets) };
      }
    }
    const fromAI = Boolean(intent);
    if (!intent) {
      const owner = state.pending ? state.pending.pid : RPG.combat.engine.current(state);
      assert.equal(state.participants[owner].controller, 'player', `${context}: IA sem intencao`);
      intent = playerIntent(RPG, c, state, stats);
      if (intent.type === 'resolve' && state.pending.type === 'on_hit') stats.actions.add(`smite:${intent.choice.split(':')[0]}`);
      if (intent.type === 'escape_grapple') stats.actions.add('escape_grapple');
    }
    const roundTrip = steps % 17 === 0 || (state.pending && c.chance(20));
    const frozen = roundTrip ? JSON.stringify(state) : null;
    const result = RPG.combat.engine.dispatch(state, intent, opts);
    assert.ok(result.ok, `${context}: ${fromAI ? 'IA' : 'jogador'} recusado: ${result.reason} ${JSON.stringify(intent)}\n${state.log.slice(-8).map((l) => l.text).join('\n')}`);
    if (roundTrip) {
      assert.equal(JSON.stringify(state), frozen, `${context}: entrada mutada`);
      const copy = RPG.combat.engine.dispatch(JSON.parse(frozen), intent, opts);
      assert.deepEqual(copy.state, result.state, `${context}: JSON muda o resultado`);
      assert.deepEqual(JSON.parse(JSON.stringify(result.state)), result.state, `${context}: estado nao serializavel`);
      state = JSON.parse(JSON.stringify(result.state)); // continua a partir do salvo
    } else {
      state = result.state;
    }
    stats.intents.add(intent.type);
    steps += 1;
    assert.ok(steps < MAX_STEPS, `semente ${seed}: combate nao termina (rodada ${state.round})\n${state.log.slice(-20).map((l) => l.text).join('\n')}`);
  }
  invariants(state, `semente ${seed}, fim`);
  const after = RPG.combat.engine.finish(state, db);
  for (const p of Object.values(state.participants)) {
    const row = after.characters.find((x) => x.id === p.id);
    assert.ok(row.current_hp >= 0 && row.current_hp <= p.sheet.hp.max);
  }
  assert.ok(after.character_inventory.every((i) => i.quantity > 0), `semente ${seed}: item com quantidade zero`);
  stats.results[state.status] = (stats.results[state.status] || 0) + 1;
  stats.rounds += state.round;
  stats.steps += steps;
  return { state, db: after };
}

const newStats = () => ({ pending: new Set(), intents: new Set(), actions: new Set(), results: {}, rounds: 0, steps: 0 });
const report = (name, n, s) => console.log(`${name}: ${n} combates, ${JSON.stringify(s.results)}, ${s.steps} intencoes, `
  + `media ${(s.rounds / n).toFixed(1)} rodadas\n  decisoes: ${[...s.pending].sort().join(', ')}\n  intencoes: ${[...s.intents].sort().join(', ')}`);

test('simulacao nivel 1 com fichas fixas', () => {
  const { RPG, db } = loadFixtures();
  const stats = newStats();
  const total = 100 * SCALE;
  for (let seed = 1; seed <= total; seed++) {
    fight(RPG, db, {
      map_id: 'ruined_courtyard',
      options: { npcPotion: ['auto', 'start', 'never'][seed % 3] },
      participants: [
        { character_id: P, team: 'players' }, { character_id: F, team: 'players' },
        { character_id: seed % 5 === 0 ? 'npc_orc_veteran' : 'npc_orc', team: 'enemies' },
      ],
    }, seed, stats);
  }
  report('nivel 1', total, stats);
});

// Banco com personagens em varios niveis, escolhas aleatorias, itens extras e inimigos adicionais.
function leveledDb(RPG, base, level, seed) {
  const c = chooser(RPG, seed * 13 + 5);
  const shuffle = (list) => {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = c.int(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  let db = structuredClone(base);
  const weapons = ['greataxe', 'maul', 'warhammer', 'shortsword', 'scimitar', 'dagger', 'glaive', 'handaxe'];
  for (const w of weapons) give(db, F, w, w === 'dagger' || w === 'handaxe' ? 2 : 1);
  give(db, F, 'potion_healing', 2);
  give(db, F, 'longbow');
  give(db, F, 'heavy_crossbow');
  give(db, F, 'bolts', 10);
  give(db, P, 'potion_healing', 1);
  give(db, P, 'potion_resistance_fire', 1);
  give(db, P, 'warhammer');
  give(db, P, 'holy_water', 1, { id: `${P}:extra_water` });
  const prefs = seed % 3 === 0 ? { fighting_style: ['two_weapon_fighting', 'great_weapon_fighting'] } : {};
  if (level > 1) {
    // Alterna entre escolhas preferidas (que cobrem as magias automatizadas) e aleatorias.
    const options = seed % 2 === 0 ? { prefs, shuffle } : { prefs };
    db = levelTo(RPG, db, F, level, options);
    db = levelTo(RPG, db, P, level, { prefs: {} });
  }
  // Garante maestrias variadas para o guerreiro.
  const mastery = db.character_choices.find((x) => x.character_id === F && x.type === 'weapon_mastery');
  if (mastery) mastery.value = shuffle(['greataxe', 'maul', 'warhammer', 'shortsword', 'scimitar', 'dagger', 'glaive', 'handaxe', 'greatsword', 'longbow']).slice(0, 6);
  // Orcs extras.
  for (const [id, source] of [['npc_orc_b', 'npc_orc'], ['npc_orc_c', 'npc_orc'], ['npc_veteran_b', 'npc_orc_veteran']]) {
    db.characters.push({ ...structuredClone(db.characters.find((x) => x.id === source)), id, name: `Reforço ${id}` });
    db.attributes.push({ ...structuredClone(db.attributes.find((x) => x.character_id === source)), id, character_id: id });
    for (const table of ['character_inventory', 'character_resources', 'character_skills']) {
      for (const row of db[table].filter((x) => x.character_id === source)) {
        db[table].push({ ...structuredClone(row), id: row.id.replace(source, id), character_id: id });
      }
    }
  }
  return db;
}

test('simulacao em varios niveis com o derive real', () => {
  const { RPG, db: base } = loadReal();
  const stats = newStats();
  const levels = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 13, 14, 15, 18, 19, 20];
  const perLevel = 8 * SCALE;
  let total = 0;
  levels.forEach((level, index) => {
    const db = leveledDb(RPG, base, level, index + 1);
    for (let i = 0; i < perLevel; i++) {
      const seed = level * 1000 + i + 1;
      const c = chooser(RPG, seed + 99);
      const foes = level < 3 ? [c.pick(['npc_orc', 'npc_orc', 'npc_orc_veteran'])]
        : level < 9 ? c.some(['npc_orc', 'npc_orc_veteran', 'npc_orc_b'], 3)
          : ['npc_orc_veteran', 'npc_veteran_b', 'npc_orc', 'npc_orc_b', 'npc_orc_c'].slice(0, 2 + c.int(4));
      const participants = [{ character_id: P, team: 'players' }, { character_id: F, team: 'players' }]
        .concat(foes.map((id) => ({ character_id: id, team: 'enemies' })));
      if (i % 2 === 1) { // comeco proximo, para exercitar corpo a corpo
        const spots = [[1, 8], [1, 9], [2, 8], [2, 9], [3, 8], [3, 9], [2, 7]];
        participants.forEach((p, k) => Object.assign(p, { x: spots[k][0], y: spots[k][1] }));
      }
      const db2 = structuredClone(db);
      // Alguns criaturas contam como mortos-vivos para exercitar bonus e protecoes.
      if (i % 4 === 3) db2.npc_templates.find((x) => x.id === 'orc_tough').creature_type = 'undead';
      fight(RPG, db2, { map_id: 'ruined_courtyard', participants }, seed, stats);
      total += 1;
    }
  });
  report('varios niveis', total, stats);
  console.log(`  acoes usadas: ${[...stats.actions].sort().join(', ')}`);
  for (const type of ['opportunity_attack', 'on_hit', 'heroic_inspiration', 'tactical_mind', 'indomitable',
    'relentless_endurance', 'mastery', 'combat_prowess', 'move_after', 'parry', 'knockout']) {
    assert.ok(stats.pending.has(type), `decisao ${type} nunca ocorreu`);
  }
  for (const type of ['escape_grapple', 'stabilize']) assert.ok(stats.intents.has(type), `intencao ${type} nunca ocorreu`);
});
