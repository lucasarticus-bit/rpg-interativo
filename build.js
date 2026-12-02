'use strict';
// Une src/ em um unico HTML (dist/index.html). Sem dependencias.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const LAYERS = ['core', 'store', 'character', 'combat'];

function walk(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(full, ext);
      return entry.name.endsWith(ext) ? [full] : [];
    });
}

function readData() {
  const data = {};
  for (const file of walk(path.join(SRC, 'data'), '.json')) {
    const table = path.basename(file, '.json');
    try {
      data[table] = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      throw new Error(`JSON invalido em ${path.relative(ROOT, file)}: ${error.message}`);
    }
    if (!Array.isArray(data[table])) throw new Error(`${table}.json precisa conter um array`);
  }
  return data;
}

function sources({ ui = true } = {}) {
  const layers = ui ? [...LAYERS, 'ui'] : LAYERS;
  return {
    data: readData(),
    scripts: layers.flatMap((layer) => walk(path.join(SRC, layer), '.js')),
    styles: walk(path.join(SRC, 'ui'), '.css'),
    // Bibliotecas de terceiros: nao entram nos testes; o app as executa so quando precisa.
    vendor: walk(path.join(SRC, 'vendor'), '.js'),
  };
}

const forScript = (text) => text.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

function build() {
  const { data, scripts, styles, vendor } = sources({ ui: true });
  // Texto inerte (type="text/plain"): so e executado no primeiro uso, sem custo na abertura da pagina.
  const vendorBlocks = vendor.map((file) => {
    const name = path.basename(file, '.js');
    const code = fs.readFileSync(file, 'utf8');
    new Function(code); // falha o build em erro de sintaxe
    return `<script type="text/plain" id="rpg-vendor-${name}">\n${forScript(code)}\n</script>`;
  });
  const css = styles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const dataJson = JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .split(String.fromCharCode(0x2028)).join('\\u2028')
    .split(String.fromCharCode(0x2029)).join('\\u2029');
  const modules = scripts.map((file) => {
    const name = path.relative(ROOT, file).replace(/\\/g, '/');
    const code = fs.readFileSync(file, 'utf8');
    new Function(code); // falha o build em erro de sintaxe
    return `<script>\n/* ${name} */\n${forScript(code)}\n</script>`;
  });
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>RPG Interativo — compatível com 5E</title>
<link rel="icon" href="data:,">
<style>
${css.replace(/<\/(style)/gi, '<\\/$1')}
</style>
</head>
<body>
<div id="app"></div>
<noscript>Este jogo precisa de JavaScript.</noscript>
<script>
window.RPG = { data: ${dataJson} };
</script>
${modules.join('\n')}
${vendorBlocks.join('\n')}
<script>
document.addEventListener('DOMContentLoaded', function () {
  var root = document.getElementById('app');
  try {
    RPG.ui.app.start(root);
  } catch (error) {
    root.textContent = 'Falha ao iniciar: ' + error.message;
    console.error(error);
  }
});
</script>
</body>
</html>
`;
  const out = path.join(ROOT, 'dist', 'index.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html, 'utf8');
  return { out, bytes: Buffer.byteLength(html), scripts: scripts.length, tables: Object.keys(data).length };
}

module.exports = { sources, build };

if (require.main === module) {
  const r = build();
  console.log(`${path.relative(ROOT, r.out)}: ${(r.bytes / 1024).toFixed(0)} KB, ${r.scripts} modulos, ${r.tables} tabelas`);
}
