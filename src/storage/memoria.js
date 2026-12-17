import { enc } from '../core/util.js';

// Archivio in memoria: serve ai test e come riferimento dell'interfaccia.
export class ArchivioMemoria {
  constructor() {
    this.nome = 'Memoria (prova)';
    this.files = new Map();
    this.ora = () => Date.now();
  }
  #cartella(p) {
    const pre = p ? `${p}/` : '';
    for (const k of this.files.keys()) if (k.startsWith(pre)) return true;
    return false;
  }
  async exists(p) { return this.files.has(p) || this.#cartella(p); }
  async stat(p) {
    const f = this.files.get(p);
    if (f) return { kind: 'file', size: f.bytes.length, mtime: f.mtime };
    return this.#cartella(p) ? { kind: 'dir' } : null;
  }
  async list(dir) {
    const pre = dir ? `${dir}/` : '';
    const out = new Map();
    for (const [k, f] of this.files) {
      if (!k.startsWith(pre)) continue;
      const resto = k.slice(pre.length);
      const i = resto.indexOf('/');
      if (i < 0) out.set(resto, { name: resto, kind: 'file', size: f.bytes.length, mtime: f.mtime });
      else out.set(resto.slice(0, i), { name: resto.slice(0, i), kind: 'dir' });
    }
    return [...out.values()];
  }
  async read(p) {
    const f = this.files.get(p);
    if (!f) throw new Error(`File non trovato: ${p}`);
    return f.bytes.slice();
  }
  async write(p, bytes) {
    this.files.set(p, { bytes: Uint8Array.from(bytes), mtime: this.ora() });
  }
  async remove(p) {
    if (!this.files.delete(p)) throw new Error(`File non trovato: ${p}`);
  }
  async append(p, testo) {
    const attuale = this.files.get(p)?.bytes ?? new Uint8Array();
    const nuovo = enc.encode(testo);
    const unito = new Uint8Array(attuale.length + nuovo.length);
    unito.set(attuale);
    unito.set(nuovo, attuale.length);
    await this.write(p, unito);
  }
}
