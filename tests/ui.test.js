'use strict';
// Funcoes puras e estado central da interface (sem DOM).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sources } = require('../build.js');

// Carrega so dados, core, store e ui: nao depende dos modulos de personagem e combate.
function load() {
  const { data, scripts } = sources({ ui: true });
  const RPG = { data };
  globalThis.RPG = RPG;
  const wanted = /[\\/]src[\\/](core|store|ui)[\\/]/;
  for (const file of scripts.filter((f) => wanted.test(f))) {
    new Function(fs.readFileSync(file, 'utf8'))();
  }
  return RPG;
}

const RPG = load();
const ui = RPG.ui;
const db = () => RPG.store.seed();

function fakeStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('router: analisa e monta as 9 rotas', () => {
  assert.deepEqual(ui.router.ROUTES.map((r) => r.name),
    ['dashboard', 'personagens', 'ficha', 'habilidades', 'magias', 'inventario', 'combate', 'progressao', 'midia']);
  assert.deepEqual(ui.router.parse(''), { name: 'dashboard', id: null, known: true });
  assert.deepEqual(ui.router.parse('#/ficha/pc_paladin'), { name: 'ficha', id: 'pc_paladin', known: true });
  assert.deepEqual(ui.router.parse('#/combate/x'), { name: 'combate', id: null, known: true });
  assert.equal(ui.router.parse('#/nada').known, false);
  assert.equal(ui.router.parse('#/ficha/%E0%A4%A').id, '%E0%A4%A');
  assert.equal(ui.router.href('magias', 'pc_paladin'), '#/magias/pc_paladin');
  assert.equal(ui.router.href('combate', 'pc_paladin'), '#/combate');
  assert.equal(ui.router.href('ficha'), '#/ficha');
  for (const name of ui.router.ROUTES.map((r) => r.name)) {
    assert.equal(typeof ui.views[name].render, 'function', `tela ${name}`);
  }
});

test('app.parseSeed aceita apenas inteiros em ?seed=', () => {
  assert.equal(ui.app.parseSeed('?seed=123'), 123);
  assert.equal(ui.app.parseSeed('?a=1&seed=0&b=2'), 0);
  assert.equal(ui.app.parseSeed('?seed=abc'), null);
  assert.equal(ui.app.parseSeed('?seed=12x'), null);
  assert.equal(ui.app.parseSeed(''), null);
});

test('dom: so aceita enderecos locais', () => {
  assert.ok(ui.dom.isSafeUrl('#/dashboard'));
  assert.ok(ui.dom.isSafeUrl('data:image/png;base64,AAAA'));
  for (const url of ['javascript:alert(1)', 'https://exemplo.com/a.png', 'data:text/html;base64,AAAA',
    'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AA" onerror="x']) {
    assert.equal(ui.dom.isSafeUrl(url), false, url);
  }
});

test('barra de PV: proporcoes, temporarios e limites', () => {
  const { hpModel } = ui.components;
  assert.equal(hpModel(11, 11, 0).pct, 100);
  assert.equal(hpModel(5, 20, 0).tone, 'low');
  assert.equal(hpModel(10, 20, 0).tone, 'mid');
  assert.equal(hpModel(0, 20, 0).tone, 'empty');
  assert.equal(hpModel(99, 20, 0).current, 20);
  assert.equal(hpModel(-3, 20, 0).current, 0);
  assert.equal(hpModel(3, 0, 0).pct, 0);
  const full = hpModel(20, 20, 5);
  assert.equal(full.tempPct, 25);
  assert.equal(full.tempStart, 75);
  assert.match(full.text, /temporários/);
});

test('selo de automacao e textos', () => {
  const { automationInfo } = ui.components;
  assert.equal(automationInfo('full').label, 'Automático');
  assert.equal(automationInfo('partial').label, 'Parcial');
  assert.equal(automationInfo('reference').label, 'Consulta');
  assert.equal(automationInfo(undefined).label, 'Consulta');
  assert.equal(ui.format.signed(3), '+3');
  assert.equal(ui.format.signed(-1), '-1');
  assert.equal(ui.format.signed(null), '—');
  const base = db();
  assert.equal(ui.format.resourceName(base, 'lay_on_hands'), 'Imposição de Mãos');
  assert.equal(ui.format.resourceName(base, 'spell_slot_2'), 'Espaços de magia de 2º círculo');
  assert.equal(ui.format.resourceName(base, 'magic_initiate_free'), 'Iniciado em Magia (sem espaço)');
  for (const row of base.character_resources) {
    assert.notEqual(ui.format.resourceName(base, row.key), row.key, row.key);
  }
});

