import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ArchivioInterno } from '../src/core/archivio-interno.js';
import { ErroreApprovazione } from '../src/core/cancello.js';
import { Scrivania } from '../src/core/scrivania.js';
import { dec, enc } from '../src/core/util.js';
import { ArchivioMemoria } from '../src/storage/memoria.js';

const GIORNO = 86400000;

async function nuova(conserva) {
  const mem = new ArchivioMemoria();
  let t = Date.parse('2026-12-17T10:00:00Z');
  const orologio = () => new Date(t);
  mem.ora = () => t;
  const sc = await Scrivania.apri(mem, { orologio });
  if (conserva) await sc.impostaConservaGiorni(conserva);
  return { mem, sc, avanza: (g) => { t += g * GIORNO; } };
}
const testo = async (mem, p) => dec.decode(await mem.read(p));
const scrivi = (mem, p, s) => mem.write(p, enc.encode(s));

test('senza approvazione non cambia nulla, nemmeno con approvazioni sbagliate', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'Documenti/a.txt', 'uno');
  const p = await sc.proponi('elimina', { percorso: 'Documenti/a.txt' });
  assert.equal(await testo(mem, 'Documenti/a.txt'), 'uno');
  await assert.rejects(sc.cancello.approva(p.id, null), ErroreApprovazione);
  await assert.rejects(sc.cancello.approva(p.id, { da: 'agente', impronta: p.impronta }), ErroreApprovazione);
  await assert.rejects(sc.cancello.approva(p.id, { da: 'utente', impronta: 'sbagliata' }), ErroreApprovazione);
  assert.equal(await testo(mem, 'Documenti/a.txt'), 'uno');
  assert.equal((await sc.proposteInAttesa()).length, 1);
});

test('una proposta manomessa dopo essere stata mostrata non si può approvare', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'a.txt', 'uno');
  await scrivi(mem, 'b.txt', 'due');
  const p = await sc.proponi('elimina', { percorso: 'a.txt' });
  const raw = JSON.parse(await testo(mem, `.scrivania/proposte/${p.id}.json`));
  raw.params.percorso = 'b.txt';
  await mem.write(`.scrivania/proposte/${p.id}.json`, enc.encode(JSON.stringify(raw)));
  await assert.rejects(sc.approva(p), ErroreApprovazione);
  assert.equal(await testo(mem, 'b.txt'), 'due');
  assert.equal(await testo(mem, 'a.txt'), 'uno');
});

test('elimina: copia verificata prima, poi ripristino con un\'altra approvazione', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'Documenti/a.txt', 'contenuto importante');
  const p = await sc.approva(await sc.proponi('elimina', { percorso: 'Documenti/a.txt' }));
  assert.equal(p.stato, 'eseguita');
  assert.equal(await mem.exists('Documenti/a.txt'), false);
  const versioni = await sc.elencoVersioni('Documenti/a.txt');
  assert.equal(versioni.length, 1);
  assert.equal(dec.decode(await sc.leggiVersione(versioni[0])), 'contenuto importante');
  const r = await sc.proponi('ripristina', { versioneId: versioni[0].id });
  assert.equal(await mem.exists('Documenti/a.txt'), false, 'proporre non basta');
  assert.equal((await sc.approva(r)).stato, 'eseguita');
  assert.equal(await testo(mem, 'Documenti/a.txt'), 'contenuto importante');
});

test('modifica: ogni modifica conserva la versione precedente e si torna indietro', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'n.txt', 'v1');
  await sc.approva(await sc.proponi('modifica', { percorso: 'n.txt', dati: enc.encode('v2') }));
  await sc.approva(await sc.proponi('modifica', { percorso: 'n.txt', dati: enc.encode('v3') }));
  assert.equal(await testo(mem, 'n.txt'), 'v3');
  const versioni = await sc.elencoVersioni('n.txt');
  assert.equal(versioni.length, 2);
  const contenuti = await Promise.all(versioni.map(async (m) => dec.decode(await sc.leggiVersione(m))));
  assert.deepEqual(contenuti.sort(), ['v1', 'v2']);
  const v1 = versioni[contenuti.indexOf('v1')];
  await sc.approva(await sc.proponi('ripristina', { versioneId: v1.id }));
  assert.equal(await testo(mem, 'n.txt'), 'v1');
  assert.equal((await sc.elencoVersioni('n.txt')).length, 3, 'anche il ripristino conserva ciò che sostituisce');
});

