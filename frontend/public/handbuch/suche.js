// Fuzzy search over the handbook and the news. The start page carries the same file.
const Suche = (() => {
  const ascii = (s) => s.replace(/[äöüßÄÖÜ]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue' })[c]);
  const norm = (s) => [...new Set(ascii(s.toLowerCase()).split(/\s+/).map((w) => w.replace(/[^a-z0-9]/g, '')).filter(Boolean))];
  const sicher = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt()};`);

  // Fewest typos that turn `wort` into some part of `text`; two swapped letters count as one.
  function abstand(wort, text) {
    let davor, vor = Array(text.length + 1).fill(0);
    for (let i = 1; i <= wort.length; i++) {
      const jetzt = [i];
      for (let j = 1; j <= text.length; j++) {
        jetzt[j] = Math.min(vor[j] + 1, jetzt[j - 1] + 1, vor[j - 1] + (wort[i - 1] !== text[j - 1]));
        if (i > 1 && j > 1 && wort[i - 1] === text[j - 2] && wort[i - 2] === text[j - 1]) jetzt[j] = Math.min(jetzt[j], davor[j - 2] + 1);
      }
      davor = vor; vor = jetzt;
    }
    return Math.min(...vor);
  }
  // RTW, RTH and RW are one letter apart, so short words may only have letters swapped.
  const gedreht = (w) => [...w.slice(1)].map((_, i) => w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2));
  function fehler(wort, worte) {
    if (worte.some((x) => x.includes(wort))) return 0;
    if (wort.length < 3) return Infinity;
    if (wort.length < 5) return worte.some((x) => gedreht(wort).some((g) => x.includes(g))) ? 1 : Infinity;
    const n = Math.min(...worte.filter((x) => x.length >= wort.length - 1).map((x) => abstand(wort, x)));
    return n <= (wort.length < 8 ? 1 : 2) ? n : Infinity;
  }
  const fehlerIn = (gesucht, worte) => gesucht.reduce((s, w) => s + fehler(w, worte), 0);

  /** The entries with the fewest typos, those with the words in their title first. */
  function beste(gesucht, liste) {
    const mit = liste.map((a) => ({ a, n: fehlerIn(gesucht, a.worte) })), n = Math.min(...mit.map((x) => x.n));
    return { n, treffer: n < Infinity ? mit.filter((x) => x.n === n).map((x) => x.a).sort((a, b) => (fehlerIn(gesucht, b.titel) === n) - (fehlerIn(gesucht, a.titel) === n)) : [] };
  }

  // News: q is the source, t the version or title, am the day, n the notes.
  const NAME = { mod: 'Elbstadt', hub: 'Hub', leitstelle: 'Leitstelle' };
  const titel = (e) => (e.q === 'leitstelle' ? e.t : `${NAME[e.q]} ${e.t}`);
  const anker = (e) => `${e.q}-${e.q === 'leitstelle' ? e.am : e.t}`;
  const datum = (e) => `${NAME[e.q]}, ${new Date(`${e.am}T12:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  const hole = (adresse) => fetch(adresse).then((r) => (r.ok ? r.json() : [])).catch(() => []);

  /** What the servers know, together with `stand`, the entries a page already carries. */
  async function neues(stand = []) {
    const [d, hub] = await Promise.all([hole('https://game.aublst.de/backend/adapter.php/v1/changelog'), hole('https://api.github.com/repos/itshypax/EM4DispatchHub/releases?per_page=30')]);
    const frisch = [
      ...(d.mod || []).map((v) => ({ q: 'mod', t: v.version, am: v.published_at.slice(0, 10), n: v.notes })),
      ...(d.dispatch || []).map((e) => ({ q: 'leitstelle', t: e.title, am: e.published_at, n: e.notes })),
      ...hub.filter((r) => !r.draft && !r.prerelease && r.body?.includes('### ')).map((r) => ({ q: 'hub', t: r.tag_name.replace(/^v/, ''), am: r.published_at.slice(0, 10), n: r.body.split('## Download')[0] })),
    ];
    // The changelog address is complete, GitHub only gives the latest. So a renamed entry never stands beside its new version.
    const ganz = [d.mod?.length && 'mod', d.dispatch?.length && 'leitstelle'], da = new Set(stand.map(anker));
    return [...stand.filter((e) => !ganz.includes(e.q)), ...frisch.filter((e) => ganz.includes(e.q) || !da.has(anker(e)))].sort((a, b) => b.am.localeCompare(a.am));
  }
  const suchbar = (e) => ({ ...e, titel: norm(titel(e)), worte: norm(`${titel(e)} ${NAME[e.q]} ${e.n}`) });
  /** The line of a news entry that fits the search best. */
  function zeile(gesucht, e) {
    const punkte = e.n.split('\n').filter((z) => /^\s*[-*•] /.test(z)).map((z) => z.replace(/^\s*[-*•] |\*\*/g, ''));
    const wert = (z) => gesucht.reduce((s, w) => s + Math.min(fehler(w, norm(z)), 9), 0);
    return punkte.map((z) => [wert(z), z]).sort((a, b) => a[0] - b[0])[0]?.[1] ?? '';
  }

  // The window is the same on every page. Its colours come from the page's own variables.
  // Position and column also hold without `open` or `:modal`, the window is still visible while it fades out.
  const STIL = `
.suchfenster { position: fixed; inset: 0; flex-direction: column; width: min(680px, 100vw - 24px); max-width: none; max-height: min(720px, 100dvh - 24px); margin: max(12px, 9vh) auto auto; padding: 0; border: 1px solid var(--linie); border-radius: 14px; color: var(--text); background: var(--grund); overflow: hidden; box-shadow: 0 24px 70px rgb(0 0 0 / .35); }
.suchfenster[open] { display: flex; } .suchfenster::backdrop { background: rgb(9 20 30 / .6); }
.sf-feld { display: flex; align-items: center; gap: 12px; padding: 10px 10px 10px 18px; } .sf-feld svg { width: 17px; height: 17px; flex: none; fill: var(--leise); }
.sf-feld input { flex: 1; min-width: 0; font: inherit; font-size: 18px; color: inherit; background: none; border: 0; outline: 0; padding: 8px 0; } .sf-feld input::placeholder { color: var(--leise); opacity: 1; }
.sf-feld button { font: inherit; font-size: 15px; color: var(--leise); background: none; border: 0; border-radius: 8px; padding: 8px 12px; cursor: pointer; transition: background-color 160ms ease; }
.sf-funde { flex: 0 1 auto; height: 0; overflow-y: auto; overscroll-behavior: contain; } .sf-innen { padding: 6px 10px 12px; border-top: 1px solid var(--linie); } .sf-innen:empty { display: none; }
.suchfenster h2 { margin: 0; font-size: 15px; line-height: 1.5; font-weight: 700; letter-spacing: 0; color: var(--leise); padding: 12px 10px 4px; } .suchfenster p { margin: 0; font-size: 16px; color: var(--leise); padding: 10px; }
.sf-funde a { display: flex; align-items: center; gap: 14px; color: inherit; text-decoration: none; padding: 9px 10px; border-radius: 8px; transition: background-color 120ms ease; } .sf-funde a:focus-visible { background: var(--kachel); outline-offset: -3px; }
.sf-funde a > div { min-width: 0; } .sf-funde img { width: 72px; height: 40px; object-fit: contain; flex: none; } .sf-funde b { font-size: 16.5px; } .sf-funde small { font-size: 14px; color: var(--leise); }
.sf-funde span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font-size: 15px; line-height: 1.45; color: var(--leise); }
.sf-funde::-webkit-scrollbar-track { background: none; }
@media (hover: hover) and (pointer: fine) { .sf-funde a:hover, .sf-feld button:hover { background: var(--kachel); } }
.suchfenster, .suchfenster::backdrop { opacity: 0; transition: opacity 160ms ease, transform 160ms ease, display 160ms allow-discrete, overlay 160ms allow-discrete; }
.suchfenster[open], .suchfenster[open]::backdrop { opacity: 1; transition-duration: 220ms; transition-timing-function: cubic-bezier(.23, 1, .32, 1); }
@starting-style { .suchfenster[open], .suchfenster[open]::backdrop { opacity: 0; } }
@media (prefers-reduced-motion: no-preference) { .suchfenster { transform: translateY(-10px) scale(.985); } .suchfenster[open] { transform: none; } @starting-style { .suchfenster[open] { transform: translateY(-14px) scale(.97); } } .sf-funde { transition: height 220ms cubic-bezier(.23, 1, .32, 1); } }`;

  // Offered before anybody has typed: what new players look up first, and the two latest entries of the news.
  const VORSCHLAEGE = ['installation', 'neue-namen'];
  let quellen, fenster, feld, funde, innen, handbuch = [], news = [];
  function suchen() {
    const gesucht = norm(feld.value), leer = !gesucht.length;
    const { n, treffer } = leer ? { n: 0, treffer: [...VORSCHLAEGE.map((z) => handbuch.find((e) => e.ziel === z)).filter(Boolean), ...news.slice(0, 2)] } : beste(gesucht, [...handbuch, ...news]);
    const alt = treffer.filter((e) => !e.q), neu = treffer.filter((e) => e.q);
    const zeigeAuf = (href, bild, name, typ, ort) => `<a href="${href}">${bild ? `<img src="${quellen.bilder}${bild}.webp" alt="">` : ''}<div><b>${name}</b>${typ ? ` <small>${typ}</small>` : ''}<span>${ort}</span></div></a>`;
    const teile = [
      alt.length && `<h2>${leer ? 'Zum Einstieg' : 'Handbuch'}</h2>` + alt.map((e) => zeigeAuf(`${quellen.handbuchSeite}#${e.ziel}`, e.bild, e.name, e.typ, e.ort)).join(''),
      neu.length && `<h2>${leer ? 'Zuletzt geändert' : 'Neuigkeiten'}</h2>` + neu.map((e) => zeigeAuf(`${quellen.neuesSeite}#${encodeURIComponent(anker(e))}`, '', sicher(titel(e)), '', `${datum(e)}. ${sicher(zeile(gesucht, e))}`)).join(''),
    ];
    if (fenster.vorn === 'neues') teile.reverse();
    innen.innerHTML = (leer ? '' : !treffer.length ? '<p>Nichts gefunden.</p>' : n ? '<p>Kein genauer Treffer. Ähnlich geschrieben:</p>' : '') + teile.filter(Boolean).join('');
    funde.scrollTop = 0;
    funde.style.height = `${Math.min(innen.offsetHeight, fenster.open ? parseFloat(getComputedStyle(fenster).maxHeight) - feld.parentElement.offsetHeight : 0)}px`;
  }
  // Arrow keys walk from the field through the hits and back, Enter in the field takes the first one.
  function tasten(e) {
    const ziele = [feld, ...funde.querySelectorAll('a')], i = ziele.indexOf(document.activeElement), n = { ArrowDown: i + 1, ArrowUp: i - 1 }[e.key];
    if (e.key === 'Enter' && i === 0) { e.preventDefault(); ziele[1]?.click(); }
    if (n === undefined || i < 0) return;
    e.preventDefault(); ziele[Math.max(0, Math.min(n, ziele.length - 1))].focus();
  }
  function baue() {
    fenster = document.createElement('dialog'); fenster.className = 'suchfenster'; fenster.setAttribute('aria-label', 'Suche');
    fenster.innerHTML = `<style>${STIL}</style><div class="sf-feld"><svg viewBox="0 0 512 512" aria-hidden="true"><path d="M416 208c0 45.9-14.9 88.3-40 122.7L502.6 457.4c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L330.7 376C296.3 401.1 253.9 416 208 416 93.1 416 0 322.9 0 208S93.1 0 208 0 416 93.1 416 208zM208 352a144 144 0 1 0 0-288 144 144 0 1 0 0 288z"/></svg><input type="text" enterkeyhint="search" placeholder="Handbuch und Neuigkeiten durchsuchen" aria-label="Handbuch und Neuigkeiten durchsuchen" autocomplete="off" autofocus><button type="button">Schließen</button></div><div class="sf-funde" role="status"><div class="sf-innen"></div></div>`;
    document.body.append(fenster);
    feld = fenster.querySelector('input'); funde = fenster.querySelector('.sf-funde'); innen = fenster.querySelector('.sf-innen');
    feld.addEventListener('input', suchen); fenster.addEventListener('keydown', tasten);
    fenster.addEventListener('click', (e) => { if (e.target === fenster || e.target.closest('.sf-feld button, .sf-funde a')) fenster.close(); });
    // The data only loads now, news from the servers replace the ones the page carries.
    Promise.all([quellen.handbuch(), quellen.stand()]).then(([h, stand]) => { handbuch = h; news = stand.map(suchbar).sort((a, b) => b.am.localeCompare(a.am)); suchen(); return neues(stand); }).then((l) => { news = l.map(suchbar); suchen(); });
  }
  function oeffne(worte = '', vorn = quellen.vorn) {
    if (!fenster) baue();
    fenster.vorn = vorn; feld.value = worte; fenster.showModal(); suchen();
  }
  /** Once per page: where the handbook and the news come from (`handbuch`, `stand`) and where their pages and pictures are. */
  function richteEin(q) {
    quellen = q;
    document.addEventListener('click', (e) => { if (e.target.closest('[data-suche]')) oeffne(); });
    document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'k' && !fenster?.open) { e.preventDefault(); oeffne(); } });
  }
  return { ascii, norm, titel, anker, datum, neues, oeffne, richteEin };
})();
