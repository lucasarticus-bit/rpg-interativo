(function (RPG) {
  'use strict';

  function memoryAdapter(initial) {
    let content = typeof initial === 'string' ? initial : null;
    return {
      async read() { return content; },
      async write(text) { content = String(text); },
      async clear() { content = null; },
    };
  }

  (RPG.store = RPG.store || {}).memoryAdapter = memoryAdapter;
})(globalThis.RPG = globalThis.RPG || {});
