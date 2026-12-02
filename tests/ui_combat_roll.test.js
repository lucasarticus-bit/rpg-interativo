'use strict';
// Lancamento dos dados no combate: o motor decide, a pessoa lanca, so entao o resultado vai ao tabuleiro.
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

// Estado com o guerreiro ao lado do orc, na vez do guerreiro, e o ataque ja despachado.
function attackScenario() {
  install();
  const RPG = load(FULL);
  const db = RPG.store.seed();
  const started = RPG.combat.engine.start({
    name: 'T', map_id: 'ruined_courtyard',
    participants: [
      { character_id: 'pc_fighter', team: 'players', x: 5, y: 5 },
      { character_id: 'npc_orc', team: 'enemies', x: 6, y: 5 },
    ],
  }, db, { seed: 3 });
  let state = started.state;
  while (state.pending) {
    const d = state.pending;
    state = RPG.combat.engine.dispatch(state, { type: 'resolve', pid: d.pid, decisionId: d.id, choice: d.options[0].id }).state;
  }
  const me = RPG.combat.engine.current(state);
  const action = RPG.combat.engine.legalActions(state, me).find((a) => a.group === 'attack' && a.enabled);
  const intent = { ...structuredClone(action.intent), targetId: action.targeting.validTargets[0] };
  return { RPG, before: state, result: RPG.combat.engine.dispatch(state, intent) };
}

test('plano: acerto e dano saem das rolagens que o motor gravou, na ordem', () => {
  const { RPG, before, result } = attackScenario();
  assert.ok(result.ok);
  const planned = RPG.ui.combatRoll.plan(before, result);
  const fresh = result.state.rolls.slice(before.rolls.length);
  assert.equal(planned.steps[0].id, 'attack');
  assert.deepEqual(planned.steps[0].dice, fresh[0].dice, 'o d20 e exatamente o que o motor rolou');
  const attackEvent = result.events.find((e) => e.hit !== undefined);
  assert.equal(planned.steps[0].text, attackEvent.text);
  if (attackEvent.hit) {
    assert.equal(planned.steps[1].id, 'damage');
    assert.deepEqual(planned.steps[1].dice, fresh.slice(1).flatMap((r) => r.dice));
    assert.match(planned.steps[1].text, /dano/);
  } else {
    assert.equal(planned.steps.length, 1, 'errou: nao ha dano para lancar');
  }
  assert.match(planned.title, /ataque/);
});

test('plano: rolagens de quem e do sistema e acoes sem dados nao pedem lancamento', () => {
  install();
  const RPG = load(FULL);
  const ai = {
    state: { rolls: [{ pid: 'o', context: 'ataque', dice: [{ sides: 20, value: 5 }] }], participants: { o: { controller: 'ai', name: 'Orc' } } },
    events: [],
  };
  assert.equal(RPG.ui.combatRoll.plan({ rolls: [] }, ai), null);
  const none = { state: { rolls: [], participants: {} }, events: [] };
  assert.equal(RPG.ui.combatRoll.plan({ rolls: [] }, none), null);
});

test('lançamento: botão por etapa, resultado só depois de lançar e "continuar" resolve', async () => {
  const app = await boot({ search: '?seed=1' }, FULL);
  const { combatRoll } = app.RPG.ui;
  const planned = {
    title: 'Teste: ataque',
    steps: [
      { id: 'attack', chip: 'Acerto', label: 'Lançar o d20 de ataque', dice: [{ sides: 20, value: 14, sign: 1 }], text: 'Acertou.' },
      { id: 'damage', chip: 'Dano', label: 'Lançar o dano (1d8)', dice: [{ sides: 8, value: 6, sign: 1 }], text: 'Dano 6.' },
    ],
  };
  let finished = false;
  const running = combatRoll.run(planned).then(() => { finished = true; });
  await tick();
  assert.equal(combatRoll.busy(), true);
  assert.equal(app.find('combat-roll-result'), null, 'o resultado só aparece depois de lançar');
  assert.match(app.get('combat-roll-throw').textContent, /d20/);
  await app.click('combat-roll-throw');
  assert.equal(app.get('combat-roll-result').textContent, 'Acertou.');
  assert.ok(app.get('combat-roll-stage'), 'sem a mesa de dados, mostra o dado simples');
  await app.click('combat-roll-throw'); // a proxima etapa lanca direto
  assert.equal(app.get('combat-roll-result').textContent, 'Dano 6.');
  assert.equal(finished, false);
  await app.click('combat-roll-done');
  await running;
  assert.equal(finished, true);
  assert.equal(combatRoll.busy(), false);
});

