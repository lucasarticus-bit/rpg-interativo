'use strict';
// Apoio aos testes de combate: carrega o motor com fichas fixas (ou o derive real) e dados roteirizados.
const assert = require('node:assert/strict');
const { loadRPG } = require('../helpers/load');
const sheets = require('./sheets.json');

const NOW = () => '2026-01-01T00:00:00.000Z';

// Fichas fixas no formato exato da Ficha (nivel 1, S-31). patch(fichas) altera copias.
function loadFixtures(patch) {
  const RPG = loadRPG();
  const bank = structuredClone(sheets);
  if (patch) patch(bank, RPG);
  RPG.character = { derive: (id) => structuredClone(bank[id]) };
  const db = structuredClone(RPG.data);
  for (const id of Object.keys(bank)) {
    if (!db.characters.some((c) => c.id === id)) db.characters.push({ ...db.characters[0], id });
  }
  return { RPG, db, bank };
}

// Modulo de personagem real.
function loadReal() {
  const RPG = loadRPG();
  return { RPG, db: RPG.store.seed() };
}

const DEFAULT_SPOTS = {
  pc_paladin: { x: 1, y: 0 }, pc_fighter: { x: 1, y: 9 }, npc_orc: { x: 10, y: 0 }, npc_orc_veteran: { x: 10, y: 9 },
};

class Table {
  constructor(RPG, db) {
    this.RPG = RPG;
    this.db = db;
    this.state = null;
    this.events = [];
  }

  // order: participantes na ordem de iniciativa desejada. at: posicoes { id: [x, y] }.
  start({ order = ['pc_fighter', 'pc_paladin', 'npc_orc'], at = {}, options, mapId = 'ruined_courtyard', extra, inspiration = false } = {}) {
    const participants = order.map((id) => {
      const spot = at[id] ? { x: at[id][0], y: at[id][1] } : DEFAULT_SPOTS[id];
      return { character_id: id, team: id.startsWith('npc') ? 'enemies' : 'players', ...(spot || {}) };
    });
    // Um d20 por participante (dois com vantagem), do maior para o menor, para fixar a ordem.
    const faces = order.flatMap((id, i) => {
      const { initiative } = this.RPG.character.derive(id, this.db);
      const face = 20 - i * 6;
      return Boolean(initiative.advantage) !== Boolean(initiative.disadvantage) ? [face, face] : [face];
    });
    const rng = this.RPG.core.rng.scripted(faces);
    let result = this.RPG.combat.engine.start(
      { name: 'Teste', map_id: mapId, participants, options, ...(extra || {}) }, this.db, { rng, now: NOW },
    );
    assert.ok(result.ok, result.reason);
    while (result.state.pending && ['heroic_inspiration', 'initiative_tie'].includes(result.state.pending.type)
      && result.state.round === 0) {
      const d = result.state.pending;
      result = this.RPG.combat.engine.dispatch(result.state,
        { type: 'resolve', pid: d.pid, decisionId: d.id, choice: d.options[0].id }, { rng, now: NOW });
      assert.ok(result.ok, result.reason);
    }
    this.state = result.state;
    if (!inspiration) {
      for (const p of Object.values(this.state.participants)) {
        if (p.resources.heroic_inspiration) p.resources.heroic_inspiration.current = 0;
      }
    }
    assert.equal(this.RPG.combat.engine.current(this.state), order[0]);
    return this;
  }

  p(id) { return this.state.participants[id]; }
  get pending() { return this.state.pending; }

  place(id, x, y) { Object.assign(this.p(id), { x, y }); return this; }

  // Executa uma intencao com os valores de dado dados; exige que todos sejam usados.
  do(intent, dice = []) {
    const rng = this.RPG.core.rng.scripted(dice);
    const before = JSON.stringify(this.state);
    const result = this.RPG.combat.engine.dispatch(this.state, intent, { rng, now: NOW });
    assert.ok(result.ok, `${result.reason} (${JSON.stringify(intent)})`);
    assert.equal(JSON.stringify(this.state), before, 'dispatch nao pode mutar o estado recebido');
    assert.equal(rng.remaining(), 0, `sobraram dados em ${JSON.stringify(intent)}\n${this.tail(result.state)}`);
    this.state = result.state;
    this.events = result.events;
    return this;
  }

  refuse(intent, pattern) {
    const result = this.RPG.combat.engine.dispatch(this.state, intent, { rng: this.RPG.core.rng.scripted([]), now: NOW });
    assert.equal(result.ok, false, `deveria recusar ${JSON.stringify(intent)}`);
    assert.equal(typeof result.reason, 'string');
    if (pattern) assert.match(result.reason, pattern);
    assert.equal(result.state, this.state);
    return result.reason;
  }

  resolve(choice, dice = [], data) {
    const d = this.state.pending;
    assert.ok(d, `nao ha decisao pendente (${choice})\n${this.tail()}`);
    return this.do({ type: 'resolve', pid: d.pid, decisionId: d.id, choice, data }, dice);
  }

  expectPending(type, pid) {
    assert.ok(this.state.pending, `esperava pendencia ${type}\n${this.tail()}`);
    assert.equal(this.state.pending.type, type, this.tail());
    if (pid) assert.equal(this.state.pending.pid, pid);
    return this.state.pending;
  }

  end(dice = []) {
    return this.do({ type: 'end_turn', pid: this.current() }, dice);
  }

  current() { return this.RPG.combat.engine.current(this.state); }

  actions(pid = this.current()) { return this.RPG.combat.engine.legalActions(this.state, pid); }

  action(id, pid) {
    const found = this.actions(pid).find((a) => a.id === id);
    assert.ok(found, `acao ${id} nao listada: ${this.actions(pid).map((a) => a.id).join(', ')}`);
    return found;
  }

  has(pid, condition) { return this.p(pid).conditions.some((c) => c.id === condition); }
  effect(pid, key) { return this.p(pid).effects.find((e) => e.key === key) || null; }
  logged(pattern) { return this.state.log.some((l) => pattern.test(l.text)); }
  tail(state = this.state, n = 12) { return state.log.slice(-n).map((l) => l.text).join('\n'); }
}

function table(patch) {
  const { RPG, db, bank } = loadFixtures(patch);
  const t = new Table(RPG, db);
  t.bank = bank;
  return t;
}

function realTable(prepare) {
  const loaded = loadReal();
  if (prepare) loaded.db = prepare(loaded.RPG, loaded.db) || loaded.db;
  return new Table(loaded.RPG, loaded.db);
}

module.exports = { loadFixtures, loadReal, table, realTable, Table, NOW };
