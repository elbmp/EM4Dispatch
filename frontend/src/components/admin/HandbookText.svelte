<script lang="ts">
  import { tick } from 'svelte';
  import { inlineSpan, lineKind, lineTokens, moveBlock, moveTargets, pastedText, sectionEnd, textParts, withLineKind, type InlineStyle, type LineKind, type TextProblem } from '../../lib/handbook-text';
  import type { HandbookArticle } from '../../lib/handbook';

  let {
    text = $bindable(),
    line = $bindable(),
    problems,
    groups,
  }: { text: string; line: number; problems: TextProblem[]; groups: { name: string; articles: HandbookArticle[] }[] } = $props();

  let area = $state<HTMLTextAreaElement>();
  let page = $state<HTMLElement>();
  let bar = $state<HTMLElement>();
  let selection = $state({ start: 0, end: 0 });
  let linking = $state(false);
  let query = $state('');
  let focused = $state(false);
  let menu = $state<number | null>(null);
  let dragged = $state<number | null>(null);
  let drop = $state<{ target: number; y: number } | null>(null);
  let choice = $state(0);
  let dismissed = $state(-1);

  const lines = $derived(text.split('\n'));
  const blocks = $derived(textParts(text));
  const starts = $derived(new Map(blocks.map((block, index) => [block.from, index])));
  /** Was hinter einem / am Anfang der Zeile steht. null heißt, das Einfügemenü ist zu. */
  const slash = $derived(focused && line !== dismissed && selection.start === selection.end ? (/^\/(\p{L}*)$/u.exec(lines[line] ?? '')?.[1]?.toLowerCase() ?? null) : null);
  const wrong = $derived(new Set(problems.map((problem) => problem.line)));
  const kind = $derived(lineKind(lines[line] ?? ''));
  const severalLines = $derived(text.slice(selection.start, selection.end).includes('\n'));
  const hits = $derived.by(() => {
    const wanted = query.trim().toLowerCase();
    if (/^https:\/\/\S+$/.test(query.trim())) return [{ url: query.trim(), title: query.trim(), group: 'Adresse' }];
    return groups
      .flatMap((group) => group.articles.map((article) => ({ url: `#${article.id}`, title: article.title, group: group.name })))
      .filter((article) => article.title.toLowerCase().includes(wanted))
      .sort((a, b) => Number(b.title.toLowerCase().startsWith(wanted)) - Number(a.title.toLowerCase().startsWith(wanted)))
      .slice(0, 7);
  });

  const INLINE: { style: InlineStyle; label: string; before: string; after: string; example: string; keys?: string; icon: string }[] = [
    { style: 'bold', label: 'Fett', before: '**', after: '**', example: 'fett', keys: 'Strg+B', icon: 'M7 5h6a3.500 3.500 0 0 1 0 7H7zM7 12h7a3.500 3.500 0 0 1 0 7H7z' },
    { style: 'italic', label: 'Kursiv', before: '*', after: '*', example: 'kursiv', keys: 'Strg+I', icon: 'M10.500 5H18M6 19h7.500M14.500 5l-5 14' },
    { style: 'code', label: 'Code', before: '`', after: '`', example: 'Datei', icon: 'M8.500 7l-5 5 5 5M15.500 7l5 5-5 5' },
    { style: 'key', label: 'Taste', before: '[[', after: ']]', example: 'Strg', icon: 'M3 6.500h18v11H3zM7 10.500v.1M12 10.500v.1M17 10.500v.1M8 14h8' },
  ];
  // Eigene Zeichnungen, die Pfade der drei Kästen sind dieselben wie auf der Website.
  const BLOCKS: { kind: LineKind; label: string; icon: string }[] = [
    { kind: 'heading', label: 'Überschrift', icon: 'M6 5v14M18 5v14M6 12h12' },
    { kind: 'list', label: 'Liste', icon: 'M9 6h11M9 12h11M9 18h11M4.5 6v.1M4.5 12v.1M4.5 18v.1' },
    { kind: 'steps', label: 'Schritte', icon: 'M10 6h10M10 12h10M10 18h10M4 4.500l1.500-.8V8.500M3.600 15.200c.3-1.500 2.800-1.400 2.700.2 0 1.200-2.500 2.200-2.700 4h2.900' },
    { kind: 'check', label: 'Checkliste', icon: 'M3.500 6l1.700 1.700L8.500 4.300M3.500 16l1.700 1.700L8.500 14.300M12 6h8.500M12 16h8.500' },
    { kind: 'table', label: 'Tabelle', icon: 'M4 5h16v14H4zM4 10h16M10 10v9' },
  ];
  const BOXES: typeof BLOCKS = [
    { kind: 'quote', label: 'Zitat', icon: 'M9.500 7C6.500 8 5 10 5 13v4h5v-5H6.500M19 7c-3 1-4.500 3-4.500 6v4h5v-5H16' },
    { kind: 'hinweis', label: 'Hinweis', icon: 'M12 11v5.500M12 7.500v.1M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0' },
    { kind: 'tipp', label: 'Tipp', icon: 'M9 17a6.500 6.500 0 1 1 6 0v1.500H9zM10 21.500h4' },
    { kind: 'wichtig', label: 'Wichtig', icon: 'M12 9v4.500M12 17v.1M10.300 4.200L2.600 17.500a2 2 0 0 0 1.700 3h15.400a2 2 0 0 0 1.700-3L13.700 4.200a2 2 0 0 0-3.400 0z' },
    { kind: 'rule', label: 'Trennlinie', icon: 'M4 12h16' },
  ];
  const LINK_ICON = 'M10 13.500a4.500 4.500 0 0 0 6.600.4l3-3a4.500 4.500 0 0 0-6.400-6.400l-1.500 1.500M14 10.500a4.500 4.500 0 0 0-6.600-.4l-3 3a4.500 4.500 0 0 0 6.400 6.400l1.500-1.500';
  const choices = $derived(slash === null ? [] : [...BLOCKS, ...BOXES].filter((block) => block.label.toLowerCase().startsWith(slash)));

  const GRIP_ICON = 'M9 5.500v.1M15 5.500v.1M9 12v.1M15 12v.1M9 18.500v.1M15 18.500v.1';

  // execCommand ist veraltet, aber der einzige Weg, bei dem Strg+Z die Änderung zurücknimmt.
  function replace(start: number, end: number, value: string): void {
    area!.focus({ preventScroll: true });
    area!.setSelectionRange(start, end);
    if (!document.execCommand(value ? 'insertText' : 'delete', false, value)) {
      area!.setRangeText(value, start, end, 'end');
      area!.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  function select(start: number, end: number): void {
    area!.setSelectionRange(start, end);
    track();
  }

  /** Die Auszeichnung, in der Auswahl oder Schreibmarke stehen, mit ihren Grenzen im ganzen Text. */
  function around(style: InlineStyle): { from: number; to: number; inner: string } | null {
    if (severalLines) return null;
    const start = text.lastIndexOf('\n', selection.start - 1) + 1;
    const span = inlineSpan(lines[line] ?? '', style, selection.start - start, selection.end - start);
    return span && { ...span, from: span.from + start, to: span.to + start };
  }

  function wrap({ style, before, after, example }: (typeof INLINE)[number]): void {
    if (severalLines) return;
    const { start, end } = selection;
    const span = around(style);
    if (span) {
      replace(span.from, span.to, span.inner);
      const inside = (offset: number): number => Math.min(Math.max(offset - before.length, span.from), span.from + span.inner.length);
      select(inside(start), inside(end));
      return;
    }
    const inner = text.slice(start, end) || example;
    replace(start, end, before + inner + after);
    select(start + before.length, start + before.length + inner.length);
  }

  /** Stellt alle berührten Zeilen um. Noch einmal gedrückt, werden sie wieder normaler Text. */
  function setBlock(wanted: LineKind, label: string): void {
    const from = text.lastIndexOf('\n', selection.start - 1) + 1;
    const next = text.indexOf('\n', selection.end);
    const to = next < 0 ? text.length : next;
    const chosen = text.slice(from, to).split('\n');
    const empty = !chosen.join('').trim();
    if (wanted === 'table' || wanted === 'rule') {
      const block = wanted === 'rule' ? '---' : '| Spalte | Bedeutung |\n| Wert | Text |';
      replace(empty ? from : to, to, empty ? block : `\n\n${block}`);
      const start = (empty ? from : to + 2) + (wanted === 'rule' ? 3 : 2);
      select(start, wanted === 'rule' ? start : start + 6);
      return;
    }
    if (empty) {
      replace(from, to, withLineKind(label, wanted));
      select(area!.selectionEnd - label.length, area!.selectionEnd);
      return;
    }
    const target = chosen.filter((entry) => entry.trim()).every((entry) => lineKind(entry) === wanted) ? 'text' : wanted;
    let number = 0;
    const value = chosen.map((entry) => (entry.trim() && lineKind(entry) !== 'part' ? withLineKind(entry, target, (number += 1)) : entry)).join('\n');
    replace(from, to, value);
    if (chosen.length > 1) select(from, from + value.length);
    else select(from + value.length, from + value.length);
  }

  /** Ersetzt nur, was sich unterscheidet. So nimmt ein einziges Strg+Z die Änderung zurück. */
  function apply(next: string, target: number): void {
    let start = 0;
    while (start < text.length && text[start] === next[start]) start += 1;
    let tail = 0;
    while (tail < text.length - start && tail < next.length - start && text.at(-1 - tail) === next.at(-1 - tail)) tail += 1;
    replace(start, text.length - tail, next.slice(start, next.length - tail));
    void tick().then(() => goto(target));
  }

  function move(index: number, target: number | undefined): void {
    const moved = target === undefined ? null : moveBlock(text, index, target);
    menu = null;
    if (moved) apply(moved.text, moved.line);
  }

  const above = (index: number): number | undefined => moveTargets(blocks, index).filter((target) => target < index).at(-1);
  const below = (index: number): number | undefined => moveTargets(blocks, index).find((target) => target > sectionEnd(blocks, index));

  function editBlock(index: number, action: 'insert' | 'copy' | 'remove'): void {
    const from = blocks[index]!.from;
    const last = sectionEnd(blocks, index) - 1;
    const to = blocks[action === 'insert' ? index : last]!.to;
    menu = null;
    if (action === 'remove') {
      const next = blocks[last + 1]?.from ?? lines.length;
      apply([...lines.slice(0, from), ...lines.slice(next)].join('\n'), Math.max(0, Math.min(from, from + lines.length - next - 1)));
      return;
    }
    // Ein Anker darf nur einmal vorkommen.
    const added = action === 'insert' ? ['/'] : lines.slice(from, to).map((entry) => entry.replace(/ \{#[\w-]+\}$/, ''));
    apply([...lines.slice(0, to), '', ...added, ...lines.slice(to)].join('\n'), to + 1);
  }

  function insert(block: (typeof BLOCKS)[number]): void {
    const end = area!.selectionEnd;
    replace(end - (lines[line] ?? '').length, end, '');
    track();
    setBlock(block.kind, block.label);
  }

  function dragover(event: DragEvent): void {
    if (dragged === null) return;
    event.preventDefault();
    const row = (index: number): DOMRect => page!.querySelector(`[data-row="${index}"]`)!.getBoundingClientRect();
    const edges = moveTargets(blocks, dragged).map((target) => ({ target, y: target < blocks.length ? row(blocks[target]!.from).top - 4 : row(blocks.at(-1)!.to - 1).bottom + 4 }));
    const near = edges.reduce((best, edge) => (Math.abs(edge.y - event.clientY) < Math.abs(best.y - event.clientY) ? edge : best));
    drop = { target: near.target, y: near.y - page!.getBoundingClientRect().top };
  }

  function dropped(event: DragEvent): void {
    if (dragged === null) return;
    event.preventDefault();
    move(dragged, drop?.target);
  }

  function paste(event: ClipboardEvent): void {
    track();
    const plain = event.clipboardData!.getData('text/plain').trim();
    if (selection.start !== selection.end && !severalLines && /^https:\/\/[^\s)]+$/.test(plain)) {
      event.preventDefault();
      link({ url: plain, title: plain });
      return;
    }
    const value = pastedText(event.clipboardData!.getData('text/html'));
    if (!value) return;
    event.preventDefault();
    const start = text.lastIndexOf('\n', selection.start - 1) + 1;
    const inside = value.includes('\n') && text.slice(start, selection.start).trim() !== '';
    replace(selection.start, selection.end, (inside ? '\n\n' : '') + value);
    track();
  }

  const reveal = (element: HTMLElement): void => element.scrollIntoView({ block: 'nearest' });

  async function openLink(): Promise<void> {
    if (severalLines) return;
    query = '';
    linking = true;
    await tick();
    bar!.querySelector<HTMLInputElement>('.picker input')?.focus();
  }

  /** Ein vorhandener Link behält seinen Text und bekommt nur ein neues Ziel. Ohne Ziel bleibt der Text allein stehen. */
  function link(hit: { url: string; title: string } | null): void {
    linking = false;
    const span = around('link');
    const from = span?.from ?? selection.start;
    const label = span?.inner ?? (text.slice(selection.start, selection.end) || hit!.title);
    replace(from, span?.to ?? selection.end, hit ? `[${label}](${hit.url})` : label);
    select(from + (hit ? 1 : 0), from + (hit ? 1 : 0) + label.length);
  }

  function track(): void {
    if (!area) return;
    selection = { start: area.selectionStart, end: area.selectionEnd };
    line = text.slice(0, area.selectionStart).split('\n').length - 1;
    if (!lines[line]?.startsWith('/')) dismissed = -1;
  }

  export async function goto(target: number): Promise<void> {
    const start = lines.slice(0, target).reduce((sum, entry) => sum + entry.length + 1, 0);
    const end = start + (lines[target]?.length ?? 0);
    area!.focus({ preventScroll: true });
    area!.setSelectionRange(end, end);
    track();
    await tick();
    page!.querySelector(`[data-row="${target}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  function keydown(event: KeyboardEvent): void {
    if (choices.length > 0) {
      const at = Math.min(choice, choices.length - 1);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') choice = (at + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length;
      else if (event.key === 'Enter' || event.key === 'Tab') insert(choices[at]!);
      else if (event.key === 'Escape') dismissed = line;
      else return;
      event.preventDefault();
      return;
    }
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      const index = blocks.findIndex((block) => line >= block.from && line < block.to);
      if (index >= 0) move(index, event.key === 'ArrowUp' ? above(index) : below(index));
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key !== 'b' && key !== 'i' && key !== 'k') return;
      event.preventDefault();
      if (key === 'k') void openLink();
      else wrap(INLINE[key === 'b' ? 0 : 1]!);
      return;
    }
    if (event.key !== 'Enter' || event.shiftKey || area!.selectionStart !== area!.selectionEnd) return;
    // Listen und Zitate gehen von selbst weiter, eine leere Zeile beendet sie.
    const current = lines[line] ?? '';
    const mark = /^(- \[ \] |- |(\d+)\. |> (?!Hinweis|Tipp|Wichtig|Quelle))(.*)$/.exec(current);
    if (!mark) return;
    event.preventDefault();
    const at = area!.selectionStart;
    if (!mark[3]!.trim()) replace(at - mark[1]!.length, at, '');
    else replace(at, at, `\n${mark[2] ? `${Number(mark[2]) + 1}. ` : mark[1]}`);
    track();
  }

  const keep = (event: MouseEvent): void => event.preventDefault();
</script>

{#snippet picker()}
  <div class="picker" role="dialog" aria-label="Link einfügen">
    <input
      type="text"
      placeholder="Artikel suchen oder https://…"
      aria-label="Artikel oder Adresse"
      bind:value={query}
      onkeydown={(event) => {
        if (event.key === 'Enter' && hits[0]) {
          event.preventDefault();
          link(hits[0]);
        } else if (event.key === 'Escape') {
          linking = false;
          area!.focus();
        }
      }}
    />
    {#each hits as hit (hit.url)}
      <button type="button" onclick={() => link(hit)}><span>{hit.title}</span><small>{hit.group}</small></button>
    {:else}
      <p>Kein Artikel heißt so.</p>
    {/each}
    {#if around('link')}<button type="button" class="unlink" onclick={() => link(null)}>Link entfernen</button>{/if}
  </div>
{/snippet}

{#snippet icon(path: string)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>{/snippet}

{#snippet blockMenu(index: number)}
  {@const name = blocks[index]!.kind === 'heading' ? 'Abschnitt' : 'Block'}
  <div class="popup" role="menu" aria-label="{name} bearbeiten" use:reveal>
    <button type="button" role="menuitem" onclick={() => editBlock(index, 'insert')}><span>Darunter einfügen</span><kbd>/</kbd></button>
    <button type="button" role="menuitem" disabled={above(index) === undefined} onclick={() => move(index, above(index))}><span>{name} nach oben</span><kbd>Alt ↑</kbd></button>
    <button type="button" role="menuitem" disabled={below(index) === undefined} onclick={() => move(index, below(index))}><span>{name} nach unten</span><kbd>Alt ↓</kbd></button>
    <button type="button" role="menuitem" disabled={blocks[index]!.kind === 'part'} onclick={() => editBlock(index, 'copy')}><span>{name} duplizieren</span></button>
    <button type="button" role="menuitem" class="unlink" onclick={() => editBlock(index, 'remove')}><span>{name} löschen</span></button>
  </div>
{/snippet}

{#snippet blockButtons(list: typeof BLOCKS)}
  {#each list as block (block.kind)}
    <button type="button" class={block.kind} data-tip={block.label} aria-label={block.label} aria-pressed={kind === block.kind} onmousedown={keep} onclick={() => setBlock(block.kind, block.label)}>{@render icon(block.icon)}</button>
  {/each}
{/snippet}

<div class="bar" role="toolbar" aria-label="Text formatieren" bind:this={bar}>
  <div class="group">{@render blockButtons(BLOCKS)}</div>
  <div class="group">
    {#each INLINE as style (style.style)}
      <button type="button" data-tip={style.keys ? `${style.label} (${style.keys})` : style.label} aria-label={style.label} aria-pressed={around(style.style) !== null} disabled={severalLines} onmousedown={keep} onclick={() => wrap(style)}>{@render icon(style.icon)}</button>
    {/each}
    <button type="button" data-tip="Link (Strg+K)" aria-label="Link" aria-pressed={around('link') !== null} aria-expanded={linking} disabled={severalLines} onmousedown={keep} onclick={openLink}>{@render icon(LINK_ICON)}</button>
    {#if linking}{@render picker()}{/if}
  </div>
  <div class="group">{@render blockButtons(BOXES)}</div>
</div>
<div class="scroll">
  <div class="page" role="presentation" bind:this={page} ondragover={dragover} ondrop={dropped}>
    <pre>{#each lines as entry, index (index)}{@const block = starts.get(index)}<div class="row" class:here={index === line} class:wrong={wrong.has(index)} class:moving={dragged !== null && index >= blocks[dragged]!.from && index < blocks[sectionEnd(blocks, dragged) - 1]!.to} class:hint={focused && index === line && !entry} data-row={index}><span class="text" aria-hidden="true">{#each lineTokens(entry) as token, at (at)}<span class={token.kind}>{token.text}</span>{/each}{#if !entry}<br />{/if}</span>{#if block !== undefined}<button type="button" class="grip" class:open={menu === block} draggable="true" title="Ziehen zum Verschieben, klicken für mehr" aria-label="Block in Zeile {index + 1} bearbeiten" aria-haspopup="menu" aria-expanded={menu === block} onclick={() => (menu = menu === block ? null : block)} ondragstart={(event) => { dragged = block; menu = null; event.dataTransfer!.effectAllowed = 'move'; event.dataTransfer!.setDragImage(event.currentTarget.parentElement!, 0, 12); }} ondragend={() => { dragged = null; drop = null; }}>{@render icon(GRIP_ICON)}</button>{#if menu === block}{@render blockMenu(block)}{/if}{/if}{#if index === line && choices.length > 0}<div class="popup" role="listbox" aria-label="Block einfügen" use:reveal>{#each choices as option, at (option.kind)}<button type="button" role="option" aria-selected={at === Math.min(choice, choices.length - 1)} onmousedown={keep} onclick={() => insert(option)}>{@render icon(option.icon)}<span>{option.label}</span></button>{/each}</div>{/if}</div>{/each}</pre>
    <textarea bind:this={area} bind:value={text} aria-label="Text des Artikels" lang="de" spellcheck="true" onkeydown={keydown} onkeyup={track} onclick={track} oninput={() => { choice = 0; track(); }} onselect={track} onpaste={paste} onfocus={() => (focused = true)} onblur={() => (focused = false)}></textarea>
    {#if drop}<div class="drop" style:top="{drop.y}px"></div>{/if}
  </div>
</div>
<svelte:window onclick={(event) => { const target = event.target as Element; if (linking && !target.closest('.bar')) linking = false; if (menu !== null && !target.closest('.grip, .popup')) menu = null; }} />

<style>
  .bar {
    position: relative;
    z-index: 3;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--border);
    background: var(--panel);
  }
  .group {
    position: relative;
    display: flex;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--border);
    border-radius: 11px;
    background: var(--bg-raised);
  }
  .group > button {
    position: relative;
    width: 34px;
    height: 32px;
    justify-content: center;
    padding: 0;
    border-color: transparent;
    border-radius: 8px;
    background: none;
    color: var(--text-dim);
    transition: background-color 120ms ease, color 120ms ease;
  }
  .group > button:hover:not(:disabled),
  .group > [aria-expanded='true'] {
    background: color-mix(in srgb, var(--text) 10%, transparent);
    color: var(--text);
  }
  .group > button[aria-pressed='true'] {
    background: var(--selected);
    color: #fff;
  }
  .group > button:disabled {
    opacity: 0.35;
  }
  svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.9;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  [data-tip]::after {
    content: attr(data-tip);
    position: absolute;
    top: calc(100% + 9px);
    left: 50%;
    z-index: 6;
    padding: 3px 9px;
    white-space: nowrap;
    border-radius: 7px;
    background: var(--text);
    color: var(--bg);
    font-size: 13px;
    font-weight: 600;
    opacity: 0;
    pointer-events: none;
    transform: translateX(-50%);
    transition: opacity 120ms ease 200ms;
  }
  [data-tip][aria-expanded='true']::after {
    content: none;
  }
  [data-tip]:focus-visible::after {
    opacity: 1;
  }
  @media (hover: hover) {
    [data-tip]:hover::after {
      opacity: 1;
    }
  }
  .picker {
    position: absolute;
    top: calc(100% + 8px);
    left: 50%;
    z-index: 5;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    width: 360px;
    max-width: 90vw;
    padding: 8px;
    border: 1px solid var(--border-strong);
    border-radius: 13px;
    background: var(--panel);
    box-shadow: 0 14px 40px rgb(0 0 0 / 40%);
    transform: translateX(-50%);
  }
  .picker input {
    margin-bottom: 6px;
  }
  .picker button {
    justify-content: space-between;
    gap: 12px;
    padding: 6px 10px;
    border-color: transparent;
    background: none;
    font-size: 15px;
    text-align: left;
  }
  .picker button:hover,
  .picker input:focus + button {
    background: var(--bg-raised);
  }
  .picker .unlink {
    margin-top: 6px;
    color: var(--danger-text);
  }
  .picker span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .picker small {
    font-size: 13px;
    color: var(--text-dim);
  }
  .picker p {
    margin: 4px 10px;
    color: var(--text-dim);
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    background: var(--bg);
    scroll-padding: 24px 0;
  }
  .page {
    position: relative;
    min-height: 100%;
    counter-reset: row;
  }
  pre,
  textarea {
    margin: 0;
    padding: 16px 20px 24px 60px !important;
    border: 0 !important;
    font: 15px/1.65 ui-monospace, Consolas, monospace !important;
    letter-spacing: 0;
    white-space: pre-wrap;
    overflow-wrap: break-word;
    word-break: normal;
    tab-size: 2;
  }
  pre {
    color: var(--text);
    pointer-events: none;
  }
  textarea {
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: 0 !important;
    outline: none !important;
    background: transparent !important;
    color: transparent;
    caret-color: var(--accent);
    resize: none;
  }
  textarea::selection {
    background: color-mix(in srgb, var(--accent) 38%, transparent);
  }
  .row {
    position: relative;
    counter-increment: row;
  }
  .grip {
    position: absolute;
    top: 2px;
    left: -58px;
    z-index: 2;
    width: 20px;
    height: 22px;
    padding: 0;
    border-color: transparent;
    border-radius: 6px;
    background: none;
    color: var(--text-dim);
    cursor: grab;
    opacity: 0.45;
    pointer-events: auto;
    transition: opacity 120ms ease, background-color 120ms ease;
  }
  .grip svg {
    width: 18px;
    height: 18px;
    stroke-width: 2.8;
  }
  .here .grip,
  .grip:hover,
  .grip.open {
    opacity: 1;
  }
  .grip:hover,
  .grip.open {
    background: color-mix(in srgb, var(--text) 12%, transparent);
  }
  .moving .text {
    opacity: 0.35;
  }
  .drop {
    position: absolute;
    right: 16px;
    left: 56px;
    z-index: 3;
    height: 2px;
    border-radius: 2px;
    background: var(--accent);
    pointer-events: none;
    transform: translateY(-1px);
  }
  .drop::before {
    content: '';
    position: absolute;
    top: -3px;
    left: -6px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent);
  }
  .hint .text::before {
    content: 'Schreib los oder tippe / für Liste, Kasten, Tabelle …';
    position: absolute;
    color: var(--text-dim);
    opacity: 0.7;
  }
  .popup {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    z-index: 5;
    display: grid;
    min-width: 250px;
    padding: 6px;
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    background: var(--panel);
    box-shadow: 0 14px 40px rgb(0 0 0 / 40%);
    font-family: 'DM Sans', sans-serif;
    font-size: 15px;
    pointer-events: auto;
    white-space: normal;
  }
  .popup button {
    justify-content: flex-start;
    gap: 11px;
    padding: 6px 10px;
    border-color: transparent;
    background: none;
    font: inherit;
  }
  .popup span {
    flex: 1;
    text-align: left;
  }
  .popup button:hover:not(:disabled),
  .popup [aria-selected='true'] {
    background: var(--bg-raised);
  }
  .popup button:disabled {
    opacity: 0.4;
  }
  .popup kbd {
    padding: 0 7px;
    border: 1px solid var(--border-strong);
    border-radius: 6px;
    color: var(--text-dim);
    font: inherit;
    font-size: 13px;
  }
  .popup .unlink {
    color: var(--danger-text);
  }
  .row::before {
    content: counter(row);
    position: absolute;
    left: -60px;
    width: 42px;
    color: var(--text-dim);
    text-align: right;
    opacity: 0.6;
  }
  .here {
    background: color-mix(in srgb, var(--accent) 10%, transparent);
    box-shadow: -60px 0 0 color-mix(in srgb, var(--accent) 10%, transparent), 20px 0 0 color-mix(in srgb, var(--accent) 10%, transparent);
  }
  .here::before {
    color: var(--accent);
    font-weight: 700;
    opacity: 1;
  }
  .here::after {
    content: '';
    position: absolute;
    top: 2px;
    bottom: 2px;
    left: -60px;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background: var(--accent);
  }
  .wrong {
    text-decoration: underline wavy #e5484d;
    text-underline-offset: 4px;
  }
  .mark {
    color: var(--text-dim);
  }
  pre .heading {
    color: var(--accent);
    -webkit-text-stroke: 0.4px;
  }
  .bold {
    -webkit-text-stroke: 0.5px;
  }
  .italic {
    color: color-mix(in srgb, var(--chart-3) 70%, var(--text));
  }
  pre .code {
    color: var(--chart-2);
  }
  .link {
    color: var(--accent);
  }
  .part {
    border-radius: 5px;
    background: color-mix(in srgb, var(--chart-3) 22%, transparent);
  }
  @media (max-width: 700px) {
    .group {
      position: static;
    }
    .bar {
      gap: 6px;
      padding: 8px;
    }
    .group > button {
      width: 28px;
    }
    pre,
    textarea {
      padding: 14px 14px 24px 44px !important;
    }
    .row::before,
    .here::after {
      left: -44px;
    }
    .grip {
      left: -44px;
      width: 17px;
    }
    .drop {
      left: 40px;
    }
    .row::before {
      width: 36px;
    }
    .here {
      box-shadow: -44px 0 0 color-mix(in srgb, var(--accent) 10%, transparent), 14px 0 0 color-mix(in srgb, var(--accent) 10%, transparent);
    }
  }
</style>