test('lançamento: pular animação libera na hora', async () => {
  const app = await boot({ search: '?seed=1' }, FULL);
  const running = app.RPG.ui.combatRoll.run({
    title: 'Teste',
    steps: [{ id: 'roll', chip: 'Rolagem', label: 'Lançar 1d6', dice: [{ sides: 6, value: 2, sign: 1 }], text: 'Total: 2.' }],
  });
  await tick();
  await app.click('combat-roll-skip');
  await running;
  assert.equal(app.RPG.ui.combatRoll.busy(), false);
});

test('combate: o ataque só vai ao tabuleiro depois dos dados lançados', async () => {
  const app = await boot({ search: '?seed=11' }, FULL);
  session(app).delay = 0;
  await app.go('#/combate');
  await app.click('combat-start');
  app.RPG.ui.table.enabled = () => true; // a mesa 3D nao roda no DOM de teste: so o fluxo importa
  const settle = async () => {
    for (let i = 0; i < 40 && session(app).busy(); i += 1) {
      await wait(3);
      await tick();
    }
  };
  let launched = false;
  for (let i = 0; i < 80 && !launched; i += 1) {
    await settle();
    const state = active(app);
    assert.ok(state, 'o combate acabou antes de haver um ataque do jogador');
    if (state.pending) {
      const d = state.pending;
      if (state.participants[d.pid].controller === 'ai') continue;
      await app.click(`pending-option-${tid(d.options.find((o) => !String(o.id).startsWith('cell:')).id)}`);
      if (app.find('combat-roll-skip')) await app.click('combat-roll-skip');
      continue;
    }
    const pid = app.RPG.combat.engine.current(state);
    if (state.participants[pid].controller === 'ai') continue;
    const actions = app.RPG.combat.engine.legalActions(state, pid);
    const attack = actions.find((a) => a.group === 'attack' && a.enabled);
    if (attack) {
      const seq = state.seq;
      await app.click(`action-${tid(attack.id)}`);
      if (app.find('action-config')) await app.click('action-confirm');
      assert.ok(app.find('combat-roll-throw'), 'pede para lançar');
      assert.equal(active(app).seq, seq, 'o estado ainda é o de antes do ataque');
      await app.click('combat-roll-throw');
      while (app.find('combat-roll-throw')) await app.click('combat-roll-throw');
      assert.equal(active(app).seq, seq, 'ainda não aplicou antes de continuar');
      await app.click('combat-roll-done');
      await settle();
      assert.ok(active(app).seq > seq, 'depois de continuar o ataque foi aplicado');
      launched = true;
      break;
    }
    const move = actions.find((a) => a.id === 'move' && a.enabled);
    const enemy = Object.values(state.participants).find((p) => p.team === 'enemies' && p.status === 'ok');
    if (move && state.participants[pid].turn.movement_used === 0 && enemy) {
      const dist = (c) => Math.max(Math.abs(c.x - enemy.x), Math.abs(c.y - enemy.y));
      const best = move.cells.slice().sort((a, b) => dist(a) - dist(b))[0];
      await app.click(`cell-${best.x}-${best.y}`);
      continue;
    }
    await app.click('action-end_turn');
  }
  assert.equal(launched, true, 'nenhum ataque do jogador foi feito');
});
