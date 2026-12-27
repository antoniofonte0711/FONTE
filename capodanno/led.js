// Versione nera: le cifre restano quelle del carattere della pagina, fatte di LED interi che ne seguono la forma.
// Ogni lucina e' tonda e staccata dalle altre, e il bagliore non esce dalla sua casella.
(function () {
  const pronte = {};
  function lucina(p) {
    const c = document.createElement('canvas'); c.width = c.height = p;
    const x = c.getContext('2d'), m = p / 2;
    const alone = x.createRadialGradient(m, m, p * .4, m, m, p * .52);
    alone.addColorStop(0, 'rgba(255,60,20,.6)'); alone.addColorStop(1, 'rgba(255,60,20,0)');
    x.fillStyle = alone; x.fillRect(0, 0, p, p);
    const lente = x.createRadialGradient(m, m - p * .04, 0, m, m, p * .43);
    lente.addColorStop(0, '#ffffff'); lente.addColorStop(.2, '#ffe2bf'); lente.addColorStop(.46, '#ff6a30');
    lente.addColorStop(.74, '#ff2408'); lente.addColorStop(1, '#b30d00');
    x.fillStyle = lente; x.beginPath(); x.arc(m, m, p * .43, 0, 7); x.fill();
    // il riflesso sulla calotta di plastica
    x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(m - p * .13, m - p * .16, p * .06, 0, 7); x.fill();
    return c;
  }

  function disegno(testo, stile, w, h) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), corpo = parseFloat(stile.fontSize);
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    const chiave = [testo, corpo, W, H].join();
    if (pronte[chiave]) return pronte[chiave];
    // la forma del carattere, disegnata dove la metterebbe la pagina
    const forma = document.createElement('canvas'); forma.width = W; forma.height = H;
    const f = forma.getContext('2d', { willReadFrequently: true });
    f.font = '700 ' + corpo * dpr + 'px "Inter Display"';
    f.textAlign = 'center';
    const m = f.measureText(testo), su = m.fontBoundingBoxAscent, giu = m.fontBoundingBoxDescent;
    f.fillText(testo, W / 2, (H - su - giu) / 2 + su);
    // passo delle lucine: quattro file esatte nell'asta del carattere (sei sui numeri giganti)
    const p = Math.max(5, spessore(corpo * dpr) / (corpo > 300 ? 6 : 4));
    const dist = distanze(f.getImageData(0, 0, W, H).data, W, H);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'), lato = Math.ceil(p * 1.1), led = lucina(lato);
    // file di lucine intere che seguono il contorno, una dentro l'altra
    const messe = new Map();
    const libera = (a, b, spazio) => {
      const i = Math.floor(a / p), j = Math.floor(b / p);
      for (let u = i - 1; u <= i + 1; u++) for (let v = j - 1; v <= j + 1; v++)
        for (const [q, r] of messe.get(u + ',' + v) || []) if (Math.hypot(a - q, b - r) < spazio) return false;
      if (!messe.has(i + ',' + j)) messe.set(i + ',' + j, []);
      messe.get(i + ',' + j).push([a, b]);
      return true;
    };
    for (let k = 0; k < 8; k++) {
      for (const linea of contorni(dist, W, H, p * (k + .5))) {
        const passi = [0];
        for (let i = 1; i < linea.length; i++) passi.push(passi[i - 1] + Math.hypot(linea[i][0] - linea[i - 1][0], linea[i][1] - linea[i - 1][1]));
        const lungo = passi[passi.length - 1], quante = Math.max(1, Math.round(lungo / p));
        for (let n = 0, i = 1; n < quante; n++) {
          const qui = (n + .5) * lungo / quante;
          while (passi[i] < qui) i++;
          const t = (qui - passi[i - 1]) / (passi[i] - passi[i - 1] || 1);
          const a = linea[i - 1][0] + t * (linea[i][0] - linea[i - 1][0]), b = linea[i - 1][1] + t * (linea[i][1] - linea[i - 1][1]);
          if (libera(a, b, p * .8)) x.drawImage(led, a - lato / 2, b - lato / 2);
        }
      }
    }
    // dove l'asta e' un po' piu' larga restano dei buchi: si riempiono con altre lucine intere
    for (let v = 0; v < H; v++) for (let u = 0; u < W; u++)
      if (dist[v * W + u] >= p * .45 && libera(u + .5, v + .5, p * .74)) x.drawImage(led, u + .5 - lato / 2, v + .5 - lato / 2);
    return (pronte[chiave] = 'url(' + c.toDataURL() + ')');
  }

  // larghezza dell'asta verticale, misurata sulla "I" del carattere
  function spessore(corpo) {
    const c = document.createElement('canvas'); c.width = Math.ceil(corpo); c.height = 1;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.font = '700 ' + corpo + 'px "Inter Display"';
    x.fillText('I', 0, corpo * .35);
    return x.getImageData(0, 0, c.width, 1).data.filter((v, i) => i % 4 === 3).reduce((t, v) => t + v / 255, 0);
  }

  // per ogni punto dentro la lettera, quanto dista dal bordo
  function distanze(a, W, H) {
    const d = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { const v = a[i * 4 + 3] / 255; d[i] = v >= 1 ? 1e4 : v - .5; }
    for (const verso of [1, -1]) {
      for (let n = 0; n < W * H; n++) {
        const i = verso > 0 ? n : W * H - 1 - n;
        if (d[i] < .5) continue;
        const x = i % W, y = (i - x) / W, xa = x - verso, xb = x + verso, ya = y - verso;
        const prova = (u, v, passo) => { if (u >= 0 && u < W && v >= 0 && v < H) d[i] = Math.min(d[i], d[v * W + u] + passo); };
        prova(xa, y, 1); prova(x, ya, 1); prova(xa, ya, 1.414); prova(xb, ya, 1.414);
      }
    }
    return d;
  }

  // le linee che stanno tutte alla stessa distanza dal bordo (marching squares)
  function contorni(d, W, H, q) {
    const punti = new Map(), vicini = new Map();
    const punto = (i, j) => {
      const k = i < j ? i * W * H + j : j * W * H + i;
      if (!punti.has(k)) {
        const t = (q - d[i]) / (d[j] - d[i]), xi = i % W, yi = (i - xi) / W, xj = j % W, yj = (j - xj) / W;
        punti.set(k, [xi + t * (xj - xi) + .5, yi + t * (yj - yi) + .5]);
        vicini.set(k, []);
      }
      return k;
    };
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
      const i = y * W + x, angoli = [i, i + 1, i + W + 1, i + W];
      const tagli = [];
      for (let l = 0; l < 4; l++) {
        const a = angoli[l], b = angoli[(l + 1) % 4];
        if ((d[a] > q) !== (d[b] > q)) tagli.push(punto(a, b));
      }
      for (let l = 0; l + 1 < tagli.length; l += 2) { vicini.get(tagli[l]).push(tagli[l + 1]); vicini.get(tagli[l + 1]).push(tagli[l]); }
    }
    const visti = new Set(), linee = [];
    const partenze = [...vicini.keys()].sort((a, b) => vicini.get(a).length - vicini.get(b).length);
    for (let k of partenze) {
      if (visti.has(k)) continue;
      const linea = [], primo = k;
      while (k !== undefined) { visti.add(k); linea.push(punti.get(k)); k = vicini.get(k).find(v => !visti.has(v)); }
      if (vicini.get(primo).length === 2) linea.push(linea[0]);
      linee.push(linea);
    }
    return linee;
  }

  window.vestiLed = function () {
    const corpo = document.body;
    if (!corpo.classList.contains('nero') || corpo.classList.contains('bianco') || !document.fonts.check('700 100px "Inter Display"')) return;
    corpo.classList.add('led');
    for (const el of document.querySelectorAll('.conto .n b, .conto .due')) {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) continue;
      const stile = getComputedStyle(el), chiave = [el.textContent, stile.fontSize, w, h].join();
      if (el.dataset.led === chiave) continue;
      el.dataset.led = chiave;
      el.style.setProperty('--led', disegno(el.textContent, stile, w, h));
    }
  };
})();
