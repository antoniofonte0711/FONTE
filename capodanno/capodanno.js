// Capodanno 2027: conto alla rovescia sull'ora vera e spettacolo automatico
(function () {
  const MEZZANOTTE = Date.UTC(2026, 11, 31, 23, 0, 0);  // 00:00 italiane dell'1/1/2027
  const INIZIO = MEZZANOTTE - 10000;                    // il video parte dieci secondi prima
  const TARDI = MEZZANOTTE + 3600e3;                    // chi apre dopo le 01:00 trova gli auguri
  const FINE = MEZZANOTTE + 12 * 3600e3;                // a mezzogiorno si spegne tutto
  // Lo spettacolo dura un minuto (zero esatto a 10 s), poi il finale si ripete.
  // I video stanno in un archivio privato: l'indirizzo arriva solo con un biglietto valido
  const PRINCIPALE = { url: '', durata: 60 };
  const FINALE = { url: '', durata: 15 };
  const SERVIZIO = 'https://vvumumslmpmifqxqapdx.supabase.co/functions/v1/capodanno';
  const CLIP = [PRINCIPALE, FINALE].filter(Boolean);
  const ANTICIPO = 0.07;    // secondi che un video pronto impiega a partire dopo play()
  const SCARTO_MAX = 0.3;

  const $ = id => document.getElementById(id);
  const attendi = ms => new Promise(r => setTimeout(r, ms));
  const vista = nome => { if (document.body.dataset.vista !== nome) document.body.dataset.vista = nome; };
  const avviso = (id, testo) => { $(id).textContent = testo; $(id).hidden = !testo; };

  /* ---------- Orario ---------- */

  // Ora vera = orologio monotono del browser + scarto. Finche' il server non risponde vale l'ora del dispositivo.
  let scarto = Date.now() - performance.now();
  let deriva = scarto;      // per accorgersi che il dispositivo ha dormito o ha cambiato ora
  let sincronizzando = false, ultimaSync = 0;
  let primaRisposta;
  const risposta = new Promise(r => { primaRisposta = r; });

  // ?prova=20 finge che manchino 20 secondi a mezzanotte, contati dal clic sul pulsante.
  // Se si ricarica durante la prova, la prova prosegue da dove sarebbe arrivata.
  const parametro = new URLSearchParams(location.search).get('prova');
  // ?tema=rosso per vedere l'altra versione dell'allarme
  if (new URLSearchParams(location.search).get('tema') === 'rosso') document.body.classList.replace('nero', 'rosso');
  const PROVA = parametro !== null && parametro !== '' && isFinite(parametro) ? Number(parametro) : null;
  const CHIAVE = 'capodanno-prova';
  let provaDa = null;
  if (PROVA !== null) {
    $('prova').hidden = false;
    try {
      const nav = performance.getEntriesByType('navigation')[0];
      const s = JSON.parse(sessionStorage.getItem(CHIAVE));
      if (nav && nav.type === 'reload' && s && s.prova === PROVA && Date.now() - s.da < 15 * 60e3) provaDa = s.da;
    } catch (e) {}
    $('ricomincia').addEventListener('click', e => {
      e.stopPropagation();
      try { sessionStorage.removeItem(CHIAVE); } catch (err) {}
      location.reload();
    });
  }
  function avviaProva() {
    if (PROVA === null || provaDa !== null) return;
    provaDa = Date.now();
    try { sessionStorage.setItem(CHIAVE, JSON.stringify({ prova: PROVA, da: provaDa })); } catch (e) {}
  }

  // ?alle=21:45 fa scattare la mezzanotte a quell'ora italiana di oggi: per provare la serata vera.
  // Vale solo per chi apre quel link.
  const alle = /^([01]?\d|2[0-3]):?([0-5]\d)$/.exec(new URLSearchParams(location.search).get('alle') || '');
  const anticipo = !alle ? 0 : MEZZANOTTE - Date.parse(new Date(Date.now() + 3600e3).toISOString().slice(0, 10)
    + 'T' + alle[1].padStart(2, '0') + ':' + alle[2] + ':00+01:00');

  function adesso() {
    if (PROVA !== null) return MEZZANOTTE - PROVA * 1000 + (provaDa === null ? 0 : Date.now() - provaDa);
    return performance.now() + scarto + anticipo;
  }

  async function dataServer() {
    const stop = new AbortController();
    const limite = setTimeout(() => stop.abort(), 4000);
    try {
      const da = performance.now();
      const r = await fetch('capodanno.js?ora=' + Date.now() + Math.random(), { method: 'HEAD', cache: 'no-store', signal: stop.signal });
      const a = performance.now();
      const data = Date.parse(r.headers.get('Date'));
      if (!data) throw new Error('Date assente');
      return { data, da, a };
    } finally { clearTimeout(limite); }
  }

  // Date dice solo il secondo. Ogni risposta pero' restringe l'intervallo in cui sta lo scarto vero:
  // si cerca il cambio di secondo, poi si mira proprio li' per stringere ancora.
  async function sincronizza() {
    if (sincronizzando) return;
    sincronizzando = true;
    let min = -Infinity, max = Infinity;
    const applica = () => { if (!inRiproduzione && isFinite(min)) scarto = (min + max) / 2; };
    try {
      for (let i = 0, fini = 0; i < 40 && fini < 5; i++) {
        const { data, da, a } = await dataServer();
        const meta = (da + a) / 2;                       // andata e ritorno divisi a meta'
        const lo = data - meta, hi = data + 1000 - meta;
        if (lo > max || hi < min) { min = lo; max = hi; fini = 0; }  // risposte incoerenti: si riparte
        else { min = Math.max(min, lo); max = Math.min(max, hi); }
        if (i === 0) { applica(); primaRisposta(); }
        if (max - min > 400) { await attendi(60); continue; }
        fini++;
        applica();
        if (max - min < 30) break;
        const s = (min + max) / 2, giro = a - da;
        const ora = performance.now() + s;
        let manca = Math.ceil(ora / 1000) * 1000 - ora - giro / 2;
        if (manca < 0) manca += 1000;
        await attendi(manca);
      }
      applica();
    } catch (e) {
      // Rete assente: resta l'ultimo scarto buono, o l'ora del dispositivo
    }
    ultimaSync = performance.now();
    deriva = Date.now() - performance.now();
    sincronizzando = false;
  }

  function controllaOrologio() {
    if (PROVA !== null || sincronizzando || inRiproduzione) return;
    const salto = Math.abs(Date.now() - performance.now() - deriva) > 1000;
    const lontano = MEZZANOTTE - adesso() > 120e3;
    if (salto || (lontano && performance.now() - ultimaSync > 600e3)) sincronizza();
  }

  /* ---------- Caricamento completo dei video ---------- */

  let caricamento = null;
  const byte = new Map();
  function mostraCarico() {
    const tutti = [...byte.values()];
    const totale = tutti.reduce((s, b) => s + b.totale, 0);
    const fatti = tutti.reduce((s, b) => s + b.fatti, 0);
    const noto = tutti.length === CLIP.length && tutti.every(b => b.totale);
    const pronto = CLIP.every(c => c.blob);
    $('stato').hidden = false;
    $('stato').textContent = pronto ? 'Pronto' : 'Carico' + (noto ? ' ' + Math.min(99, Math.floor(fatti / totale * 100)) + '%' : '');
  }
  async function scarica(clip) {
    // Pagina aperta con un doppio clic dal computer: i video sono gia' sul disco
    if (location.protocol === 'file:') { clip.blob = clip.url; mostraCarico(); return; }
    for (let tentativo = 0; ; tentativo++) {
      try {
        const r = await fetch(clip.url);
        if (!r.ok) throw new Error(r.status);
        const conto = { fatti: 0, totale: Number(r.headers.get('Content-Length')) || 0 };
        byte.set(clip, conto);
        const lettore = r.body.getReader(), pezzi = [];
        for (;;) {
          const { done, value } = await lettore.read();
          if (done) break;
          pezzi.push(value); conto.fatti += value.length; mostraCarico();
        }
        if (conto.totale && conto.fatti < conto.totale) throw new Error('incompleto');
        clip.blob = URL.createObjectURL(new Blob(pezzi, { type: 'video/mp4' }));
        mostraCarico();
        return;
      } catch (e) { await attendi(Math.min(30000, 1000 * 2 ** tentativo)); }
    }
  }
  function carica() {
    if (!caricamento) { mostraCarico(); caricamento = Promise.all(CLIP.map(scarica)); }
    return caricamento;
  }

  /* ---------- Schermo e audio ---------- */

  let blocco = null, attivo = false, spento = false;
  async function tieniAcceso() {
    if (!attivo || spento || document.visibilityState !== 'visible' || (blocco && !blocco.released)) return;
    try { blocco = await navigator.wakeLock.request('screen'); }
    catch (e) { avviso('avviso', 'Questo dispositivo potrebbe spegnere lo schermo da solo: disattiva il risparmio energetico.'); }
  }
  function schermoIntero() {
    const el = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) return;
    const chiedi = el.requestFullscreen || el.webkitRequestFullscreen;
    try { const p = chiedi && chiedi.call(el, { navigationUI: 'hide' }); if (p) p.catch(() => {}); } catch (e) {}
  }

  // Un decimo di secondo di silenzio: fatto suonare al clic, sblocca l'audio dei due video.
  function silenzio() {
    const n = 800, v = new DataView(new ArrayBuffer(44 + n));
    const testo = (p, s) => [...s].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
    testo(0, 'RIFF'); v.setUint32(4, 36 + n, true); testo(8, 'WAVEfmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    testo(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
  }
  const video = [$('video-a'), $('video-b')];
  function sbloccaAudio() {
    const url = silenzio();
    return Promise.all(video.map(v => {
      v.clip = null; v.muted = false; v.volume = 1; v.src = url;
      return Promise.race([v.play(), attendi(3000)]);
    }));
  }

  // Da chiamare dentro il clic, prima di ogni attesa. L'audio va per primo: la richiesta di schermo
  // intero consuma il clic e alcuni browser poi rifiuterebbero play()
  async function attiva(conClic) {
    const audio = sbloccaAudio();
    if (conClic) schermoIntero();
    try { await audio; }
    catch (e) { return false; }
    accendi(true);
    tieniAcceso();
    return true;
  }

  function accendi(si) {
    attivo = si;
    $('attiva').hidden = si;
    document.body.classList.toggle('attivo', si);
  }

  /* ---------- Riproduzione ---------- */

  let inRiproduzione = false;   // dal primo play() in poi
  let replica = null;           // istante di partenza di "Rivedi lo spettacolo"
  let su = 0;                   // quale dei due video si vede
  let partenza = null;          // { t } istante per cui il video visibile e' preparato
  let passaggio = false, finitoDa = 0;
  let correzione = { ultima: 0, ogni: 2500, anticipo: 0.1 };

  const tempo = () => (replica === null ? adesso() - INIZIO : performance.now() - replica) / 1000;
  const punto = t => t < PRINCIPALE.durata || !FINALE
    ? { clip: PRINCIPALE, pos: Math.min(t, PRINCIPALE.durata - 0.1) }
    : { clip: FINALE, pos: (t - PRINCIPALE.durata) % FINALE.durata };

  function prepara(v, clip, pos) {
    if (v.clip === clip && v.error === null) { if (Math.abs(v.currentTime - pos) > 0.01) v.currentTime = pos; return; }
    v.clip = clip;
    v.loop = false;
    v.src = clip.blob || clip.url;   // senza copia completa si prova comunque dalla rete
    v.load();
    if (pos > 0) v.addEventListener('loadedmetadata', () => { v.currentTime = pos; }, { once: true });
  }
  function mostra(i) {
    su = i;
    video.forEach((v, k) => v.classList.toggle('is-on', k === i));
  }
  function avviaVideo(v) {
    const p = v.play();
    if (p) p.catch(e => { if (e.name === 'NotAllowedError') audioBloccato(); });
  }
  function audioBloccato() {
    video.forEach(v => v.pause());
    accendi(false); inRiproduzione = false; partenza = null; passaggio = false;
    avviso('avviso', 'Il browser ha bloccato l\'audio e lo spettacolo non parte muto. Tocca il pulsante per farlo partire dal punto giusto.');
    vista('conto');
  }

  function preparaPartenza(t) {
    if (partenza) return;
    if (t < 0) {
      // Prima di mezzanotte: si aspetta la copia completa, ma a ridosso si ripiega sulla rete
      if (!PRINCIPALE.blob && t < -6) return;
      partenza = { t: 0 };
      prepara(video[su], PRINCIPALE, 0);
      return;
    }
    // Gia' iniziato: ci si prepara su un punto poco piu' avanti e si parte quando l'ora lo raggiunge
    partenza = { t: t + 1.2 };
    const p = punto(partenza.t);
    prepara(video[su], p.clip, p.pos);
  }

  function correggi(t) {
    const v = video[su];
    if (v.clip !== PRINCIPALE || v.seeking || v.paused || v.readyState < 3) return;
    const d = t - v.currentTime;
    if (Math.abs(d) <= SCARTO_MAX) return;
    const ora = performance.now();
    if (ora - correzione.ultima < correzione.ogni) return;
    if (t >= PRINCIPALE.durata - 0.5) { if (d > 1 && FINALE) riparti(); return; }
    // Se la correzione precedente non e' bastata si tiene conto di quanto e' lento il dispositivo,
    // e si dirada: meglio un piccolo scarto che un video a scatti
    if (correzione.ultima && ora - correzione.ultima < correzione.ogni * 2) {
      correzione.anticipo = Math.min(1.5, Math.max(0, correzione.anticipo + d));
      correzione.ogni = Math.min(30000, correzione.ogni * 2);
    }
    correzione.ultima = ora;
    v.currentTime = t + correzione.anticipo;
  }
  function riparti() {
    video.forEach(v => v.pause());
    inRiproduzione = false; passaggio = false; partenza = null;
  }

  // Mentre un video va, l'altro aspetta fermo sul primo fotogramma del finale.
  // Si alternano cosi' anche nelle ripetizioni, senza il vuoto che lascia l'attributo loop.
  function alterna() {
    const v = video[su], altro = video[1 - su];
    if (!FINALE || v.loop || !v.duration) return;
    if (v.clip === null) return;
    const resta = v.ended ? 0 : v.duration - v.currentTime;
    if (!passaggio) {
      if (!v.paused && v.currentTime > 1 && resta > 1 && (altro.clip !== FINALE || altro.ended || altro.currentTime > 0.01) && !altro.seeking) {
        altro.pause(); prepara(altro, FINALE, 0);
      }
      if (resta <= ANTICIPO) {
        passaggio = true; finitoDa = performance.now();
        if (altro.clip !== FINALE) prepara(altro, FINALE, 0);
        avviaVideo(altro);
      }
      return;
    }
    if (altro.currentTime > 0 && (v.ended || resta < 0.03)) {
      mostra(1 - su); passaggio = false;
    } else if (performance.now() - finitoDa > 1500) {
      // Alcune TV reggono un solo video alla volta: si continua con questo, in ripetizione semplice
      altro.pause(); altro.removeAttribute('src'); altro.load(); altro.clip = null;
      passaggio = false;
      prepara(v, FINALE, 0); v.loop = true; avviaVideo(v);
    }
  }

  let ultimoRiavvio = 0;
  function spettacolo(t) {
    const v = video[su];
    if (!inRiproduzione) {
      preparaPartenza(t);
      if (partenza && t >= 0) vista('spettacolo');
      if (partenza && t >= partenza.t - ANTICIPO) {
        vista('spettacolo');
        mostra(su);
        inRiproduzione = true;
        correzione = { ultima: 0, ogni: 2500, anticipo: 0.1 };
        avviaVideo(v);
      }
      return;
    }
    // Una pausa non voluta (telecomando, sistema) viene ripresa
    if (v.paused && !v.ended && !passaggio && performance.now() - ultimoRiavvio > 1000) {
      ultimoRiavvio = performance.now(); avviaVideo(v);
    }
    correggi(t);
    if (inRiproduzione) alterna();
  }

  function spegni() {
    spento = true; accendi(false); inRiproduzione = false;
    video.forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); v.clip = null; });
    if (blocco) blocco.release().catch(() => {});
    vista('spento');
  }

  /* ---------- Biglietto ---------- */

  let biglietto = null;
  const MEMORIA = 'capodanno-biglietto';
  const ricorda = c => { try { c ? localStorage.setItem(MEMORIA, c) : localStorage.removeItem(MEMORIA); } catch (e) {} };

  async function chiedi(dati) {
    const stop = new AbortController();
    const limite = setTimeout(() => stop.abort(), 20000);
    try {
      const r = await fetch(SERVIZIO, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dati), signal: stop.signal });
      const corpo = await r.json();
      if (!r.ok) throw Object.assign(new Error(corpo.errore), { stato: r.status });
      return corpo;
    } finally { clearTimeout(limite); }
  }

  async function entra(dati) {
    const b = await chiedi({ azione: 'entra', ...dati });
    biglietto = b;
    ricorda(b.codice);
    PRINCIPALE.url = b.video.spettacolo;
    FINALE.url = b.video.finale;
    document.body.classList.remove('senza');
    $('cassa').hidden = true;
    mostraCodice(b.codice, !!dati.pagato);
    if (b.nome) {
      $('dedica').textContent = 'Buon anno, ' + b.nome + '.';
      $('per').textContent = b.nome + ', questo è il tuo anno.';
      $('per').hidden = false;
    }
  }
  // Il codice si vede solo appena pagato (per qualche secondo) o quando lo si chiede
  let nascondi;
  function mostraCodice(codice, aperto) {
    const p = $('biglietto');
    clearTimeout(nascondi);
    p.textContent = aperto ? 'Biglietto attivo. Su un altro schermo usa il codice ' : 'Biglietto attivo · ';
    const el = document.createElement(aperto ? 'b' : 'button');
    el.textContent = aperto ? codice : 'mostra il codice';
    if (!aperto) { el.type = 'button'; el.className = 'piccolo'; el.addEventListener('click', () => mostraCodice(codice, true)); }
    p.append(el);
    p.hidden = false;
    if (aperto) nascondi = setTimeout(() => mostraCodice(codice, false), 20000);
  }
  function senzaBiglietto() {
    document.body.classList.add('senza');
    $('cassa').hidden = false;
    $('stato').hidden = true;
    fetch(SERVIZIO).catch(() => {});                     // sveglia il servizio: al tasto risponde prima
  }
  const messaggio = e => (e && e.stato && e.message) || 'Non riesco a collegarmi. Controlla la rete e riprova.';
  function avvisa(testo) { avviso(document.body.dataset.vista === 'dopo' ? 'avviso-dopo' : 'avviso', testo); if (document.body.dataset.vista === 'dopo') avviso('avviso', testo); }

  $('cassa').addEventListener('submit', async e => {
    e.preventDefault();
    if (document.activeElement === $('codice')) { $('entra').click(); return; }
    if (!$('accetto').checked) { avvisa('Metti la spunta per avere subito il video.'); return; }
    avvisa(''); $('compra').disabled = true;
    try {
      const r = await chiedi({ azione: 'compra', nome: $('nome').value, accetto: true });
      location.assign(r.url);
    } catch (err) { avvisa(messaggio(err)); $('compra').disabled = false; }
  });
  $('con-dedica').addEventListener('click', () => { $('con-dedica').hidden = true; $('nome').hidden = false; $('nome').focus(); });
  $('ho-codice').addEventListener('click', () => { $('riga-codice').hidden = false; $('codice').focus(); });
  $('entra').addEventListener('click', async () => {
    avvisa(''); $('entra').disabled = true;
    try {
      await entra({ codice: $('codice').value });
      if (document.body.dataset.vista !== 'dopo') carica();
    } catch (err) { avvisa(messaggio(err)); }
    $('entra').disabled = false;
  });

  // Di ritorno dal pagamento, o su un dispositivo che ha gia' il codice
  async function riconosci() {
    const q = new URLSearchParams(location.search);
    const pagato = q.get('pagato');
    const regalo = q.get('regalo');                     // link per gli amici: entra col codice, senza pagare
    let codice = regalo;
    try { codice = codice || localStorage.getItem(MEMORIA); } catch (e) {}
    if (!pagato && !codice) { senzaBiglietto(); return; }
    for (let tentativo = 0; ; tentativo++) {
      try {
        await entra(pagato ? { pagato } : { codice });
        if (pagato || regalo) { q.delete('pagato'); q.delete('regalo'); history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '')); }
        return;
      } catch (e) {
        // Codice sbagliato o pagamento non riuscito: si torna alla cassa. Rete o servizio giu': si insiste
        if (e.stato && e.stato < 500) { if (!pagato && !regalo) ricorda(null); senzaBiglietto(); avviso('avviso', messaggio(e)); return; }
        avviso('avviso', 'Sto verificando il biglietto, non chiudere la pagina…');
        await attendi(Math.min(15000, 1000 * 2 ** tentativo));
      }
    }
  }

  /* ---------- Ciclo: a ogni fotogramma si riparte dall'ora vera ---------- */

  const cifre = {};
  function scrivi(id, n) {
    const s = String(n).padStart(2, '0');
    if (cifre[id] === s) return;
    cifre[id] = s;
    $(id).innerHTML = [...s].map(c => '<b>' + c + '</b>').join('');
  }
  // Dal 20 all'11: numeri 3D (30 immagini al secondo, scelte sull'ora vera) e schermo che diventa bianco
  let cifre3d = null, ultima = -1;
  const tela = $('cifre3d').getContext('2d');
  function tramonto(manca) {
    if (!cifre3d && manca < 15 * 60e3) cifre3d = Array.from({ length: 300 }, (_, i) => {
      const im = new Image(); im.src = 'cifre/' + String(i).padStart(3, '0') + '.webp'; return im;
    });
    let si = false;
    if (manca <= 20000) {
      document.body.style.setProperty('--p', Math.min(1, (20000 - manca) / 9000).toFixed(4));
      const i = Math.min(299, Math.max(0, Math.floor((20000 - manca) * 0.03)));
      const im = cifre3d[i];
      // se un'immagine non e' ancora arrivata resta il numero piatto
      if (im.complete && im.naturalWidth) {
        si = true;
        if (i !== ultima) { ultima = i; tela.clearRect(0, 0, 1280, 720); tela.drawImage(im, 0, 0); }
      }
    }
    document.body.classList.toggle('tre', si);
  }
  function conto(ora) {
    // Senza biglietto niente spettacolo: solo il conto, piccolo e fermo, che arriva a zero e li' resta
    const paga = !document.body.classList.contains('senza');
    const s = Math.max(0, Math.ceil((MEZZANOTTE - ora) / 1000));
    scrivi('giorni', Math.floor(s / 86400));
    scrivi('ore', Math.floor(s / 3600) % 24);
    scrivi('minuti', Math.floor(s / 60) % 60);
    scrivi('secondi', s % 60);
    document.body.classList.toggle('ultimo', paga && s < 60);   // ultimo minuto: restano solo i secondi
    document.body.classList.toggle('bianco', paga && s <= 20);  // ultimi 20: bianco, come il video
    if (!paga) {
      // Il riquadro di chi non ha pagato: il conto vero, piccolo, che a zero si ferma
      document.body.classList.remove('tre');
      const due = n => String(n).padStart(2, '0');
      const testo = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map(due).join(':');
      if ($('live').textContent !== testo) $('live').textContent = testo;
      return;
    }
    tramonto(MEZZANOTTE - ora);
    if (window.pannelloLed) pannelloLed(s);
  }

  let deciso = false;
  function passo() {
    if (!deciso || spento) return;
    const ora = adesso(), t = tempo();
    if (!biglietto) {
      conto(ora); vista('conto');
      return;
    }
    $('dedica').classList.toggle('on', inRiproduzione && video[su].clip === FINALE);
    if (!attivo) {
      if (ora >= TARDI) { vista('dopo'); return; }
      conto(ora); vista('conto');
      if (ora >= INIZIO && $('avviso').hidden) avviso('avviso', 'Lo spettacolo è già iniziato: tocca il pulsante per entrare nel punto giusto.');
      return;
    }
    if (replica === null && ora >= FINE) { spegni(); return; }
    if (replica !== null) vista('spettacolo');
    else if (t < 0 && !inRiproduzione) { conto(ora); vista('conto'); }
    spettacolo(t);
  }
  (function giro() { passo(); requestAnimationFrame(giro); })();
  setInterval(() => { passo(); controllaOrologio(); }, 250);   // anche a scheda nascosta
  video.forEach(v => v.addEventListener('ended', passo));
  document.addEventListener('visibilitychange', () => { tieniAcceso(); controllaOrologio(); });

  /* ---------- Pulsanti e avvio ---------- */

  const BLOCCATO = 'L\'audio è bloccato da questo browser. Controlla che la scheda non sia silenziata, consenti l\'audio per il sito e tocca di nuovo il pulsante.';

  $('attiva').addEventListener('click', async () => {
    avviso('avviso', '');
    carica();
    const ok = await attiva(true);
    if (!ok) { avviso('avviso', BLOCCATO); return; }
    avviaProva();
    passo();
  });

  $('rivedi').addEventListener('click', async () => {
    avviso('avviso-dopo', '');
    const pronti = carica();
    const audio = sbloccaAudio();
    schermoIntero();
    try { await audio; } catch (e) { avviso('avviso-dopo', BLOCCATO); return; }
    $('rivedi').disabled = true;
    await pronti;
    $('rivedi').disabled = false;
    replica = performance.now() + 1000;
    accendi(true);
    tieniAcceso();
  });

  // Uscito per sbaglio dallo schermo intero: basta un tocco per tornarci
  document.addEventListener('click', e => { if (attivo && !e.target.closest('button')) schermoIntero(); });

  (async function avvio() {
    // Vicino a mezzanotte e' l'ora del server a decidere che cosa mostrare, senza aspettarla piu' di tanto
    const sync = sincronizza();
    if (PROVA === null && INIZIO - adesso() < 3600e3) {
      const tardi = risposta.then(() => adesso() >= TARDI || sync);   // per gli auguri basta la prima risposta
      await Promise.race([sync, tardi, attendi(2500)]);
    }
    // Prima si controlla il biglietto, mentre il conto gia' scorre
    senzaBiglietto(); $('cassa').hidden = true;
    conto(adesso()); vista('conto');
    await riconosci();
    if (biglietto) avviso('avviso', '');
    const ora = adesso();
    deciso = true;
    if (!biglietto) { conto(ora); vista('conto'); return; }
    if (ora >= TARDI) { vista('dopo'); return; }
    vista('conto');
    carica();
    // Ricaricata a spettacolo in corso: se il browser lo consente riparte da sola, altrimenti resta il pulsante
    if (ora >= INIZIO && await attiva(false)) { avviaProva(); passo(); }
  })();
})();
