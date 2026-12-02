'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadRPG } = require('./helpers/load');

// Isola o store: sem character.sync, salvo quando o teste o injeta.
function fresh() {
  const RPG = loadRPG();
  delete RPG.character;
  return RPG;
}
const clock = () => '2026-01-01T00:00:00.000Z';
const make = (RPG, adapter = RPG.store.memoryAdapter()) => ({ adapter, repo: RPG.store.createRepository(adapter, { now: clock }) });

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}
const brokenStorage = {
  getItem() { throw new Error('SecurityError'); },
  setItem() { throw new Error('QuotaExceededError'); },
  removeItem() { throw new Error('SecurityError'); },
};

test('seed devolve cópia profunda com todas as tabelas', () => {
  const RPG = fresh();
  const a = RPG.store.seed();
  assert.deepEqual(a, RPG.data);
  a.characters[0].current_hp = 1;
  a.skills[0].effects.push({ type: 'dash' });
  const b = RPG.store.seed();
  assert.equal(b.characters[0].current_hp, RPG.data.characters[0].current_hp);
  assert.notEqual(RPG.data.skills[0].effects.length, a.skills[0].effects.length);
  for (const t of [...RPG.store.tables.catalog, ...RPG.store.tables.instance]) assert.ok(Array.isArray(b[t]), t);
});

test('seed chama character.sync uma vez por personagem, encadeando o db', () => {
  const RPG = fresh();
  const calls = [];
  RPG.character = {
    sync(id, db) {
      calls.push(id);
      return { ...db, characters: db.characters.map((c) => (c.id === id ? { ...c, synced: true } : c)) };
    },
  };
  const db = RPG.store.seed();
  assert.deepEqual(calls, RPG.data.characters.map((c) => c.id));
  assert.ok(db.characters.every((c) => c.synced));
  assert.ok(RPG.data.characters.every((c) => !c.synced));
});

test('com o módulo de personagem presente, o seed continua íntegro', (t) => {
  const RPG = loadRPG();
  if (!RPG.character || typeof RPG.character.sync !== 'function') return t.skip('character.sync ainda não existe');
  const db = RPG.store.seed();
  const tables = Object.fromEntries(RPG.store.tables.instance.map((name) => [name, db[name]]));
  assert.deepEqual(RPG.store.validate(tables, db), { ok: true });
  const values = Object.fromEntries(db.characters.map((c) => [c.id, [c.max_hp, c.armor_class, c.initiative]]));
  assert.deepEqual(values.pc_paladin, [11, 18, 0]);
  assert.deepEqual(values.pc_fighter, [12, 17, 2]);
  assert.deepEqual(values.npc_orc, [32, 12, 1]);
  const resources = (list) => list.map((r) => `${r.character_id}:${r.key}:${r.current}/${r.max}`).sort();
  assert.deepEqual(resources(db.character_resources), resources(RPG.data.character_resources));
});

test('load sem nada salvo usa o seed e não grava', async () => {
  const RPG = fresh();
  const { repo, adapter } = make(RPG);
  const db = await repo.load();
  assert.deepEqual(db, RPG.store.seed());
  assert.equal(await adapter.read(), null);
  assert.equal(repo.lastError(), null);
});

test('commit persiste só as tabelas de instância e outro repositório recarrega', async () => {
  const RPG = fresh();
  const { repo, adapter } = make(RPG);
  const db = await repo.load();
  db.characters.find((c) => c.id === 'pc_fighter').current_hp = 5;
  db.dice_rolls.push({ id: 'roll_1', encounter_id: null, character_id: 'pc_fighter', total: 7 });
  db.skills = [];
  assert.deepEqual(await repo.commit(db), { ok: true });
  const saved = JSON.parse(await adapter.read());
  assert.equal(saved.schema_version, 1);
  assert.equal(saved.saved_at, clock());
  assert.deepEqual(Object.keys(saved.tables).sort(), [...RPG.store.tables.instance].sort());
  const again = await RPG.store.createRepository(adapter).load();
  assert.equal(again.characters.find((c) => c.id === 'pc_fighter').current_hp, 5);
  assert.equal(again.dice_rolls.length, 1);
  assert.equal(again.skills.length, RPG.data.skills.length, 'catálogo vem de RPG.data');
});

test('commit não muta a entrada, aceita db parcial e recusa estado inválido', async () => {
  const RPG = fresh();
  const { repo, adapter } = make(RPG);
  const db = await repo.load();
  const before = structuredClone(db);
  await repo.commit(db);
  assert.deepEqual(db, before);
  assert.deepEqual(await repo.commit({ dice_rolls: [{ id: 'r1' }] }), { ok: true });
  assert.equal((await repo.list('characters')).length, 4);
  const saved = await adapter.read();
  const bad = structuredClone(db);
  bad.character_inventory[0].item_id = 'nao_existe';
  const result = await repo.commit(bad);
  assert.equal(result.ok, false);
  assert.match(result.reason, /Referência inválida/);
  assert.equal(await adapter.read(), saved);
  assert.equal((await repo.commit(null)).ok, false);
});

