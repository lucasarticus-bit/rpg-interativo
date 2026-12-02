'use strict';
// Mídia: biblioteca de imagens e vídeos (store) e a tela Mídia.
const test = require('node:test');
const assert = require('node:assert/strict');
const { install, load, boot, audit, tick, FULL } = require('./ui_dom.test.js');

// Tamanho declarado sem alocar: o conteudo real e pequeno.
const file = (name, type, size) => {
  const real = size === undefined ? 3 : Math.min(size, 50);
  const f = new File(['x'.repeat(real)], name, { type });
  if (size !== undefined) Object.defineProperty(f, 'size', { value: size });
  return f;
};
const MB = 1024 * 1024;

function media() {
  install();
  const RPG = load(['store']);
  return { RPG, M: RPG.store.media };
}

test('mídia: valida formato, tamanho, arquivo vazio e limite de itens', () => {
  const { M } = media();
  assert.deepEqual(M.validate(file('a.png', 'image/png', 10), 0), { ok: true, kind: 'image', type: 'image/png' });
  assert.deepEqual(M.validate(file('b.webm', 'video/webm', 10), 0), { ok: true, kind: 'video', type: 'video/webm' });
  assert.match(M.validate(file('c.pdf', 'application/pdf', 10), 0).reason, /c\.pdf: formato não aceito/);
  assert.match(M.validate(file('d.svg', 'image/svg+xml', 10), 0).reason, /formato não aceito/, 'SVG pode carregar script: fora');
  assert.match(M.validate(file('e.png', 'image/png', 0), 0).reason, /vazio/);
  assert.match(M.validate(file('f.png', 'image/png', 10 * MB + 1), 0).reason, /imagem passa de 10 MB/);
  assert.match(M.validate(file('g.mp4', 'video/mp4', 100 * MB + 1), 0).reason, /vídeo passa de 100 MB/);
  assert.equal(M.validate(file('h.mp4', 'video/mp4', 100 * MB), 0).ok, true);
  assert.match(M.validate(file('i.png', 'image/png', 10), M.LIMITS.maxItems).reason, /100 arquivos/);
  assert.match(M.validate(null, 0).reason, /Nenhum arquivo/);
  // Tipo vazio: usa a extensão
  assert.equal(M.validate(file('j.mp4', '', 10), 0).kind, 'video');
  assert.equal(M.validate(file('k.JPG', '', 10), 0).kind, 'image');
  assert.equal(M.validate(file('l.exe', '', 10), 0).ok, false);
});

test('mídia: guarda, lista do mais novo ao mais antigo, e remove', async () => {
  const { M } = media();
  let tickNo = 0;
  const store = M.create(M.memoryAdapter(), { now: () => `2026-01-01T00:00:0${(tickNo += 1)}.000Z` });
  assert.equal(store.persistent, false);
  const a = await store.add(file('a.png', 'image/png', 10), 0);
  const b = await store.add(file('b.mp4', 'video/mp4', 20), 1);
  assert.ok(a.ok && b.ok);
  assert.equal(b.item.kind, 'video');
  assert.equal(b.item.size, 20);
  const listed = await store.list();
  assert.deepEqual(listed.items.map((i) => i.name), ['b.mp4', 'a.png']);
  assert.ok(listed.items[0].blob, 'guarda o arquivo');
  assert.equal((await store.add(file('x.pdf', 'application/pdf', 5), 2)).ok, false);
  assert.equal((await store.remove(a.item.id)).ok, true);
  assert.deepEqual((await store.list()).items.map((i) => i.name), ['b.mp4']);
  await store.clear();
  assert.equal((await store.list()).items.length, 0);
});

test('mídia: falta de espaço e falha do armazenamento viram motivo legível', async () => {
  const { M } = media();
  const broken = (error) => ({
    ...M.memoryAdapter(),
    async put() { throw error; },
    async getAll() { throw error; },
    async delete() { throw error; },
  });
  const quota = M.create(broken(Object.assign(new Error('x'), { name: 'QuotaExceededError' })));
  assert.match((await quota.add(file('a.png', 'image/png', 10), 0)).reason, /Sem espaço/);
  const other = M.create(broken(new Error('disco com defeito')));
  assert.match((await other.add(file('a.png', 'image/png', 10), 0)).reason, /guardar o arquivo \(disco com defeito\)/);
  const listed = await other.list();
  assert.equal(listed.ok, false);
  assert.deepEqual(listed.items, []);
  assert.equal((await other.remove('x')).ok, false);
});

