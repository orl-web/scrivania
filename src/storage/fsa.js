// Archivio su File System Access API: vale sia per una cartella scelta dall'utente
// (showDirectoryPicker, Chrome/Edge su PC) sia per lo spazio privato dell'app
// (OPFS, anche su telefono). Riceve un FileSystemDirectoryHandle come radice.
const MANCA = new Set(['NotFoundError', 'TypeMismatchError']);

export class ArchivioCartella {
  constructor(radice, nome) {
    this.radice = radice;
    this.nome = nome;
  }
  async _dir(p, crea = false) {
    let h = this.radice;
    for (const parte of p.split('/').filter(Boolean)) {
      h = await h.getDirectoryHandle(parte, { create: crea });
    }
    return h;
  }
  async _file(p, crea = false) {
    const i = p.lastIndexOf('/');
    const dir = await this._dir(i < 0 ? '' : p.slice(0, i), crea);
    return dir.getFileHandle(p.slice(i + 1), { create: crea });
  }
  async stat(p) {
    if (!p) return { kind: 'dir' };
    try {
      const f = await (await this._file(p)).getFile();
      return { kind: 'file', size: f.size, mtime: f.lastModified };
    } catch (e) {
      if (!MANCA.has(e.name)) throw e;
    }
    try {
      await this._dir(p);
      return { kind: 'dir' };
    } catch (e) {
      if (!MANCA.has(e.name)) throw e;
      return null;
    }
  }
  async exists(p) { return (await this.stat(p)) !== null; }
  async list(dir) {
    let d;
    try {
      d = await this._dir(dir);
    } catch (e) {
      if (MANCA.has(e.name)) return [];
      throw e;
    }
    const out = [];
    for await (const [name, h] of d.entries()) {
      if (h.kind === 'directory') out.push({ name, kind: 'dir' });
      else {
        const f = await h.getFile();
        out.push({ name, kind: 'file', size: f.size, mtime: f.lastModified });
      }
    }
    return out;
  }
  async read(p) {
    const f = await (await this._file(p)).getFile();
    return new Uint8Array(await f.arrayBuffer());
  }
  async write(p, bytes) {
    const w = await (await this._file(p, true)).createWritable();
    await w.write(bytes);
    await w.close();
  }
  async remove(p) {
    const i = p.lastIndexOf('/');
    const dir = await this._dir(i < 0 ? '' : p.slice(0, i));
    await dir.removeEntry(p.slice(i + 1));
  }
  async append(p, testo) {
    const fh = await this._file(p, true);
    const f = await fh.getFile();
    const w = await fh.createWritable({ keepExistingData: true });
    await w.seek(f.size);
    await w.write(testo);
    await w.close();
  }
}
