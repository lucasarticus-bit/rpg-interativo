'use strict';
// Teste de fumaca da interface sobre o DOM minimo de ui_dom.test.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, audit, tick, fakeStorage, FULL, consoleErrors } = require('./ui_dom.test.js');

const ROUTES = ['dashboard', 'personagens', 'ficha', 'habilidades', 'magias', 'inventario', 'combate', 'progressao', 'midia'];

test('inicia, mostra a atribuicao e percorre as 8 rotas', async () => {
  const app = await boot();
  const attribution = app.RPG.data.meta.find((m) => m.id === 'attribution').value;
  assert.equal(app.get('attribution').textContent, attribution);
  assert.equal(app.get('save-status').textContent, 'Salvo');
  for (const name of ROUTES) {
    await app.click(`nav-${name}`);
    assert.ok(app.find(`view-${name}`), name);
    assert.equal(app.find('view-error'), null, name);
    assert.ok(app.get('page-title').textContent);
    assert.equal(app.get(`nav-${name}`).getAttribute('aria-current'), 'page');
    assert.match(app.document.title, /compatível com 5E/);
    audit(app, name);
  }
  assert.deepEqual(consoleErrors, []);
});

test('rotas com id: personagem padrao, troca, inexistente e rota desconhecida', async () => {
  const app = await boot({ hash: '#/ficha' });
  assert.equal(app.window.location.hash, '#/ficha/pc_paladin');
  await app.click('char-tab-pc_fighter');
  assert.equal(app.window.location.hash, '#/ficha/pc_fighter');
  assert.match(app.get('identity').textContent, /Karvax/);
  assert.equal(app.get('nav-magias').getAttribute('href'), '#/magias/pc_fighter');
  await app.go('#/ficha/ninguem');
  assert.ok(app.find('not-found'));
  audit(app, 'nao encontrado');
  await app.go('#/qualquer');
  assert.ok(app.find('view-dashboard'));
  assert.ok(app.find('toast-info'));
});

test('menu do celular abre, fecha com Esc e ao navegar', async () => {
  const app = await boot();
  await app.click('nav-toggle');
  assert.equal(app.get('nav-toggle').getAttribute('aria-expanded'), 'true');
  assert.ok(app.get('main-nav').classList.contains('is-open'));
  app.window.dispatch('keydown', { key: 'Escape' });
  assert.equal(app.get('nav-toggle').getAttribute('aria-expanded'), 'false');
  await app.click('nav-toggle');
  await app.click('nav-combate');
  assert.equal(app.get('main-nav').classList.contains('is-open'), false);
  await app.click('skip-link');
  assert.equal(app.document.activeElement, app.get('main'));
  assert.equal(app.window.location.hash, '#/combate');
});

