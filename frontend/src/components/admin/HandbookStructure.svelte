<script lang="ts">
  import FaIcon from '../FaIcon.svelte';
  import { ArrowDown, ArrowUp, Plus, Trash2 } from '../../lib/fontawesome-icons';
  import { articleId, type HandbookGroup } from '../../lib/handbook';

  let { groups = $bindable(), known }: { groups: HandbookGroup[]; known: ReadonlySet<string> } = $props();

  let dragged = $state<{ group: number; index: number } | null>(null);
  let draggedGroup = $state<number | null>(null);

  function moveGroup(from: number, to: number): void {
    groups.splice(to, 0, ...groups.splice(from, 1));
  }

  function put(from: { group: number; index: number }, group: number, index: number): void {
    const [article] = groups[from.group]!.articles.splice(from.index, 1);
    groups[group]!.articles.splice(index, 0, article!);
  }

  /** Am Rand einer Kategorie geht es in der nächsten weiter. */
  function step(group: number, index: number, by: 1 | -1): void {
    const target = index + by;
    if (target >= 0 && target < groups[group]!.articles.length) put({ group, index }, group, target);
    else if (groups[group + by]) put({ group, index }, group + by, by > 0 ? 0 : groups[group + by]!.articles.length);
  }

  function over(event: DragEvent, group: number, index: number): void {
    if (!dragged) return;
    event.preventDefault();
    if (dragged.group === group && dragged.index === index) return;
    put(dragged, group, index);
    dragged = { group, index };
  }

  function grabGroup(event: DragEvent & { currentTarget: HTMLElement }, at: number): void {
    event.dataTransfer!.setDragImage(event.currentTarget.parentElement!, 12, 20);
    // Beim Ziehen sind die Artikel eingeklappt. Ändert sich die Seite schon im dragstart, bricht Chrome ab.
    setTimeout(() => (draggedGroup = at));
  }

  function overGroup(event: DragEvent, at: number): void {
    if (draggedGroup === null) return;
    event.preventDefault();
    if (at === draggedGroup) return;
    moveGroup(draggedGroup, at);
    draggedGroup = at;
  }

  function add(group: HandbookGroup): void {
    group.articles.push({ id: unusedId('Neuer Artikel'), title: 'Neuer Artikel', text: '', kind: 'text' });
  }

  function unusedId(title: string, own = ''): string {
    const taken = new Set([...known, ...groups.flatMap((group) => group.articles.map((article) => article.id))]);
    taken.delete(own);
    const wanted = articleId(title);
    let id = wanted;
    for (let count = 2; taken.has(id); count += 1) id = `${wanted}-${count}`;
    return id;
  }

  function setTitle(group: number, index: number, title: string): void {
    const article = groups[group]!.articles[index]!;
    article.title = title;
    // Die Adresse bleibt, sobald der Artikel einmal veröffentlicht ist. Sonst gingen Links ins Leere.
    if (!known.has(article.id)) article.id = unusedId(title, article.id);
  }
</script>