test('retratos: um desenho proprio por personagem e imagens externas recusadas', () => {
  const { portraitKey, portraitShapes, isSafePortrait } = ui.components;
  const rows = db().characters;
  assert.equal(new Set(rows.map(portraitKey)).size, 4);
  for (const row of [...rows, { id: 'outro', race_id: 'human' }]) {
    const shapes = portraitShapes(row);
    assert.ok(shapes.length > 3);
    assert.ok(!JSON.stringify(shapes).includes('http'));
  }
  assert.ok(isSafePortrait('data:image/jpeg;base64,/9j/4AAQ'));
  assert.equal(isSafePortrait('https://exemplo.com/x.jpg'), false);
  assert.equal(isSafePortrait('#x'), false);
  assert.equal(isSafePortrait(null), false);
});

test('imagem enviada: validacao e recorte', () => {
  const { validateImageFile, cropSquare } = ui.image;
  assert.ok(validateImageFile({ type: 'image/png', size: 100 }).ok);
  assert.match(validateImageFile({ type: 'image/svg+xml', size: 100 }).reason, /Formato/);
  assert.match(validateImageFile({ type: 'image/png', size: 20 * 1024 * 1024 }).reason, /10 MB/);
  assert.equal(validateImageFile(null).ok, false);
  assert.deepEqual(cropSquare(800, 600), { sx: 100, sy: 0, side: 600, out: 256 });
  assert.deepEqual(cropSquare(100, 140), { sx: 0, sy: 20, side: 100, out: 100 });
});

test('rolador: formulario coerente e validacao', () => {
  const logic = ui.diceLogic;
  const start = logic.defaults();
  const adv = logic.change({ ...start, count: 4 }, { mode: 'advantage' });
  assert.equal(adv.count, 1);
  assert.equal(logic.change(adv, { sides: 6 }).mode, 'normal');
  assert.equal(logic.change(adv, { count: 3 }).count, 1);
  assert.ok(logic.validate({ sides: 6, count: '2', modifier: '-3' }).ok);
  for (const bad of [{ sides: 7 }, { count: 0 }, { count: 101 }, { count: '' }, { count: 1.5 },
    { modifier: 'x' }, { modifier: '' }, { modifier: 1000 }, { mode: 'advantage', sides: 6 },
    { mode: 'advantage', count: 2 }, { mode: 'outro' }]) {
    const result = logic.validate({ ...start, ...bad });
    assert.equal(result.ok, false, JSON.stringify(bad));
    assert.ok(result.reason);
  }
  assert.equal(logic.expression({ count: 2, sides: 6, modifier: 3 }), '2d6 + 3');
  assert.equal(logic.expression({ count: 1, sides: 20, modifier: -1 }), '1d20 - 1');
  assert.equal(logic.expression({ count: 1, sides: 4, modifier: 0 }), '1d4');
});

test('rolador: sem o motor de dados devolve motivo', () => {
  const logic = ui.diceLogic;
  const result = logic.roll(logic.defaults(), { core: undefined, rng: null });
  assert.equal(result.ok, false);
  assert.equal(result.reason, logic.MISSING);
  const partial = { rng: { seeded() {} }, dice: { roll() {} } };
  assert.equal(logic.available(partial, 'normal').ok, true);
  assert.equal(logic.available(partial, 'advantage').ok, false);
});

const hasCore = Boolean(RPG.core && RPG.core.dice && RPG.core.rng && RPG.core.rules);

test('rolador com RPG.core: dados individuais, total, vantagem e desvantagem', { skip: !hasCore }, () => {
  const logic = ui.diceLogic;
  const core = RPG.core;
  const plain = logic.roll({ sides: 6, count: 2, modifier: 3, mode: 'normal' },
    { core, rng: core.rng.scripted([4, 5]) });
  assert.ok(plain.ok, plain.reason);
  assert.deepEqual(plain.result.dice.map((d) => d.value), [4, 5]);
  assert.equal(plain.result.total, 12);
  assert.equal(plain.result.modifier, 3);
  assert.equal(plain.result.natural, null);

  const minus = logic.roll({ sides: 8, count: 1, modifier: -2, mode: 'normal' },
    { core, rng: core.rng.scripted([7]) });
  assert.equal(minus.result.total, 5);
  assert.equal(minus.result.modifier, -2);

  const adv = logic.roll({ sides: 20, count: 1, modifier: 2, mode: 'advantage' },
    { core, rng: core.rng.scripted([7, 18]) });
  assert.equal(adv.result.total, 20);
  assert.equal(adv.result.natural, 18);
  assert.deepEqual(adv.result.dice.map((d) => Boolean(d.dropped)), [true, false]);

  const dis = logic.roll({ sides: 20, count: 1, modifier: 0, mode: 'disadvantage' },
    { core, rng: core.rng.scripted([7, 7]) });
  assert.equal(dis.result.total, 7);
  assert.equal(dis.result.dice.filter((d) => d.dropped).length, 1);

  for (const sides of logic.SIDES) {
    const rng = core.rng.seeded(sides);
    for (let i = 0; i < 50; i += 1) {
      const r = logic.roll({ sides, count: 3, modifier: 0, mode: 'normal' }, { core, rng });
      assert.ok(r.result.dice.every((d) => d.value >= 1 && d.value <= sides));
      assert.equal(r.result.total, r.result.dice.reduce((a, d) => a + d.value, 0));
    }
  }
});

