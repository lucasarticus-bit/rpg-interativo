(function (RPG) {
  'use strict';

  const DEFAULT_KEY = 'rpg-interativo';

  // storage: objeto com getItem/setItem/removeItem (ex.: o localStorage entregue pela UI),
  // ou uma funcao que o devolva. Falhas viram Promise rejeitada; o repositorio trata.
  function localStorageAdapter(storage, key) {
    const name = key || DEFAULT_KEY;
    function target() {
      const s = typeof storage === 'function' ? storage() : storage;
      if (!s) throw new Error('armazenamento local indisponível');
      return s;
    }
    return {
      async read() {
        const value = target().getItem(name);
        return value === undefined ? null : value;
      },
      async write(text) {
        target().setItem(name, text);
      },
      async clear() {
        target().removeItem(name);
      },
    };
  }

  (RPG.store = RPG.store || {}).localStorageAdapter = localStorageAdapter;
})(globalThis.RPG = globalThis.RPG || {});
