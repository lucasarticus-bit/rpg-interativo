(function (RPG) {
  'use strict';

  const APP_ID = 'rpg-interativo';
  const defaultNow = () => new Date().toISOString();
  const clone = (value) => structuredClone(value);
  const message = (error) => (error && error.message) || String(error);

  function createRepository(adapter, options) {
    const now = (options && options.now) || defaultNow;
    let state = null;
    let loading = null;
    let lastError = null;

    const isInstance = (table) => RPG.store.tables.instance.includes(table);
    const pickInstance = (db) => Object.fromEntries(RPG.store.tables.instance.map((t) => [t, db[t]]));

    function serialize(db, pretty) {
      const payload = {
        app: APP_ID,
        schema_version: RPG.store.migrations.schema_version,
        saved_at: now(),
        tables: pickInstance(db),
      };
      return JSON.stringify(payload, null, pretty ? 2 : 0);
    }

    // Texto salvo ou importado -> { ok, tables } sem tocar no estado atual.
    function decode(text, catalogDb) {
      let payload;
      try {
        payload = JSON.parse(text);
      } catch (error) {
        return { ok: false, reason: 'O conteúdo não é um JSON válido.' };
      }
      if (!payload || typeof payload !== 'object' || payload.app !== APP_ID) {
        return { ok: false, reason: 'O arquivo não é um salvamento do RPG Interativo.' };
      }
      let migrated;
      try {
        migrated = RPG.store.migrations.migrate(payload);
      } catch (error) {
        return { ok: false, reason: `Falha ao migrar os dados: ${message(error)}` };
      }
      if (!migrated.ok) return migrated;
      const tables = migrated.payload.tables;
      const check = RPG.store.validate(tables, catalogDb);
      if (!check.ok) return check;
      return { ok: true, tables: pickInstance(tables) };
    }

    async function write(db) {
      try {
        await adapter.write(serialize(db));
        lastError = null;
        return { ok: true };
      } catch (error) {
        lastError = `Não foi possível salvar neste navegador (${message(error)}).`;
        return { ok: false, reason: lastError };
      }
    }

    async function load() {
      const db = RPG.store.seed();
      let text = null;
      let problem = null;
      try {
        text = await adapter.read();
      } catch (error) {
        problem = `Não foi possível ler os dados salvos (${message(error)}). Usando os dados iniciais.`;
      }
      if (text !== null && text !== undefined) {
        const decoded = decode(text, db);
        if (decoded.ok) Object.assign(db, decoded.tables);
        else problem = `Dados salvos ignorados: ${decoded.reason} Usando os dados iniciais.`;
      }
      lastError = problem;
      state = db;
      return clone(state);
    }

    async function ready() {
      if (state) return;
      if (!loading) loading = load().finally(() => { loading = null; });
      await loading;
    }

    async function list(table, filter) {
      await ready();
      let rows = state[table] || [];
      if (typeof filter === 'function') rows = rows.filter(filter);
      else if (filter) rows = rows.filter((row) => Object.entries(filter).every(([k, v]) => row[k] === v));
      return clone(rows);
    }

    async function get(table, id) {
      await ready();
      const row = (state[table] || []).find((r) => r.id === id);
      return row ? clone(row) : null;
    }

    // Aplica a mudanca em uma copia; so adota se continuar integra. Memoria vale mesmo sem disco.
    async function change(table, mutate) {
      if (!isInstance(table)) {
        return { ok: false, reason: `A tabela "${table}" não pode ser alterada (catálogo ou inexistente).` };
      }
      const next = { ...state, [table]: mutate(state[table]) };
      const check = RPG.store.validate(pickInstance(next), next);
      if (!check.ok) return check;
      state = next;
      return write(state);
    }

    async function put(table, row) {
      await ready();
      if (!row || (typeof row.id !== 'string' && typeof row.id !== 'number') || row.id === '') {
        return { ok: false, reason: 'A linha precisa de um id.' };
      }
      const copy = clone(row);
      const result = await change(table, (rows) => (rows.some((r) => r.id === copy.id)
        ? rows.map((r) => (r.id === copy.id ? copy : r))
        : [...rows, copy]));
      return result.ok ? { ok: true, row: clone(copy) } : result;
    }

    async function remove(table, id) {
      await ready();
      if (isInstance(table) && !state[table].some((r) => r.id === id)) {
        return { ok: false, reason: 'Registro não encontrado.' };
      }
      return change(table, (rows) => rows.filter((r) => r.id !== id));
    }

    // Salva as tabelas de instancia de db. Tabelas omitidas mantem o valor atual.
    async function commit(db) {
      await ready();
      if (!db || typeof db !== 'object') return { ok: false, reason: 'Nada para salvar.' };
      const next = { ...state };
      let tables;
      try {
        for (const table of RPG.store.tables.instance) {
          if (db[table] !== undefined) next[table] = clone(db[table]);
        }
        tables = pickInstance(next);
      } catch (error) {
        return { ok: false, reason: `Os dados não podem ser salvos (${message(error)}).` };
      }
      const check = RPG.store.validate(tables, next);
      if (!check.ok) {
        lastError = check.reason;
        return check;
      }
      state = next;
      return write(state);
    }

    async function exportText() {
      await ready();
      return serialize(state, true);
    }

    async function importText(text) {
      await ready();
      if (typeof text !== 'string') return { ok: false, reason: 'Nenhum texto para importar.' };
      const base = RPG.store.seed();
      const decoded = decode(text, base);
      if (!decoded.ok) return decoded;
      const next = Object.assign(base, decoded.tables);
      const saved = await write(next);
      if (!saved.ok) return saved;
      state = next;
      return { ok: true, db: clone(state) };
    }

    async function reset() {
      let problem = null;
      try {
        await adapter.clear();
      } catch (error) {
        problem = `Não foi possível apagar os dados salvos (${message(error)}).`;
      }
      state = RPG.store.seed();
      lastError = problem;
      return clone(state);
    }

    return {
      load, list, get, put, remove, commit, reset,
      export: exportText,
      import: importText,
      // Ultima falha de leitura ou gravacao (texto para a UI) ou null.
      lastError: () => lastError,
    };
  }

  (RPG.store = RPG.store || {}).createRepository = createRepository;
})(globalThis.RPG = globalThis.RPG || {});
