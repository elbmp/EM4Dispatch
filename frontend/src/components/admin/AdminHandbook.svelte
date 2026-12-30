<script lang="ts">
  import { onMount } from 'svelte';
  import HandbookDiff from './HandbookDiff.svelte';
  import HandbookEditor from './HandbookEditor.svelte';
  import FaIcon from '../FaIcon.svelte';
  import { channelLabel } from '../../lib/admin';
  import { SlidersHorizontal } from '../../lib/fontawesome-icons';
  import { askConfirm } from '../../lib/state.svelte';
  import {
    contentText,
    DRAFT_STATUS_LABELS,
    fetchHandbook,
    fetchHandbookDiff,
    saveHandbookDraft,
    setHandbookDraft,
    STRUCTURE,
    type HandbookArticle,
    type HandbookChange,
    type HandbookContent,
    type HandbookDraft,
    type HandbookOverview,
    type HandbookRole,
  } from '../../lib/handbook';

  let { key, role, onedit }: { key: string; role: HandbookRole; onedit: (open: boolean) => void } = $props();

  let overview = $state.raw<HandbookOverview | null>(null);
  let version = $state('');
  let view = $state<'articles' | 'drafts' | 'history'>('articles');
  let filter = $state('');
  let editing = $state.raw<HandbookArticle | null>(null);
  let shown = $state.raw<{ id: string; before: HandbookContent; after: HandbookContent } | null>(null);
  let comment = $state('');
  let error = $state('');
  let busy = $state(false);
  let progress = $state('');

  const reviews = $derived(overview?.drafts.filter((draft) => draft.status === 'review').length ?? 0);
  const listed = $derived([...(overview?.drafts ?? [])].sort((a, b) => Number(b.status === 'review') - Number(a.status === 'review') || b.updated_at.localeCompare(a.updated_at)));
  const drafts = $derived(new Map(overview?.drafts.map((draft) => [draft.article, draft])));
  const groups = $derived(
    (overview?.groups ?? [])
      .map((group) => ({ ...group, articles: group.articles.filter((article) => article.title.toLowerCase().includes(filter.trim().toLowerCase())) }))
      .filter((group) => group.articles.length > 0),
  );

  async function load(): Promise<void> {
    try {
      overview = await fetchHandbook(key, version);
      version = overview.version;
      error = '';
    } catch (cause) {
      error = (cause as Error).message;
    }
  }

  function edit(id: string): void {
    editing = id === STRUCTURE.id ? STRUCTURE : (overview?.groups.flatMap((group) => group.articles).find((article) => article.id === id) ?? null);
    onedit(editing !== null);
  }

  async function closeEditor(): Promise<void> {
    editing = null;
    onedit(false);
    await load();
  }

  async function show(id: string, what: Parameters<typeof fetchHandbookDiff>[1]): Promise<void> {
    if (shown?.id === id) {
      shown = null;
      return;
    }
    comment = '';
    try {
      shown = { id, ...(await fetchHandbookDiff(key, what)) };
    } catch (cause) {
      error = (cause as Error).message;
    }
  }

  async function decide(draft: HandbookDraft, action: 'publish' | 'return' | 'discard'): Promise<void> {
    if (action === 'discard' && !(await askConfirm(`Entwurf „${draft.title}“ von ${draft.author} löschen? Die Änderungen sind dann weg.`))) return;
    await run(() => setHandbookDraft(key, draft.id, action, action === 'return' ? comment.trim() : ''));
  }

  /** Einzeln nacheinander: Jede Freigabe bleibt ein eigener Eintrag im Verlauf, und was der Server ablehnt, hält die übrigen nicht auf. */
  async function publishAll(): Promise<void> {
    await load();
    const waiting = listed.filter((draft) => draft.status === 'review').reverse();
    if (error || waiting.length === 0) return;
    if (!(await askConfirm(`${waiting.length === 1 ? 'Einen Entwurf' : `${waiting.length} Entwürfe`} freigeben? ${waiting.map((draft) => `„${draft.title}“`).join(', ')}`))) return;
    const failed: string[] = [];
    busy = true;
    for (const [index, draft] of waiting.entries()) {
      progress = `${index + 1} von ${waiting.length}`;
      try {
        await setHandbookDraft(key, draft.id, 'publish');
      } catch (cause) {
        failed.push(`„${draft.title}“: ${(cause as Error).message}`);
      }
    }
    shown = null;
    await load();
    if (failed.length > 0) error = `Nicht freigegeben: ${failed.join(' ')}`;
    progress = '';
    busy = false;
  }

  /** Ein neuer Entwurf mit dem Stand vor der Änderung. Live geht er erst mit der Freigabe. */
  async function restore(change: HandbookChange): Promise<void> {
    if (drafts.has(change.article)) {
      error = `Zu „${change.title}“ gibt es schon einen Entwurf. Gib ihn erst frei oder lösche ihn.`;
      return;
    }
    const { before } = shown!;
    if (await run(() => saveHandbookDraft(key, change.version, change.article, before, 0))) edit(change.article);
  }

  async function run(task: () => Promise<unknown>): Promise<boolean> {
    busy = true;
    try {
      await task();
      shown = null;
      await load();
      return error === '';
    } catch (cause) {
      error = (cause as Error).message;
      return false;
    } finally {
      busy = false;
    }
  }

  const when = (value: string): string => new Date(`${value.replace(' ', 'T')}Z`).toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  onMount(load);
