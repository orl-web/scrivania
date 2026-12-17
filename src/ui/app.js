import { MAX_GIORNI, MIN_GIORNI, PRESET, REGOLE, Scrivania, TESTO, estensioneDi, nomeDi, unisci } from '../core/index.js';
import { archivioSalvato, dimentica, haCartelle, haSpazioApp, riattivaCartella, scegliCartella, usaSpazioApp } from './apertura.js';
import { creaGalleggiante } from './galleggiante.js';
import { creaMascotte } from './mascotte.js';

const VERSIONE = '0.3.0-alpha';
const radice = document.getElementById('app');
const canvas = document.createElement('canvas');
canvas.className = 'mascotte';
const mascotte = creaMascotte(canvas);

const S = { sc: null, vista: 'scrivania', dir: '', filtro: '', attesa: [], dubbi: [], avviso: null, serveConsenso: null };
const VISTE = [['scrivania', 'Scrivania'], ['file', 'File'], ['versioni', 'Versioni'], ['registro', 'Registro'], ['impostazioni', 'Impostazioni']];
const ETICHETTE = { sposta: 'Sposta', elimina: 'Elimina', modifica: 'Modifica', crea: 'Aggiungi', ripristina: 'Ripristina' };
const ORIGINI = { regola: 'Regola automatica', utente: 'Richiesta tua', agente: 'Agente' };

const galleggiante = creaGalleggiante({
  voci: () => (S.sc ? VISTE.map(([id, nome]) => ({ id, nome, attiva: id === S.vista, badge: id === 'scrivania' ? S.attesa.length : 0 })) : []),
  scegli: (id) => { S.vista = id; render(); },
  azioni: () => [
    ...(S.sc ? [{ nome: 'Controlla Inbox', fn: () => protetto(() => controlla()) }] : []),
    ...(finestraNativa() ? [{ nome: inPrimoPiano ? 'Sempre in primo piano: sì' : 'Sempre in primo piano: no', fn: () => impostaPrimoPiano(!inPrimoPiano) }] : []),
  ],
});

