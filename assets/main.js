// FONTE DPE — script condiviso da tutte le pagine
document.documentElement.classList.add('js');

(function () {
  const root = document.documentElement;
  const header = document.querySelector('.header');
  const menuBtn = document.querySelector('.menu-btn');
  const sheet = document.querySelector('.sheet');

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Header: pieno dopo il primo scroll, si nasconde scendendo e torna risalendo
  let lastY = window.scrollY;
  function onScroll() {
    const y = window.scrollY;
    if (header) {
      header.classList.toggle('is-solid', y > 24);
      header.classList.toggle('is-hidden', y > 400 && y > lastY && !root.classList.contains('menu-open'));
    }
    lastY = y;
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Leggero movimento delle immagini allo scroll (parallax)
  const parallax = document.querySelectorAll('[data-parallax]');
  if (parallax.length && !reduceMotion) {
    let ticking = false;
    const update = () => {
      const vh = window.innerHeight;
      parallax.forEach(el => {
        const r = el.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const speed = parseFloat(el.dataset.parallax) || 0.15;
        const offset = (r.top + r.height / 2 - vh / 2) * -speed;
        el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
      });
      ticking = false;
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }


  // Tour dell'app (caso studio): le schermate si alternano da sole, oppure al click sulle linguette.
  // Si ferma col mouse sopra, fuori dallo schermo e se l'utente ha chiesto meno movimento.
  document.querySelectorAll('[data-tour]').forEach(tour => {
    const tabs = [...tour.querySelectorAll('[role="tab"]')];
    const screens = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')));
    const DURATA = 4000;
    tour.style.setProperty('--tour', DURATA + 'ms');
    let i = 0, timer = 0, visibile = false, sopra = false;
    const mostra = n => {
      i = (n + tabs.length) % tabs.length;
      tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
      screens.forEach((s, k) => s.classList.toggle('is-on', k === i));
      // riavvia la barretta di avanzamento
      const bar = tabs[i].querySelector('i'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
    };
    const ferma = () => { clearInterval(timer); timer = 0; tour.classList.remove('is-playing'); };
    const avvia = () => {
      ferma();
      if (reduceMotion || !visibile || sopra || document.hidden) return;
      tour.classList.add('is-playing'); mostra(i);
      timer = setInterval(() => mostra(i + 1), DURATA);
    };
    tabs.forEach((t, k) => t.addEventListener('click', () => { mostra(k); avvia(); }));
    tour.querySelector('[role="tablist"]').addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault(); mostra(i + d); tabs[i].focus(); avvia();
    });
    tour.addEventListener('mouseenter', () => { sopra = true; ferma(); });
    tour.addEventListener('mouseleave', () => { sopra = false; avvia(); });
    document.addEventListener('visibilitychange', avvia);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => { visibile = e.isIntersecting; avvia(); }, { threshold: 0.4 }).observe(tour);
    }
    mostra(0);
  });

  // Menu mobile
  function setMenu(open) {
    root.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', open);
    menuBtn.setAttribute('aria-label', open ? 'Chiudi menu' : 'Apri menu');
    sheet.setAttribute('aria-hidden', !open);
  }
  if (menuBtn && sheet) {
    menuBtn.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
    sheet.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
    window.addEventListener('resize', () => { if (window.innerWidth > 1024) setMenu(false); });
  }

  // Comparsa allo scroll
  const items = document.querySelectorAll('[data-reveal], .reveal-lines, .hero-full');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
    items.forEach(el => io.observe(el));
  } else {
    items.forEach(el => el.classList.add('is-in'));
  }

  // Telefono: pulsante della call fisso in basso, dopo l'apertura e finché non si arriva ai contatti
  const hero = document.querySelector('.hero-full');
  const cta = document.querySelector('.header .nav__cta');
  if (hero && cta) {
    const fissa = document.createElement('a');
    fissa.className = 'call-fissa';
    fissa.href = cta.getAttribute('href');
    fissa.textContent = 'Prenota la call gratuita';
    document.body.appendChild(fissa);
    const contatti = document.getElementById('contatti');
    const aggiorna = () => {
      const arrivato = contatti && contatti.getBoundingClientRect().top < window.innerHeight;
      fissa.classList.toggle('is-su', window.scrollY > hero.offsetHeight * 0.8 && !arrivato);
    };
    window.addEventListener('scroll', aggiorna, { passive: true });
    aggiorna();
  }

  // Anno nel footer
  document.querySelectorAll('.js-year').forEach(el => { el.textContent = new Date().getFullYear(); });
})();

