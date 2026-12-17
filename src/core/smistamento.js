import { estensioneDi } from './percorsi.js';

// Regole di smistamento senza AI: estensione -> cartella. Sono valori iniziali.
export const REGOLE = [
  { cartella: 'Immagini', ext: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'bmp', 'svg'] },
  { cartella: 'Documenti', ext: ['pdf', 'doc', 'docx', 'odt', 'txt', 'md', 'rtf', 'xls', 'xlsx', 'ods', 'csv', 'ppt', 'pptx'] },
  { cartella: 'Audio', ext: ['mp3', 'wav', 'm4a', 'ogg', 'flac', 'opus'] },
  { cartella: 'Video', ext: ['mp4', 'mov', 'webm', 'mkv', 'avi'] },
  { cartella: 'Archivi', ext: ['zip', 'rar', '7z', 'tar', 'gz'] },
];

export const OPZIONI_DUBBIO = ['Documenti', 'Immagini', 'Altro'];

export function destinoPer(nome) {
  const ext = estensioneDi(nome);
  if (!ext) return null;
  const regola = REGOLE.find((r) => r.ext.includes(ext));
  if (!regola) return null;
  return { cartella: regola.cartella, motivo: `Estensione .${ext} → ${regola.cartella}`, confidenza: 0.9 };
}
