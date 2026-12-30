<script lang="ts">
  import { app } from '../../lib/state.svelte';
  import { splitHtml, type TextBlock } from '../../lib/handbook-text';
  import { inlineHtml, inlineText, safeStation, type HandbookArticle, type HandbookContent, type HandbookGroup, type HandbookStation } from '../../lib/handbook';

  let {
    version,
    article,
    published,
    fallback,
    blocks,
    station = null,
    structure = null,
    line = -1,
    vehicle = '',
    onpick,
  }: {
    version: string;
    article: HandbookArticle;
    published: HandbookContent;
    /** Ein vorhandener Artikel, seine Seite dient als Rahmen für das Menü und für neue Artikel. */
    fallback: string;
    blocks: TextBlock[];
    station?: HandbookStation | null;
    structure?: HandbookGroup[] | null;
    line?: number;
    /** Rufname des Fahrzeugs, das gerade im Formular bearbeitet wird. */
    vehicle?: string;
    onpick?: (line: number) => void;
  } = $props();

  let frame = $state<HTMLIFrameElement>();
  let section = $state<HTMLElement | null>(null);
  let failed = $state(false);
  // Rechner und Karten sind auf der Seite schon fertig, sie werden nur umgehängt.
  let fixed = new Map<string, Element[]>();
  let numbers: Map<string, { number: string | undefined; label: string }> | undefined;

  const ICONS = {
    hinweis: 'M12 11v5.5M12 7.5v.1M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0',
    tipp: 'M9 17a6.5 6.5 0 1 1 6 0v1.5H9zM10 21.5h4',
    wichtig: 'M12 9v4.5M12 17v.1M10.3 4.2L2.6 17.5a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z',
  };
  const STYLE = `.kopf,.inhalt,.artikelkopf,.neumarke,.siehe,.blaettern,.hier,.fuss,footer,.marke,.box.alt{display:none!important}
    html{scroll-padding:70px}body{padding:0!important}.rahmen{display:block!important;max-width:none!important;width:auto!important;margin:0!important;padding:22px 30px 60px!important}
    main{max-width:none!important;padding:0!important;margin:0!important}[data-line]{position:relative;cursor:pointer;border-radius:6px}
    @media(hover:hover){[data-line]:hover{outline:1px dashed color-mix(in srgb,#4a94dd 35%,transparent);outline-offset:5px}}
    [data-changed]::after{content:"";position:absolute;left:-16px;top:2px;bottom:2px;width:3px;border-radius:2px;background:var(--neu)}
    [data-here][data-here]{outline:1px dashed color-mix(in srgb,#4a94dd 75%,transparent);outline-offset:5px;border-radius:6px}
    li[data-here][data-here]{outline-offset:2px}tr[data-here][data-here]{outline-offset:-2px}
    .box[data-here][data-here]{outline-offset:3px;border-radius:var(--ecke-gross)}
    html[data-menue] main{display:none}html[data-menue] .inhalt{display:block!important;position:static;max-width:380px;max-height:none;padding:0 8px}
    .inhalt em{margin-left:auto;padding:0 8px;border-radius:9px;color:var(--neu);background:var(--neugrund);font-size:13px;font-style:normal;font-weight:700}`;

  /** Die Seite hat für Neues schon eine grüne Linie, nur Überschriften und Kästen kennt sie nicht. */
  const mark = (element: Element): void => (element.matches('p, li, tr') ? element.classList.add('neu') : element.setAttribute('data-changed', ''));

  function box(html: string): string {
    return html.replace(/^<(hinweis|tipp|wichtig)(?: titel="([^"]+)")?>([\s\S]*)<\/\1>$/, (_, kind: keyof typeof ICONS, title: string | undefined, text: string) => {
      const name = title ?? kind[0]!.toUpperCase() + kind.slice(1);
      return `<div class="box ${kind}" role="note"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[kind]}"/></svg><div><b>${name}</b><p>${text}</p></div></div>`;
    });
  }

  function setup(): void {
    const doc = frame?.contentDocument;
    const found = doc?.querySelector<HTMLElement>('main > section') ?? null;
    failed = !found;
    if (!doc || !found) return;
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: STYLE }));
    found.querySelectorAll('.neu').forEach((element) => element.classList.remove('neu'));
    if ('html' in published && !article.empty) {
      const sources = splitHtml(published.html);
      const elements = [...found.children].filter((element) => !element.matches('h1, .neumarke'));
      // Jeder Block ist ein Element, nur ein Platzhalter kann mehrere ergeben. Er bekommt den Rest.
      fixed = new Map();
      for (const source of sources) fixed.set(source, elements.splice(0, source.startsWith('@') ? elements.length - (sources.length - sources.indexOf(source) - 1) : 1));
    }
    doc.addEventListener('click', (event) => {
      const target = event.target as Element;
      if (target.closest('a')) event.preventDefault();
      const block = target.closest<HTMLElement>('[data-line]');
      if (block) onpick?.(Number(block.dataset.line));
    });
    section = found;
  }

  function fill(html: string): Element[] {
    const template = section!.ownerDocument.createElement('template');
    // Der Text ist maskiert und kennt nur wenige Elemente, siehe inlineHtml.
    template.innerHTML = html;
    return [...template.content.children];
  }

  function fillMenu(groups: HandbookGroup[]): void {
    const doc = section!.ownerDocument;
    const menu = doc.querySelector('.inhalt');
    if (!menu) return;
    doc.documentElement.dataset.menue = '';
    const before = new Map(('structure' in published ? published.structure : []).flatMap((group) => group.articles.map((entry) => [entry.id, entry.title])));
    numbers ??= new Map([...menu.querySelectorAll('a')].map((link) => [link.getAttribute('href') ?? '', { number: link.dataset.nr, label: link.textContent }]));
    menu.replaceChildren(
      ...groups.flatMap((group) => {
        const name = Object.assign(doc.createElement('p'), { textContent: group.name });
        const list = doc.createElement('ul');
        list.append(
          ...group.articles.map((entry) => {
            const same = before.get(entry.id) === entry.title;
            const link = Object.assign(doc.createElement('a'), { href: entry.id, textContent: (same && numbers!.get(entry.id)?.label) || entry.title });
            const number = numbers!.get(entry.id)?.number;
            if (number) link.dataset.nr = number;
            if (!same) link.append(Object.assign(doc.createElement('em'), { textContent: before.has(entry.id) ? 'umbenannt' : 'neu' }));
            const item = doc.createElement('li');
            item.append(link);
            return item;
          }),
        );
        return [name, list];
      }),
    );
  }

  $effect(() => {
    if (!section) return;
    if (structure) {
      fillMenu(structure);
      return;
    }
    const title = section.querySelector('h1');
    if (title && article.empty) title.textContent = article.title;
    let content: Element[];
    if (station) {
      const before = 'station' in published ? published.station : station;
      const build = (frame!.contentWindow as unknown as { eval: (code: string) => (station: HandbookStation) => string }).eval('wache');
      const ready = (value: HandbookStation): HandbookStation => ({
        ...safeStation(value),
        // Einmal hin und zurück, danach steht nur noch erlaubtes HTML darin.
        text: value.text.map((text) => inlineHtml(inlineText(text))),
        ...(value.poolText ? { poolText: inlineHtml(inlineText(value.poolText)) } : {}),
      });
      content = fill(build(ready(station)));
      const old = new Set(fill(build(ready(before))).flatMap((element) => [element, ...element.querySelectorAll('tr')]).map((element) => element.outerHTML));
      for (const element of content.flatMap((entry) => [entry, ...entry.querySelectorAll('tbody tr')])) {
        if (element.matches('p, tr') && !old.has(element.outerHTML)) mark(element);
      }
    } else {
      const known = 'html' in published ? new Set(splitHtml(published.html)) : new Set<string>();
      const items = 'html' in published ? new Set(published.html.match(/<li>.*?<\/li>|<tr>.*?<\/tr>/g)) : new Set<string>();
      content = blocks.flatMap(({ line: at, html }) => {
        const same = known.has(html);
        const ready = same && !/^<(p|h2|ul|ol|hinweis|tipp|wichtig)\b/.test(html) ? fixed.get(html) : undefined;
        const elements = ready ?? fill(box(html.replace(/src="bilder\//g, 'src="/handbuch/bilder/')));
        for (const element of elements) {
          (element as HTMLElement).dataset.line = String(at);
          if (same) continue;
          const lines = [...element.querySelectorAll('li, tr')];
          const changed = lines.filter((entry) => !items.has(entry.outerHTML));
          if (changed.length === 0 || changed.length === lines.length) mark(element);
          else changed.forEach(mark);
        }
        return elements;
      });
    }
    section.replaceChildren(...(title ? [title] : []), ...content);
  });

  $effect(() => {
    if (!section) return;
    void blocks;
    const all = [...section.querySelectorAll<HTMLElement>('[data-line]')];
    const block = all.filter((element) => Number(element.dataset.line) <= line).at(-1);
    // In Listen und Tabellen gehört jede Zeile zu einem eigenen Punkt.
    const rows = block ? [...block.querySelectorAll(':scope > li, :scope > p, :scope > footer, tr')] : [];
    const here = block && block.matches('ul, ol, table, blockquote') ? (rows[line - Number(block.dataset.line)] ?? null) : block;
    section.querySelectorAll('[data-here]').forEach((element) => element.removeAttribute('data-here'));
    here?.setAttribute('data-here', '');
    here?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });

  $effect(() => {
    if (!section || !vehicle) return;
    // Liest alle Felder: Jede Eingabe baut die Tabelle neu und nähme die Markierung sonst mit.
    $state.snapshot(station);
    const rows = [...section.querySelectorAll('tbody tr')];
    const here = rows.find((row) => row.firstElementChild?.textContent?.includes(vehicle));
    rows.forEach((row) => row.toggleAttribute('data-here', row === here));
    here?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });

  $effect(() => {
    const root = section?.ownerDocument.documentElement;
    if (root) root.dataset.farbe = app.colorMode === 'dark' ? 'dunkel' : 'hell';
  });
</script>

{#if failed}<p class="failed">Die Vorschau gibt es nur auf elbmp.de, dort liegt das Handbuch.</p>{/if}
<iframe bind:this={frame} src="/handbuch/{version}/{article.empty || article.kind === 'structure' ? fallback : article.id}" title="Vorschau des Artikels" onload={setup} hidden={failed}></iframe>

<style>
  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }
  iframe[hidden] {
    display: none;
  }
  .failed {
    padding: 20px;
    color: var(--text-dim);
  }
</style>
