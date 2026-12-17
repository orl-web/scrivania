import { STORE } from './percorsi.js';
import { ID_VALIDO, dec, enc, nuovoId, sha256 } from './util.js';

const GIORNO = 86400000;

// Archivio delle versioni: ogni file toccato dall'app viene copiato PRIMA di
// qualsiasi modifica. Contenuti in .scrivania/blob/<sha256> (senza duplicati),
// una scheda .json per ogni versione in .scrivania/versioni/.
export class Versioni {
  constructor(st, orologio) {
    this.st = st;
    this.orologio = orologio;
  }

  async salva(percorso, bytes, { motivo, opId }) {
    const sha = await this.metti(bytes);
    const meta = {
      id: nuovoId(),
      percorso,
      data: this.orologio().toISOString(),
      sha256: sha,
      byte: bytes.length,
      motivo,
      opId,
    };
    await this.st.write(`${STORE}/versioni/${meta.id}.json`, enc.encode(JSON.stringify(meta)));
    return meta;
  }

  // Scrive il contenuto e lo rilegge per verificarlo: una copia non verificabile è un errore.
  async metti(bytes) {
    const sha = await sha256(bytes);
    const blob = `${STORE}/blob/${sha}`;
    let ok = false;
    if (await this.st.exists(blob)) ok = (await sha256(await this.st.read(blob))) === sha;
    if (!ok) {
      await this.st.write(blob, bytes);
      if ((await sha256(await this.st.read(blob))) !== sha) {
        throw new Error('La copia di sicurezza non è verificabile: operazione annullata');
      }
    }
    return sha;
  }

  async elenco(percorso) {
    const voci = (await this.st.list(`${STORE}/versioni`)).filter((e) => e.kind === 'file' && e.name.endsWith('.json'));
    const metas = [];
    for (const v of voci) {
      try { metas.push(JSON.parse(dec.decode(await this.st.read(`${STORE}/versioni/${v.name}`)))); } catch { /* scheda illeggibile: ignorata */ }
    }
    return metas
      .filter((m) => !percorso || m.percorso === percorso)
      .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  }

  async trova(id) {
    if (!ID_VALIDO.test(id)) throw new Error('Identificativo di versione non valido');
    const f = `${STORE}/versioni/${id}.json`;
    if (!(await this.st.exists(f))) throw new Error('Versione non trovata');
    return JSON.parse(dec.decode(await this.st.read(f)));
  }

  async leggi(meta) {
    const bytes = await this.st.read(`${STORE}/blob/${meta.sha256}`);
    if ((await sha256(bytes)) !== meta.sha256) throw new Error('La copia salvata risulta danneggiata');
    return bytes;
  }

  // Elimina SOLO copie di sicurezza scadute (secondo il periodo scelto dall'utente)
  // e i blob non più usati. Non tocca mai i file dell'utente.
  async pota(giorni, { provaASecco = false, protetti = new Set() } = {}) {
    const limite = this.orologio().getTime() - giorni * GIORNO;
    const tutte = await this.elenco();
    const scadute = tutte.filter((m) => Date.parse(m.data) < limite);
    const restanti = tutte.filter((m) => !(Date.parse(m.data) < limite));
    const usati = new Set([...restanti.map((m) => m.sha256), ...protetti]);
    const blob = (await this.st.list(`${STORE}/blob`)).filter((e) => e.kind === 'file');
    const daTogliere = blob.filter((e) => !usati.has(e.name));
    if (!provaASecco) {
      for (const m of scadute) await this.st.remove(`${STORE}/versioni/${m.id}.json`);
      for (const e of daTogliere) await this.st.remove(`${STORE}/blob/${e.name}`);
    }
    return { versioni: scadute.length, blob: daTogliere.length };
  }
}