test('se il file cambia dopo la proposta, nessuna modifica', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'n.txt', 'v1');
  const p = await sc.proponi('modifica', { percorso: 'n.txt', dati: enc.encode('v2') });
  await scrivi(mem, 'n.txt', 'cambiato da altri');
  const r = await sc.approva(p);
  assert.equal(r.stato, 'fallita');
  assert.match(r.errore, /cambiato dopo la proposta/);
  assert.equal(await testo(mem, 'n.txt'), 'cambiato da altri');
});

test('se la copia di sicurezza fallisce, il file non viene toccato', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'n.txt', 'v1');
  const p = await sc.proponi('elimina', { percorso: 'n.txt' });
  const scritturaOriginale = mem.write.bind(mem);
  mem.write = async (percorso, bytes) => {
    if (percorso.includes('/blob/')) throw new Error('disco pieno');
    return scritturaOriginale(percorso, bytes);
  };
  const r = await sc.approva(p);
  assert.equal(r.stato, 'fallita');
  assert.equal(await testo(mem, 'n.txt'), 'v1');
});

test('sposta: richiede il consenso esplicito per sovrascrivere e conserva entrambe le versioni', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'Inbox/f.txt', 'nuovo');
  await scrivi(mem, 'Documenti/f.txt', 'vecchio');
  await assert.rejects(sc.proponi('sposta', { da: 'Inbox/f.txt', a: 'Documenti/f.txt' }), /Esiste già/);
  const p = await sc.proponi('sposta', { da: 'Inbox/f.txt', a: 'Documenti/f.txt', sovrascrivi: true });
  assert.equal((await sc.approva(p)).stato, 'eseguita');
  assert.equal(await testo(mem, 'Documenti/f.txt'), 'nuovo');
  assert.equal(await mem.exists('Inbox/f.txt'), false);
  const copie = await Promise.all((await sc.elencoVersioni()).map(async (m) => dec.decode(await sc.leggiVersione(m))));
  assert.deepEqual(copie.sort(), ['nuovo', 'vecchio']);
});

test('rifiutare non tocca niente e viene registrato', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'a.txt', 'uno');
  const p = await sc.proponi('elimina', { percorso: 'a.txt' });
  await sc.rifiuta(p);
  assert.equal(await testo(mem, 'a.txt'), 'uno');
  assert.equal((await sc.proposteInAttesa()).length, 0);
  assert.ok((await sc.registroUltimi(50)).some((r) => r.evento === 'rifiutata'));
});

test('conservazione: solo interi da 1 a 365 giorni', async () => {
  const { sc } = await nuova();
  for (const n of [1, 7, 30, 90, 180, 365]) await sc.impostaConservaGiorni(n);
  assert.equal(sc.conservaGiorni, 365);
  for (const n of [0, -1, 366, 1.5, NaN, '30', null, undefined]) {
    await assert.rejects(sc.impostaConservaGiorni(n), /tra 1 e 365/);
  }
  assert.equal(sc.conservaGiorni, 365);
});

test('la conservazione scelta resta salvata alla riapertura', async () => {
  const { mem, sc } = await nuova(90);
  assert.equal(sc.conservaGiorni, 90);
  const riaperta = await Scrivania.apri(mem);
  assert.equal(riaperta.conservaGiorni, 90);
});

test('potatura: elimina solo copie scadute, mai i file dell\'utente', async () => {
  const { mem, sc, avanza } = await nuova(30);
  await scrivi(mem, 'a.txt', 'a1');
  await sc.approva(await sc.proponi('modifica', { percorso: 'a.txt', dati: enc.encode('a2') }));
  avanza(20);
  await sc.approva(await sc.proponi('modifica', { percorso: 'a.txt', dati: enc.encode('a3') }));
  assert.equal((await sc.elencoVersioni()).length, 2);
  avanza(15); // la prima copia ha 35 giorni, la seconda 15
  const prova = await sc.anteprimaPotatura();
  assert.equal(prova.versioni, 1);
  assert.equal((await sc.elencoVersioni()).length, 2, 'l\'anteprima non elimina');
  const r = await sc.pota();
  assert.equal(r.versioni, 1);
  const rimaste = await sc.elencoVersioni();
  assert.equal(rimaste.length, 1);
  assert.equal(dec.decode(await sc.leggiVersione(rimaste[0])), 'a2');
  assert.equal(await testo(mem, 'a.txt'), 'a3', 'il file dell\'utente è intatto');
});

