'use strict';
// Carrega os modulos de src/ em um namespace RPG novo, como o build faz no HTML.
const fs = require('node:fs');
const path = require('node:path');
const { sources } = require('../../build.js');

function loadRPG(options = {}) {
  const { data, scripts } = sources({ ui: Boolean(options.ui) });
  const RPG = { data };
  globalThis.RPG = RPG;
  for (const file of scripts) {
    const code = fs.readFileSync(file, 'utf8');
    // Function no mesmo realm: instanceof e structuredClone funcionam nos testes.
    new Function(`${code}\n//# sourceURL=${path.resolve(file).replace(/\\/g, '/')}`)();
  }
  return RPG;
}

module.exports = { loadRPG };
