// La schermata del conto come un pannello a LED: ogni lucina e' un punto netto, acceso o spento.
(function () {
  // lettere 5x7, una riga per numero (bit 4 = colonna di sinistra)
  const L = {
    A: [14,17,17,31,17,17,17], B: [30,17,17,30,17,17,30], C: [14,17,16,16,16,17,14], D: [30,17,17,17,17,17,30],
    E: [31,16,16,30,16,16,31], G: [14,17,16,23,17,17,15], I: [14,4,4,4,4,4,14], L: [16,16,16,16,16,16,31],
    M: [17,27,21,21,17,17,17], N: [17,25,25,21,19,19,17], O: [14,17,17,17,17,17,14], R: [30,17,17,30,20,18,17],
    S: [15,16,16,14,1,1,30], T: [31,4,4,4,4,4,4], U: [17,17,17,17,17,17,14], Z: [31,1,2,4,8,16,31],
    0: [14,17,19,21,25,17,14], 2: [14,17,1,2,4,8,31], 7: [31,1,2,4,8,8,8], ' ': [0,0,0,0,0,0,0]
  };
  const tela = document.createElement('canvas'), fondo = document.createElement('canvas');
  tela.className = 'led-tela'; tela.setAttribute('aria-hidden', 'true');
  const g = tela.getContext('2d');
  let prima = '', griglia = '', punti = null, carattere = false;
  document.fonts.load('700 100px "Inter Display"').then(() => { carattere = true; });

  // Le cifre grandi nascono dal carattere della pagina, campionato un LED alla volta
  const cifre = {};
  function cifra(d, w, h) {
    const k = d + ':' + w;
    if (cifre[k]) return cifre[k];
    const n = 6, c = document.createElement('canvas'); c.width = w * n; c.height = h * n;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.font = '700 ' + Math.round(h * n / .727) + 'px "Inter Display"';
    const m = x.measureText('0'), largo = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
    const q = x.measureText(d), mezzo = (q.actualBoundingBoxRight - q.actualBoundingBoxLeft) / 2;
    x.translate(w * n / 2, h * n); x.scale(Math.min(1, w * n / largo), 1); x.fillText(d, -mezzo, 0);
    const a = x.getImageData(0, 0, w * n, h * n).data, si = [];
    for (let r = 0; r < h; r++) for (let co = 0; co < w; co++) {
      let s = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s += a[((r * n + i) * w * n + co * n + j) * 4 + 3];
      if (s > 127 * n * n) si.push([co, r]);
    }
    return (cifre[k] = si);
  }

  // Un punto del pannello, disegnato una volta e poi ripetuto
  function punto(p, centro, colore, bordo) {
    const c = document.createElement('canvas'); c.width = c.height = p;
    const x = c.getContext('2d'), m = p / 2;
    if (bordo) {                       // un filo di bagliore che resta dentro la sua casella
      const a = x.createRadialGradient(m, m, p * .3, m, m, p * .52);
      a.addColorStop(0, bordo); a.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = a; x.fillRect(0, 0, p, p);
    }
    const f = x.createRadialGradient(m - p * .06, m - p * .06, 0, m, m, p * .4);
    f.addColorStop(0, centro); f.addColorStop(.55, colore); f.addColorStop(1, colore);
    x.fillStyle = f; x.beginPath(); x.arc(m, m, p * (bordo ? .4 : .33), 0, 7); x.fill();
    return c;
  }

  function pannello(s) {
    const corpo = document.body;
    if (!carattere || !corpo.classList.contains('nero') || s <= 20) return;
    if (!tela.isConnected) { document.querySelector('main').appendChild(tela); corpo.classList.add('led'); }
    const dpr = Math.min(2, window.devicePixelRatio || 1), cw = Math.round(innerWidth * dpr), ch = Math.round(innerHeight * dpr);
    const comandi = document.getElementById('attiva').hidden && document.getElementById('cassa').hidden ? innerHeight : document.querySelector('.sotto').getBoundingClientRect().top;
    const fase = Math.floor(Date.now() / 250) % 4;
    const chiave = [s, cw, ch, Math.round(comandi), fase].join();
    if (chiave === prima) return;
    prima = chiave;

    const piedi = innerHeight > innerWidth, ultimo = s < 60;
    const cols = piedi ? 90 : 180;
    // righe dove comincia ogni pezzo
    const R = piedi
      ? (ultimo ? { tri: 0, att: 23, sub: [34, 43], cifre: [57], nomi: [113], fine: 120 }
                : { tri: 0, att: 23, sub: [34, 43], cifre: [57, 101], nomi: [90, 134], fine: 141 })
      : (ultimo ? { tri: 0, att: 23, sub: [41], cifre: [54], nomi: [108], fine: 115 }
                : { tri: 0, att: 23, sub: [41], cifre: [55], nomi: [89], fine: 96 });
    const alto = Math.min(ch, comandi * dpr), sopra = piedi ? 30 * dpr : 14 * dpr;
    const p = Math.max(2, Math.floor(Math.min(cw / (cols + 4), (alto - sopra - 10 * dpr) / R.fine)));
    const nc = Math.ceil(cw / p), nr = Math.ceil(ch / p);
    const x0 = Math.round((cw / p - cols) / 2), y0 = Math.max(0, Math.round((sopra + alto - R.fine * p) / 2 / p));
    const ox = Math.round((cw - nc * p) / 2), oy = 0;

    const g2 = [cw, ch, p].join();
    if (g2 !== griglia) {
      griglia = g2;
      tela.width = fondo.width = cw; tela.height = fondo.height = ch;
      punti = {
        spento: punto(p, '#2c0a07', '#240806'),
        rosso: punto(p, '#ffc2a8', '#ff2a12', 'rgba(255,40,10,.34)'),
        panna: punto(p, '#ffffff', '#ffdcae', 'rgba(255,200,140,.24)'),
        ombra: punto(p, '#8a1a0e', '#70130a')
      };
      const f = fondo.getContext('2d');
      f.fillStyle = '#050000'; f.fillRect(0, 0, cw, ch);
      for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) f.drawImage(punti.spento, ox + c * p, oy + r * p);
    }
    g.drawImage(fondo, 0, 0);
    const acceso = (c, r, t) => g.drawImage(punti[t || 'rosso'], ox + c * p, oy + r * p);
    const led = (c, r, t) => acceso(x0 + c, y0 + r, t);
    function scritta(testo, riga, scala, tinta, centro) {
      const w = testo.length * 6 * scala - scala, sx = Math.round((centro === undefined ? cols / 2 : centro) - w / 2);
      [...testo].forEach((l, i) => L[l].forEach((bit, r) => {
        for (let c = 0; c < 5; c++) if (bit & (16 >> c))
          for (let a = 0; a < scala; a++) for (let b = 0; b < scala; b++) led(sx + (i * 6 + c) * scala + a, riga + r * scala + b, tinta);
      }));
    }

    // triangolo di allarme con gli anelli che si allargano
    const meta = Math.floor(cols / 2);
    const cerchio = 13 + fase * 3;
    for (let r = -2; r < 20; r++) for (let c = -cerchio; c <= cerchio; c++)
      if (Math.abs(Math.hypot(c, r - 11) - cerchio) < .5 && Math.abs(c) > 12) led(meta + c, R.tri + r, 'ombra');
    for (let r = 0; r < 19; r++) {
      const m = Math.round(r * .62);
      for (let c = -m; c <= m; c++) {
        const bordo = r >= 17 || Math.abs(c) >= m - 1;
        const segno = Math.abs(c) <= 1 && ((r >= 6 && r <= 11) || (r >= 13 && r <= 14));
        if (bordo || segno) led(meta + c, R.tri + r);
      }
    }
    scritta('ATTENZIONE', R.att, piedi ? 1 : 2);
    if (piedi) { scritta('RILASCIO BOMBA', R.sub[0], 1, 'panna'); scritta('2027 TRA', R.sub[1], 1, 'panna'); }
    else scritta('RILASCIO BOMBA 2027 TRA', R.sub[0], 1, 'panna');

    // cifre
    const n = v => String(v).padStart(2, '0');
    const valori = [n(Math.floor(s / 86400)), n(Math.floor(s / 3600) % 24), n(Math.floor(s / 60) % 60), n(s % 60)];
    const nomi = ['GIORNI', 'ORE', 'MINUTI', 'SECONDI'];
    const W = ultimo ? 29 : 17, H = ultimo ? 50 : 30, coppia = W * 2 + (ultimo ? 4 : 2), spazio = 10;
    const metti = (testo, sx, riga) => [...testo].forEach((d, i) => cifra(d, W, H).forEach(([c, r]) => led(sx + i * (coppia - W) + c, riga + r)));
    if (ultimo) {
      const sx = meta - Math.floor(coppia / 2);
      metti(valori[3], sx, R.cifre[0]); scritta('SECONDI', R.nomi[0], 1, 'panna');
      return;
    }
    const gruppi = piedi ? [[0, 1], [2, 3]] : [[0, 1, 2, 3]];
    gruppi.forEach((gr, riga) => {
      const tot = gr.length * coppia + (gr.length - 1) * spazio;
      let sx = Math.round((cols - tot) / 2);
      gr.forEach((i, k) => {
        metti(valori[i], sx, R.cifre[riga]);
        scritta(nomi[i], R.nomi[riga], 1, 'panna', sx + coppia / 2);
        sx += coppia;
        if (k < gr.length - 1) {
          for (const r of [9, 19]) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) led(sx + 3 + a, R.cifre[riga] + r + b, fase < 2 ? 'rosso' : 'ombra');
          sx += spazio;
        }
      });
    });
  }
  window.pannelloLed = pannello;
})();
