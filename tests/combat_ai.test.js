'use strict';
// IA dos NPCs (S-14) e opcao npcPotion.
const test = require('node:test');
const assert = require('node:assert/strict');
const { table, loadFixtures, NOW } = require('./fixtures/combat-helpers');

const F = 'pc_fighter';
const P = 'pc_paladin';
const O = 'npc_orc';
const V = 'npc_orc_veteran';
const next = (t) => t.RPG.combat.ai.next(t.state);

// Joga o turno inteiro da IA com um gerador semeado.
function playAI(t, seed = 3) {
  const rng = t.RPG.core.rng.seeded(seed);
  const intents = [];
  for (let i = 0; i < 20; i++) {
    const intent = next(t);
    if (!intent) break;
    const result = t.RPG.combat.engine.dispatch(t.state, intent, { rng, now: NOW });
    assert.ok(result.ok, `${result.reason} ${JSON.stringify(intent)}`);
    intents.push(intent);
    t.state = result.state;
    if (intent.type === 'end_turn') break;
  }
  return intents;
}

test('IA nao age no turno do jogador', () => {
  const t = table().start({ order: [F, O, P] });
  assert.equal(next(t), null);
});

test('IA escolhe o alvo mais proximo e, no empate, o de menos PV; ignora quem esta com 0 PV', () => {
  const t = table().start({ order: [O, F, P], at: { [O]: [2, 8], [F]: [1, 8], [P]: [1, 9] } });
  t.p(O).temp_hp = 2;
  assert.equal(next(t).targetId, P, 'paladino tem 11 PV, guerreiro 12');
  t.p(P).hp = 0;
  t.p(P).status = 'unconscious';
  assert.equal(next(t).targetId, F);
});

test('IA adjacente usa o Surto de Adrenalina e ataca com o machado', () => {
  const t = table().start({ order: [O, F, P], at: { [O]: [2, 8], [F]: [1, 8], [P]: [0, 0] } });
  const intents = playAI(t);
  assert.equal(intents[0].skillId, 'adrenaline_rush');
  assert.equal(intents[1].attackId, 'orc_tough_greataxe');
});

test('IA caminha ate o alvo quando o deslocamento basta', () => {
  const t = table().start({ order: [O, F, P], at: { [O]: [6, 9], [F]: [1, 9], [P]: [0, 0] } });
  const intents = playAI(t);
  assert.equal(intents[0].type, 'move');
  assert.ok(intents.some((i) => i.attackId === 'orc_tough_greataxe'));
});

test('IA usa a Disparada bonus quando so ela alcanca o alvo', () => {
  const t = table().start({ order: [O, F, P], at: { [O]: [10, 9], [F]: [1, 9], [P]: [0, 0] } });
  const intents = playAI(t);
  assert.equal(intents[0].skillId, 'adrenaline_rush');
  assert.ok(intents.some((i) => i.attackId === 'orc_tough_greataxe'));
});

test('IA arremessa azagaia quando nao alcanca em corpo a corpo', () => {
  const t = table().start({ order: [O, F, P], at: { [O]: [10, 9], [F]: [1, 9], [P]: [0, 0] } });
  t.p(O).resources.adrenaline_rush.current = 0;
  const intents = playAI(t);
  assert.ok(intents.some((i) => i.attackId === 'orc_tough_javelin' && i.mode === 'thrown'), JSON.stringify(intents));
});

test('IA levanta antes de agir', () => {
  const t = table().start({ order: [O, F, P], at: { [O]: [2, 8], [F]: [1, 8], [P]: [0, 0] } });
  t.p(O).conditions.push({ id: 'prone', source_pid: null, expires: null, data: {} });
  assert.equal(next(t).type, 'stand_up');
});

test('npcPotion auto: bebe a Pocao de Resistencia no primeiro turno depois de sofrer fogo', () => {
  const run = (options) => {
    const t = table().start({ order: [F, O, P], at: { [F]: [1, 8], [O]: [3, 8], [P]: [0, 0] }, options });
    t.do({ type: 'use_skill', pid: F, skillId: 'breath_weapon', options: { shape: 'cone', direction: { x: 1, y: 0 } } }, [4, 2]);
    t.end();
    return t;
  };
  const auto = run({ npcPotion: 'auto' });
  const intent = next(auto);
  assert.equal(intent.type, 'use_item');
  auto.do(intent);
  assert.ok(auto.effect(O, 'potion_resistance:fire'));
  const never = run({ npcPotion: 'never' });
  assert.notEqual(next(never).type, 'use_item');
  const before = table().start({ order: [O, F, P] });
  assert.notEqual(next(before).type, 'use_item', 'sem fogo, nao bebe');
});

test('Veterano: Multiataque com a besta quando longe e com a espada quando perto', () => {
  const far = table().start({ order: [V, F, P], at: { [V]: [11, 9], [F]: [0, 9], [P]: [0, 0] } });
  far.p(V).resources.adrenaline_rush.current = 0;
  const shots = playAI(far).filter((i) => i.type === 'attack');
  assert.equal(shots.length, 2);
  assert.ok(shots.every((i) => i.attackId === 'orc_veteran_heavy_crossbow'));
  const near = table().start({ order: [V, F, P], at: { [V]: [2, 8], [F]: [1, 8], [P]: [0, 0] } });
  const hits = playAI(near).filter((i) => i.type === 'attack');
  assert.ok(hits.length >= 1 && hits.every((i) => i.attackId === 'orc_veteran_greatsword'));
});

test('IA contra IA nunca gera intencao recusada e termina (50 combates)', () => {
  const { RPG, db } = loadFixtures((bank) => {
    bank[F].controller = 'ai';
    bank[P].controller = 'ai';
  });
  for (let seed = 1; seed <= 50; seed++) {
    const started = RPG.combat.engine.start({
      map_id: 'ruined_courtyard',
      participants: [
        { character_id: P, team: 'players' }, { character_id: F, team: 'players' },
        { character_id: seed % 2 ? O : V, team: 'enemies' },
      ],
    }, db, { seed, now: NOW });
    let state = started.state;
    let steps = 0;
    while (state.status === 'active') {
      const intent = RPG.combat.ai.next(state);
      assert.ok(intent, `sem intencao (seed ${seed})`);
      const result = RPG.combat.engine.dispatch(state, intent, { now: NOW });
      assert.ok(result.ok, `seed ${seed}: ${result.reason} ${JSON.stringify(intent)}`);
      state = result.state;
      assert.ok(++steps < 3000, `seed ${seed} nao termina`);
    }
  }
});