test('mídia: adaptador IndexedDB grava e lê (banco simulado)', async () => {
  const { M } = media();
  const data = new Map();
  const request = (value) => {
    const r = { result: value, error: null };
    setImmediate(() => r.onsuccess && r.onsuccess());
    return r;
  };
  const fakeIdb = {
    open() {
      const r = { result: null };
      setImmediate(() => {
        r.result = {
          createObjectStore() {},
          transaction() {
            const tx = {
              objectStore: () => ({
                put: (row) => { data.set(row.id, row); return request(row.id); },
                getAll: () => request([...data.values()]),
                get: (id) => request(data.get(id)),
                delete: (id) => { data.delete(id); return request(undefined); },
                clear: () => { data.clear(); return request(undefined); },
              }),
            };
            setImmediate(() => setImmediate(() => tx.oncomplete && tx.oncomplete()));
            return tx;
          },
        };
        if (r.onupgradeneeded) r.onupgradeneeded();
        r.onsuccess();
      });
      return r;
    },
  };
  const store = M.create(M.indexedDbAdapter(fakeIdb));
  assert.equal(store.persistent, true);
  const added = await store.add(file('a.png', 'image/png', 10), 0);
  assert.ok(added.ok);
  assert.equal(data.size, 1);
  assert.equal((await store.list()).items[0].name, 'a.png');
  await store.remove(added.item.id);
  assert.equal(data.size, 0);
});

test('tela Mídia: envia, filtra, abre, recusa formato e remove com confirmação', async () => {
  const app = await boot({ search: '?seed=1' }, FULL);
  await app.go('#/midia');
  await tick();
  audit(app, 'midia');
  assert.ok(app.find('media-empty'), 'biblioteca vazia no começo');
  assert.ok(app.find('media-volatile'), 'sem IndexedDB (testes) avisa que vale só até recarregar');
  assert.match(app.get('media-note').textContent, /não entram no salvamento/);

  const input = app.get('media-file');
  input.files = [file('mapa.png', 'image/png', 10), file('cena.mp4', 'video/mp4', 20), file('nota.pdf', 'application/pdf', 5)];
  input.dispatch('change');
  for (let i = 0; i < 10; i += 1) await tick();
  const cards = () => app.body.all().filter((e) => /^media-item-/.test(e.getAttribute('data-testid') || ''));
  assert.equal(cards().length, 2, 'só imagem e vídeo entram');
  assert.match(app.body.textContent, /nota\.pdf: formato não aceito/);
  assert.match(app.get('media-total').textContent, /2 arquivo/);
  audit(app, 'midia com itens');

  await app.click('media-filter-video');
  assert.equal(cards().length, 1);
  assert.match(cards()[0].textContent, /cena\.mp4/);
  await app.click('media-filter-all');
  assert.equal(cards().length, 2);

  const videoId = cards().find((c) => /cena\.mp4/.test(c.textContent)).getAttribute('data-testid').replace('media-item-', '');
  await app.click(`media-open-${videoId}`);
  assert.ok(app.find('media-viewer'), 'abre o visualizador');
  await app.click('media-viewer-ok');
  assert.equal(app.find('media-viewer'), null);

  await app.click(`media-remove-${videoId}`);
  await app.click('confirm-media-remove-cancel');
  assert.equal(cards().length, 2, 'cancelar não remove');
  await app.click(`media-remove-${videoId}`);
  await app.click('confirm-media-remove-ok');
  for (let i = 0; i < 5; i += 1) await tick();
  assert.equal(cards().length, 1);
});

test('tela Mídia: a biblioteca não entra na exportação do jogo', async () => {
  const app = await boot({ search: '?seed=1' }, FULL);
  await app.go('#/midia');
  await tick();
  const input = app.get('media-file');
  input.files = [file('mapa.png', 'image/png', 10)];
  input.dispatch('change');
  for (let i = 0; i < 10; i += 1) await tick();
  assert.ok(!JSON.stringify([...app.storage.map.values()]).includes('mapa.png'), 'o salvamento do jogo não guarda mídia');
});
