'use strict';
// Servidor local so para pre-visualizar dist/index.html durante o desenvolvimento.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const FILE = path.join(__dirname, 'dist', 'index.html');
const PORT = Number(process.env.PORT) || 4173;

http.createServer((request, response) => {
  const route = new URL(request.url, 'http://localhost').pathname;
  if (route !== '/' && route !== '/index.html') {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Não encontrado');
    return;
  }
  fs.readFile(FILE, (error, content) => {
    if (error) {
      response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Rode "npm run build" antes.');
      return;
    }
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    response.end(content);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
