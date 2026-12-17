import { ArchivioInterno } from './archivio-interno.js';
import { Cancello } from './cancello.js';
import { Configurazione, validaGiorni } from './config.js';
import { STORE, cartellaDi, estensioneDi, nelloStore, nomeDi, normalizza, unisci } from './percorsi.js';
import { Proposte, TIPI, calcolaImpronta } from './proposte.js';
import { Registro } from './registro.js';
import { OPZIONI_DUBBIO, destinoPer } from './smistamento.js';
import { nuovoId, sha256 } from './util.js';
import { Versioni } from './versioni.js';

const quando = (iso) => new Date(iso).toLocaleString('it-IT');
const giorniTesto = (n) => (n === 1 ? '1 giorno' : `${n} giorni`);

// Facciata del nucleo. Chi sta sopra (interfaccia, regole, agenti futuri) può solo
// LEGGERE e PROPORRE. Eseguire richiede approva(), cioè l'approvazione dell'utente.
export class Scrivania {
  constructor(archivio, { orologio = () => new Date() } = {}) {
    this.archivio = archivio;
    this.orologio = orologio;
    this.st = new ArchivioInterno(archivio);
    this.registro = new Registro(this.st, orologio);
    this.config = new Configurazione(this.st, this.registro);
    this.versioni = new Versioni(this.st, orologio);
    this.proposte = new Proposte(this.st, this.versioni, orologio);
    this.cancello = new Cancello({ st: archivio, versioni: this.versioni, proposte: this.proposte, registro: this.registro, orologio });
  }

  static async apri(archivio, opzioni) {
    const s = new Scrivania(archivio, opzioni);
    await s.config.carica();
    await s.registro.scrivi('aperta', { archivio: archivio.nome ?? '' });
    await s.pota();
    return s;
  }

  get nome() { return this.archivio.nome ?? ''; }
  get conservaGiorni() { return this.config.conservaGiorni; }