// ---- utilità -------------------------------------------------------------
function h(tag, attrs = {}, ...figli) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const f of figli.flat()) if (f != null && f !== false) el.append(f.nodeType ? f : document.createTextNode(String(f)));
  return el;
}
const fmtData = (iso) => new Date(iso).toLocaleString('it-IT');
const fmtByte = (n) => (n == null ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const fmtGiorni = (n) => (n === 1 ? '1 giorno' : n === 365 ? '1 anno' : n >= 60 ? `${n} giorni (circa ${Math.round(n / 30)} mesi)` : `${n} giorni`);
const pulisciNome = (n) => n.replace(/[\u0000-\u001f<>:"|?*\\/]/g, '_').slice(0, 180) || 'file';

function dillo(testo, tipo = 'ok') {
  S.avviso = { testo, tipo };
  clearTimeout(dillo.t);
  dillo.t = setTimeout(() => { S.avviso = null; render(); }, 6000);
}

const aBase64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

// Nell'app Android il download da browser non esiste: si salva in una cartella temporanea e si apre "Condividi".
async function scarica(bytes, nome) {
  const P = window.Capacitor?.Plugins;
  if (window.Capacitor?.isNativePlatform?.() && P?.Filesystem && P?.Share) {
    try {
      const { uri } = await P.Filesystem.writeFile({ path: nome, data: aBase64(bytes), directory: 'CACHE' });
      await P.Share.share({ title: nome, url: uri, dialogTitle: 'Salva o invia il file' });
      return;
    } catch (e) {
      if (/cancel/i.test(String(e?.message))) return;
      dillo(`Non riesco a condividere il file: ${e?.message || e}`, 'errore');
      return;
    }
  }
  const url = URL.createObjectURL(new Blob([bytes]));
  const a = h('a', { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// App per Windows (Tauri): finestra sempre in primo piano, a scelta.
const finestraNativa = () => window.__TAURI__?.window?.getCurrentWindow?.();
let inPrimoPiano = localStorage.getItem('scrivania.inPrimoPiano') === '1';
async function impostaPrimoPiano(si) {
  try { await finestraNativa().setAlwaysOnTop(si); inPrimoPiano = si; localStorage.setItem('scrivania.inPrimoPiano', si ? '1' : '0'); galleggiante.aggiorna(); }
  catch (e) { dillo(`Non riesco a cambiare la finestra: ${e?.message || e}`, 'errore'); }
}

let inRender = false;
async function protetto(fn) {
  try { return await fn(); } catch (e) {
    dillo(e.message || String(e), 'errore');
    if (!inRender) render();
    return null;
  }
}

// ---- azioni ---------------------------------------------------------------
async function ricarica() {
  S.attesa = await S.sc.proposteInAttesa();
  await render();
}
async function controlla(silenzioso = false) {
  const r = await S.sc.controllaInbox();
  S.dubbi = r.dubbi;
  if (!silenzioso) dillo(r.proposte.length || r.dubbi.length ? `Inbox controllata: ${r.proposte.length} proposte, ${r.dubbi.length} da decidere` : 'Inbox controllata: niente da smistare');
  await ricarica();
}
async function aggiungi(files, cartella = 'Inbox') {
  let n = 0;
  for (const f of files) {
    await protetto(async () => {
      if (f.size > 200 * 1048576) throw new Error(`${f.name}: troppo grande per questa versione (massimo 200 MB)`);
      const percorso = await S.sc.nomeLibero(unisci(cartella, pulisciNome(f.name)));
      await S.sc.proponi('crea', { percorso, dati: new Uint8Array(await f.arrayBuffer()) }, { origine: 'utente', motivo: 'File aggiunto da te' });
      n += 1;
    });
  }
  if (n) dillo(`${n} proposte create: niente viene aggiunto finché non approvi`);
  S.vista = 'scrivania';
  await ricarica();
}
async function approva(p) {
  mascotte.imposta('lavora');
  await protetto(async () => {
    const r = await S.sc.approva(p);
    dillo(r.stato === 'eseguita' ? `Fatto: ${r.riepilogo}` : `Non eseguito: ${r.errore}`, r.stato === 'eseguita' ? 'ok' : 'errore');
  });
  mascotte.imposta('riposo');
  await protetto(() => controlla(true));
}
async function approvaTutte() {
  mascotte.imposta('lavora');
  let ok = 0;
  let ko = 0;
  for (const p of [...S.attesa]) {
    const r = await protetto(() => S.sc.approva(p));
    if (r?.stato === 'eseguita') ok += 1; else ko += 1;
  }
  mascotte.imposta('riposo');
  dillo(`Eseguite ${ok}${ko ? `, non eseguite ${ko}` : ''}`, ko ? 'errore' : 'ok');
  await protetto(() => controlla(true));
}
async function rifiuta(p) {
  await protetto(() => S.sc.rifiuta(p));
  dillo('Proposta rifiutata: non è cambiato nulla');
  await ricarica();
}
async function proponiESposta(tipo, params, meta) {
  const p = await protetto(() => S.sc.proponi(tipo, params, meta));
  if (!p) return;
  S.vista = 'scrivania';
  dillo('Proposta creata: approvala per procedere');
  await ricarica();
}

// ---- componenti ------------------------------------------------------------
function carta(p) {
  return h('article', { class: `carta ${p.tipo}` },
    h('div', { class: 'carta-testa' },
      h('span', { class: 'tipo' }, ETICHETTE[p.tipo]),
      h('span', { class: 'origine' }, ORIGINI[p.origine]),
      p.confidenza != null && h('span', { class: 'conf' }, `${Math.round(p.confidenza * 100)}%`)),
    h('p', { class: 'riepilogo' }, p.riepilogo),
    p.motivo && h('p', { class: 'motivo' }, p.motivo),
    h('p', { class: 'sicurezza' }, S.sc.testoCopia(p)),
    h('div', { class: 'azioni' },
      h('button', { class: 'primario', onclick: () => approva(p) }, 'Approva'),
      h('button', { onclick: () => rifiuta(p) }, 'Rifiuta')));
}

function cartaDubbio(d) {
  return h('article', { class: 'carta dubbio' },
    h('div', { class: 'carta-testa' }, h('span', { class: 'tipo' }, 'Dove va?')),
    h('p', { class: 'riepilogo' }, d.percorso),
    h('p', { class: 'motivo' }, 'Non ho una regola per questo tipo di file. Scegli una cartella:'),
    h('div', { class: 'azioni' }, d.opzioni.map((o) => h('button', {
      onclick: async () => {
        const a = await protetto(() => S.sc.nomeLibero(unisci(o, nomeDi(d.percorso))));
        if (!a) return;
        S.dubbi = S.dubbi.filter((x) => x.percorso !== d.percorso);
        await proponiESposta('sposta', { da: d.percorso, a }, { origine: 'utente', motivo: `Scelta tua: ${o}` });
      },
    }, o))));
}

function parlato() {
  if (S.attesa.length) return `Ho ${S.attesa.length} ${S.attesa.length === 1 ? 'proposta' : 'proposte'} in attesa. Non faccio niente finché non approvi.`;
  if (S.dubbi.length) return 'Ho qualche file e non so dove metterlo: dimmelo tu.';
  return 'Tutto in ordine. Trascina qui un file: te lo propongo, tu decidi.';
}

// ---- viste -------------------------------------------------------------------
async function vistaScrivania() {
  const zona = h('label', {
    class: 'zona',
    ondragover: (e) => { e.preventDefault(); zona.classList.add('sopra'); },
    ondragleave: () => zona.classList.remove('sopra'),
    ondrop: (e) => { e.preventDefault(); zona.classList.remove('sopra'); aggiungi([...e.dataTransfer.files]); },
  }, h('strong', {}, 'Trascina qui i file'), h('span', {}, 'oppure tocca per sceglierli (finiscono in Inbox)'),
  h('input', { type: 'file', multiple: true, onchange: (e) => { aggiungi([...e.target.files]); e.target.value = ''; } }));
  return h('section', { class: 'vista' },
    h('div', { class: 'palco' }, canvas, h('p', { class: 'fumetto' }, parlato())),
    zona,
    h('div', { class: 'riga' }, h('button', { onclick: () => protetto(() => controlla()) }, 'Controlla Inbox')),
    S.dubbi.length ? h('div', {}, h('h2', {}, 'Da decidere'), S.dubbi.map(cartaDubbio)) : null,
    S.attesa.length
      ? h('div', {},
        h('div', { class: 'riga spazio' }, h('h2', {}, `In attesa di approvazione (${S.attesa.length})`),
          S.attesa.length > 1 && h('button', { class: 'primario', onclick: approvaTutte }, 'Approva tutte')),
        S.attesa.map(carta))
      : h('p', { class: 'vuoto' }, 'Nessuna proposta in attesa.'));
}

function dialogoTesto(titolo, iniziale, etichetta, alConferma) {
  const area = h('textarea', { rows: 14, spellcheck: false });
  area.value = iniziale;
  const d = h('dialog', {},
    h('h3', {}, titolo), area,
    h('div', { class: 'azioni' },
      h('button', { class: 'primario', onclick: async () => { d.close(); await alConferma(area.value); } }, etichetta),
      h('button', { onclick: () => d.close() }, 'Annulla')));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}

async function vistaFile() {
  const voci = await protetto(() => S.sc.elenca(S.dir)) ?? [];
  const parti = S.dir ? S.dir.split('/') : [];
  const mig = [h('button', { class: 'link', onclick: () => { S.dir = ''; render(); } }, 'Radice')];
  parti.forEach((p, i) => mig.push(' / ', h('button', { class: 'link', onclick: () => { S.dir = parti.slice(0, i + 1).join('/'); render(); } }, p)));
  const righe = voci.map((v) => {
    const percorso = unisci(S.dir, v.name);
    if (v.kind === 'dir') {
      return h('li', { class: 'voce' }, h('button', { class: 'link nome', onclick: () => { S.dir = percorso; render(); } }, `${v.name}/`));
    }
    const testo = TESTO.includes(estensioneDi(v.name)) && v.size < 1048576;
    return h('li', { class: 'voce' },
      h('span', { class: 'nome' }, v.name),
      h('span', { class: 'meta' }, fmtByte(v.size)),
      h('span', { class: 'azioni piccole' },
        testo && h('button', { onclick: async () => {
          const bytes = await protetto(() => S.sc.leggi(percorso));
          if (!bytes) return;
          dialogoTesto(`Modifica ${v.name}`, new TextDecoder().decode(bytes), 'Proponi modifica', (nuovo) => proponiESposta('modifica', { percorso, dati: new TextEncoder().encode(nuovo) }));
        } }, 'Modifica'),
        h('button', { onclick: async () => { const b = await protetto(() => S.sc.leggi(percorso)); if (b) scarica(b, v.name); } }, 'Scarica'),
        h('button', { onclick: () => {
          const a = prompt(`Nuovo percorso per “${v.name}”`, percorso);
          if (a && a !== percorso) proponiESposta('sposta', { da: percorso, a });
        } }, 'Sposta'),
        h('button', { onclick: () => { S.filtro = percorso; S.vista = 'versioni'; render(); } }, 'Versioni'),
        h('button', { class: 'pericolo', onclick: () => proponiESposta('elimina', { percorso }) }, 'Elimina')));
  });
  return h('section', { class: 'vista' },
    h('div', { class: 'riga spazio' }, h('h2', {}, 'File'),
      h('div', { class: 'azioni' },
        h('button', { onclick: () => {
          const nome = prompt('Nome del nuovo file di testo', 'nota.txt');
          if (!nome) return;
          dialogoTesto(`Nuovo file ${nome}`, '', 'Proponi il file', (t) => proponiESposta('crea', { percorso: unisci(S.dir, pulisciNome(nome)), dati: new TextEncoder().encode(t) }));
        } }, 'Nuovo testo'),
        h('label', { class: 'bottone' }, 'Aggiungi qui',
          h('input', { type: 'file', multiple: true, onchange: (e) => { aggiungi([...e.target.files], S.dir || 'Inbox'); e.target.value = ''; } })))),
    h('p', { class: 'mig' }, mig),
    righe.length ? h('ul', { class: 'elenco' }, righe) : h('p', { class: 'vuoto' }, 'Cartella vuota. Aggiungi file dalla Scrivania.'),
    h('p', { class: 'nota' }, 'Ogni azione qui crea una proposta: la vedi nella Scrivania e decidi tu.'));
}

async function vistaVersioni() {
  const giorni = S.sc.conservaGiorni;
  const valore = h('output', {}, fmtGiorni(giorni));
  const cursore = h('input', { type: 'range', min: MIN_GIORNI, max: MAX_GIORNI, value: giorni, oninput: () => { valore.textContent = fmtGiorni(Number(cursore.value)); numero.value = cursore.value; } });
  const numero = h('input', { type: 'number', min: MIN_GIORNI, max: MAX_GIORNI, value: giorni, oninput: () => { if (numero.value) { cursore.value = numero.value; valore.textContent = fmtGiorni(Number(numero.value)); } } });
  const applica = async () => {
    const n = Number(numero.value);
    await protetto(async () => {
      const prova = await S.sc.anteprimaPotatura(n);
      if (prova.versioni && !confirm(`Con ${fmtGiorni(n)} verranno eliminate ${prova.versioni} copie di sicurezza più vecchie. Procedere?`)) return;
      await S.sc.impostaConservaGiorni(n);
      await S.sc.pota();
      dillo(`Le copie vengono conservate per ${fmtGiorni(n)}`);
    });
    await render();
  };
  const tutte = await S.sc.elencoVersioni(S.filtro || undefined);
  const anteprima = await S.sc.anteprimaPotatura();
  return h('section', { class: 'vista' },
    h('h2', {}, 'Versioni e ritorno indietro'),
    h('div', { class: 'scheda' },
      h('p', {}, 'Prima di ogni modifica, spostamento o eliminazione, il programma copia la versione attuale. Per quanto tempo conservarle?'),
      h('div', { class: 'preset' }, PRESET.map((p) => h('button', { class: p.giorni === giorni ? 'primario' : '', onclick: () => { cursore.value = p.giorni; numero.value = p.giorni; valore.textContent = fmtGiorni(p.giorni); } }, p.nome))),
      h('div', { class: 'riga' }, cursore, numero, valore),
      h('div', { class: 'azioni' }, h('button', { class: 'primario', onclick: applica }, 'Applica')),
      h('p', { class: 'nota' }, `Intervallo: da ${MIN_GIORNI} giorno a ${MAX_GIORNI} giorni (1 anno). Questa è l'unica cosa che il programma elimina da solo: le sue copie di sicurezza scadute, mai i tuoi file.`),
      h('p', { class: 'nota' }, anteprima.versioni ? `Ora sarebbero scadute ${anteprima.versioni} copie.` : 'Nessuna copia è scaduta.')),
    h('div', { class: 'riga spazio' },
      h('h3', {}, S.filtro ? `Versioni di ${S.filtro}` : `Tutte le versioni (${tutte.length})`),
      S.filtro && h('button', { onclick: () => { S.filtro = ''; render(); } }, 'Mostra tutte')),
    tutte.length ? h('ul', { class: 'elenco' }, tutte.map((m) => h('li', { class: 'voce' },
      h('span', { class: 'nome' }, m.percorso),
      h('span', { class: 'meta' }, `${fmtData(m.data)} · ${fmtByte(m.byte)} · ${m.motivo}`),
      h('span', { class: 'azioni piccole' },
        h('button', { onclick: () => proponiESposta('ripristina', { versioneId: m.id }) }, 'Ripristina'),
        h('button', { onclick: async () => { const b = await protetto(() => S.sc.leggiVersione(m)); if (b) scarica(b, nomeDi(m.percorso)); } }, 'Scarica')))))
      : h('p', { class: 'vuoto' }, 'Ancora nessuna versione: appaiono quando approvi una modifica.'));
}

async function vistaRegistro() {
  const righe = await S.sc.registroUltimi(300);
  return h('section', { class: 'vista' },
    h('h2', {}, 'Registro delle azioni'),
    righe.length ? h('ul', { class: 'elenco registro' }, righe.map((r) => h('li', { class: 'voce' },
      h('span', { class: 'meta' }, fmtData(r.data)),
      h('span', { class: `evento ${r.evento}` }, r.evento),
      h('span', { class: 'nome' }, r.riepilogo || r.percorso || r.errore || '')))) : h('p', { class: 'vuoto' }, 'Nessun evento.'));
}

async function vistaImpostazioni() {
  return h('section', { class: 'vista' },
    h('h2', {}, 'Impostazioni'),
    h('div', { class: 'scheda' }, h('h3', {}, 'Dove lavora'), h('p', {}, S.sc.nome),
      h('p', { class: 'nota' }, 'Le versioni, il registro e le proposte stanno nella cartella nascosta .scrivania dentro questo archivio.'),
      h('div', { class: 'azioni' }, h('button', { onclick: () => { dimentica(); location.reload(); } }, 'Cambia archivio'))),
    h('div', { class: 'scheda' }, h('h3', {}, 'Le regole'),
      h('ul', {},
        h('li', {}, 'Nessun file viene creato, modificato, spostato o eliminato senza la tua approvazione, per quella proposta esatta.'),
        h('li', {}, 'Prima di ogni cambiamento la versione attuale viene copiata e verificata. Se la copia non riesce, non succede niente.'),
        h('li', {}, `Le copie si conservano da 1 giorno a 1 anno (ora: ${fmtGiorni(S.sc.conservaGiorni)}) e puoi tornare indietro.`),
        h('li', {}, 'Ogni azione è nel Registro con data e ora.'))),
    h('div', { class: 'scheda' }, h('h3', {}, 'Smistamento Inbox'),
      h('p', { class: 'nota' }, 'Regole iniziali per estensione, senza intelligenza artificiale:'),
      h('ul', {}, REGOLE.map((r) => h('li', {}, `${r.cartella}: ${r.ext.join(', ')}`)))),
    h('p', { class: 'nota' }, `Scrivania ${VERSIONE} · prova gratuita, non per dati insostituibili senza altra copia.`));
}

const VISTA = { scrivania: vistaScrivania, file: vistaFile, versioni: vistaVersioni, registro: vistaRegistro, impostazioni: vistaImpostazioni };

// ---- schermata iniziale ---------------------------------------------------------
function schermataIniziale() {
  const scelta = async (fn) => {
    const archivio = await protetto(fn);
    if (archivio) await apri(archivio);
  };
  radice.replaceChildren(h('main', { class: 'iniziale' }, canvas,
    h('h1', {}, 'Scrivania'),
    h('p', {}, 'Un assistente per mettere ordine nei tuoi file. Non modifica niente senza la tua approvazione e conserva una copia di ogni versione, per tornare indietro.'),
    S.serveConsenso
      ? h('button', { class: 'primario grande', onclick: () => scelta(riattivaCartella) }, `Riattiva l’accesso a “${S.serveConsenso}”`)
      : null,
    haSpazioApp() ? h('button', { class: 'primario grande', onclick: () => scelta(usaSpazioApp) }, 'Prova nello spazio dell’app') : null,
    haCartelle() ? h('button', { class: 'grande', onclick: () => scelta(scegliCartella) }, 'Scegli una cartella del computer') : null,
    h('p', { class: 'nota' }, haCartelle()
      ? 'Lo spazio dell’app è privato e funziona ovunque. Con una cartella del computer lavori su file veri: scegli una cartella di prova, non l’intero Documenti.'
      : 'Su questo dispositivo il browser non permette di scegliere cartelle: lavori nello spazio privato dell’app e puoi scaricare i file quando vuoi.')));
}

// ---- disegno ---------------------------------------------------------------------
let versioneRender = 0;
async function render() {
  const mia = ++versioneRender;
  galleggiante.aggiorna();
  if (!S.sc) { schermataIniziale(); return; }
  inRender = true;
  const costruita = await protetto(() => VISTA[S.vista]());
  inRender = false;
  if (mia !== versioneRender) return;
  const contenuto = costruita ?? h('section', { class: 'vista' }, h('p', { class: 'vuoto' }, 'Non riesco a mostrare questa schermata.'));
  if (S.vista === 'scrivania' && !['lavora', 'dorme'].includes(mascotte.stato)) {
    mascotte.imposta(S.attesa.length || S.dubbi.length ? 'dubbio' : 'riposo');
  }
  radice.replaceChildren(...[
    h('header', { class: 'testata' },
      h('strong', { class: 'marchio' }, 'Scrivania'),
      h('span', { class: 'garanzia' }, 'Nessuna modifica senza la tua approvazione'),
      h('span', { class: 'archivio' }, S.sc.nome)),
    S.avviso ? h('div', { class: `avviso ${S.avviso.tipo}`, role: 'status' }, S.avviso.testo) : null,
    h('main', {}, contenuto),
    h('nav', { class: 'barra' }, VISTE.map(([id, nome]) => h('button', {
      class: id === S.vista ? 'attiva' : '',
      onclick: () => { S.vista = id; render(); },
    }, nome, id === 'scrivania' && S.attesa.length ? h('span', { class: 'badge' }, S.attesa.length) : null)))].filter(Boolean));
}

async function apri(archivio) {
  S.sc = await Scrivania.apri(archivio);
  await protetto(() => controlla(true));
}

async function condiviso() {
  if (!new URLSearchParams(location.search).has('condiviso') || !('caches' in window)) return;
  const cache = await caches.open('scrivania-condiviso');
  const richieste = await cache.keys();
  const files = [];
  for (const r of richieste) {
    const nome = decodeURIComponent(new URL(r.url).pathname.split('/').pop().replace(/^\d+-\d+-/, ''));
    files.push(new File([await (await cache.match(r)).blob()], nome));
  }
  history.replaceState(null, '', location.pathname);
  if (files.length) {
    await aggiungi(files);
    for (const r of richieste) await cache.delete(r);
  }
}

(async () => {
  if (finestraNativa() && inPrimoPiano) impostaPrimoPiano(true);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  const salvato = await protetto(archivioSalvato);
  if (salvato?.archivio) { await apri(salvato.archivio); await condiviso(); }
  else { S.serveConsenso = salvato?.serveConsenso ?? null; await render(); }
})();
