// Genera le icone PNG dell'app (stesso personaggio della mascotte) senza librerie.
//   node tools/icone.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const cartella = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'icons');
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const COL = { sfondo: hex('#14171c'), pelle: hex('#f2c8a0'), capelli: hex('#3a2a1a'), maglia: hex('#4cc9a0'), occhi: hex('#222831'), bocca: hex('#b5654a') };
// griglia 16x16 del personaggio: [x, y, w, h, colore]
const SPRITE = [
  [3, 12, 10, 4, 'maglia'], [4, 4, 8, 8, 'pelle'], [4, 3, 8, 3, 'capelli'], [3, 4, 1, 4, 'capelli'], [12, 4, 1, 3, 'capelli'],
  [6, 8, 1, 2, 'occhi'], [9, 8, 1, 2, 'occhi'], [7, 11, 2, 1, 'bocca'],
];

function pngDa(dim, scala) {
  const px = Buffer.alloc(dim * dim * 4);
  const cella = (dim * scala) / 16;
  const off = (dim - dim * scala) / 2;
  for (let y = 0; y < dim; y += 1) {
    for (let x = 0; x < dim; x += 1) {
      let c = COL.sfondo;
      const gx = Math.floor((x - off) / cella);
      const gy = Math.floor((y - off) / cella);
      if (gx >= 0 && gx < 16 && gy >= 0 && gy < 16) {
        for (const [sx, sy, w, h, nome] of SPRITE) if (gx >= sx && gx < sx + w && gy >= sy && gy < sy + h) c = COL[nome];
      }
      px.set([...c, 255], (y * dim + x) * 4);
    }
  }
  const righe = Buffer.alloc(dim * (dim * 4 + 1));
  for (let y = 0; y < dim; y += 1) {
    righe[y * (dim * 4 + 1)] = 0;
    px.copy(righe, y * (dim * 4 + 1) + 1, y * dim * 4, (y + 1) * dim * 4);
  }
  const pezzo = (tipo, dati) => {
    const lung = Buffer.alloc(4); lung.writeUInt32BE(dati.length);
    const td = Buffer.concat([Buffer.from(tipo), dati]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([lung, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(dim, 0); ihdr.writeUInt32BE(dim, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pezzo('IHDR', ihdr), pezzo('IDAT', zlib.deflateSync(righe)), pezzo('IEND', Buffer.alloc(0))]);
}

fs.mkdirSync(cartella, { recursive: true });
fs.writeFileSync(path.join(cartella, 'icon-192.png'), pngDa(192, 0.84));
fs.writeFileSync(path.join(cartella, 'icon-512.png'), pngDa(512, 0.84));
fs.writeFileSync(path.join(cartella, 'icon-maskable-512.png'), pngDa(512, 0.6));
console.log('Icone create in', cartella);
