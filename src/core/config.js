import { STORE } from './percorsi.js';
import { dec, enc } from './util.js';

export const MIN_GIORNI = 1;
export const MAX_GIORNI = 365;
export const GIORNI_PREDEFINITI = 30;
export const PRESET = [
  { giorni: 1, nome: '1 giorno' },
  { giorni: 7, nome: '1 settimana' },
  { giorni: 30, nome: '1 mese' },
  { giorni: 90, nome: '3 mesi' },
  { giorni: 180, nome: '6 mesi' },
  { giorni: 365, nome: '1 anno' },
];

export function validaGiorni(n) {
  if (!Number.isInteger(n) || n < MIN_GIORNI || n > MAX_GIORNI) {
    throw new Error(`Il periodo di conservazione è un numero intero di giorni tra ${MIN_GIORNI} e ${MAX_GIORNI}`);
  }
  return n;
}

export class Configurazione {
  constructor(st, registro) {
    this.st = st;
    this.registro = registro;
    this.conservaGiorni = GIORNI_PREDEFINITI;
  }
  async carica() {
    const file = `${STORE}/config.json`;
    if (!(await this.st.exists(file))) return;
    try {
      const c = JSON.parse(dec.decode(await this.st.read(file)));
      this.conservaGiorni = validaGiorni(c.conservaGiorni);
    } catch {
      this.conservaGiorni = GIORNI_PREDEFINITI;
    }
  }
  async impostaConservaGiorni(n) {
    validaGiorni(n);
    const prima = this.conservaGiorni;
    await this.st.write(`${STORE}/config.json`, enc.encode(JSON.stringify({ versione: 1, conservaGiorni: n })));
    this.conservaGiorni = n;
    await this.registro.scrivi('configurazione', { conservaGiorni: n, prima });
  }
}
