import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const radice = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leggi = (p) => fs.readFileSync(path.join(radice, p), 'utf8');
const elenco = (d) => fs.readdirSync(path.join(radice, d)).filter((f) => f.endsWith('.js'));

test('l\'interfaccia non tocca mai l\'archivio: solo apertura.js lo crea e non scrive', () => {
  for (const f of elenco('src/ui')) {
    const src = leggi(`src/ui/${f}`);
    if (f !== 'apertura.js') {
      assert.doesNotMatch(src, /storage\//, `${f} non deve importare gli archivi`);
      assert.doesNotMatch(src, /getFileHandle|removeEntry|createWritable|navigator\.storage|showDirectoryPicker/, `${f} non deve accedere ai file`);
    }
    assert.doesNotMatch(src, /\.(cancello|st)\b/, `${f} non deve usare il Cancello né l'archivio interno`);
    assert.doesNotMatch(src, /createWritable|removeEntry/, `${f} non deve scrivere file`);
  }
});

test('solo il Cancello scrive o elimina file fuori dalla cartella interna', () => {
  for (const f of elenco('src/core')) {
    if (f === 'cancello.js' || f === 'archivio-interno.js') continue;
    const src = leggi(`src/core/${f}`);
    assert.doesNotMatch(src, /this\.archivio\.(write|remove|append)/, `${f} non deve scrivere sull'archivio grezzo`);
  }
  const cancello = leggi('src/core/cancello.js');
  const scritture = cancello.match(/this\.#st\.(write|remove)\(/g) ?? [];
  assert.equal(scritture.length, 2, 'le sole scritture sono #scrivi e #rimuovi, che rifiutano la cartella interna');
});

test('il service worker mette in cache solo file che esistono', () => {
  const sw = leggi('sw.js');
  const lista = sw.match(/const FILE = \[([\s\S]*?)\];/)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
  for (const f of lista) {
    if (f === './') continue;
    assert.ok(fs.existsSync(path.join(radice, f)), `manca ${f}`);
  }
  for (const d of ['src/core', 'src/ui', 'src/storage']) {
    for (const f of elenco(d)) assert.ok(lista.includes(`${d}/${f}`), `${d}/${f} non è nella cache offline`);
  }
});

test('il manifest è valido e le icone esistono', () => {
  const m = JSON.parse(leggi('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(radice, i.src)), i.src);
  assert.ok(m.share_target.params.files.length);
});
