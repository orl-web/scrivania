// Cartella interna dove l'app tiene versioni, proposte, log e configurazione.
export const STORE = '.scrivania';

export function normalizza(p) {
  if (typeof p !== 'string') throw new Error('Percorso non valido');
  const parti = p.replace(/\\/g, '/').split('/').filter((x) => x && x !== '.');
  if (!parti.length) throw new Error('Percorso vuoto');
  for (const x of parti) {
    if (x === '..') throw new Error('Percorso fuori dalla cartella di lavoro');
    if (/[\u0000-\u001f<>:"|?*]/.test(x)) throw new Error(`Carattere non consentito in "${x}"`);
    if (x.length > 200) throw new Error('Nome troppo lungo');
  }
  return parti.join('/');
}

export const nelloStore = (p) => p.split('/')[0].toLowerCase() === STORE;

export function cartellaDi(p) {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i);
}

export function nomeDi(p) {
  return p.slice(p.lastIndexOf('/') + 1);
}

export const unisci = (dir, nome) => (dir ? `${dir}/${nome}` : nome);

export function estensioneDi(nome) {
  const i = nome.lastIndexOf('.');
  return i <= 0 ? '' : nome.slice(i + 1).toLowerCase();
}
