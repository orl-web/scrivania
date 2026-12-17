export const enc = new TextEncoder();
export const dec = new TextDecoder();

export async function sha256(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function nuovoId() {
  const t = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const r = crypto.getRandomValues(new Uint8Array(3));
  return `${t}-${Array.from(r, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export const ID_VALIDO = /^[0-9]{14}-[0-9a-f]{6}$/;

export function canonico(v) {
  if (Array.isArray(v)) return v.map(canonico);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonico(v[k])]));
  }
  return v;
}
