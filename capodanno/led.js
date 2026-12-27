// Versione nera: tutto il conto (triangolo, scritte, numeri) su un'unica griglia di LED uguali e allineati.
// Le forme sono quelle di Inter Display, il carattere della pagina, campionate un LED alla volta.
(function () {
  const FONT = '"Inter LED"', ALTEZZA = .727;          // altezza delle maiuscole rispetto al corpo
  const tela = document.createElement('canvas'), fondo = document.createElement('canvas'), fermo = document.createElement('canvas');
  tela.className = 'led-tela'; tela.setAttribute('aria-hidden', 'true');
  const g = tela.getContext('2d');
  let griglia = '', scena = '', quadro = '', luci = null, anello = null;

  const misura = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const forme = {};
  // lo stesso file della pagina, ma si disegna solo quando e' davvero arrivato
  let carattere = false;
  new FontFace('Inter LED', 'url(font/InterDisplay-Bold.woff2)', { weight: '700' }).load()
    .then(f => { document.fonts.add(f); carattere = true; }).catch(() => {});
  // Una lettera alta `righe` LED: larghezza arrotondata a LED interi, cosi' resta simmetrica e nitida
  function lettera(l, righe) {
    const k = l + righe;
    if (forme[k]) return forme[k];
    const corpo = righe / ALTEZZA, n = 8;
    misura.font = '700 1000px ' + FONT;
    const m = misura.measureText(l), avanza = m.width / 1000 * corpo;
    if (l === ' ') return (forme[k] = { w: 0, avanza, prima: 0, punti: [] });
    const sx = -m.actualBoundingBoxLeft, largo = m.actualBoundingBoxRight - sx, alto = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    let w = Math.max(1, Math.round(largo / 1000 * corpo));
    if (l === 'T' && (w - lettera('I', righe).w) % 2) w++;     // gamba della T al centro esatto
    const c = document.createElement('canvas'); c.width = w * n; c.height = righe * n;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.font = '700 1000px ' + FONT;
    x.scale(w * n / largo, righe * n / alto);
    x.fillText(l, -sx, m.actualBoundingBoxAscent);
    return (forme[k] = { w, avanza, prima: sx / 1000 * corpo, punti: campiona(x, w, righe, n) });
  }
  function campiona(x, w, h, n) {
    const a = x.getImageData(0, 0, w * n, h * n).data, si = [];
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      let s = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s += a[((r * n + i) * w * n + c * n + j) * 4 + 3];
      if (s > 255 * n * n * .38) si.push([c, r]);
    }
    return si;
  }
  function triangolo(h) {
    if (forme['tri' + h]) return forme['tri' + h];
    const n = 8, w = Math.round(h * 1.14 / 2) * 2, c = document.createElement('canvas'); c.width = w * n; c.height = h * n;
    const x = c.getContext('2d', { willReadFrequently: true }), t = h * .1, m = w / 2;
    x.scale(n, n); x.lineWidth = t; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(m, t * .9); x.lineTo(w - t * .75, h - t / 2); x.lineTo(t * .75, h - t / 2); x.closePath(); x.stroke();
    const b = Math.max(1, Math.round(h * .055));
    const a = Math.round(h * .36), f = Math.round(h * .66), q = Math.round(h * .73);
    x.fillRect(m - b, a, b * 2, f - a); x.fillRect(m - b, q, b * 2, b * 2);
    return (forme['tri' + h] = { w, punti: campiona(x, w, h, n) });
  }

  // Una lucina: tonda, netta, con il centro piu' chiaro. Fuori dal suo cerchio non esce luce.
  function lucina(p, centro, mezzo, bordo, raggio) {
    const n = 8, c = document.createElement('canvas'); c.width = c.height = p * n;
    const x = c.getContext('2d'), m = p * n / 2, r = p * n * raggio;
    const l = x.createRadialGradient(m, m, 0, m, m, r);
    l.addColorStop(0, centro); l.addColorStop(.3, centro); l.addColorStop(.65, mezzo); l.addColorStop(1, bordo);
    x.fillStyle = l; x.beginPath(); x.arc(m, m, r, 0, 7); x.fill();
    const d = document.createElement('canvas'); d.width = d.height = p;
    const y = d.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, p, p);
    return d;
  }

  const due = v => String(v).padStart(2, '0');

  window.pannelloLed = function (s) {
    const corpo = document.body;
    if (!corpo.classList.contains('nero') || s <= 20 || !carattere) return;
    if (!tela.isConnected) { corpo.appendChild(tela); corpo.classList.add('led'); }
    const dpr = Math.min(3, window.devicePixelRatio || 1), cw = Math.round(innerWidth * dpr), ch = Math.round(innerHeight * dpr);
    const visibile = id => { const e = document.getElementById(id); return e && !e.hidden && e.offsetHeight > 0; };
    const comandi = ['attiva', 'cassa', 'biglietto'].some(visibile);
    const occupato = comandi || visibile('avviso');
    const limite = occupato ? Math.round(document.querySelector('.sotto').getBoundingClientRect().top * dpr) : ch;
    const piedi = innerHeight > innerWidth, ultimo = s < 60, acceso = Date.now() % 1000 < 500, firma = !comandi;

    // misure in LED
    const M = piedi
      ? { colonne: 150, tri: 24, att: 11, sub: 8, cifra: ultimo ? 66 : 34, nome: 9, spazio: 14, traccia: .16 }
      : { colonne: 300, tri: 25, att: 13, sub: 9, cifra: ultimo ? 54 : 33, nome: 9, spazio: 20, traccia: .22 };
    const righeSub = piedi ? ['RILASCIO BOMBA', '2027 TRA'] : ['RILASCIO BOMBA 2027 TRA'];
    const file = ultimo ? [[3]] : piedi ? [[0, 1], [2, 3]] : [[0, 1, 2, 3]];
    const blocco = M.cifra + (ultimo ? 0 : 5 + M.nome);
    const alto = M.tri + 5 + M.att + 5 + righeSub.length * (M.sub + 4) - 4 + 9 + file.length * (blocco + 9) - 9 + (firma ? 11 + M.nome : 0);
    const testa = 34 * dpr, coda = occupato ? 14 * dpr : 24 * dpr;
    const p = Math.max(2, Math.min(Math.floor(cw / M.colonne), Math.floor((limite - testa - coda) / alto)));

    const nuovaGriglia = [cw, ch, p].join();
    if (nuovaGriglia !== griglia) {
      griglia = nuovaGriglia; scena = '';
      for (const c of [tela, fondo, fermo]) { c.width = cw; c.height = ch; }
      luci = {
        spento: lucina(p, '#2a0806', '#220605', '#180303', .4),
        rosso: lucina(p, '#ff9a72', '#ff2c10', '#e81800', .46),
        panna: lucina(p, '#fffaf0', '#ffdca8', '#eebc7c', .46),
        fioco: lucina(p, '#5c120a', '#4e0e07', '#3c0804', .44),
        tenue: lucina(p, '#a82413', '#941a0c', '#761006', .45)
      };
      const f = fondo.getContext('2d');
      f.fillStyle = '#050000'; f.fillRect(0, 0, cw, ch);
      const fila = document.createElement('canvas'); fila.width = p; fila.height = p; fila.getContext('2d').drawImage(luci.spento, 0, 0);
      f.fillStyle = f.createPattern(fila, 'repeat'); f.fillRect(0, 0, cw, ch);
    }
    const nc = Math.floor(cw / p), nr = Math.floor(ch / p), meta = nc / 2;
    const cima = Math.max(Math.ceil(testa / p), Math.round((testa + limite - coda) / 2 / p - alto / 2));
    const centro = Math.round(meta);

    const nuovaScena = [griglia, limite, s, acceso, firma].join('|');
    if (nuovaScena !== scena) {
      scena = nuovaScena; quadro = '';
      const f = fermo.getContext('2d');
      f.drawImage(fondo, 0, 0);
      const metti = (forma, c, r, tinta) => { for (const [a, b] of forma.punti) f.drawImage(luci[tinta], (c + a) * p, (r + b) * p); };
      const scritta = (testo, mezzo, r, righe, tinta, traccia) => {
        const pezzi = []; let x = 0;
        for (const l of testo) {
          const o = lettera(l, righe);
          pezzi.push([o, Math.round(x + o.prima)]); x += o.avanza + traccia * righe / ALTEZZA;
        }
        const primo = pezzi[0][1], fine = pezzi[pezzi.length - 1], largo = fine[1] + fine[0].w - primo;
        const sx = Math.round(mezzo - largo / 2) - primo;
        for (const [o, c] of pezzi) metti(o, sx + c, r, tinta);
      };
      // tacche lungo i bordi
      for (let c = centro % 16; c < nc; c += 16) for (let r = 0; r < 3; r++) for (const y of [r + 1, nr - 2 - r]) f.drawImage(luci.tenue, c * p, y * p);

      let r = cima;
      const t = triangolo(M.tri);
      metti(t, centro - t.w / 2, r, 'rosso');
      anello = { c: centro - .5, r: r + M.tri * .6, base: M.tri * .78, basso: r + M.tri + 3 };
      r += M.tri + 5;
      scritta('ATTENZIONE', centro, r, M.att, 'rosso', M.traccia * 1.1); r += M.att + 5;
      for (const riga of righeSub) { scritta(riga, centro, r, M.sub, 'panna', M.traccia * .75); r += M.sub + 4; }
      r += 5;

      const valori = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map(due);
      const nomi = ['GIORNI', 'ORE', 'MINUTI', 'SECONDI'];
      const passo = Math.round(M.cifra / ALTEZZA * .64), coppia = passo * 2;
      for (const gruppo of file) {
        let x = Math.round(centro - (gruppo.length * coppia + (gruppo.length - 1) * M.spazio) / 2);
        gruppo.forEach((i, n) => {
          [...valori[i]].forEach((d, k) => { const o = lettera(d, M.cifra); metti(o, x + k * passo + Math.round((passo - o.w) / 2), r, 'rosso'); });
          if (!ultimo) scritta(nomi[i], x + coppia / 2, r + M.cifra + 5, M.nome, 'panna', .13);
          x += coppia;
          if (n < gruppo.length - 1) {
            const lato = 6, c0 = x + (M.spazio - lato) / 2;
            for (const y of [.3, .7]) for (let a = 0; a < lato; a++) for (let b = 0; b < lato; b++)
              if (Math.hypot(a - 2.5, b - 2.5) < 3.2) f.drawImage(luci[acceso ? 'rosso' : 'fioco'], (c0 + a) * p, (r + Math.round(M.cifra * y) - 3 + b) * p);
            x += M.spazio;
          }
        });
        r += blocco + 9;
      }
      if (firma) scritta('CAPODANNO', centro, r + 2, M.nome, 'panna', .5);
    }

    // anelli di allarme che si allargano intorno al triangolo, anche loro fatti di LED
    const fase = Math.floor(Date.now() / 80) % 30;
    if (quadro === scena + fase) return;
    quadro = scena + fase;
    g.drawImage(fermo, 0, 0);
    for (const spinta of [0, 15]) {
      const v = ((fase + spinta) % 30) / 30, raggio = anello.base + v * M.tri * .75;
      const tinta = v < .45 ? 'tenue' : 'fioco';
      for (let y = -Math.ceil(raggio); y <= raggio; y++) for (let x = -Math.ceil(raggio); x <= raggio + 1; x++) {
        const c = Math.floor(anello.c) + x + 1, r = Math.round(anello.r) + y;
        if (r < 5 || r > anello.basso || Math.abs(Math.hypot(c - anello.c, y) - raggio) > .5) continue;
        g.drawImage(luci[tinta], c * p, r * p);
      }
    }
  };
})();