test('list, get, put e remove', async () => {
  const RPG = fresh();
  const { repo, adapter } = make(RPG);
  assert.equal((await repo.list('characters')).length, 4);
  assert.equal((await repo.list('characters', { controller: 'player' })).length, 2);
  assert.equal((await repo.list('weapons', (w) => w.category === 'martial' && w.id === w.base_item_id)).length, 24);
  assert.equal((await repo.get('characters', 'pc_paladin')).race_id, 'human');
  assert.equal(await repo.get('characters', 'ninguem'), null);
  const copy = await repo.get('characters', 'pc_paladin');
  copy.current_hp = 0;
  assert.equal((await repo.get('characters', 'pc_paladin')).current_hp, 11, 'get devolve cópia');
  assert.equal((await repo.put('characters', copy)).ok, true);
  assert.equal((await repo.get('characters', 'pc_paladin')).current_hp, 0);
  const potion = { id: 'pc_fighter:potion_healing', character_id: 'pc_fighter', item_id: 'potion_healing', quantity: 1, equipped: false, slot: null, attuned: false };
  assert.equal((await repo.put('character_inventory', potion)).ok, true);
  assert.equal((await RPG.store.createRepository(adapter).get('character_inventory', potion.id)).quantity, 1);
  assert.equal((await repo.remove('character_inventory', potion.id)).ok, true);
  assert.equal(await repo.get('character_inventory', potion.id), null);
  assert.equal((await repo.remove('character_inventory', potion.id)).ok, false);
  assert.equal((await repo.put('items', { id: 'x' })).ok, false, 'catálogo é somente leitura');
  assert.equal((await repo.remove('skills', 'second_wind')).ok, false);
  assert.equal((await repo.put('inexistente', { id: 'x' })).ok, false);
  assert.equal((await repo.put('characters', {})).ok, false);
  const orphan = await repo.remove('characters', 'pc_fighter');
  assert.equal(orphan.ok, false, 'não deixa referências órfãs');
});

test('exportar e importar (ida e volta)', async () => {
  const RPG = fresh();
  const first = make(RPG);
  const db = await first.repo.load();
  db.characters[0].current_hp = 3;
  db.combat_encounters.push({ id: 'enc_1', name: 'Teste', status: 'active', map_id: 'ruined_courtyard', state: { round: 2 } });
  db.combat_logs.push({ id: 1, encounter_id: 'enc_1', character_id: null, action_type: 'system', action_description: '<b>x</b>' });
  assert.equal((await first.repo.commit(db)).ok, true);
  const text = await first.repo.export();
  const second = make(RPG);
  const result = await second.repo.import(text);
  assert.equal(result.ok, true, result.reason);
  assert.deepEqual(result.db, await first.repo.load());
  assert.equal((await RPG.store.createRepository(second.adapter).load()).combat_encounters[0].state.round, 2);
});

test('importação inválida é recusada sem apagar o estado atual', async () => {
  const RPG = fresh();
  const { repo, adapter } = make(RPG);
  const db = await repo.load();
  db.characters[0].current_hp = 4;
  await repo.commit(db);
  const stored = await adapter.read();
  const good = JSON.parse(await repo.export());
  const variant = (change) => {
    const copy = structuredClone(good);
    change(copy);
    return JSON.stringify(copy);
  };
  const cases = {
    'não é texto': 42,
    'não é JSON': '{quebrado',
    'JSON nulo': 'null',
    'outro app': '{"foo":1}',
    'versão futura': variant((p) => { p.schema_version = 99; }),
    'sem versão': variant((p) => { delete p.schema_version; }),
    'sem tabelas': variant((p) => { delete p.tables; }),
    'tabela ausente': variant((p) => { delete p.tables.attributes; }),
    'tabela que não é lista': variant((p) => { p.tables.characters = {}; }),
    'linha nula': variant((p) => { p.tables.dice_rolls = [null]; }),
    'sem personagens': variant((p) => { for (const t of Object.keys(p.tables)) p.tables[t] = []; }),
    'id repetido': variant((p) => { p.tables.characters.push(p.tables.characters[0]); }),
    'classe inexistente': variant((p) => { p.tables.characters[0].class_id = 'necromante'; }),
    'item inexistente': variant((p) => { p.tables.character_inventory[0].item_id = 'x'; }),
    'dono inexistente': variant((p) => { p.tables.character_spells[0].character_id = 'x'; }),
    'PV em texto': variant((p) => { p.tables.characters[0].current_hp = '10'; }),
    'quantidade negativa': variant((p) => { p.tables.character_inventory[0].quantity = -1; }),
    'atributo fora da faixa': variant((p) => { p.tables.attributes[0].strength = 99; }),
    'sem atributos': variant((p) => { p.tables.attributes.shift(); }),
  };
  for (const [label, input] of Object.entries(cases)) {
    const result = await repo.import(input);
    assert.equal(result.ok, false, label);
    assert.ok(typeof result.reason === 'string' && result.reason.length > 5, label);
    assert.equal(await adapter.read(), stored, label);
    assert.equal((await repo.get('characters', db.characters[0].id)).current_hp, 4, label);
  }
});