</script>

{#if error}<p class="error" role="alert">{error}</p>{/if}

{#if overview && editing}
  <HandbookEditor {key} {role} article={editing} {overview} onclose={closeEditor} />
{:else if overview}
  <div class="tools">
    <div class="segments" role="group" aria-label="Bereich">
      <button aria-pressed={view === 'articles'} onclick={() => (view = 'articles')}>Artikel</button>
      <button aria-pressed={view === 'drafts'} onclick={() => (view = 'drafts')}>Entwürfe{#if reviews > 0}<i title="Warten auf Freigabe">{reviews}</i>{/if}</button>
      <button aria-pressed={view === 'history'} onclick={() => (view = 'history')}>Verlauf</button>
    </div>
    <select aria-label="Version" bind:value={version} onchange={() => { shown = null; void load(); }}>
      {#each overview.versions as entry (entry.version)}<option value={entry.version}>Version {entry.version}, {channelLabel(entry.channel)}</option>{/each}
    </select>
    {#if view === 'articles'}<input type="text" class="filter" placeholder="Artikel suchen" aria-label="Artikel suchen" bind:value={filter} />
      <button class="menu" onclick={() => edit(STRUCTURE.id)}><FaIcon icon={SlidersHorizontal} size={15} />Menü bearbeiten</button>{/if}
    {#if view === 'drafts' && role === 'admin' && reviews > 0}<button class="menu primary" disabled={busy} onclick={publishAll}>{progress ? `Gibt frei, ${progress}` : 'Alle freigeben'}</button>{/if}
  </div>

  {#if view === 'articles'}
    <div class="groups">
      {#each groups as group (group.name)}
        <section>
          <h2>{group.name}</h2>
          {#each group.articles as article (article.id)}
            {@const draft = drafts.get(article.id)}
            <button class="article" onclick={() => edit(article.id)}>
              <span>{article.title}</span>
              {#if draft}<small class={draft.status}>{DRAFT_STATUS_LABELS[draft.status]}, {draft.author}</small>
              {:else if article.empty}<small>Noch ohne Text, auf der Website nicht zu sehen</small>{/if}
            </button>
          {/each}
        </section>
      {:else}
        <p class="empty">Kein Artikel heißt so.</p>
      {/each}
    </div>
  {:else if view === 'drafts'}
    <div class="entries">
      {#each listed as draft (draft.id)}
        <article>
          <button class="entry" aria-expanded={shown?.id === `d${draft.id}`} onclick={() => show(`d${draft.id}`, { draft_id: draft.id })}>
            <b>{draft.title}</b><span>{draft.note}</span><small><em class={draft.status}>{DRAFT_STATUS_LABELS[draft.status]}</em> {draft.author}, {when(draft.updated_at)}</small>
          </button>
          {#if shown?.id === `d${draft.id}`}
            <div class="detail">
              {#if draft.comment}<p class="comment"><b>Zurückgegeben:</b> {draft.comment}</p>{/if}
              <HandbookDiff before={contentText(shown.before)} after={contentText(shown.after)} />
              <div class="decide">
                <button onclick={() => edit(draft.article)}>Im Editor öffnen</button>
                {#if role === 'admin' || draft.mine}<button class="danger" disabled={busy} onclick={() => decide(draft, 'discard')}>Löschen</button>{/if}
                {#if role === 'admin' && draft.status === 'review'}
                  <input type="text" placeholder="Anmerkung fürs Zurückgeben" aria-label="Anmerkung" bind:value={comment} />
                  <button disabled={busy} onclick={() => decide(draft, 'return')}>Zurückgeben</button>
                  <button class="primary" disabled={busy} onclick={() => decide(draft, 'publish')}>Freigeben</button>
                {:else if draft.status === 'review'}
                  <span>Freigeben können nur Admins.</span>
                {/if}
              </div>
            </div>
          {/if}
        </article>
      {:else}
        <p class="empty">Zu dieser Version gibt es keine Entwürfe.</p>
      {/each}
    </div>
  {:else}
    <p class="empty">Freigegebenes steht nach dem nächsten Update der Website online, spätestens am nächsten Morgen.</p>
    <div class="entries">
      {#each overview.history as change (change.id)}
        <article>
          <button class="entry" aria-expanded={shown?.id === change.id} onclick={() => show(change.id, { change_id: change.id })}>
            <b>{change.title}</b><span>{change.note}</span>
            <small>{change.author}{change.approved_by !== change.author ? `, freigegeben von ${change.approved_by}` : ''}, {when(change.created_at)} <code>{change.id.slice(0, 7)}</code></small>
          </button>
          {#if shown?.id === change.id}
            <div class="detail">
              <HandbookDiff before={contentText(shown.before)} after={contentText(shown.after)} />
              <div class="decide"><button disabled={busy} onclick={() => restore(change)}>Stand davor als Entwurf öffnen</button></div>
            </div>
          {/if}
        </article>
      {:else}
        <p class="empty">An dieser Version wurde noch nichts geändert.</p>
      {/each}
    </div>
  {/if}
{/if}

<style>
  .tools,
  .decide {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .segments {
    display: flex;
    gap: 3px;
    padding: 3px;
    border-radius: 11px;
    background: var(--bg-raised);
  }
  .segments button {
    gap: 8px;
    padding: 5px 14px;
    border-color: transparent;
    background: none;
    font-weight: 600;
  }
  .segments [aria-pressed='true'] {
    background: var(--selected);
    color: #fff;
  }
  .segments i {
    min-width: 22px;
    border-radius: 11px;
    background: var(--danger);
    color: #fff;
    font-size: 14px;
    font-style: normal;
    line-height: 22px;
  }
  .menu {
    gap: 9px;
    margin-left: auto;
  }
  .danger {
    color: var(--danger-text);
  }
  .comment {
    margin: 0;
  }
  em {
    font-style: normal;
    font-weight: 600;
  }
  em.review,
  em.returned {
    color: var(--warn-text);
  }
  .filter {
    flex: 0 1 260px;
  }
  .groups {
    columns: 3 280px;
    column-gap: 16px;
  }
  section {
    break-inside: avoid;
    margin-bottom: 16px;
    padding: 14px 8px 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--panel);
  }
  h2 {
    margin: 0 10px 6px;
    font-size: 17px;
  }
  .article {
    display: grid;
    justify-items: start;
    width: 100%;
    padding: 7px 10px;
    border-color: transparent;
    background: none;
    text-align: left;
    white-space: normal;
  }
  .article:hover,
  .entry:hover {
    background: var(--bg-raised);
  }
  small {
    font-size: 14px;
    color: var(--text-dim);
  }
  small.review,
  small.returned {
    color: var(--warn-text);
  }
  .entries {
    display: grid;
    gap: 10px;
  }
  article {
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .entry {
    display: grid;
    grid-template-columns: minmax(150px, 230px) minmax(0, 1fr) auto;
    justify-items: start;
    gap: 4px 16px;
    width: 100%;
    padding: 13px 16px;
    border: 0;
    border-radius: 0;
    background: none;
    text-align: left;
    white-space: normal;
  }
  .detail {
    display: grid;
    gap: 12px;
    padding: 4px 16px 16px;
  }
  .decide input {
    flex: 1 1 240px;
  }
  .decide span,
  .empty {
    margin: 0;
    color: var(--text-dim);
  }
  .error {
    margin: 0;
    color: var(--danger-text);
  }
  @media (max-width: 800px) {
    .entry {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