  // ---- lettura -----------------------------------------------------------
  async elenca(dir = '') {
    const d = dir ? normalizza(dir) : '';
    if (d && nelloStore(d)) throw new Error('Cartella interna');
    const voci = await this.st.list(d);
    return voci
      .filter((v) => !(d === '' && v.name.toLowerCase() === STORE))
      .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, 'it') : a.kind === 'dir' ? -1 : 1));
  }
  async leggi(percorso) {
    const p = normalizza(percorso);
    if (nelloStore(p)) throw new Error('Cartella interna');
    return this.st.read(p);
  }
  async nomeLibero(percorso, occupati = new Set()) {
    const p = normalizza(percorso);
    const dir = cartellaDi(p);
    const nome = nomeDi(p);
    const ext = estensioneDi(nome);
    const base = ext ? nome.slice(0, -(ext.length + 1)) : nome;
    for (let i = 1; i < 1000; i += 1) {
      const candidato = unisci(dir, i === 1 ? nome : `${base} (${i})${ext ? `.${ext}` : ''}`);
      if (!occupati.has(candidato) && !(await this.st.exists(candidato))) return candidato;
    }
    throw new Error('Troppi file con lo stesso nome');
  }

  // ---- proposte ----------------------------------------------------------
  async proponi(tipo, params = {}, { origine = 'utente', motivo = '', confidenza = null } = {}) {
    if (!TIPI.includes(tipo)) throw new Error(`Operazione non prevista: ${tipo}`);
    if (!['utente', 'regola', 'agente'].includes(origine)) throw new Error('Origine non valida');
    const prima = {};
    let norm;
    let riepilogo;
    const attuale = async (p) => ((await this.st.exists(p)) ? sha256(await this.st.read(p)) : null);
    const solofile = async (p) => {
      const s = await this.st.stat(p);
      if (!s || s.kind !== 'file') throw new Error(`Non trovo il file ${p}`);
    };
    const utente = (p) => {
      const n = normalizza(p);
      if (nelloStore(n)) throw new Error('La cartella interna dell’app è protetta');
      return n;
    };
    switch (tipo) {
      case 'sposta': {
        const da = utente(params.da);
        const a = utente(params.a);
        if (da === a) throw new Error('Origine e destinazione coincidono');
        await solofile(da);
        const esiste = await this.st.exists(a);
        if (esiste && !params.sovrascrivi) throw new Error(`Esiste già ${a}`);
        prima[da] = await attuale(da);
        prima[a] = await attuale(a);
        norm = { da, a, sovrascrivi: !!params.sovrascrivi };
        riepilogo = `Sposta ${da} in ${a}`;
        break;
      }
      case 'elimina': {
        const percorso = utente(params.percorso);
        await solofile(percorso);
        prima[percorso] = await attuale(percorso);
        norm = { percorso };
        riepilogo = `Elimina ${percorso}`;
        break;
      }
      case 'modifica': {
        const percorso = utente(params.percorso);
        await solofile(percorso);
        const sha = await this.versioni.metti(params.dati);
        prima[percorso] = await attuale(percorso);
        if (prima[percorso] === sha) throw new Error('Nessuna differenza rispetto al file attuale');
        norm = { percorso, daBlob: sha, byte: params.dati.length };
        riepilogo = `Modifica ${percorso} (${params.dati.length} byte)`;
        break;
      }
      case 'crea': {
        const percorso = utente(params.percorso);
        if (await this.st.exists(percorso)) throw new Error(`Esiste già ${percorso}`);
        const sha = await this.versioni.metti(params.dati);
        prima[percorso] = null;
        norm = { percorso, daBlob: sha, byte: params.dati.length };
        riepilogo = `Aggiungi ${percorso} (${params.dati.length} byte)`;
        break;
      }
      case 'ripristina': {
        const meta = await this.versioni.trova(params.versioneId);
        const percorso = utente(meta.percorso);
        prima[percorso] = await attuale(percorso);
        norm = { percorso, versioneId: meta.id, versioneData: meta.data };
        riepilogo = `Ripristina ${percorso} com’era il ${quando(meta.data)}`;
        break;
      }
      default:
        throw new Error('Operazione non prevista');
    }
    const p = {
      id: nuovoId(),
      tipo,
      params: norm,
      prima,
      origine,
      motivo,
      confidenza,
      riepilogo,
      creata: this.orologio().toISOString(),
      stato: 'in-attesa',
    };
    p.impronta = await calcolaImpronta(p);
    await this.proposte.salva(p);
    await this.registro.scrivi('proposta', { proposta: p.id, tipo, riepilogo, origine, confidenza });
    return p;
  }

  proposteInAttesa() { return this.proposte.inAttesa(); }

  // Unico modo per eseguire: l'interfaccia lo chiama solo dopo un'azione dell'utente.
  approva(proposta) {
    return this.cancello.approva(proposta.id, { da: 'utente', impronta: proposta.impronta, quando: this.orologio().toISOString() });
  }
  rifiuta(proposta) { return this.cancello.rifiuta(proposta.id); }

  testoCopia(p) {
    if (p.tipo === 'crea') return 'Aggiunge un file nuovo: nessun file esistente viene toccato.';
    return `La versione attuale viene copiata e conservata per ${giorniTesto(this.conservaGiorni)} prima di procedere.`;
  }

  // ---- smistamento dell'Inbox (regole semplici, senza AI) -----------------
  async controllaInbox() {
    const voci = (await this.st.list('Inbox')).filter((v) => v.kind === 'file');
    const attese = await this.proposte.inAttesa();
    const occupati = new Set();
    for (const p of attese) {
      if (p.tipo === 'sposta') { occupati.add(p.params.da); occupati.add(p.params.a); }
      if (p.tipo === 'crea') occupati.add(p.params.percorso);
    }
    const proposte = [];
    const dubbi = [];
    for (const v of voci) {
      const da = `Inbox/${v.name}`;
      if (occupati.has(da)) continue;
      const d = destinoPer(v.name);
      if (!d) { dubbi.push({ percorso: da, opzioni: OPZIONI_DUBBIO }); continue; }
      const a = await this.nomeLibero(`${d.cartella}/${v.name}`, occupati);
      occupati.add(a);
      proposte.push(await this.proponi('sposta', { da, a }, { origine: 'regola', motivo: d.motivo, confidenza: d.confidenza }));
    }
    return { proposte, dubbi };
  }

  // ---- versioni e conservazione -------------------------------------------
  elencoVersioni(percorso) { return this.versioni.elenco(percorso); }
  leggiVersione(meta) { return this.versioni.leggi(meta); }

  async impostaConservaGiorni(n) { await this.config.impostaConservaGiorni(n); }
  async anteprimaPotatura(giorni = this.conservaGiorni) {
    validaGiorni(giorni);
    return this.versioni.pota(giorni, { provaASecco: true, protetti: await this.proposte.blobInUso() });
  }
  // Elimina solo copie di sicurezza scadute secondo il periodo scelto dall'utente.
  async pota() {
    const giorni = this.conservaGiorni;
    const r = await this.versioni.pota(giorni, { protetti: await this.proposte.blobInUso() });
    const concluse = await this.proposte.potaConcluse(giorni);
    if (r.versioni || r.blob || concluse) {
      await this.registro.scrivi('potatura', { giorni, versioni: r.versioni, blob: r.blob, proposteConcluse: concluse });
    }
    return { ...r, proposteConcluse: concluse };
  }

  registroUltimi(n) { return this.registro.ultimi(n); }
}
