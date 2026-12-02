'use strict';
// Golpe de espada no combate: animação e som só apresentam o que o motor já decidiu.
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

// Guerreiro ao lado do orc (corpo a corpo) ou longe dele.
function scenario(at) {
  install();
  const RPG = load(FULL);
  const db = RPG.store.seed();
  let state = RPG.combat.engine.start({
    name: 'T', map_id: 'ruined_courtyard',
    participants: [
      { character_id: 'pc_fighter', team: 'players', x: at.me[0], y: at.me[1] },
      { character_id: 'npc_orc', team: 'enemies', x: at.orc[0], y: at.orc[1] },
    ],
  }, db, { seed: 3 }).state;
  while (state.pending) {
    const d = state.pending;
    state = RPG.combat.engine.dispatch(state, { type: 'resolve', pid: d.pid, decisionId: d.id, choice: d.options[0].id }).state;
  }
  const me = RPG.combat.engine.current(state);
  return { RPG, before: state, me };
}

function attack(env, predicate) {
  const action = env.RPG.combat.engine.legalActions(env.before, env.me).find((a) => a.group === 'attack' && a.enabled && predicate(a));
  assert.ok(action, 'ataque pedido não está disponível');
  const intent = { ...structuredClone(action.intent), targetId: action.targeting.validTargets[0] };
  return env.RPG.combat.engine.dispatch(env.before, intent);
}

test('golpe: corpo a corpo vira acerto, crítico ou erro conforme o evento do motor', () => {
  const env = scenario({ me: [5, 5], orc: [6, 5] });
  const result = attack(env, (a) => /greatsword|longsword/.test(a.id));
  const event = result.events.find((e) => e.type === 'attack');
  assert.equal(event.mode, 'melee');
  assert.equal(event.attackKind, 'melee');
  const fx = env.RPG.ui.slash.fromAttack(env.before, result);
  assert.equal(fx.outcome, event.hit ? (event.crit ? 'crit' : 'hit') : 'miss');
  assert.equal(fx.targetId, 'npc_orc');
  assert.deepEqual(fx.cell, { x: 6, y: 5 }, 'posição do alvo antes da ação');
});

test('golpe: arco, arremesso e resultados sem ataque não têm golpe de espada', () => {
  const env = scenario({ me: [5, 5], orc: [6, 5] });
  const bow = attack(env, (a) => /shortbow/.test(a.id));
  assert.equal(env.RPG.ui.slash.fromAttack(env.before, bow), null);
  const far = scenario({ me: [5, 5], orc: [7, 5] });
  const thrown = attack(far, (a) => /javelin|spear|shortbow/.test(a.id));
  assert.equal(far.RPG.ui.slash.fromAttack(far.before, thrown), null, 'arremesso a distância é ranged');
  const none = { ok: true, events: [{ type: 'move', pid: 'x', text: 'm' }] };
  assert.equal(env.RPG.ui.slash.fromAttack(env.before, none), null);
  assert.equal(env.RPG.ui.slash.fromAttack(env.before, { ok: false }), null);
  assert.equal(env.RPG.ui.slash.fromAttack(env.before, null), null);
});

test('golpe: sem navegador de verdade (testes) nada anima, nada soa e nada trava', async () => {
  const env = scenario({ me: [5, 5], orc: [6, 5] });
  const { slash } = env.RPG.ui;
  assert.equal(slash.enabled(), false);
  assert.equal(slash.supported(), false);
  await slash.swing({ outcome: 'hit', cell: { x: 1, y: 1 } });
  await slash.impact({ outcome: 'crit', cell: { x: 1, y: 1 } });
  await slash.attack({ outcome: 'miss', cell: { x: 1, y: 1 } });
});