test('historico: registro, limite e limpeza preservam o combate', () => {
  const logic = ui.diceLogic;
  const result = { expression: '1d20 + 2', dice: [], modifier: 2, total: 9, mode: 'advantage' };
  const row = logic.record(result, { id: 'r1', timestamp: '2026-01-01T00:00:00.000Z', characterId: 'pc_fighter' });
  assert.deepEqual(Object.keys(row).sort(), ['character_id', 'context', 'dice', 'encounter_id', 'expression',
    'id', 'modifier', 'timestamp', 'total']);
  assert.equal(row.context, 'Rolador (vantagem)');
  assert.equal(row.encounter_id, null);
  const combat = { id: 'c', encounter_id: 'e1', timestamp: '2026-01-03T00:00:00.000Z' };
  let rows = [combat];
  for (let i = 0; i < 6; i += 1) rows = logic.appendRoll(rows, { id: `l${i}`, timestamp: `2026-01-02T00:00:0${i}.000Z` }, 3);
  assert.deepEqual(rows.map((r) => r.id), ['c', 'l3', 'l4', 'l5']);
  assert.deepEqual(logic.history(rows, 3).map((r) => r.id), ['c', 'l5', 'l4']);
  assert.deepEqual(logic.clearLoose(rows).map((r) => r.id), ['c']);
  assert.deepEqual(logic.diceList([3, { sides: 6, value: 2, sign: -1 }]).map((d) => d.value), [3, 2]);
  assert.deepEqual(logic.diceList(null), []);
});

test('resumo de personagem usa os valores salvos quando nao ha derive', () => {
  delete RPG.character;
  const base = db();
  const s = ui.model.summary(base, 'pc_paladin');
  assert.equal(s.hp.max, 11);
  assert.equal(s.ac, 18);
  assert.equal(s.derived, false);
  assert.equal(s.abilities.length, 6);
  assert.equal(s.abilities[0].score, 15);
  assert.ok(s.resources.some((r) => r.key === 'lay_on_hands' && r.name === 'Imposição de Mãos'));
  assert.equal(ui.model.subtitle(s), 'Humano · Paladino 1');
  const orc = ui.model.summary(base, 'npc_orc');
  assert.equal(orc.isNpc, true);
  assert.equal(ui.model.subtitle(orc), 'Orc · ND 1/2');
  assert.equal(ui.model.summary(base, 'ninguem'), null);
  assert.deepEqual(ui.model.characters(base).slice(0, 2).map((c) => c.controller), ['player', 'player']);
});

test('resumo de personagem prefere derive e sobrevive a uma falha dele', () => {
  const base = db();
  RPG.character = { derive: () => ({ ac: { value: 99 }, abilities: { strength: { score: 20, mod: 5, save: 7, save_proficient: true } } }) };
  const s = ui.model.summary(base, 'pc_paladin');
  assert.equal(s.ac, 99);
  assert.equal(s.abilities[0].save, 7);
  assert.equal(s.hp.max, 11);
  RPG.character = { derive: () => { throw new Error('quebrou'); } };
  const broken = ui.model.summary(base, 'pc_paladin');
  assert.equal(broken.ac, 18);
  assert.match(broken.warning, /quebrou/);
  delete RPG.character;
});

test('estado: salva automaticamente e recarrega', async () => {
  const storage = fakeStorage();
  const store = ui.state.create({ storage });
  const info = await store.init();
  assert.equal(info.persistent, true);
  assert.equal(info.notice, null);
  assert.equal(info.problem, null);
  const seen = [];
  store.subscribe((_, meta) => seen.push(meta.reason));
  const before = store.db();
  const result = await store.update((draft) => { draft.characters[0].name = 'Novo Nome'; });
  assert.ok(result.ok, result.reason);
  assert.equal(before.characters[0].name !== 'Novo Nome', true, 'nao muta o estado anterior');
  assert.deepEqual(seen, ['change', 'status']);
  assert.equal(store.status(), 'saved');
  const again = ui.state.create({ storage });
  await again.init();
  assert.equal(again.db().characters[0].name, 'Novo Nome');
});