test('con 1 giorno le copie di ieri scadono, con 1 anno restano', async () => {
  const a = await nuova(1);
  await scrivi(a.mem, 'a.txt', 'x');
  await a.sc.approva(await a.sc.proponi('elimina', { percorso: 'a.txt' }));
  a.avanza(2);
  assert.equal((await a.sc.pota()).versioni, 1);
  const b = await nuova(365);
  await scrivi(b.mem, 'a.txt', 'x');
  await b.sc.approva(await b.sc.proponi('elimina', { percorso: 'a.txt' }));
  b.avanza(364);
  assert.equal((await b.sc.pota()).versioni, 0);
  b.avanza(2);
  assert.equal((await b.sc.pota()).versioni, 1);
});

test('la potatura non butta i dati preparati per una proposta ancora in attesa', async () => {
  const { mem, sc, avanza } = await nuova(1);
  await scrivi(mem, 'a.txt', 'x');
  const p = await sc.proponi('modifica', { percorso: 'a.txt', dati: enc.encode('nuovo') });
  avanza(0.5);
  await sc.pota();
  assert.equal((await sc.approva(p)).stato, 'eseguita');
  assert.equal(await testo(mem, 'a.txt'), 'nuovo');
});

test('percorsi pericolosi e cartella interna rifiutati', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'a.txt', 'x');
  for (const a of ['../fuori.txt', '.scrivania/config.json', 'C:/x.txt', '.SCRIVANIA/x']) {
    await assert.rejects(sc.proponi('sposta', { da: 'a.txt', a }));
  }
  await assert.rejects(sc.proponi('elimina', { percorso: '.scrivania/config.json' }));
  await assert.rejects(sc.proponi('crea', { percorso: '.scrivania/x', dati: enc.encode('x') }));
});

test('la vista interna può scrivere solo dentro .scrivania', async () => {
  const mem = new ArchivioMemoria();
  const interno = new ArchivioInterno(mem);
  await assert.rejects(interno.write('foto.jpg', new Uint8Array([1])), /non consentita/);
  await assert.rejects(interno.remove('foto.jpg'), /non consentita/);
  await assert.rejects(interno.append('log.txt', 'x'), /non consentita/);
  await interno.write('.scrivania/x', new Uint8Array([1]));
  assert.equal(await mem.exists('.scrivania/x'), true);
});

test('Inbox: le regole propongono, il dubbio chiede, niente si sposta senza approvazione', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'Inbox/foto.jpg', 'img');
  await scrivi(mem, 'Inbox/strano.xyz', '??');
  const r = await sc.controllaInbox();
  assert.equal(r.proposte.length, 1);
  assert.equal(r.proposte[0].params.a, 'Immagini/foto.jpg');
  assert.equal(r.proposte[0].confidenza, 0.9);
  assert.equal(r.proposte[0].origine, 'regola');
  assert.deepEqual(r.dubbi.map((d) => d.percorso), ['Inbox/strano.xyz']);
  assert.equal(await mem.exists('Inbox/foto.jpg'), true);
  const ancora = await sc.controllaInbox();
  assert.equal(ancora.proposte.length, 0, 'nessuna proposta doppia');
  await sc.approva(r.proposte[0]);
  assert.equal(await mem.exists('Immagini/foto.jpg'), true);
  assert.equal(await mem.exists('Inbox/foto.jpg'), false);
  assert.equal((await sc.elencoVersioni('Inbox/foto.jpg')).length, 1);
});

test('nomi liberi: non si sovrascrive mai per sbaglio', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'Immagini/foto.jpg', 'vecchia');
  await scrivi(mem, 'Inbox/foto.jpg', 'nuova');
  const r = await sc.controllaInbox();
  assert.equal(r.proposte[0].params.a, 'Immagini/foto (2).jpg');
  assert.equal(r.proposte[0].params.sovrascrivi, false);
});

test('il registro ha data e ora e registra proposta, approvazione, copia ed esecuzione', async () => {
  const { mem, sc } = await nuova();
  await scrivi(mem, 'a.txt', 'x');
  await sc.approva(await sc.proponi('elimina', { percorso: 'a.txt' }));
  const eventi = (await sc.registroUltimi(50)).map((r) => r.evento);
  for (const e of ['aperta', 'proposta', 'approvata', 'versione-salvata', 'eseguita']) assert.ok(eventi.includes(e), e);
  for (const r of await sc.registroUltimi(50)) assert.match(r.data, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
});
