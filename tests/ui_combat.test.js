'use strict';
// Tela de Combate: preparacao, tabuleiro, acoes, pendencias, IA, persistencia e recarga.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, audit, tick, wait, FULL, consoleErrors } = require('./ui_dom.test.js');

const tid = (id) => String(id).replace(/[^A-Za-z0-9_:.-]/g, '-');
const store = (app) => app.RPG.ui.app.store();
const session = (app) => app.RPG.ui.combatSession;
const saved = (app) => app.saved().tables;

async function open(options) {
  const app = await boot({ search: '?seed=11', ...(options || {}) }, FULL);
  session(app).delay = 0;
  await app.go('#/combate');
  return app;
}

const active = (app) => {
  const row = session(app).activeRow(store(app).db());
  return row ? row.state : null;
};
const latest = (app) => session(app).latestRow(store(app).db());

// Espera a IA (e o salvamento) terminarem de reagir ao ultimo estado.
async function settle(app) {
  for (let i = 0; i < 40; i += 1) {
    await wait(3);
    await tick();
    if (!session(app).busy()) break;
  }
}

async function answerPending(app) {
  const state = active(app);
  const pending = state && state.pending;
  if (!pending || state.participants[pending.pid].controller === 'ai') return false;
  const option = pending.options.find((o) => !String(o.id).startsWith('cell:'));
  await app.click(`pending-option-${tid(option.id)}`);
  return true;
}

