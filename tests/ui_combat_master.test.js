'use strict';
// Modo mestre: o usuario controla todos os combatentes, inclusive o NPC; o sistema nao joga.
const test = require('node:test');
const assert = require('node:assert/strict');
const { install, load, boot, tick, wait, FULL } = require('./ui_dom.test.js');

const tid = (id) => String(id).replace(/[^A-Za-z0-9_:.-]/g, '-');
const store = (app) => app.RPG.ui.app.store();
const session = (app) => app.RPG.ui.combatSession;
const active = (app) => {
  const row = session(app).activeRow(store(app).db());
  return row ? row.state : null;
};

function startEngine(options) {
  install();
  const RPG = load(FULL);
  const db = RPG.store.seed();
  const result = RPG.combat.engine.start({
    name: 'T', map_id: 'ruined_courtyard',
    participants: [
      { character_id: 'pc_fighter', team: 'players', x: 5, y: 5 },
      { character_id: 'npc_orc', team: 'enemies', x: 6, y: 5 },
    ],
    options,
  }, db, { seed: 3 });
  let state = result.state;
  const answer = () => {
    while (state.pending) {
      const d = state.pending;
      state = RPG.combat.engine.dispatch(state, { type: 'resolve', pid: d.pid, decisionId: d.id, choice: d.options[0].id }).state;
    }
  };
  answer();
  return { RPG, db, get state() { return state; }, set state(v) { state = v; }, answer };
}

// Passa as vezes ate chegar ao orc.
function toOrcTurn(env) {
  const { engine } = env.RPG.combat;
  for (let i = 0; i < 12 && engine.current(env.state) !== 'npc_orc'; i += 1) {
    const me = engine.current(env.state);
    env.state = engine.dispatch(env.state, { type: 'end_turn', pid: me }).state;
    env.answer();
  }
  assert.equal(engine.current(env.state), 'npc_orc');
}

test('motor: sem modo mestre o sistema joga o NPC; com o modo, a IA nunca devolve intenção', () => {
  const normal = startEngine({ npcPotion: 'never' });
  toOrcTurn(normal);
  assert.ok(normal.RPG.combat.ai.next(normal.state), 'o sistema joga o orc');
  assert.equal(normal.state.options.master, false);

  const master = startEngine({ npcPotion: 'never', master: true });
  toOrcTurn(master);
  assert.equal(master.state.options.master, true);
  assert.equal(master.RPG.combat.ai.next(master.state), null, 'modo mestre: ninguem e do sistema');
});

test('motor: no modo mestre o NPC age pelas mesmas ações legais, com as regras de sempre', () => {
  const env = startEngine({ master: true });
  toOrcTurn(env);
  const { engine } = env.RPG.combat;
  const attack = engine.legalActions(env.state, 'npc_orc').find((a) => a.group === 'attack' && a.enabled);
  assert.ok(attack, 'o orc tem ataque disponível ao lado do guerreiro');
  const intent = { ...structuredClone(attack.intent), targetId: attack.targeting.validTargets[0] };
  const result = engine.dispatch(env.state, intent);
  assert.ok(result.ok, result.reason);
  assert.ok(result.state.rolls.length > env.state.rolls.length, 'o motor rolou os dados do NPC');
});

test('interface: alternar jogador/mestre na preparação e jogar o turno do NPC manualmente', async () => {
  const app = await boot({ search: '?seed=11' }, FULL);
  session(app).delay = 0;
  await app.go('#/combate');
  assert.equal(app.get('setup-mode-player').checked, true, 'padrão: jogar como jogador');
  assert.equal(app.get('setup-mode-master').checked, false);
  const radio = app.get('setup-mode-master');
  radio.checked = true;
  radio.dispatch('change');
  await tick();
  assert.equal(app.get('setup-mode-master').checked, true);
  assert.ok(app.find('setup-potion-master'), 'avisa que a poção automática não vale no modo mestre');
  await app.click('combat-start');
  assert.ok(app.find('combat-master'), 'mostra que é o modo mestre');
  assert.equal(active(app).options.master, true);

  // Percorre as vezes sem a IA: o orc so age quando a pessoa o manda.
  const { engine } = app.RPG.combat;
  let sawOrcTurn = false;
  for (let i = 0; i < 30 && !sawOrcTurn; i += 1) {
    await wait(3);
    await tick();
    assert.equal(session(app).busy(), false, 'nenhuma rotina do sistema no modo mestre');
    const state = active(app);
    assert.ok(state);
    if (state.pending) {
      const d = state.pending;
      const option = d.options.find((o) => !String(o.id).startsWith('cell:'));
      await app.click(`pending-option-${tid(option.id)}`);
      continue;
    }
    const pid = engine.current(state);
    if (pid === 'npc_orc') {
      sawOrcTurn = true;
      assert.equal(app.find('combat-waiting'), null, 'não espera o sistema');
      assert.ok(app.find('action-end_turn'), 'as ações do orc aparecem para o mestre');
      assert.equal(app.find('combat-ai'), null);
      const seq = state.seq;
      await app.click('action-end_turn');
      assert.ok(active(app).seq > seq, 'o orc encerrou o turno por ordem do mestre');
      break;
    }
    await app.click('action-end_turn');
  }
  assert.equal(sawOrcTurn, true);
});

test('interface: o padrão continua com o sistema jogando o oponente', async () => {
  const app = await boot({ search: '?seed=11' }, FULL);
  session(app).delay = 0;
  await app.go('#/combate');
  await app.click('combat-start');
  assert.equal(app.find('combat-master'), null);
  assert.equal(active(app).options.master, false);
});

test('lançamento: no modo mestre os dados do NPC também pedem lançamento', () => {
  const env = startEngine({ master: true, npcPotion: 'never' });
  install();
  const RPG = load(FULL);
  toOrcTurn(env);
  const { engine } = env.RPG.combat;
  const attack = engine.legalActions(env.state, 'npc_orc').find((a) => a.group === 'attack' && a.enabled);
  const result = engine.dispatch(env.state, { ...structuredClone(attack.intent), targetId: attack.targeting.validTargets[0] });
  const planned = RPG.ui.combatRoll.plan(env.state, result);
  assert.ok(planned && planned.steps.length >= 1, 'mestre lança o ataque do orc');
  // Sem o modo mestre, o mesmo ataque do orc e do sistema e nao pede lancamento.
  const normal = startEngine({ npcPotion: 'never' });
  toOrcTurn(normal);
  const a2 = normal.RPG.combat.engine.legalActions(normal.state, 'npc_orc').find((a) => a.group === 'attack' && a.enabled);
  const r2 = normal.RPG.combat.engine.dispatch(normal.state, { ...structuredClone(a2.intent), targetId: a2.targeting.validTargets[0] });
  assert.equal(RPG.ui.combatRoll.plan(normal.state, r2), null);
});