test('estado: gravacoes em sequencia nao se perdem', async () => {
  const storage = fakeStorage();
  const store = ui.state.create({ storage });
  await store.init();
  const add = (id) => store.update((d) => { d.dice_rolls.push({ id }); });
  await Promise.all([add('a'), add('b'), add('c')]);
  assert.deepEqual(JSON.parse(storage.map.get('rpg-interativo')).tables.dice_rolls.map((r) => r.id), ['a', 'b', 'c']);
});

test('estado: recusa dados invalidos e acoes canceladas', async () => {
  const store = ui.state.create({ storage: fakeStorage() });
  await store.init();
  const invalid = await store.update((d) => { d.characters[0].current_hp = -5; });
  assert.equal(invalid.ok, false);
  assert.match(invalid.reason, /current_hp/);
  assert.notEqual(store.db().characters[0].current_hp, -5);
  const cancelled = await store.update((d) => { d.characters[0].name = 'x'; return { ok: false, reason: 'não' }; });
  assert.equal(cancelled.reason, 'não');
  assert.notEqual(store.db().characters[0].name, 'x');
  assert.equal((await store.apply({ ok: false, reason: 'recusado' })).reason, 'recusado');
  const next = structuredClone(store.db());
  next.characters[0].name = 'Via apply';
  assert.ok((await store.apply({ ok: true, db: next })).ok);
  assert.equal(store.db().characters[0].name, 'Via apply');
});

test('estado: exporta, importa e restaura', async () => {
  const storage = fakeStorage();
  const store = ui.state.create({ storage });
  await store.init();
  const original = store.db().characters[0].name;
  await store.update((d) => { d.characters[0].name = 'Exportado'; });
  const text = await store.exportText();
  await store.update((d) => { d.characters[0].name = 'Depois'; });
  const bad = await store.importText('{ nada');
  assert.equal(bad.ok, false);
  assert.ok(bad.reason);
  assert.equal(store.db().characters[0].name, 'Depois');
  assert.ok((await store.importText(text)).ok);
  assert.equal(store.db().characters[0].name, 'Exportado');
  assert.ok((await store.reset()).ok);
  assert.equal(store.db().characters[0].name, original);
  assert.equal(storage.map.has('rpg-interativo'), false);
});

test('estado: armazenamento bloqueado cai para a memoria', async () => {
  for (const storage of [() => { throw new Error('SecurityError'); }, null,
    { getItem: () => null, setItem: () => { throw new Error('cheio'); }, removeItem: () => {} }]) {
    const store = ui.state.create({ storage });
    const info = await store.init();
    assert.equal(info.persistent, false);
    assert.match(info.notice, /memória/);
    assert.ok((await store.update((d) => { d.characters[0].name = 'Mem'; })).ok);
    assert.equal(store.status(), 'memory');
    assert.equal(store.db().characters[0].name, 'Mem');
  }
});

test('estado: falha de gravacao mantem o jogo e informa o motivo', async () => {
  const storage = fakeStorage();
  const store = ui.state.create({ storage });
  await store.init();
  storage.setItem = () => { throw new Error('QuotaExceeded'); };
  const result = await store.update((d) => { d.characters[0].name = 'Sem disco'; });
  assert.equal(result.ok, false);
  assert.match(result.reason, /salvar/);
  assert.equal(store.status(), 'error');
  assert.equal(store.db().characters[0].name, 'Sem disco');
});

test('estado: salvamento ilegivel e preservado para copia', async () => {
  const store = ui.state.create({ storage: fakeStorage({ 'rpg-interativo': 'lixo' }) });
  const info = await store.init();
  assert.match(info.problem, /ignorados/);
  assert.equal(info.ignoredSave, 'lixo');
  assert.ok(store.db().characters.length);
});

test('fontes da interface: sem HTML inseguro, dependencias ou recursos externos', () => {
  const root = path.join(__dirname, '..', 'src', 'ui');
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory()
    ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const file of walk(root)) {
    const code = fs.readFileSync(file, 'utf8');
    const name = path.basename(file);
    assert.doesNotMatch(code, /\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write/, name);
    assert.doesNotMatch(code, /\brequire\(|^\s*import\s/m, name);
    assert.doesNotMatch(code.replace('http://www.w3.org/2000/svg', ''), /https?:\/\/|@import|url\(\s*['"]?(?!data:)/, name);
  }
});