test('rolador: 2d6+3, historico salvo, vantagem e limpeza', async () => {
  const app = await boot();
  await app.click('dice-open');
  assert.equal(app.get('dice-panel').hasAttribute('hidden'), false);
  audit(app, 'rolador');
  await app.click('dice-sides-d6');
  assert.equal(app.get('dice-mode-advantage').disabled, true);
  await app.click('dice-count-plus');
  await app.type('dice-modifier', '3');
  await app.type('dice-character', 'pc_fighter');
  await app.click('dice-roll');
  const row = app.saved().tables.dice_rolls[0];
  assert.equal(row.expression, '2d6 + 3');
  assert.equal(row.dice.length, 2);
  assert.equal(row.total, row.dice[0].value + row.dice[1].value + 3);
  assert.equal(row.character_id, 'pc_fighter');
  assert.equal(app.get('dice-total').textContent, String(row.total));
  assert.equal(app.get('dice-individual').childNodes.length, 2);
  assert.match(app.get('dice-history').textContent, /2d6 \+ 3/);
  assert.match(app.get('dice-announcer').textContent, new RegExp(`total ${row.total}`));
  assert.match(app.get('dash-rolls').textContent, /2d6 \+ 3/);

  await app.click('dice-sides-d20');
  await app.click('dice-mode-advantage');
  assert.equal(app.get('dice-count').value, '1');
  assert.equal(app.get('dice-count-plus').disabled, true);
  audit(app, 'rolador com vantagem');
  await app.click('dice-roll');
  const adv = app.saved().tables.dice_rolls[1];
  assert.equal(adv.dice.length, 2);
  assert.equal(adv.total, Math.max(...adv.dice.map((d) => d.value)) + 3);
  assert.match(adv.context, /vantagem/);

  await app.type('dice-count', '0');
  await app.click('dice-mode-normal');
  await app.type('dice-count', '0');
  await app.click('dice-roll');
  assert.match(app.get('dice-error').textContent, /quantidade/);
  assert.equal(app.saved().tables.dice_rolls.length, 2);

  await app.click('dice-history-clear');
  audit(app, 'confirmacao');
  await app.click('confirm-clear-rolls-ok');
  assert.equal(app.saved().tables.dice_rolls.length, 0);
  assert.equal(app.get('dice-history-clear').disabled, true);

  app.get('dice-panel').dispatch('keydown', { key: 'Escape' });
  assert.equal(app.get('dice-panel').hasAttribute('hidden'), true);
  assert.equal(app.get('dice-open').getAttribute('aria-expanded'), 'false');
  assert.deepEqual(consoleErrors, []);
});

test('rolador: ?seed fixa a sequencia e predefinicao preenche o formulario', async () => {
  const totals = [];
  for (let run = 0; run < 2; run += 1) {
    const app = await boot({ search: '?seed=42' });
    app.RPG.ui.diceRoller.open({ sides: 8, count: 3, modifier: 1, label: 'Teste', characterId: 'pc_paladin' });
    await tick();
    assert.match(app.get('dice-label').textContent, /Teste/);
    assert.equal(app.get('dice-count').value, '3');
    await app.click('dice-roll');
    const row = app.saved().tables.dice_rolls[0];
    assert.equal(row.context, 'Teste');
    assert.equal(row.character_id, 'pc_paladin');
    totals.push(JSON.stringify(row.dice));
  }
  assert.equal(totals[0], totals[1]);
});

test('rolador sem RPG.core explica o motivo', async () => {
  const app = await boot({}, ['store', 'ui']);
  await app.click('dice-open');
  assert.equal(app.get('dice-roll').disabled, true);
  assert.match(app.get('dice-roll-reason').textContent, /não está disponível/);
  audit(app, 'rolador sem motor');
});

test('salvamento: exportar, recusar invalido, importar texto malicioso e restaurar', async () => {
  const app = await boot();
  await app.click('data-open');
  audit(app, 'salvamento');
  await app.click('data-export');
  const exported = JSON.parse(app.get('data-export-text').value);
  assert.equal(exported.app, 'rpg-interativo');
  await app.click('data-export-copy');
  assert.match(app.get('data-feedback').textContent, /Ctrl\+C|copiado/);

  await app.click('data-import');
  assert.match(app.get('data-feedback').textContent, /cole o JSON/);
  await app.type('data-import-text', '{"app":"outro"}');
  await app.click('data-import');
  await app.click('confirm-import-ok');
  assert.match(app.get('data-feedback').textContent, /não é um salvamento/);

  const evil = '<img src=x onerror=alert(1)>';
  exported.tables.characters[0].name = evil;
  exported.tables.characters[0].portrait = 'https://exemplo.com/rastreio.png';
  await app.type('data-import-text', JSON.stringify(exported));
  await app.click('data-import');
  await app.click('confirm-import-ok');
  assert.equal(app.find('data-modal'), null);
  assert.match(app.get('dash-card-pc_paladin').textContent, /<img src=x/);
  assert.equal(app.body.querySelectorAll('img').length, 0);

  await app.click('data-open');
  await app.click('data-reset');
  await app.click('confirm-reset-cancel');
  assert.match(app.get('dash-card-pc_paladin').textContent, /<img src=x/);
  await app.click('data-reset');
  await app.click('confirm-reset-ok');
  assert.match(app.get('dash-card-pc_paladin').textContent, /Aldric/);
  assert.ok(app.find('toast-success'));
  assert.deepEqual(consoleErrors, []);
});