test('dados salvos corrompidos: usa o seed e avisa, sem sobrescrever no load', async () => {
  const RPG = fresh();
  const adapter = RPG.store.memoryAdapter('isto não é json');
  const { repo } = make(RPG, adapter);
  const db = await repo.load();
  assert.deepEqual(db.characters, RPG.data.characters);
  assert.match(repo.lastError(), /ignorados/);
  assert.equal(await adapter.read(), 'isto não é json');
});

test('reset apaga o salvamento e volta ao seed', async () => {
  const RPG = fresh();
  const { repo, adapter } = make(RPG);
  const db = await repo.load();
  db.characters[0].current_hp = 1;
  await repo.commit(db);
  const clean = await repo.reset();
  assert.deepEqual(clean, RPG.store.seed());
  assert.equal(await adapter.read(), null);
  assert.deepEqual(await repo.list('characters'), RPG.data.characters);
});

test('localStorageAdapter grava na chave informada', async () => {
  const RPG = fresh();
  const storage = fakeStorage();
  const adapter = RPG.store.localStorageAdapter(storage, 'chave-teste');
  const { repo } = make(RPG, adapter);
  const db = await repo.load();
  await repo.commit(db);
  assert.ok(storage.map.has('chave-teste'));
  await repo.reset();
  assert.equal(storage.map.size, 0);
  await RPG.store.localStorageAdapter(storage).write('x');
  assert.ok(storage.map.has('rpg-interativo'));
  assert.equal(await RPG.store.localStorageAdapter(() => storage).read(), 'x');
});

test('falha de armazenamento não derruba o app', async () => {
  const RPG = fresh();
  const blockedGetter = () => { throw new Error('SecurityError'); };
  for (const storage of [brokenStorage, null, blockedGetter]) {
    const { repo } = make(RPG, RPG.store.localStorageAdapter(storage, 'k'));
    const db = await repo.load();
    assert.equal(db.characters.length, 4);
    assert.match(repo.lastError(), /Não foi possível ler/);
    db.characters[0].current_hp = 2;
    const result = await repo.commit(db);
    assert.equal(result.ok, false);
    assert.match(result.reason, /Não foi possível salvar/);
    assert.equal((await repo.get('characters', db.characters[0].id)).current_hp, 2, 'estado vale na memória');
    assert.equal((await repo.put('characters', db.characters[0])).ok, false);
    const exported = await repo.export();
    const imported = await repo.import(exported);
    assert.equal(imported.ok, false);
    const reset = await repo.reset();
    assert.equal(reset.characters[0].current_hp, RPG.data.characters[0].current_hp);
    assert.match(repo.lastError(), /apagar/);
  }
});

test('armazenamento cheio: importação não altera o estado', async () => {
  const RPG = fresh();
  const storage = fakeStorage();
  const { repo } = make(RPG, RPG.store.localStorageAdapter(storage, 'k'));
  const db = await repo.load();
  const other = structuredClone(db);
  other.characters[0].current_hp = 1;
  const source = make(RPG);
  await source.repo.commit(other);
  const text = await source.repo.export();
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  const result = await repo.import(text);
  assert.equal(result.ok, false);
  assert.equal((await repo.get('characters', db.characters[0].id)).current_hp, db.characters[0].current_hp);
});

test('migrações: versão atual, passos encadeados e recusas', () => {
  const RPG = fresh();
  const { migrate, schema_version } = RPG.store.migrations;
  assert.equal(schema_version, 1);
  assert.equal(migrate({ schema_version: 1 }).ok, true);
  assert.equal(migrate({ schema_version: 2 }).ok, false);
  assert.equal(migrate({ schema_version: 0 }).ok, false);
  assert.equal(migrate(null).ok, false);
  const original = { schema_version: 1, n: 0 };
  const result = migrate(original, { target: 3, steps: { 1: (p) => ({ ...p, n: p.n + 1 }), 2: (p) => ({ ...p, n: p.n + 10 }) } });
  assert.deepEqual(result.payload, { schema_version: 3, n: 11 });
  assert.equal(original.n, 0);
  assert.equal(migrate(original, { target: 2, steps: {} }).ok, false);
});
