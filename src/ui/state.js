(function (RPG) {
  'use strict';

  // Estado central da interface: um unico `db`, salvo automaticamente pelo repositorio.
  const STORAGE_KEY = 'rpg-interativo';
  const message = (error) => (error && error.message) || String(error);

  // storage: o localStorage (ou funcao que o devolva; o acesso pode lancar).
  function chooseAdapter(storage, key) {
    const memory = (why) => ({
      adapter: RPG.store.memoryAdapter(),
      persistent: false,
      notice: `O armazenamento do navegador não está disponível (${why}). O progresso fica só na memória e se perde ao fechar a página; use Salvamento para exportar.`,
    });
    const local = (notice) => ({
      adapter: RPG.store.localStorageAdapter(storage, key),
      persistent: true,
      notice: notice || null,
    });
    let target;
    let saved;
    try {
      target = typeof storage === 'function' ? storage() : storage;
      if (!target) return memory('indisponível');
      saved = target.getItem(key);
    } catch (error) {
      return memory(message(error));
    }
    try {
      const probe = `${key}:teste`;
      target.setItem(probe, '1');
      target.removeItem(probe);
    } catch (error) {
      // Com dados ja salvos, continuar lendo e melhor que escondê-los.
      if (saved === null || saved === undefined) return memory(message(error));
      return local(`O navegador recusou uma gravação de teste (${message(error)}). Exporte o salvamento para não perder o progresso.`);
    }
    return local();
  }

  function create(options) {
    const opts = options || {};
    const key = opts.key || STORAGE_KEY;
    const listeners = new Set();
    let repo = null;
    let db = null;
    let persistent = false;
    let status = 'loading';
    let queue = Promise.resolve();
    let pending = 0;

    const snapshotStatus = (ok) => (ok ? (persistent ? 'saved' : 'memory') : 'error');

    function emit(reason) {
      for (const listener of [...listeners]) listener(db, { reason, status });
    }

    // Todas as operacoes no repositorio acontecem em ordem.
    function enqueue(task) {
      const run = queue.then(task);
      queue = run.then(() => undefined, () => undefined);
      return run;
    }

    async function init() {
      const choice = chooseAdapter(opts.storage, key);
      persistent = choice.persistent;
      repo = RPG.store.createRepository(choice.adapter, opts.now ? { now: opts.now } : undefined);
      db = await repo.load();
      const problem = repo.lastError();
      let ignoredSave = null;
      if (problem) {
        // Os dados ilegiveis ainda estao no disco ate a proxima gravacao: oferecer copia.
        try {
          ignoredSave = await choice.adapter.read();
        } catch (error) {
          ignoredSave = null;
        }
      }
      status = snapshotStatus(true);
      return { ok: true, persistent, notice: choice.notice, problem, ignoredSave };
    }

    const loaded = () => (db ? null : { ok: false, reason: 'Os dados ainda não foram carregados.' });

    // Adota um db novo (ex.: resultado de character.*) e salva.
    function replace(next, reason) {
      const notReady = loaded();
      if (notReady) return Promise.resolve(notReady);
      if (!next || typeof next !== 'object') return Promise.resolve({ ok: false, reason: 'Nada para salvar.' });
      const tables = Object.fromEntries(RPG.store.tables.instance.map((t) => [t, next[t]]));
      const check = RPG.store.validate(tables, next);
      if (!check.ok) return Promise.resolve(check);
      db = { ...next };
      const target = db;
      pending += 1;
      status = 'saving';
      const done = enqueue(async () => {
        let result;
        try {
          result = await repo.commit(target);
        } catch (error) {
          result = { ok: false, reason: `Não foi possível salvar (${message(error)}).` };
        }
        pending -= 1;
        if (!pending) status = snapshotStatus(result.ok);
        emit('status');
        return result;
      });
      emit(reason || 'change');
      return done;
    }

    // mutator recebe uma copia das tabelas de instancia. Pode alterar o rascunho,
    // devolver { ok:false, reason } para cancelar ou { ok:true, db } com um db proprio.
    function update(mutator, reason) {
      const notReady = loaded();
      if (notReady) return Promise.resolve(notReady);
      const draft = { ...db };
      for (const table of RPG.store.tables.instance) draft[table] = structuredClone(db[table]);
      const out = mutator(draft);
      if (out && out.ok === false) return Promise.resolve(out);
      return replace(out && out.db ? out.db : draft, reason);
    }

    // Atalho para o formato { ok, reason?, db } dos modulos de dominio.
    function apply(result, reason) {
      if (!result || !result.ok) {
        return Promise.resolve(result || { ok: false, reason: 'A ação não devolveu resultado.' });
      }
      return replace(result.db, reason);
    }

    function exportText() {
      const notReady = loaded();
      if (notReady) return Promise.reject(new Error(notReady.reason));
      return enqueue(() => repo.export());
    }

    async function importText(text) {
      const notReady = loaded();
      if (notReady) return notReady;
      const result = await enqueue(() => repo.import(text));
      if (!result.ok) return result;
      db = result.db;
      status = snapshotStatus(true);
      emit('import');
      return result;
    }

    async function reset() {
      const notReady = loaded();
      if (notReady) return notReady;
      db = await enqueue(() => repo.reset());
      const problem = repo.lastError();
      status = snapshotStatus(!problem);
      emit('reset');
      return problem ? { ok: false, reason: problem } : { ok: true };
    }

    return {
      init, replace, update, apply, reset, exportText, importText,
      db: () => db,
      status: () => status,
      persistent: () => persistent,
      lastError: () => (repo ? repo.lastError() : null),
      // Espera as gravacoes em andamento.
      idle: () => queue,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
  }

  (RPG.ui = RPG.ui || {}).state = { create, chooseAdapter, STORAGE_KEY };
})(globalThis.RPG = globalThis.RPG || {});