test('som: sintetiza a pancada, o crítico, o corte e o erro com Web Audio (simulado) e respeita o botão', () => {
  const env = scenario({ me: [5, 5], orc: [6, 5] });
  const made = { osc: 0, noise: 0, started: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({ connect: (next) => next, ...{ gain: param(), frequency: param(), Q: { value: 0 } } });
  class FakeAudio {
    constructor() { this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; this.state = 'running'; }
    createGain() { return node(); }
    createBiquadFilter() { return node(); }
    createOscillator() { made.osc += 1; return { ...node(), type: '', start() { made.started += 1; }, stop() {} }; }
    createBuffer(_, length) { return { getChannelData: () => new Float32Array(length) }; }
    createBufferSource() { made.noise += 1; return { ...node(), start() { made.started += 1; }, stop() {} }; }
  }
  const store = new Map();
  globalThis.AudioContext = FakeAudio;
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  try {
    const { slash } = env.RPG.ui;
    assert.equal(slash.canSound(), true);
    assert.equal(slash.soundOn(), true);
    slash.swing({ outcome: 'hit', cell: { x: 1, y: 1 } });
    const afterSwing = { ...made };
    assert.ok(afterSwing.noise >= 1, 'o corte é ruído filtrado');
    slash.impact({ outcome: 'hit', cell: { x: 1, y: 1 } });
    const afterHit = { ...made };
    assert.ok(afterHit.osc > afterSwing.osc, 'a pancada e o tchin têm osciladores');
    slash.impact({ outcome: 'crit', cell: { x: 1, y: 1 } });
    assert.ok(made.osc - afterHit.osc > afterHit.osc - afterSwing.osc, 'crítico soa maior que o acerto');
    const beforeMiss = made.started;
    slash.impact({ outcome: 'miss', cell: { x: 1, y: 1 } });
    assert.ok(made.started > beforeMiss, 'o erro também faz um som curto');
    slash.setSound(false);
    assert.equal(slash.soundOn(), false);
    const muted = made.started;
    slash.swing({ outcome: 'hit', cell: { x: 1, y: 1 } });
    slash.impact({ outcome: 'hit', cell: { x: 1, y: 1 } });
    assert.equal(made.started, muted, 'com o som desligado, silêncio');
    slash.setSound(true);
    assert.equal(slash.soundOn(), true);
  } finally {
    delete globalThis.AudioContext;
    delete globalThis.localStorage;
  }
});

test('combate: o corte vem ao atacar, o impacto no resultado do d20, e o estado só depois dos dados', async () => {
  const app = await boot({ search: '?seed=11' }, FULL);
  session(app).delay = 0;
  await app.go('#/combate');
  await app.click('combat-start');
  const calls = [];
  const { slash, table } = app.RPG.ui;
  slash.swing = async (fx) => { calls.push(`swing:${fx.outcome}`); };
  slash.impact = async (fx) => { calls.push(`impact:${fx.outcome}`); };
  table.enabled = () => true; // a mesa 3D não roda no DOM de teste: só o fluxo importa
  const settle = async () => {
    for (let i = 0; i < 40 && session(app).busy(); i += 1) {
      await wait(3);
      await tick();
    }
  };
  let done = false;
  for (let i = 0; i < 80 && !done; i += 1) {
    await settle();
    const state = active(app);
    assert.ok(state, 'o combate acabou antes de haver um golpe');
    if (state.pending) {
      const d = state.pending;
      if (state.participants[d.pid].controller === 'ai') continue;
      await app.click(`pending-option-${tid(d.options.find((o) => !String(o.id).startsWith('cell:')).id)}`);
      if (app.find('combat-roll-skip')) {
        // o d20 desta resposta pede lançamento: o golpe so acompanha o resultado do ataque
        await app.click('combat-roll-skip');
      }
      continue;
    }
    const pid = app.RPG.combat.engine.current(state);
    if (state.participants[pid].controller === 'ai') continue;
    const actions = app.RPG.combat.engine.legalActions(state, pid);
    const melee = actions.find((a) => a.group === 'attack' && a.enabled && /greatsword|longsword/.test(a.id));
    if (melee && pid === 'pc_fighter') {
      const seq = state.seq;
      calls.length = 0;
      await app.click(`action-${tid(melee.id)}`);
      if (app.find('action-config')) await app.click('action-confirm');
      if (!app.find('combat-roll-throw')) {
        // decisão antes do ataque: responde e volta ao laço
        continue;
      }
      assert.equal(calls[0] && calls[0].split(':')[0], 'swing', `o corte vem ao atacar, antes dos dados (${pid}; ${(app.find('combat-roll-card') || {}).textContent})`);
      assert.equal(calls.filter((c) => c.startsWith('impact')).length, 0, 'o impacto espera o d20');
      assert.equal(active(app).seq, seq, 'o estado só é aplicado depois');
      await app.click('combat-roll-throw');
      assert.equal(calls.filter((c) => c.startsWith('impact')).length, 1, 'o impacto vem com o resultado do d20');
      while (app.find('combat-roll-throw')) await app.click('combat-roll-throw');
      await app.click('combat-roll-done');
      await settle();
      assert.ok(active(app).seq > seq);
      done = true;
      break;
    }
    const enemy = Object.values(state.participants).find((p) => p.team === 'enemies' && p.status === 'ok');
    const move = actions.find((a) => a.id === 'move' && a.enabled);
    if (move && enemy && pid === 'pc_fighter' && state.participants[pid].turn.movement_used === 0) {
      const dist = (c) => Math.max(Math.abs(c.x - enemy.x), Math.abs(c.y - enemy.y));
      const best = move.cells.slice().sort((a, b) => dist(a) - dist(b))[0];
      await app.click(`cell-${best.x}-${best.y}`);
      continue;
    }
    await app.click('action-end_turn');
  }
  assert.equal(done, true, 'nenhum ataque corpo a corpo do jogador foi feito');
});

test('combate: com a mesa desligada o corte e o impacto vêm em sequência antes de salvar', async () => {
  const app = await boot({ search: '?seed=11' }, FULL);
  session(app).delay = 0;
  await app.go('#/combate');
  await app.click('combat-start');
  const calls = [];
  const { slash } = app.RPG.ui;
  slash.swing = async (fx) => { calls.push(`swing:${fx.outcome}:${active(app).seq}`); };
  slash.impact = async (fx) => { calls.push(`impact:${fx.outcome}:${active(app).seq}`); };
  const settle = async () => {
    for (let i = 0; i < 40 && session(app).busy(); i += 1) {
      await wait(3);
      await tick();
    }
  };
  for (let i = 0; i < 80 && calls.length < 4; i += 1) {
    await settle();
    const state = active(app);
    if (!state) break;
    if (state.pending) {
      const d = state.pending;
      if (state.participants[d.pid].controller === 'ai') continue;
      await app.click(`pending-option-${tid(d.options.find((o) => !String(o.id).startsWith('cell:')).id)}`);
      continue;
    }
    const pid = app.RPG.combat.engine.current(state);
    if (state.participants[pid].controller === 'ai') continue;
    const actions = app.RPG.combat.engine.legalActions(state, pid);
    const melee = actions.find((a) => a.group === 'attack' && a.enabled && /greatsword|longsword/.test(a.id));
    if (melee) {
      await app.click(`action-${tid(melee.id)}`);
      if (app.find('action-config')) await app.click('action-confirm');
      continue;
    }
    const enemy = Object.values(state.participants).find((p) => p.team === 'enemies' && p.status === 'ok');
    const move = actions.find((a) => a.id === 'move' && a.enabled);
    if (move && enemy && state.participants[pid].turn.movement_used === 0) {
      const dist = (c) => Math.max(Math.abs(c.x - enemy.x), Math.abs(c.y - enemy.y));
      const best = move.cells.slice().sort((a, b) => dist(a) - dist(b))[0];
      await app.click(`cell-${best.x}-${best.y}`);
      continue;
    }
    await app.click('action-end_turn');
  }
  assert.ok(calls.length >= 2, 'houve ao menos um golpe');
  const first = calls.findIndex((c) => c.startsWith('swing'));
  assert.ok(first >= 0);
  assert.match(calls[first + 1], /^impact/, 'logo depois do corte vem o impacto');
  assert.equal(calls[first].split(':')[2], calls[first + 1].split(':')[2], 'o estado ainda não mudou entre o corte e o impacto');
});
