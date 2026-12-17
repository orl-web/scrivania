// Piccolo server locale (solo questo computer) per usare Scrivania senza installare nulla:
//   node tools/serve.mjs 8040
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const porta = Number(process.argv[2]) || 8040;
const consentiti = new Set(['index.html', 'app.css', 'manifest.webmanifest', 'sw.js', 'icons', 'src']);
const tipi = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml',
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.resolve(radice, `.${rel}`);
  const primo = path.relative(radice, file).split(path.sep)[0];
  if (!file.startsWith(radice + path.sep) || !consentiti.has(primo)) { res.writeHead(404).end('Non trovato'); return; }
  fs.readFile(file, (err, dati) => {
    if (err) { res.writeHead(404).end('Non trovato'); return; }
    res.writeHead(200, { 'Content-Type': tipi[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(dati);
  });
}).listen(porta, '127.0.0.1', () => console.log(`Scrivania: http://localhost:${porta}  (Ctrl+C per fermare)`));
