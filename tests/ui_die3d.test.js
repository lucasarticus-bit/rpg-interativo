'use strict';
// Dados 3D: so mostram o valor que o motor sorteou; nunca decidem nada.
const test = require('node:test');
const assert = require('node:assert/strict');
const { install, load, boot, FULL } = require('./ui_dom.test.js');

function setup() {
  install();
  return load(['core', 'ui']);
}

const faces = (el) => el.childNodes[0].childNodes;

test('die3d: cada dado nasce com o valor recebido e o numero certo de faces', () => {
  const RPG = setup();
  const wanted = { 4: 8, 6: 6, 8: 8, 10: 10, 12: 12, 20: 20 };
  for (const [sides, count] of Object.entries(wanted)) {
    const el = RPG.ui.die3d.create(Number(sides), Number(sides), { animate: false });
    assert.equal(el.childNodes[0].getAttribute('data-face'), String(sides));
    assert.equal(faces(el).length, count);
    assert.match(el.getAttribute('class'), new RegExp(`die3d-d${sides}`));
  }
  // d6 escreve o numero em cada face; os demais usam contador de CSS.
  const d6 = RPG.ui.die3d.create(6, 3, { animate: false });
  assert.deepEqual(faces(d6).map((f) => f.textContent), ['1', '2', '3', '4', '5', '6']);
});

test('die3d: palco ignora dados sem faces, valores invalidos e excesso de dados', () => {
  const RPG = setup();
  const { stage } = RPG.ui.die3d;
  assert.equal(stage([3, 4]), null, 'numeros soltos nao tem lados');
  assert.equal(stage([{ sides: 20, value: 21 }, { sides: 7, value: 3 }]), null);
  assert.equal(stage(Array.from({ length: 9 }, () => ({ sides: 6, value: 2 }))), null, 'mais de 8 dados: so a lista');
  const ok = stage([{ sides: 20, value: 20 }, { sides: 20, value: 7, dropped: true }, { sides: 6, value: 4 }]);
  assert.equal(ok.childNodes.length, 3);
  assert.equal(ok.getAttribute('aria-hidden'), 'true', 'a lista textual e quem informa o resultado');
  assert.deepEqual(ok.childNodes.map((d) => d.childNodes[0].getAttribute('data-face')), ['20', '7', '4']);
  assert.match(ok.childNodes[0].getAttribute('class'), /is-natural-20/);
  assert.match(ok.childNodes[1].getAttribute('class'), /is-dropped/);
});

test('rolador: o dado 3D mostra exatamente o resultado do motor', async () => {
  const app = await boot({ search: '?seed=11' }, FULL);
  await app.click('dice-open');
  await app.click('dice-count-plus');
  await app.click('dice-roll');
  const stage = app.get('dice-stage');
  const shown = stage.childNodes.map((d) => Number(d.childNodes[0].getAttribute('data-face')));
  const rolled = app.saved().tables.dice_rolls.at(-1);
  const values = (rolled.dice.map ? rolled.dice : []).map((d) => (typeof d === 'number' ? d : d.value));
  assert.deepEqual(shown, values);
  assert.equal(shown.length, 2);
});

test('mesa de dados: notacao com os valores do motor; d4 e excesso de dados ficam de fora', () => {
  const RPG = setup();
  const { plan } = RPG.ui.table;
  assert.deepEqual(plan([{ sides: 20, value: 17 }, { sides: 6, value: 4 }, { sides: 10, value: 10 }]),
    { notation: '1d20+1d6+1d10@17,4,10' });
  assert.equal(plan([{ sides: 4, value: 3 }]), null, 'a biblioteca nao fixa o valor do d4');
  assert.equal(plan([{ sides: 20, value: 17 }, { sides: 4, value: 1 }]), null, 'um d4 leva a rolagem toda ao dado simples');
  assert.equal(plan(Array.from({ length: 13 }, () => ({ sides: 6, value: 2 }))), null);
  assert.equal(plan([{ sides: 20, value: 21 }]), null);
  assert.equal(plan([5]), null, 'numero solto nao tem dado');
});

test('mesa de dados: sem a biblioteca embutida (testes) o app usa o dado simples e nada muda', async () => {
  const app = await boot({ search: '?seed=3' }, FULL);
  assert.equal(app.RPG.ui.table.supported(), false);
  assert.equal(app.RPG.ui.table.available([{ sides: 20, value: 10 }]), false);
  await app.click('dice-open');
  assert.equal(app.find('dice-table-toggle'), null, 'sem mesa, sem opcao inutil na tela');
  await app.click('dice-roll');
  assert.equal(app.find('dice-pending'), null);
  assert.ok(app.get('dice-stage'));
  assert.ok(app.get('dice-total'));
});
