// The bar on top of every page: menu on phones, light and dark. The start pages hold the bar twice, so nothing here asks for an id.
(() => {
  const wurzel = document.documentElement;
  const klappe = (leiste, auf) => { leiste.classList.toggle('offen', auf); leiste.querySelector('.burger').setAttribute('aria-expanded', auf); };
  const zu = (ausser) => document.querySelectorAll('.leiste.offen').forEach((l) => l !== ausser && klappe(l, false));
  document.addEventListener('click', (e) => {
    const burger = e.target.closest('.burger'), leiste = burger?.closest('.leiste');
    zu(leiste);
    if (leiste) klappe(leiste, !leiste.classList.contains('offen'));
  });
  document.addEventListener('keydown', (e) => {
    const leiste = e.key === 'Escape' && document.querySelector('.leiste.offen');
    if (leiste) { zu(); leiste.querySelector('.burger').focus(); }
  });

  const zeige = () => document.querySelectorAll('.farbe').forEach((k) => k.setAttribute('aria-pressed', wurzel.dataset.farbe === 'dunkel'));
  document.addEventListener('click', (e) => {
    const knopf = e.target.closest('.farbe'); if (!knopf) return;
    const farbe = wurzel.dataset.farbe === 'dunkel' ? 'hell' : 'dunkel', setze = () => { wurzel.dataset.farbe = farbe; zeige(); };
    try { localStorage.setItem('handbuchFarbe', farbe); } catch { /* storage blocked */ }
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return setze();
    const k = knopf.getBoundingClientRect(), x = k.x + k.width / 2, y = k.y + k.height / 2;
    for (const [n, v] of [['--x', x], ['--y', y], ['--r', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))]]) wurzel.style.setProperty(n, v + 'px');
    wurzel.classList.add('farbwechsel');
    document.startViewTransition(setze).finished.finally(() => wurzel.classList.remove('farbwechsel'));
  });
  zeige();
})();
