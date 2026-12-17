import { STORE } from './percorsi.js';
import { ID_VALIDO, canonico, dec, enc, sha256 } from './util.js';

export const TIPI = ['sposta', 'elimina', 'modifica', 'crea', 'ripristina'];

// L'impronta lega l'approvazione al contenuto esatto della proposta: se la
// proposta cambia dopo essere stata mostrata, l'approvazione non vale più.
export async function calcolaImpronta(p) {
  return sha256(enc.encode(JSON.stringify(canonico({ tipo: p.tipo, params: p.params, prima: p.prima }))));
}

export class Proposte {
  constructor(st, versioni, orologio) {
    this.st = st;
    this.versioni = versioni;
    this.orologio = orologio;
  }
  async salva(p) {
    await this.st.write(`${STORE}/proposte/${p.id}.json`, enc.encode(JSON.stringify(p)));
  }
  async carica(id) {
    if (!ID_VALIDO.test(id)) return null;
    const f = `${STORE}/proposte/${id}.json`;
    if (!(await this.st.exists(f))) return null;
    return JSON.parse(dec.decode(await this.st.read(f)));
  }
  async tutte() {
    const voci = (await this.st.list(`${STORE}/proposte`)).filter((e) => e.kind === 'file' && e.name.endsWith('.json'));
    const out = [];
    for (const v of voci) {
      try { out.push(JSON.parse(dec.decode(await this.st.read(`${STORE}/proposte/${v.name}`)))); } catch { /* ignorata */ }
    }
    return out.sort((a, b) => (a.creata < b.creata ? -1 : a.creata > b.creata ? 1 : 0));
  }
  async inAttesa() {
    return (await this.tutte()).filter((p) => p.stato === 'in-attesa');
  }
  async blobInUso() {
    return new Set((await this.inAttesa()).map((p) => p.params?.daBlob).filter(Boolean));
  }
  async potaConcluse(giorni) {
    const limite = this.orologio().getTime() - giorni * 86400000;
    let n = 0;
    for (const p of await this.tutte()) {
      if (p.stato !== 'in-attesa' && Date.parse(p.creata) < limite) {
        await this.st.remove(`${STORE}/proposte/${p.id}.json`);
        n += 1;
      }
    }
    return n;
  }
}
