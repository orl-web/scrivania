// Prepara la cartella www/ con i soli file dell'app web, da incorporare nelle app native.
//   node tools/prepara-www.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dest = path.join(radice, 'www');
fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });
for (const f of ['index.html', 'app.css', 'manifest.webmanifest', 'icons', 'src']) {
  fs.cpSync(path.join(radice, f), path.join(dest, f), { recursive: true });
}
console.log('www pronta:', dest);
