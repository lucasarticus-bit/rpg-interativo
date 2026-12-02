(function (RPG) {
  'use strict';

  // Biblioteca de midia: imagens e videos basicos enviados pela pessoa.
  // Os arquivos ficam no IndexedDB do navegador (o localStorage do jogo nao comporta videos) e
  // NAO entram na exportacao nem no salvamento do jogo. Sem IndexedDB, valem so ate recarregar.
  const MB = 1024 * 1024;
  const LIMITS = Object.freeze({
    image: Object.freeze({ types: Object.freeze(['image/png', 'image/jpeg', 'image/webp', 'image/gif']), maxBytes: 10 * MB }),
    video: Object.freeze({ types: Object.freeze(['video/mp4', 'video/webm']), maxBytes: 100 * MB }),
    maxItems: 100,
    maxName: 120,
  });
  const BY_EXTENSION = Object.freeze({
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
    mp4: 'video/mp4', webm: 'video/webm',
  });
  const ACCEPT = [...LIMITS.image.types, ...LIMITS.video.types];

  const kindOf = (type) => (LIMITS.image.types.includes(type) ? 'image' : LIMITS.video.types.includes(type) ? 'video' : null);

  // Alguns navegadores deixam o tipo vazio: cai para a extensao do nome.
  function typeOf(file) {
    if (file && file.type) return file.type;
    const ext = String((file && file.name) || '').split('.').pop().toLowerCase();
    return BY_EXTENSION[ext] || '';
  }

  // Tamanho para mostrar: KB abaixo de 1 MB.
  const sizeText = (bytes) => (bytes < MB ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${megabytes(bytes)} MB`);
  const megabytes = (bytes) => (bytes / MB).toFixed(bytes >= 10 * MB ? 0 : 1).replace('.', ',');

  // { ok:true, kind, type } ou { ok:false, reason }. count = arquivos ja guardados.
  function validate(file, count) {
    if (!file) return { ok: false, reason: 'Nenhum arquivo escolhido.' };
    const type = typeOf(file);
    const kind = kindOf(type);
    const name = file.name || 'arquivo';
    if (!kind) return { ok: false, reason: `${name}: formato não aceito. Use PNG, JPEG, WebP ou GIF para imagens e MP4 ou WebM para vídeos.` };
    if (!(file.size > 0)) return { ok: false, reason: `${name}: o arquivo está vazio.` };
    if (file.size > LIMITS[kind].maxBytes) {
      return { ok: false, reason: `${name}: ${kind === 'image' ? 'a imagem' : 'o vídeo'} passa de ${megabytes(LIMITS[kind].maxBytes)} MB.` };
    }
    if ((count || 0) >= LIMITS.maxItems) return { ok: false, reason: `A biblioteca já tem ${LIMITS.maxItems} arquivos. Remova algum para enviar outro.` };
    return { ok: true, kind, type };
  }

  // ---------- adaptadores: put(row), getAll(), get(id), delete(id), clear() ----------

  function memoryAdapter() {
    const rows = new Map();
    return {
      persistent: false,
      async put(row) { rows.set(row.id, row); },
      async getAll() { return [...rows.values()]; },
      async get(id) { return rows.get(id) || null; },
      async delete(id) { rows.delete(id); },
      async clear() { rows.clear(); },
    };
  }

  function indexedDbAdapter(factory) {
    const idb = factory || globalThis.indexedDB;
    const DB = 'rpg-interativo-midia';
    const STORE = 'media';
    let opened = null;
    const wrap = (request) => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('falha no armazenamento'));
    });
    const open = () => {
      if (!opened) {
        opened = new Promise((resolve, reject) => {
          const request = idb.open(DB, 1);
          request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error || new Error('não foi possível abrir o armazenamento'));
          request.onblocked = () => reject(new Error('armazenamento bloqueado por outra aba'));
        });
        opened.catch(() => { opened = null; });
      }
      return opened;
    };
    const run = async (mode, action) => {
      const db = await open();
      const tx = db.transaction(STORE, mode);
      const done = new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('falha no armazenamento'));
        tx.onabort = () => reject(tx.error || new Error('gravação cancelada'));
      });
      const result = await wrap(action(tx.objectStore(STORE)));
      await done;
      return result;
    };
    return {
      persistent: true,
      put: (row) => run('readwrite', (s) => s.put(row)),
      getAll: () => run('readonly', (s) => s.getAll()),
      get: async (id) => (await run('readonly', (s) => s.get(id))) || null,
      delete: (id) => run('readwrite', (s) => s.delete(id)),
      clear: () => run('readwrite', (s) => s.clear()),
    };
  }

  const isQuota = (error) => Boolean(error) && (error.name === 'QuotaExceededError'
    || /quota|exceed|full|space/i.test(String(error.message || '')));

  // ---------- armazenamento ----------

  function create(adapter, options) {
    const o = options || {};
    const now = o.now || (() => new Date().toISOString());
    let counter = 0;
    const newId = o.id || (() => {
      counter += 1;
      return `media_${Date.now().toString(36)}_${counter}_${Math.floor(Math.random() * 1e6).toString(36)}`;
    });
    const meta = (row) => ({ id: row.id, name: row.name, kind: row.kind, type: row.type, size: row.size, added_at: row.added_at });
    const newestFirst = (a, b) => String(b.added_at).localeCompare(String(a.added_at)) || String(b.id).localeCompare(String(a.id));
    const failure = (error, what) => ({
      ok: false,
      reason: isQuota(error)
        ? 'Sem espaço no navegador para guardar este arquivo. Remova algum da biblioteca.'
        : `Não foi possível ${what} (${(error && error.message) || error}).`,
    });

    return {
      persistent: adapter.persistent !== false,
      // Itens com o blob, do mais novo ao mais antigo.
      async list() {
        try {
          return { ok: true, items: (await adapter.getAll()).slice().sort(newestFirst) };
        } catch (error) {
          return { ...failure(error, 'ler a biblioteca'), items: [] };
        }
      },
      async add(file, count) {
        const check = validate(file, count);
        if (!check.ok) return check;
        const row = {
          id: newId(), name: String(file.name || 'arquivo').slice(0, LIMITS.maxName), kind: check.kind,
          type: check.type, size: file.size, added_at: now(), blob: file,
        };
        try {
          await adapter.put(row);
        } catch (error) {
          return failure(error, 'guardar o arquivo');
        }
        return { ok: true, item: row };
      },
      async remove(id) {
        try {
          await adapter.delete(id);
          return { ok: true };
        } catch (error) {
          return failure(error, 'remover o arquivo');
        }
      },
      async clear() {
        try {
          await adapter.clear();
          return { ok: true };
        } catch (error) {
          return failure(error, 'limpar a biblioteca');
        }
      },
      meta,
    };
  }

  // Uma biblioteca para o app: IndexedDB quando existe; senao, memoria.
  let shared = null;
  const media = {
    LIMITS, ACCEPT, validate, kindOf, typeOf, megabytes, sizeText, memoryAdapter, indexedDbAdapter, create,
    shared() {
      if (!shared) shared = create(globalThis.indexedDB ? indexedDbAdapter() : memoryAdapter());
      return shared;
    },
    use(adapterOrStore, options) {
      shared = adapterOrStore && typeof adapterOrStore.list === 'function' ? adapterOrStore : create(adapterOrStore, options);
      return shared;
    },
  };
  (RPG.store = RPG.store || {}).media = media;
})(globalThis.RPG = globalThis.RPG || {});
