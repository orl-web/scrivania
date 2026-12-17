// Mascotte originale: un personaggio pixel seduto alla scrivania.
// Stati: riposo, lavora, dubbio, dorme. Dopo 2 minuti senza interazioni
// l'animazione si ferma da sola (niente timer attivi finché non serve).
const C = {
  pelle: '#f2c8a0', capelli: '#3a2a1a', maglia: '#4cc9a0', scrivania: '#8b5a2b', fronte: '#6b4423',
  pc: '#9aa5b1', schermo: '#252c36', luce: '#4cc9a0', tazza: '#e2574a', pianta: '#4a9d5b',
  vaso: '#b5654a', z: '#9aa3b2', occhi: '#222831', bocca: '#b5654a', testo: '#c9f7e6',
};
const W = 32;
const H = 22;
const S = 8;
const DORMI_DOPO = 120000;

export function creaMascotte(canvas) {
  canvas.width = W * S;
  canvas.height = H * S;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  let stato = 'riposo';
  let t = 0;
  let timer = null;
  let ultima = Date.now();

  const r = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x * S, y * S, w * S, h * S); };

  function disegna() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // pianta
    r(2, 13, 3, 3, C.vaso); r(2, 10, 1, 3, C.pianta); r(3, 9, 1, 4, C.pianta); r(4, 11, 1, 2, C.pianta);
    // scrivania
    r(1, 16, 30, 2, C.scrivania); r(2, 18, 28, 3, C.fronte); r(3, 21, 2, 1, C.fronte); r(27, 21, 2, 1, C.fronte);
    // tazza
    r(7, 14, 2, 2, C.tazza); r(9, 14, 1, 1, C.tazza);
    // computer
    const attiva = stato === 'lavora';
    const schermo = stato === 'dorme' ? '#1c2128' : C.luce;
    r(19, 15, 10, 1, C.pc); r(20, 8, 8, 7, C.schermo); r(21, 9, 6, 5, stato === 'dorme' ? '#1c2128' : '#1f3f38');
    if (stato !== 'dorme') {
      const k = attiva ? t % 4 : 0;
      r(22, 10, 3 + (k % 2), 1, C.testo);
      r(22, 12, 2 + ((k + 1) % 3), 1, C.testo);
      r(25, 11, 1, 1, schermo);
    }
    // personaggio
    r(10, 12, 7, 4, C.maglia);
    r(11, 5, 6, 6, C.pelle);
    r(11, 4, 6, 2, C.capelli); r(10, 5, 1, 3, C.capelli); r(17, 5, 1, 2, C.capelli);
    const occhiChiusi = stato === 'dorme' || (stato === 'riposo' && t % 24 === 0);
    if (occhiChiusi) { r(12, 8, 1, 1, C.occhi); r(15, 8, 1, 1, C.occhi); }
    else { r(12, 7, 1, 2, C.occhi); r(15, 7, 1, 2, C.occhi); }
    if (stato === 'dubbio') r(13, 10, 1, 1, C.bocca); else r(13, 10, 2, 1, C.bocca);
    // braccio e mano verso il computer
    r(16, 12, 3, 2, C.maglia);
    r(19, attiva && t % 2 ? 14 : 13, 2, 2, C.pelle);
    // fumetti: ? se dubbio, z se dorme
    if (stato === 'dubbio') {
      r(19, 2, 3, 1, C.z); r(21, 3, 1, 1, C.z); r(20, 4, 1, 1, C.z); r(20, 6, 1, 1, C.z);
    }
    if (stato === 'dorme') {
      for (const [x, y] of [[18, 3], [21, 1]]) { r(x, y, 3, 1, C.z); r(x + 1, y + 1, 1, 1, C.z); r(x, y + 2, 3, 1, C.z); }
    }
  }

  function ferma() {
    if (timer) { clearInterval(timer); timer = null; }
  }
  function tick() {
    t += 1;
    if (stato === 'riposo' && Date.now() - ultima > DORMI_DOPO) {
      stato = 'dorme';
      ferma();
    }
    disegna();
  }
  function avvia() {
    if (!timer) timer = setInterval(tick, 250);
  }

  disegna();
  avvia();
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) {
    window.addEventListener(ev, () => {
      ultima = Date.now();
      if (stato === 'dorme') { stato = 'riposo'; disegna(); avvia(); }
    }, { passive: true });
  }

  return {
    imposta(s) {
      stato = s;
      ultima = Date.now();
      disegna();
      avvia();
    },
    get stato() { return stato; },
  };
}