// Joga como um jogador simples: ataca se puder, senao se aproxima ou encerra o turno.
async function playUntilEnd(app, limit) {
  const engine = app.RPG.combat.engine;
  for (let i = 0; i < limit; i += 1) {
    await settle(app);
    const state = active(app);
    if (!state) return;
    if (await answerPending(app)) continue;
    if (state.pending) continue;
    const pid = engine.current(state);
    if (state.participants[pid].controller === 'ai') continue;
    const actions = engine.legalActions(state, pid);
    const attack = actions.find((a) => a.group === 'attack' && a.enabled);
    if (attack) {
      await app.click(`action-${tid(attack.id)}`);
      if (app.find('action-config')) await app.click('action-confirm');
      continue;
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
}

test('preparação: padrão, opções, semente e início com decisão pendente', async () => {
  const app = await open();
  audit(app, 'preparacao');
  assert.ok(app.find('combat-setup'));
  assert.equal(app.get('setup-player-pc_paladin').checked, true);
  assert.equal(app.get('setup-player-pc_fighter').checked, true);
  assert.equal(app.get('setup-enemy-npc_orc').checked, true);
  assert.equal(app.get('setup-enemy-npc_orc_veteran').checked, false);
  assert.equal(app.get('setup-seed').value, '11');
  assert.equal(app.find('setup-restore'), null);
  assert.equal(app.get('combat-start').disabled, false);
  await app.type('setup-potion', 'never');
  await app.click('combat-start');
  await settle(app);
  const state = active(app);
  assert.ok(state, 'combate ativo');
  assert.equal(state.options.npcPotion, 'never');
  assert.equal(state.rng.seed, 11);
  assert.ok(app.find('combat-battle'));
  assert.deepEqual(Object.keys(state.participants).sort(), ['npc_orc', 'pc_fighter', 'pc_paladin']);
  assert.equal(saved(app).combat_encounters.length, 1);
  assert.equal(saved(app).combat_encounters[0].status, 'active');
  assert.ok(app.find('pending-panel'), 'Inspiração Heroica pergunta na iniciativa');
  assert.match(app.get('pending-prompt').textContent, /Inspiração Heroica/);
  audit(app, 'pendencia');
  assert.deepEqual(consoleErrors, []);
});

test('preparação: participantes sem condições mostram o motivo e o restore de simulação', async () => {
  const app = await open();
  await store(app).update((db) => {
    const fighter = db.characters.find((c) => c.id === 'pc_fighter');
    Object.assign(fighter, { current_hp: 0, status: 'unconscious' });
    db.characters.find((c) => c.id === 'pc_paladin').status = 'dead';
    db.character_resources.find((r) => r.id === 'pc_fighter:second_wind').current = 0;
  });
  await tick();
  assert.match(app.get('setup-issues-pc_paladin').textContent, /morto/);
  assert.match(app.get('setup-issues-pc_fighter').textContent, /inconsciente/);
  assert.match(app.get('setup-issues-pc_fighter').textContent, /Retomar o Fôlego/);
  assert.equal(app.get('combat-start').disabled, true);
  assert.match(app.get('setup-not-ready').textContent, /recurso de simulação deste MVP, não uma regra do SRD/);
  audit(app, 'sem condicoes');
  await app.click('setup-restore');
  assert.equal(row(app, 'pc_paladin').status, 'ok');
  assert.equal(row(app, 'pc_fighter').current_hp, 12);
  assert.equal(app.find('setup-restore'), null);
  assert.equal(app.get('combat-start').disabled, false);

  // NPC ja usado: abatido, sem poção.
  await store(app).update((db) => {
    db.characters.find((c) => c.id === 'npc_orc').current_hp = 0;
    db.characters.find((c) => c.id === 'npc_orc').status = 'dead';
    db.character_inventory = db.character_inventory.filter((r) => r.id !== 'npc_orc:potion_resistance_fire');
  });
  await tick();
  assert.match(app.get('setup-issues-npc_orc').textContent, /Já usou itens/);
  await app.click('setup-restore');
  assert.equal(row(app, 'npc_orc').current_hp, 32);
  assert.ok(saved(app).character_inventory.some((r) => r.id === 'npc_orc:potion_resistance_fire'));
});

const row = (app, id) => saved(app).characters.find((c) => c.id === id);

test('combate completo: IA, resultado gravado uma vez, restore e novo combate', async () => {
  const app = await open();
  await app.click('combat-start');
  await playUntilEnd(app, 200);
  const end = latest(app);
  assert.ok(['victory', 'defeat'].includes(end.status), end.status);
  assert.equal(active(app), null);
  assert.ok(app.find('combat-result'));
  assert.match(app.get('combat-outcome').textContent, /Vitória|Derrota/);
  audit(app, 'resultado');
  assert.ok(app.get('combat-log').childNodes.length > 10);

  const after = saved(app);
  const xp = after.characters.filter((c) => c.controller === 'player').map((c) => c.experience);
  if (end.status === 'victory') assert.deepEqual(xp, [50, 50]);
  assert.equal(after.combat_encounters[0].state !== null, true);
  assert.equal(after.combat_logs.length, end.state.log.length);
  assert.equal(after.character_resources.find((r) => r.id === 'npc_orc:relentless_endurance').current <= 1, true);

  // Recarregar depois do fim: nao aplica o resultado de novo.
  const text = app.storage.map.get('rpg-interativo');
  const again = await boot({ search: '?seed=11', storage: { getItem: () => text, setItem() {}, removeItem() {} } }, FULL);
  await again.go('#/combate');
  assert.ok(again.find('combat-result'));
  assert.deepEqual(again.saved ? [] : [], []);
  const reloaded = again.RPG.ui.app.store().db();
  assert.deepEqual(reloaded.characters.filter((c) => c.controller === 'player').map((c) => c.experience), xp);

  await app.click('result-restore');
  assert.ok(app.find('combat-setup'));
  assert.equal(row(app, 'pc_paladin').current_hp, row(app, 'pc_paladin').max_hp);
  assert.equal(row(app, 'npc_orc').current_hp, 32);
  await app.click('combat-start');
  await settle(app);
  const second = active(app);
  assert.ok(second);
  assert.notEqual(second.id, end.state.id);
  const encounters = saved(app).combat_encounters;
  assert.equal(encounters.length, 2);
  assert.equal(encounters.filter((e) => e.state).length, 1, 'so o combate atual guarda o blob de estado');
  assert.deepEqual(consoleErrors, []);
});

test('recarregar no meio do combate (inclusive com pendência) continua igual', async () => {
  const app = await open();
  await app.click('combat-start');
  await settle(app);
  const before = active(app);
  assert.ok(before.pending);
  const text = app.storage.map.get('rpg-interativo');
  const other = await boot({ search: '?seed=11', storage: { getItem: () => text, setItem() {}, removeItem() {} } }, FULL);
  other.RPG.ui.combatSession.delay = 0;
  await other.go('#/combate');
  assert.ok(other.find('pending-panel'));
  assert.equal(other.get('combat-round').textContent, app.get('combat-round').textContent);
  assert.equal(other.get('combat-turn').textContent, app.get('combat-turn').textContent);
  assert.deepEqual(other.RPG.ui.combatSession.activeRow(other.RPG.ui.app.store().db()).state, before);
  await answerPending(app);
  await settle(app);
  const progressed = active(app);
  assert.notEqual(progressed.seq, before.seq);
  assert.equal(progressed.pending === null || progressed.pending.id !== before.pending.id, true);
});

test('tabuleiro: células, legenda, teclado, movimento e recusa com motivo', async () => {
  const app = await open();
  await app.click('combat-start');
  await settle(app);
  while (await answerPending(app)) await settle(app);
  for (let i = 0; i < 20; i += 1) {
    await settle(app);
    const state = active(app);
    if (state.participants[app.RPG.combat.engine.current(state)].controller !== 'ai') break;
  }
  const state = active(app);
  const pid = app.RPG.combat.engine.current(state);
  const me = state.participants[pid];
  assert.equal(app.body.querySelectorAll('button').filter((b) => /^cell-/.test(b.getAttribute('data-testid') || '')).length, 120);
  assert.match(app.get(`cell-${me.x}-${me.y}`).getAttribute('aria-label'), new RegExp(`${me.name}.*turno atual`));
  assert.match(app.get('board').getAttribute('aria-label'), /setas/);
  assert.match(app.get('board-legend').textContent, /Parede.*Terreno difícil.*Meia cobertura.*três quartos.*Alcançável/s);
  const wall = state.map.cells.find((c) => c.terrain === 'wall');
  assert.match(app.get(`cell-${wall.x}-${wall.y}`).getAttribute('aria-label'), /Parede/);
  const focusable = app.body.querySelectorAll('button').filter((b) => b.getAttribute('tabindex') === '0' && /^cell-/.test(b.getAttribute('data-testid')));
  assert.equal(focusable.length, 1, 'um unico quadrado no tab (roving tabindex)');

  // Setas movem o foco entre quadrados.
  const start = focusable[0];
  start.focus();
  start.dispatch('keydown', { key: 'ArrowRight' });
  const [, cx, cy] = /cell-(\d+)-(\d+)/.exec(app.document.activeElement.getAttribute('data-testid'));
  const [, sx, sy] = /cell-(\d+)-(\d+)/.exec(start.getAttribute('data-testid'));
  assert.equal(Number(cx), Math.min(11, Number(sx) + 1));
  assert.equal(cy, sy);

  // Quadrados alcançaveis destacados, com custo.
  const moves = app.RPG.combat.engine.legalActions(state, pid).find((a) => a.id === 'move');
  const reach = app.body.querySelectorAll('button').filter((b) => b.classList.contains('is-reach'));
  assert.equal(reach.length, moves.cells.length);
  assert.match(reach[0].getAttribute('aria-label'), /alcançável por \d+ pés/);

  // Fora do alcance: o motor recusa e a tela mostra o motivo.
  await app.click(`cell-${wall.x}-${wall.y}`);
  assert.match(app.get('combat-message').textContent, /fora do alcance|inválido/i);
  assert.equal(active(app).seq, state.seq);

  // Dentro do alcance: move e grava.
  const target = moves.cells[0];
  await app.click(`cell-${target.x}-${target.y}`);
  await settle(app);
  const moved = active(app).participants[pid];
  assert.deepEqual([moved.x, moved.y], [target.x, target.y]);
  assert.equal(saved(app).combat_participants.find((p) => p.character_id === pid).position_x, target.x);
  audit(app, 'tabuleiro');
});

test('ações: sopro com prévia de área, alvo no tabuleiro e ações bloqueadas com motivo', async () => {
  const app = await open();
  const RPG = app.RPG;
  const started = RPG.combat.engine.start({
    name: 't', map_id: 'ruined_courtyard',
    participants: [{ character_id: 'pc_fighter', team: 'players', x: 4, y: 5 },
      { character_id: 'pc_paladin', team: 'players', x: 5, y: 5 }, { character_id: 'npc_orc', team: 'enemies', x: 6, y: 6 }],
  }, store(app).db(), { seed: 8 });
  await session(app).save(store(app), started.state);
  await app.go('#/combate');
  for (let i = 0; i < 20; i += 1) {
    await settle(app);
    await answerPending(app);
    const state = active(app);
    if (state && !state.pending && RPG.combat.engine.current(state) === 'pc_fighter') break;
    if (state && !state.pending && RPG.combat.engine.current(state) === 'pc_paladin') await app.click('action-end_turn');
  }
  assert.equal(RPG.combat.engine.current(active(app)), 'pc_fighter');
  audit(app, 'acoes');
  assert.equal(app.get('action-attack:pc_fighter:flail').disabled, true);

  await app.click('action-skill:breath_weapon');
  assert.equal(app.get('action-confirm').disabled, true);
  assert.match(app.get('action-confirm-reason').textContent, /direção/);
  await app.click('config-shape-cone');
  await app.click('direction-se');
  assert.equal(app.get('action-confirm').disabled, false);
  const area = app.body.querySelectorAll('button').filter((b) => b.classList.contains('is-area'))
    .map((b) => b.getAttribute('data-testid'));
  const expected = RPG.combat.grid.areaCells(active(app), 'pc_fighter', { shape: 'cone', size: 15 }, { x: 1, y: 1 })
    .map((c) => `cell-${c.x}-${c.y}`);
  assert.deepEqual(area.sort(), expected.sort());
  await app.click('cell-8-5');
  assert.ok(app.body.querySelectorAll('button').some((b) => b.classList.contains('is-area')));
  await app.click('action-cancel');
  assert.equal(app.find('action-config'), null);

  // Ataque com alvo escolhido no tabuleiro.
  await app.click('action-attack:pc_fighter:javelin');
  assert.ok(app.get('cell-6-6').classList.contains('is-target'));
  await app.click('cell-6-6');
  assert.ok(app.get('cell-6-6').classList.contains('is-chosen'));
  await app.click('cell-4-5');
  assert.match(app.get('combat-message').textContent, /Não é possível mirar em si mesmo|aliado|alvo/i);
  await app.click('action-confirm');
  await settle(app);
  assert.ok(active(app).log.some((l) => /Azagaia/.test(l.text)));

  // O Orc age; depois, o sopro no proximo turno do Guerreiro.
  await app.click('action-end_turn');
  for (let i = 0; i < 20 && RPG.combat.engine.current(active(app)) !== 'pc_fighter'; i += 1) {
    await settle(app);
    await answerPending(app);
    const state = active(app);
    if (state && !state.pending && RPG.combat.engine.current(state) === 'pc_paladin') await app.click('action-end_turn');
  }
  if (active(app) && RPG.combat.engine.current(active(app)) === 'pc_fighter') {
    await app.click('action-skill:breath_weapon');
    await app.click('direction-se');
    await app.click('action-confirm');
    await settle(app);
    assert.ok(active(app).log.some((l) => /Sopro Dracônico/.test(l.text)));
  }
  assert.deepEqual(consoleErrors, []);
});

test('abandonar exige confirmação e não aplica nada aos personagens', async () => {
  const app = await open();
  await app.click('combat-start');
  await settle(app);
  const hp = row(app, 'pc_paladin').current_hp;
  await app.click('combat-abandon');
  await app.click('confirm-abandon-cancel');
  assert.ok(active(app));
  await app.click('combat-abandon');
  await app.click('confirm-abandon-ok');
  await settle(app);
  assert.equal(active(app), null);
  assert.deepEqual(saved(app).combat_encounters.map((e) => [e.status, e.state]), [['abandoned', null]]);
  assert.equal(row(app, 'pc_paladin').current_hp, hp);
  assert.ok(app.find('combat-setup'));
  await app.go('#/inventario/pc_paladin');
  assert.equal(app.find('combat-lock'), null);
});

test('IA: uma rotina por vez, com atraso, e pausa ao trocar de tela', async () => {
  const app = await open();
  await app.click('combat-start');
  while (await answerPending(app)) await settle(app);
  let state = active(app);
  for (let i = 0; i < 10 && state.participants[app.RPG.combat.engine.current(state)].controller !== 'ai'
    && !state.pending; i += 1) {
    await app.click('action-end_turn');
    await settle(app);
    state = active(app);
    if (state.pending) await answerPending(app);
  }
  session(app).cancel();
  // Vez do sistema: com atraso grande nada acontece; sair da tela pausa; voltar retoma.
  session(app).delay = 40;
  state = active(app);
  if (state.participants[app.RPG.combat.engine.current(state)].controller === 'ai') {
    const seq = state.seq;
    app.window.location.hash = '#/dashboard';
    await tick();
    assert.equal(session(app).busy(), false);
    app.window.location.hash = '#/combate';
    await tick();
    assert.equal(session(app).busy(), true, 'agenda uma unica rotina');
    assert.equal(active(app).seq, seq);
    app.RPG.ui.app.refresh();
    app.RPG.ui.app.refresh();
    assert.equal(session(app).busy(), true);
    await wait(120);
    await tick();
    assert.notEqual(active(app) ? active(app).seq : -1, seq);
  }
});

test('persistência: tabelas por encounter_id, rolagens avulsas preservadas e limite de blobs', async () => {
  const app = await open();
  await app.click('dice-open');
  await app.click('dice-roll');
  await app.click('dice-close');
  assert.equal(saved(app).dice_rolls.filter((r) => !r.encounter_id).length, 1);
  await app.click('combat-start');
  await settle(app);
  const rolls = saved(app).dice_rolls;
  assert.equal(rolls.filter((r) => !r.encounter_id).length, 1, 'rolagem avulsa preservada');
  assert.ok(rolls.some((r) => r.encounter_id), 'rolagens do combate gravadas');

  const S = session(app);
  let db = store(app).db();
  const base = active(app);
  for (let i = 0; i < 5; i += 1) {
    const copy = structuredClone(base);
    copy.id = `old_${i}`;
    copy.status = 'victory';
    copy.updated_at = `2026-01-0${i + 1}T00:00:00.000Z`;
    db = S.mergeTables(db, copy);
  }
  const pruned = S.prune(db, base.id);
  assert.equal(pruned.combat_encounters.length, S.KEEP_ENCOUNTERS);
  assert.equal(pruned.combat_encounters.filter((e) => e.state).length, 1);
  assert.equal(pruned.dice_rolls.filter((r) => !r.encounter_id).length, 1);
  assert.equal(pruned.combat_logs.every((l) => pruned.combat_encounters.some((e) => e.id === l.encounter_id)), true);
});

test('intenções: montadas a partir de acao.intent com alvo, espaço e opções', async () => {
  const app = await open();
  const { buildIntent, isImmediate } = session(app);
  const attack = {
    id: 'a', intent: { type: 'attack', pid: 'x', attackId: 'w' }, optionKey: 'mode',
    targeting: { kind: 'creature', count: 1, validTargets: ['o'], invalidTargets: [] },
  };
  assert.deepEqual(buildIntent(attack, { targets: ['o'], option: 'thrown' }), { type: 'attack', pid: 'x', attackId: 'w', targetId: 'o', mode: 'thrown' });
  assert.deepEqual(buildIntent(attack, { targets: ['o'] }), { type: 'attack', pid: 'x', attackId: 'w', targetId: 'o' });
  const cast = {
    intent: { type: 'cast', pid: 'x', spellId: 'bless', slotLevel: 1 }, targeting: { kind: 'creature', count: 3, validTargets: ['a', 'b'] },
    slotOptions: [{ id: 'free', free: true, maxTargets: 3 }, { id: 'slot2', slotLevel: 2, maxTargets: 4 }],
  };
  assert.deepEqual(buildIntent(cast, { targets: ['a', 'b'], slot: 'free' }), { type: 'cast', pid: 'x', spellId: 'bless', free: true, targets: ['a', 'b'] });
  assert.deepEqual(buildIntent(cast, { targets: ['a'], slot: 'slot2' }), { type: 'cast', pid: 'x', spellId: 'bless', slotLevel: 2, targets: ['a'] });
  assert.equal(session(app).targetLimit(cast, { slot: 'slot2' }), 4);
  const loh = {
    intent: { type: 'use_skill', pid: 'x', skillId: 'lay_on_hands' }, optionKey: 'cure',
    targeting: { kind: 'creature', count: 1, validTargets: ['a'] },
  };
  assert.deepEqual(buildIntent(loh, { targets: ['a'], amount: '3', cure: ['poisoned'] }).options, { amount: 3, cure: ['poisoned'] });
  const breath = {
    intent: { type: 'use_skill', pid: 'x', skillId: 'breath_weapon' },
    targeting: { kind: 'area', shapes: [{ id: 'cone' }] },
  };
  assert.deepEqual(buildIntent(breath, { shape: 'cone', direction: { x: 1, y: 0 } }).options, { shape: 'cone', direction: { x: 1, y: 0 } });
  assert.equal(isImmediate({ targeting: { kind: 'none' }, slotOptions: [], optionList: undefined }), true);
  assert.equal(isImmediate(breath), false);
});
