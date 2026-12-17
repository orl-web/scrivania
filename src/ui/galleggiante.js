// Launcher sempre visibile: un'icona oppure una barra sul bordo, entrambe
// trascinabili. Toccare l'icona (o scorrere la barra verso l'interno) apre un
// pannello laterale con le schermate. La posizione si ricorda tra le aperture.
// Qui non si tocca nessun file: solo preferenze di aspetto in localStorage.
const CHIAVE = 'scrivania.galleggiante';
const DIM = 56;
const SOGLIA_TOCCO = 6;
const SOGLIA_SWIPE = 30;

export const PREDEFINITE = { modo: 'icona', icona: { x: 0.94, y: 0.62 }, barra: { lato: 'dx', y: 0.5 } };

const frazione = (v, d) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

// Qualunque cosa ci sia salvata, ne esce una preferenza valida.
export function pulisci(p) {
  const base = PREDEFINITE;
  const o = p && typeof p === 'object' ? p : {};
  return {
    modo: o.modo === 'barra' ? 'barra' : 'icona',
    icona: { x: frazione(o.icona?.x, base.icona.x), y: frazione(o.icona?.y, base.icona.y) },
    barra: { lato: o.barra?.lato === 'sx' ? 'sx' : 'dx', y: frazione(o.barra?.y, base.barra.y) },
  };
}

// Cosa fare quando si rilascia la barra dopo un trascinamento.
export function decidiRilascio({ lato, dx, dy, xFinale, larghezza }) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SOGLIA_TOCCO) return 'tocca';
  if ((lato === 'dx' && xFinale < larghezza / 2) || (lato === 'sx' && xFinale > larghezza / 2)) return 'cambia-lato';
  const verso = lato === 'dx' ? -dx : dx;
  if (verso > SOGLIA_SWIPE && verso > Math.abs(dy)) return 'apri';
  return 'riposiziona';
}

export const latoDelPannello = (pref) => (pref.modo === 'barra' ? pref.barra.lato : pref.icona.x < 0.5 ? 'sx' : 'dx');

function leggi() {
  try { return pulisci(JSON.parse(localStorage.getItem(CHIAVE))); } catch { return pulisci(null); }
}

function h(tag, attrs = {}, ...figli) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of figli.flat()) if (f != null && f !== false) el.append(f.nodeType ? f : document.createTextNode(String(f)));
  return el;
}

