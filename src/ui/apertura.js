// Unico punto dell'interfaccia che crea un archivio: sceglie dove l'app lavora.
// Qui non si legge né si scrive nessun file dell'utente.
import { ArchivioCartella } from '../storage/fsa.js';

const CHIAVE = 'scrivania.archivio';

function db() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('scrivania', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}
async function leggi(k) {
  const d = await db();
  return new Promise((ok, ko) => {
    const q = d.transaction('kv').objectStore('kv').get(k);
    q.onsuccess = () => ok(q.result);
    q.onerror = () => ko(q.error);
  });
}
async function salva(k, v) {
  const d = await db();
  return new Promise((ok, ko) => {
    const q = d.transaction('kv', 'readwrite').objectStore('kv').put(v, k);
    q.onsuccess = () => ok();
    q.onerror = () => ko(q.error);
  });
}

// Nel WebView dell'app Android il selettore di cartelle esiste ma si interrompe subito: lo si nasconde.
export const haCartelle = () => 'showDirectoryPicker' in window && !window.Capacitor?.isNativePlatform?.();
export const haSpazioApp = () => !!(navigator.storage && navigator.storage.getDirectory);

export async function usaSpazioApp() {
  const radice = await navigator.storage.getDirectory();
  const dir = await radice.getDirectoryHandle('spazio', { create: true });
  localStorage.setItem(CHIAVE, 'app');
  return new ArchivioCartella(dir, 'Spazio dell’app (su questo dispositivo)');
}

export async function scegliCartella() {
  const h = await window.showDirectoryPicker({ mode: 'readwrite' });
  await salva('radice', h);
  localStorage.setItem(CHIAVE, 'cartella');
  return new ArchivioCartella(h, h.name);
}

// Riapre l'archivio usato l'ultima volta. Per una cartella del computer il
// browser può chiedere un nuovo consenso: serve un gesto dell'utente.
export async function archivioSalvato() {
  const tipo = localStorage.getItem(CHIAVE);
  if (tipo === 'app' && haSpazioApp()) return { archivio: await usaSpazioApp() };
  if (tipo === 'cartella') {
    const h = await leggi('radice');
    if (!h) return null;
    if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return { archivio: new ArchivioCartella(h, h.name) };
    return { serveConsenso: h.name };
  }
  return null;
}

export async function riattivaCartella() {
  const h = await leggi('radice');
  if ((await h.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('Consenso non concesso');
  return new ArchivioCartella(h, h.name);
}

export function dimentica() {
  localStorage.removeItem(CHIAVE);
}