test('retrato: imagem recusada mostra o motivo; imagem salva pode ser removida', async () => {
  const app = await boot({ hash: '#/personagens' });
  const input = app.get('portrait-file-pc_paladin');
  input.files = [{ type: 'text/plain', size: 10 }];
  input.dispatch('change');
  await tick();
  assert.match(app.get('toast-error').textContent, /Formato/);
  assert.equal(app.find('portrait-remove-pc_paladin'), null);

  app.RPG.ui.image.resizePortrait = async () => ({ ok: true, dataUrl: 'data:image/jpeg;base64,AAAA' });
  const again = app.get('portrait-file-pc_paladin');
  again.files = [{ type: 'image/png', size: 10 }];
  again.dispatch('change');
  await tick();
  assert.equal(app.get('portrait-pc_paladin').tagName, 'img');
  assert.equal(app.saved().tables.characters[0].portrait, 'data:image/jpeg;base64,AAAA');
  audit(app, 'retrato');
  await app.click('portrait-remove-pc_paladin');
  assert.equal(app.saved().tables.characters[0].portrait, null);
});

test('retrato que nao cabe no armazenamento e desfeito', async () => {
  const app = await boot({ hash: '#/personagens' });
  const original = app.storage.setItem;
  app.storage.setItem = (k, v) => {
    if (v.includes('data:image/jpeg')) throw new Error('QuotaExceeded');
    original(k, v);
  };
  app.RPG.ui.image.resizePortrait = async () => ({ ok: true, dataUrl: 'data:image/jpeg;base64,AAAA' });
  const input = app.get('portrait-file-pc_paladin');
  input.files = [{ type: 'image/png', size: 10 }];
  input.dispatch('change');
  await tick();
  assert.ok(app.find('toast-error'));
  assert.equal(app.RPG.ui.app.store().db().characters[0].portrait, null);
  assert.equal(app.RPG.ui.app.store().status(), 'saved');
  assert.equal(app.find('banner-saveError'), null);
});

test('avisos de armazenamento: memoria, salvamento ignorado e falha de gravacao', async () => {
  const blocked = { getItem: () => { throw new Error('bloqueado'); }, setItem() {}, removeItem() {} };
  const memory = await boot({ storage: blocked });
  assert.ok(memory.find('banner-notice'));
  assert.equal(memory.get('save-status').textContent, 'Só na memória');
  audit(memory, 'memoria');
  await memory.click('banner-notice-dismiss');
  assert.equal(memory.find('banner-notice'), null);

  const ignored = await boot({ storage: fakeStorage({ 'rpg-interativo': 'lixo' }) });
  assert.ok(ignored.find('banner-problem'));
  assert.ok(ignored.find('banner-problem-download'));
  audit(ignored, 'salvamento ignorado');

  const full = await boot();
  full.storage.setItem = () => { throw new Error('cheio'); };
  await full.click('dice-open');
  await full.click('dice-roll');
  assert.match(full.get('banner-saveError').textContent, /salvar/);
  assert.equal(full.get('save-status').textContent, 'Não salvo');
});

test('integracao: todas as rotas com os modulos disponiveis em src/', async () => {
  const app = await boot({}, ['core', 'store', 'character', 'combat', 'ui']);
  for (const name of ROUTES) {
    await app.click(`nav-${name}`);
    assert.equal(app.find('view-error'), null, `${name}: ${consoleErrors.join('\n')}`);
    audit(app, name);
  }
  await app.click('nav-personagens');
  assert.deepEqual(consoleErrors, []);
});