// opzioni: voci() -> [{id, nome, attiva, badge}], scegli(id), azioni() -> [{nome, fn}]
export function creaGalleggiante({ voci, scegli, azioni = () => [], icona = 'icons/icon-192.png' }) {
  let pref = leggi();
  const salva = () => { try { localStorage.setItem(CHIAVE, JSON.stringify(pref)); } catch { /* spazio non disponibile: resta per questa sessione */ } };

  const badge = h('span', { class: 'galleggiante-badge', hidden: true });
  const bolla = h('button', { class: 'galleggiante', type: 'button', 'aria-label': 'Apri il menu di Scrivania (trascinami per spostarmi)', 'aria-haspopup': 'dialog' },
    h('img', { src: icona, alt: '', draggable: 'false' }), badge);
  const maniglia = h('div', { class: 'maniglia', role: 'button', tabindex: '0', 'aria-label': 'Apri il menu di Scrivania (scorri verso l’interno o trascinami)', 'aria-haspopup': 'dialog' },
    h('span', { class: 'maniglia-segno' }), h('span', { class: 'galleggiante-badge', hidden: true }));
  const fondo = h('div', { class: 'cassetto-fondo', hidden: true });
  const cassetto = h('aside', { class: 'cassetto', role: 'dialog', 'aria-label': 'Menu di Scrivania', hidden: true });
  document.body.append(fondo, cassetto, bolla, maniglia);

  let aperto = false;
  const pendenti = () => voci().reduce((n, v) => n + (v.badge || 0), 0);

  function posizioni() {
    const L = window.innerWidth;
    const A = window.innerHeight;
    const bx = Math.round(pref.icona.x * Math.max(0, L - DIM));
    const by = Math.round(pref.icona.y * Math.max(0, A - DIM));
    bolla.style.transform = `translate(${bx}px, ${by}px)`;
    const altM = maniglia.offsetHeight || 84;
    const my = Math.round(pref.barra.y * Math.max(0, A - altM));
    maniglia.style.transform = `translate(0, ${my}px)`;
    maniglia.classList.toggle('sx', pref.barra.lato === 'sx');
    bolla.hidden = pref.modo !== 'icona';
    maniglia.hidden = pref.modo !== 'barra';
    const n = pendenti();
    for (const b of document.querySelectorAll('.galleggiante-badge')) { b.hidden = !n; b.textContent = n; }
  }

  function costruisciCassetto() {
    const lato = latoDelPannello(pref);
    cassetto.classList.toggle('sx', lato === 'sx');
    const chiudi = () => apri(false);
    const modo = (m) => h('button', {
      type: 'button', class: pref.modo === m ? 'primario' : '', 'aria-pressed': String(pref.modo === m),
      onclick: () => { pref.modo = m; salva(); costruisciCassetto(); posizioni(); },
    }, m === 'icona' ? 'Icona' : 'Barra laterale');
    cassetto.replaceChildren(
      h('div', { class: 'cassetto-testa' }, h('strong', {}, 'Scrivania'),
        h('button', { type: 'button', class: 'link', 'aria-label': 'Chiudi il menu', onclick: chiudi }, 'Chiudi')),
      voci().length ? h('nav', { class: 'cassetto-voci' }, voci().map((v) => h('button', {
        type: 'button', class: v.attiva ? 'attiva' : '', onclick: () => { chiudi(); scegli(v.id); },
      }, v.nome, v.badge ? h('span', { class: 'badge' }, v.badge) : null))) : h('p', { class: 'nota' }, 'Scegli prima dove lavorare.'),
      azioni().length ? h('div', { class: 'cassetto-azioni' }, azioni().map((a) => h('button', { type: 'button', onclick: () => { chiudi(); a.fn(); } }, a.nome))) : null,
      h('div', { class: 'cassetto-aspetto' },
        h('p', { class: 'nota' }, 'Come mostrare il pulsante sempre visibile. Trascinalo dove vuoi.'),
        h('div', { class: 'azioni' }, modo('icona'), modo('barra')),
        h('div', { class: 'azioni' }, h('button', {
          type: 'button',
          onclick: () => { pref = pulisci({ modo: pref.modo }); salva(); costruisciCassetto(); posizioni(); },
        }, 'Rimetti al posto'))));
  }

  function apri(si) {
    aperto = si;
    if (si) costruisciCassetto();
    cassetto.hidden = fondo.hidden = !si;
    requestAnimationFrame(() => { cassetto.classList.toggle('visibile', si); fondo.classList.toggle('visibile', si); });
    if (si) cassetto.querySelector('button')?.focus();
    else (pref.modo === 'icona' ? bolla : maniglia).focus?.({ preventScroll: true });
  }
  fondo.addEventListener('click', () => apri(false));
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aperto) apri(false); });

  // scorrere il pannello verso il bordo lo chiude
  let inizio = null;
  cassetto.addEventListener('pointerdown', (e) => { inizio = { x: e.clientX, y: e.clientY }; });
  cassetto.addEventListener('pointerup', (e) => {
    if (!inizio) return;
    const dx = e.clientX - inizio.x;
    const dy = e.clientY - inizio.y;
    inizio = null;
    const verso = cassetto.classList.contains('sx') ? -dx : dx;
    if (verso > 60 && verso > Math.abs(dy) * 1.5) apri(false);
  });
  cassetto.addEventListener('pointercancel', () => { inizio = null; });

  // ---- icona: trascinabile ovunque, un tocco apre il pannello ----
  function trascina(el, { alMuovere, alRilascio }) {
    let g = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      const r = el.getBoundingClientRect();
      g = { x0: e.clientX, y0: e.clientY, ox: r.left, oy: r.top, dx: 0, dy: 0, id: e.pointerId };
      el.classList.add('trascinata');
    });
    el.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return;
      g.dx = e.clientX - g.x0;
      g.dy = e.clientY - g.y0;
      if (Math.max(Math.abs(g.dx), Math.abs(g.dy)) >= SOGLIA_TOCCO) alMuovere(g, el);
    });
    const fine = (e) => {
      if (!g || e.pointerId !== g.id) return;
      const caduto = g;
      g = null;
      el.classList.remove('trascinata');
      if (e.type === 'pointercancel') { posizioni(); return; }
      alRilascio(caduto, el);
    };
    el.addEventListener('pointerup', fine);
    el.addEventListener('pointercancel', fine);
  }

  trascina(bolla, {
    alMuovere: (g) => {
      const L = window.innerWidth - DIM;
      const A = window.innerHeight - DIM;
      const x = Math.min(L, Math.max(0, g.ox + g.dx));
      const y = Math.min(A, Math.max(0, g.oy + g.dy));
      bolla.style.transform = `translate(${x}px, ${y}px)`;
      g.x = x; g.y = y;
    },
    alRilascio: (g) => {
      if (Math.max(Math.abs(g.dx), Math.abs(g.dy)) < SOGLIA_TOCCO) { apri(!aperto); return; }
      const L = Math.max(1, window.innerWidth - DIM);
      const A = Math.max(1, window.innerHeight - DIM);
      pref.icona = { x: frazione(g.x / L, 0.9), y: frazione(g.y / A, 0.6) };
      salva();
      posizioni();
    },
  });
  bolla.addEventListener('click', (e) => { if (e.detail === 0) apri(!aperto); }); // tastiera
  bolla.addEventListener('keydown', (e) => {
    const passo = e.shiftKey ? 0.1 : 0.03;
    const d = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] }[e.key];
    if (!d) return;
    e.preventDefault();
    pref.icona = { x: frazione(pref.icona.x + d[0], 0.9), y: frazione(pref.icona.y + d[1], 0.6) };
    salva();
    posizioni();
  });

  // ---- barra: scorri verso l'interno per aprire, trascina per spostare ----
  trascina(maniglia, {
    alMuovere: (g) => {
      const A = window.innerHeight - maniglia.offsetHeight;
      const y = Math.min(A, Math.max(0, g.oy + g.dy));
      const larghezzaM = maniglia.offsetWidth;
      const x = Math.min(window.innerWidth - larghezzaM, Math.max(0, g.ox + g.dx));
      maniglia.style.transform = `translate(${x - (pref.barra.lato === 'dx' ? window.innerWidth - larghezzaM : 0)}px, ${y}px)`;
      g.y = y; g.x = x;
    },
    alRilascio: (g) => {
      const esito = decidiRilascio({
        lato: pref.barra.lato, dx: g.dx, dy: g.dy, larghezza: window.innerWidth,
        xFinale: g.x ?? g.ox,
      });
      const A = Math.max(1, window.innerHeight - maniglia.offsetHeight);
      if (esito === 'tocca') { apri(!aperto); return; }
      if (esito === 'cambia-lato') pref.barra = { lato: pref.barra.lato === 'dx' ? 'sx' : 'dx', y: frazione(g.y / A, 0.5) };
      else if (esito === 'riposiziona') pref.barra = { ...pref.barra, y: frazione(g.y / A, 0.5) };
      salva();
      posizioni();
      if (esito === 'apri') apri(true);
    },
  });
  maniglia.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apri(!aperto); return; }
    const passo = e.shiftKey ? 0.1 : 0.03;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      pref.barra = { ...pref.barra, y: frazione(pref.barra.y + (e.key === 'ArrowUp' ? -passo : passo), 0.5) };
      salva(); posizioni();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      pref.barra = { ...pref.barra, lato: e.key === 'ArrowLeft' ? 'sx' : 'dx' };
      salva(); posizioni();
    }
  });

  window.addEventListener('resize', posizioni);
  posizioni();
  return { aggiorna: () => { posizioni(); if (aperto) costruisciCassetto(); }, apri, get preferenze() { return pref; } };
}
