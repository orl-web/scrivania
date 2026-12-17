import { STORE } from './percorsi.js';

// Vista dell'archivio data a tutti i moduli tranne il Cancello: può leggere
// ovunque ma scrivere o eliminare SOLO dentro la cartella interna .scrivania.
// Così nessun modulo (versioni, log, proposte, agenti futuri) può toccare
// i file dell'utente senza passare dall'approvazione.
const dentro = (p) => p === STORE || p.startsWith(`${STORE}/`);

export class ArchivioInterno {
  #st;
  constructor(st) {
    this.#st = st;
  }
  exists(p) { return this.#st.exists(p); }
  stat(p) { return this.#st.stat(p); }
  list(d) { return this.#st.list(d); }
  read(p) { return this.#st.read(p); }
  async write(p, bytes) { this.#controlla(p); return this.#st.write(p, bytes); }
  async remove(p) { this.#controlla(p); return this.#st.remove(p); }
  async append(p, testo) { this.#controlla(p); return this.#st.append(p, testo); }
  #controlla(p) {
    if (!dentro(p)) throw new Error(`Scrittura non consentita fuori da ${STORE}: ${p}`);
  }
}
