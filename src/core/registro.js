import { STORE } from './percorsi.js';
import { dec } from './util.js';

// Registro delle azioni: un file .jsonl per mese, sempre in aggiunta (append-only).
// Ogni riga ha data e ora; contiene solo eventi, mai il contenuto dei file.
export class Registro {
  constructor(st, orologio) {
    this.st = st;
    this.orologio = orologio;
  }
  async scrivi(evento, dati = {}) {
    const quando = this.orologio();
    const riga = { data: quando.toISOString(), evento, ...dati };
    await this.st.append(`${STORE}/log/${riga.data.slice(0, 7)}.jsonl`, `${JSON.stringify(riga)}\n`);
    return riga;
  }
  async ultimi(n = 200) {
    const mesi = (await this.st.list(`${STORE}/log`))
      .filter((e) => e.kind === 'file' && e.name.endsWith('.jsonl'))
      .map((e) => e.name)
      .sort()
      .reverse();
    const righe = [];
    for (const nome of mesi) {
      const testo = dec.decode(await this.st.read(`${STORE}/log/${nome}`));
      const parziali = testo.split('\n').filter(Boolean).map((r) => {
        try { return JSON.parse(r); } catch { return null; }
      }).filter(Boolean);
      righe.push(...parziali.reverse());
      if (righe.length >= n) break;
    }
    return righe.slice(0, n);
  }
}
