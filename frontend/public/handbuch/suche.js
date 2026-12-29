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

  /** Arrow keys walk from the field through the hits and back, Enter in the field takes the first one. */
  function tasten(feld, liste) {
    const weiter = (e) => {
      const ziele = [feld, ...liste.querySelectorAll('a, button')], i = ziele.indexOf(document.activeElement);
      if (e.key === 'Enter' && i === 0 && !liste.hidden) { e.preventDefault(); ziele[1]?.click(); }
      const n = { ArrowDown: i + 1, ArrowUp: i - 1 }[e.key];
      if (n === undefined) return;
      e.preventDefault(); ziele[Math.max(0, Math.min(n, ziele.length - 1))].focus();
    };
    feld.addEventListener('keydown', weiter); liste.addEventListener('keydown', weiter);
  }
  return { ascii, norm, sicher, beste, NAME, titel, anker, datum, neues, suchbar, zeile, tasten };
})();