{#snippet dots()}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.500v.1M15 5.500v.1M9 12v.1M15 12v.1M9 18.500v.1M15 18.500v.1" /></svg>{/snippet}

<div class="form" class:sorting={draggedGroup !== null}>
  {#each groups as group, at (group)}
    <section class:dragged={draggedGroup === at} role="presentation" ondragover={(event) => overGroup(event, at)}>
      <header>
        <span class="grip" role="presentation" draggable="true" title="Ziehen zum Verschieben" ondragstart={(event) => grabGroup(event, at)} ondragend={() => (draggedGroup = null)}>{@render dots()}</span>
        <input class="name" aria-label="Name der Kategorie" bind:value={group.name} />
        <button title="Kategorie nach oben" aria-label="{group.name} nach oben" disabled={at === 0} onclick={() => moveGroup(at, at - 1)}><FaIcon icon={ArrowUp} size={14} /></button>
        <button title="Kategorie nach unten" aria-label="{group.name} nach unten" disabled={at === groups.length - 1} onclick={() => moveGroup(at, at + 1)}><FaIcon icon={ArrowDown} size={14} /></button>
        <button
          title={group.articles.length > 0 ? 'Erst die Artikel verschieben oder löschen' : 'Kategorie löschen'}
          aria-label="{group.name} löschen"
          disabled={group.articles.length > 0}
          onclick={() => groups.splice(at, 1)}><FaIcon icon={Trash2} size={14} /></button
        >
      </header>
      <ul>
        {#each group.articles as article, index (article)}
          <li class:dragged={dragged?.group === at && dragged.index === index} ondragover={(event) => over(event, at, index)}>
            <span class="grip" role="presentation" draggable="true" title="Ziehen zum Verschieben" ondragstart={(event) => { dragged = { group: at, index }; event.dataTransfer!.setDragImage(event.currentTarget.parentElement!, 12, 20); }} ondragend={() => (dragged = null)}>{@render dots()}</span>
            <div>
              <input aria-label="Titel" readonly={article.kind === 'station'} title={article.kind === 'station' ? 'Der Name der Wache steht bei den Fahrzeugdaten' : undefined} value={article.title} oninput={(event) => setTitle(at, index, event.currentTarget.value)} />
              {#if article.kind !== 'station'}<input class="about" aria-label="Kurzbeschreibung von {article.title}" placeholder="Kurzbeschreibung für Suche und Übersicht" bind:value={article.text} />{/if}
            </div>
            {#if !known.has(article.id)}<small>neu</small>{/if}
            <button aria-label="{article.title} nach oben" title="Nach oben" disabled={at === 0 && index === 0} onclick={() => step(at, index, -1)}><FaIcon icon={ArrowUp} size={14} /></button>
            <button aria-label="{article.title} nach unten" title="Nach unten" disabled={at === groups.length - 1 && index === group.articles.length - 1} onclick={() => step(at, index, 1)}><FaIcon icon={ArrowDown} size={14} /></button>
            <button
              aria-label="{article.title} löschen"
              title={article.kind === 'station' ? 'Wachen hängen an Karte und Rechner und lassen sich hier nicht löschen' : 'Artikel löschen'}
              disabled={article.kind === 'station'}
              onclick={() => group.articles.splice(index, 1)}><FaIcon icon={Trash2} size={14} /></button
            >
          </li>
        {:else}
          <li class="empty" ondragover={(event) => over(event, at, 0)}>Noch kein Artikel. Zieh einen hierher oder leg einen an.</li>
        {/each}
      </ul>
      <button class="add" onclick={() => add(group)}><FaIcon icon={Plus} size={13} />Artikel</button>
    </section>
  {/each}
  <button class="add group" onclick={() => groups.push({ name: 'Neue Kategorie', articles: [] })}><FaIcon icon={Plus} size={13} />Kategorie</button>
  <p>Das Menü gilt nur für diese Version. Neue Versionen übernehmen den Stand der letzten. Einen neuen Artikel sieht man auf der Website erst, wenn auch sein Text veröffentlicht ist.</p>
</div>

<style>
  .form {
    display: grid;
    align-content: start;
    flex: 1;
    gap: 14px;
    min-height: 0;
    overflow: auto;
    padding: 16px;
  }
  section {
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--bg);
  }
  header,
  li {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 8px 10px;
  }
  header {
    border-bottom: 1px solid var(--border);
  }
  ul {
    margin: 0;
    padding: 4px 0;
    list-style: none;
  }
  li {
    padding-block: 4px;
  }
  .sorting ul,
  .sorting .add {
    display: none;
  }
  section.dragged {
    border-color: var(--accent);
  }
  li.dragged {
    background: color-mix(in srgb, var(--accent) 16%, transparent);
  }
  .empty,
  p {
    margin: 0;
    font-size: 15px;
    color: var(--text-dim);
  }
  div > input,
  .name {
    width: 100%;
    padding: 4px 8px;
    border-color: transparent;
    background: transparent;
  }
  div > input:hover,
  .name:hover {
    border-color: var(--border-strong);
  }
  .name {
    font-weight: 700;
  }
  .about {
    font-size: 14px !important;
    color: var(--text-dim) !important;
  }
  li > div {
    display: grid;
    flex: 1;
    min-width: 0;
  }
  li button,
  header button {
    padding: 8px;
    border-color: transparent;
    background: none;
    color: var(--text-dim);
  }
  li button:hover:not(:disabled),
  header button:hover:not(:disabled) {
    background: var(--bg-raised);
    color: var(--text);
  }
  button:disabled {
    opacity: 0.3;
  }
  small {
    padding: 1px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--good) 20%, transparent);
    color: var(--good-text);
    font-size: 13px;
    font-weight: 600;
  }
  .grip {
    display: grid;
    flex: none;
    width: 24px;
    height: 30px;
    place-items: center;
    border-radius: 7px;
    color: var(--text-dim);
    cursor: grab;
  }
  .grip:hover {
    background: var(--bg-raised);
    color: var(--text);
  }
  .grip svg {
    width: 20px;
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-width: 2.8;
  }
  .add {
    justify-self: start;
    gap: 8px;
    margin: 0 10px 10px;
    padding: 5px 12px;
    font-size: 15px;
  }
  .add.group {
    margin: 0;
  }
  @media (pointer: coarse) {
    .grip {
      display: none;
    }
  }
</style>
