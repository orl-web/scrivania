import { STORE, nelloStore } from './percorsi.js';
import { sha256 } from './util.js';
import { calcolaImpronta } from './proposte.js';

export class ErroreApprovazione extends Error {}

// IL CANCELLO: l'unico punto del programma che crea, modifica, sposta o elimina
// file dell'utente. Regole, tutte verificate dai test:
//  1. senza approvazione esplicita dell'utente, per quella proposta esatta, non succede nulla;
//  2. il file deve essere identico a quando è stata fatta la proposta;
//  3. prima di ogni modifica la versione attuale viene copiata e verificata:
//     se la copia fallisce, l'operazione si ferma e il file non viene toccato;
//  4. dopo la scrittura il risultato viene riletto e controllato;
//  5. tutto finisce nel registro con data e ora.
export class Cancello {
  #st;
  constructor({ st, versioni, proposte, registro, orologio }) {
    this.#st = st;
    this.versioni = versioni;
    this.proposte = proposte;
    this.registro = registro;
    this.orologio = orologio;
  }

  async approva(id, approvazione) {
    const p = await this.proposte.carica(id);
    if (!p) throw new ErroreApprovazione('Proposta inesistente');
    if (p.stato !== 'in-attesa') throw new ErroreApprovazione('La proposta non è più in attesa');
    if (!approvazione || approvazione.da !== 'utente') {
      throw new ErroreApprovazione('Serve l’approvazione esplicita dell’utente');
    }
    if ((await calcolaImpronta(p)) !== p.impronta || approvazione.impronta !== p.impronta) {
      throw new ErroreApprovazione('L’approvazione non corrisponde alla proposta');
    }
    await this.registro.scrivi('approvata', { proposta: p.id, tipo: p.tipo, riepilogo: p.riepilogo, origine: p.origine, confidenza: p.confidenza });
    return this.#esegui(p);
  }

  async rifiuta(id) {
    const p = await this.proposte.carica(id);
    if (!p || p.stato !== 'in-attesa') throw new ErroreApprovazione('La proposta non è in attesa');
    p.stato = 'rifiutata';
    p.chiusa = this.orologio().toISOString();
    await this.proposte.salva(p);
    await this.registro.scrivi('rifiutata', { proposta: p.id, tipo: p.tipo, riepilogo: p.riepilogo, origine: p.origine, confidenza: p.confidenza });
    return p;
  }

  async #esegui(p) {
    const salvate = [];
    try {
      await this.#verificaPrima(p);
      const { params } = p;
      switch (p.tipo) {
        case 'sposta': {
          const bytes = await this.#st.read(params.da);
          await this.#copia(p, params.da, 'prima di spostare', salvate);
          if (await this.#st.exists(params.a)) {
            if (!params.sovrascrivi) throw new Error('La destinazione esiste già');
            await this.#copia(p, params.a, 'prima di sovrascrivere', salvate);
          }
          await this.#scrivi(params.a, bytes);
          await this.#verifica(params.a, bytes);
          await this.#rimuovi(params.da);
          break;
        }
        case 'elimina': {
          await this.#copia(p, params.percorso, 'prima di eliminare', salvate);
          await this.#rimuovi(params.percorso);
          if (await this.#st.exists(params.percorso)) throw new Error('Il file risulta ancora presente');
          break;
        }
        case 'modifica': {
          const nuovo = await this.#st.read(`${STORE}/blob/${params.daBlob}`);
          await this.#copia(p, params.percorso, 'prima di modificare', salvate);
          await this.#scrivi(params.percorso, nuovo);
          await this.#verifica(params.percorso, nuovo);
          break;
        }
        case 'crea': {
          const nuovo = await this.#st.read(`${STORE}/blob/${params.daBlob}`);
          await this.#scrivi(params.percorso, nuovo);
          await this.#verifica(params.percorso, nuovo);
          break;
        }
        case 'ripristina': {
          const meta = await this.versioni.trova(params.versioneId);
          const vecchio = await this.versioni.leggi(meta);
          if (await this.#st.exists(params.percorso)) {
            await this.#copia(p, params.percorso, 'prima di ripristinare', salvate);
          }
          await this.#scrivi(params.percorso, vecchio);
          await this.#verifica(params.percorso, vecchio);
          break;
        }
        default:
          throw new Error(`Tipo di operazione sconosciuto: ${p.tipo}`);
      }
      p.stato = 'eseguita';
      p.chiusa = this.orologio().toISOString();
      p.versioni = salvate.map((m) => m.id);
      await this.proposte.salva(p);
      await this.registro.scrivi('eseguita', { proposta: p.id, tipo: p.tipo, riepilogo: p.riepilogo, versioni: p.versioni, origine: p.origine, confidenza: p.confidenza });
    } catch (e) {
      p.stato = 'fallita';
      p.errore = e.message;
      p.chiusa = this.orologio().toISOString();
      p.versioni = salvate.map((m) => m.id);
      await this.proposte.salva(p);
      await this.registro.scrivi('fallita', { proposta: p.id, tipo: p.tipo, riepilogo: p.riepilogo, errore: e.message, versioni: p.versioni });
    }
    return p;
  }

  async #verificaPrima(p) {
    for (const [percorso, atteso] of Object.entries(p.prima)) {
      const esiste = await this.#st.exists(percorso);
      if (atteso === null) {
        if (esiste) throw new Error(`Ora esiste già ${percorso}: nessuna modifica eseguita`);
      } else if (!esiste || (await sha256(await this.#st.read(percorso))) !== atteso) {
        throw new Error(`Il file ${percorso} è cambiato dopo la proposta: nessuna modifica eseguita`);
      }
    }
  }

  async #copia(p, percorso, motivo, salvate) {
    const meta = await this.versioni.salva(percorso, await this.#st.read(percorso), { motivo, opId: p.id });
    salvate.push(meta);
    await this.registro.scrivi('versione-salvata', { proposta: p.id, percorso, versione: meta.id, byte: meta.byte });
  }

  async #scrivi(percorso, bytes) {
    if (nelloStore(percorso)) throw new Error('Cartella interna protetta');
    await this.#st.write(percorso, bytes);
  }

  async #rimuovi(percorso) {
    if (nelloStore(percorso)) throw new Error('Cartella interna protetta');
    await this.#st.remove(percorso);
  }

  async #verifica(percorso, atteso) {
    const riletto = await this.#st.read(percorso);
    if ((await sha256(riletto)) !== (await sha256(atteso))) {
      throw new Error(`Verifica dopo la scrittura non riuscita su ${percorso}: la versione precedente è conservata`);
    }
  }
}
