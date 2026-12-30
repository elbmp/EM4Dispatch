<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import HandbookDiff from './HandbookDiff.svelte';
  import HandbookPreview from './HandbookPreview.svelte';
  import HandbookStationForm from './HandbookStation.svelte';
  import HandbookStructure from './HandbookStructure.svelte';
  import HandbookTextArea from './HandbookText.svelte';
  import { checkText, textBlocks, toHtml, toText, type HandbookText } from '../../lib/handbook-text';
  import {
    contentText,
    DRAFT_STATUS_LABELS,
    fetchHandbookArticle,
    saveHandbookDraft,
    setHandbookDraft,
    type HandbookArticle,
    type HandbookArticleContent,
    type HandbookContent,
    type HandbookGroup,
    type HandbookOverview,
    type HandbookRole,
    type HandbookStation,
  } from '../../lib/handbook';

  let {
    key,
    role,
    article,
    overview,
    onclose,
  }: { key: string; role: HandbookRole; article: HandbookArticle; overview: HandbookOverview; onclose: () => void } = $props();

  let loaded = $state.raw<HandbookArticleContent | null>(null);
  let text = $state('');
  let parts = $state.raw<HandbookText['parts']>({});
  let station = $state<HandbookStation | null>(null);
  let structure = $state<HandbookGroup[] | null>(null);
  let line = $state(-1);
  let vehicle = $state('');
  let view = $state<'write' | 'changes'>('write');
  let pane = $state<'text' | 'preview'>('text');
  let sending = $state<'submit' | 'publish' | null>(null);
  let note = $state('');
  let error = $state('');
  let saving = $state(false);
  let savedAt = $state('');
  let revision = 0;
  let draftId = $state(0);
  let saved = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let editor = $state<ReturnType<typeof HandbookTextArea>>();

  const content = $derived<HandbookContent>(
    structure ? { structure: $state.snapshot(structure) } : station ? { station: $state.snapshot(station) as HandbookStation } : { html: toHtml(text, parts) },
  );
  const plain = $derived(!station && !structure);
  const known = $derived(new Set(overview.groups.flatMap((group) => group.articles.map((entry) => entry.id))));
  const blocks = $derived(plain ? textBlocks(text, parts) : []);
  const before = $derived(loaded ? contentText(loaded.published) : '');
  const after = $derived(plain ? text : contentText(content));
  const changed = $derived(before !== after);
  const problems = $derived(!plain ? [] : checkText(text, parts, new Set(overview.anchors)));
  // Auf der Website hat sich der Artikel geändert, seit der Entwurf entstand.
  const outdated = $derived(Boolean(loaded?.draft && loaded.draft.base !== loaded.base));
  const status = $derived(loaded?.draft?.status ?? 'draft');

  async function load(): Promise<void> {
    try {
      loaded = await fetchHandbookArticle(key, overview.version, article.id);
      const current = loaded.draft?.content ?? loaded.published;
      draftId = loaded.draft?.id ?? 0;
      revision = loaded.draft?.revision ?? 0;
      note = loaded.draft?.note ?? '';
      if ('station' in current) station = structuredClone(current.station);
      else if ('structure' in current) structure = structuredClone(current.structure);
      else ({ text, parts } = toText(current.html));
      saved = JSON.stringify(current);
    } catch (cause) {
      error = (cause as Error).message;
    }
  }

  /** `again` schreibt auch einen unveränderten Entwurf, er beruht danach auf dem neuen Stand. */
  async function save(again = false): Promise<void> {
    clearTimeout(timer);
    const next = JSON.stringify(content);
    if (!loaded || (next === saved && !again) || saving) return;
    saving = true;
    error = '';
    try {
      const result = await saveHandbookDraft(key, overview.version, article.id, content, revision, loaded.base);
      ({ revision } = result);
      draftId = result.id;
      saved = next;
      savedAt = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    } catch (cause) {
      error = (cause as Error).message;
    } finally {
      saving = false;
    }
  }

  $effect(() => {
    if (!loaded || JSON.stringify(content) === saved) return;
    clearTimeout(timer);
    timer = setTimeout(() => void save(), 900);
  });

  async function finish(action: 'submit' | 'publish' | 'discard'): Promise<void> {
    await save(outdated && action !== 'discard');
    if (error) return;
    try {
      if (draftId) await setHandbookDraft(key, draftId, action, note.trim());
      onclose();
    } catch (cause) {
      error = (cause as Error).message;
    }
  }

  async function close(): Promise<void> {
    await save();
    if (!error) onclose();
  }

  const leave = (event: BeforeUnloadEvent): void => {
    if (loaded && JSON.stringify(content) !== saved) event.preventDefault();
  };
  onMount(load);
  onDestroy(() => clearTimeout(timer));
</script>

<svelte:window onbeforeunload={leave} />

<div class="head">
  <button onclick={close}>Zurück</button>
  <h1>{article.title}</h1>
  {#if loaded?.draft}<span class="chip {status}">{DRAFT_STATUS_LABELS[status]}</span>{/if}
  <span class="state" role="status">{saving ? 'Speichert …' : savedAt ? `Entwurf gespeichert, ${savedAt} Uhr` : loaded?.draft ? `Entwurf von ${loaded.draft.author}` : 'Noch nichts geändert'}</span>
  <div class="actions">
    {#if draftId && changed}<button class="danger" onclick={() => finish('discard')}>Verwerfen</button>{/if}
    {#if role === 'admin'}
      <button disabled={!changed || problems.length > 0} onclick={() => (sending = sending === 'submit' ? null : 'submit')}>Prüfen lassen</button>
      <button class="primary" disabled={!changed || problems.length > 0} onclick={() => (sending = sending === 'publish' ? null : 'publish')}>Veröffentlichen</button>
    {:else}
      <button class="primary" disabled={!changed || problems.length > 0} onclick={() => (sending = sending ? null : 'submit')}>Zur Freigabe geben</button>
    {/if}
  </div>
</div>

{#if loaded?.draft?.comment && status === 'returned'}<p class="returned"><b>Zurückgegeben:</b> {loaded.draft.comment}</p>{/if}
{#if outdated}<p class="returned">Der Artikel wurde auf der Website geändert, seit dieser Entwurf entstand. Unter „Änderungen“ siehst du, was dein Entwurf davon überschreibt.</p>{/if}
{#if sending}
  <form class="send" onsubmit={(event) => { event.preventDefault(); void finish(sending!); }}>
    <label><span>Was hat sich geändert? Steht später im Verlauf.</span><input bind:value={note} maxlength="200" required placeholder="Neue Besatzung des GW-RH" /></label>
    <button class="primary" disabled={!note.trim()}>{sending === 'publish' ? 'Jetzt veröffentlichen' : 'Abschicken'}</button>
  </form>
{/if}
{#if error}<p class="error" role="alert">{error}</p>{/if}

<div class="modes">
  <div class="segments" role="group" aria-label="Ansicht">
    <button aria-pressed={view === 'write'} onclick={() => (view = 'write')}>Bearbeiten</button>
    <button aria-pressed={view === 'changes'} onclick={() => (view = 'changes')}>Änderungen</button>
  </div>
  {#if view === 'write'}
    <div class="segments narrow" role="group" aria-label="Bereich">
      <button aria-pressed={pane === 'text'} onclick={() => (pane = 'text')}>Text</button>
      <button aria-pressed={pane === 'preview'} onclick={() => (pane = 'preview')}>Vorschau</button>
    </div>
  {/if}
  {#each problems as problem (problem.line + problem.message)}
    <button class="problem" onclick={() => editor?.goto(problem.line)}>Zeile {problem.line + 1}: {problem.message}</button>
  {/each}
</div>

{#if loaded}
  <div class="changes" hidden={view !== 'changes'}>{#if view === 'changes'}<HandbookDiff {before} {after} />{/if}</div>
  <div class="split {pane}" hidden={view !== 'write'}>
    <section class="text" aria-label="Bearbeiten">
      {#if structure}
        <HandbookStructure bind:groups={structure} {known} />
      {:else if station}
        <HandbookStationForm bind:station onvehicle={(call) => (vehicle = call)} />
      {:else}
        <HandbookTextArea bind:this={editor} bind:text bind:line {problems} groups={overview.groups} />
      {/if}
    </section>
    <section class="preview" aria-label="Vorschau">
      <HandbookPreview version={overview.version} {article} published={loaded.published} fallback={overview.groups.flatMap((group) => group.articles).find((entry) => !entry.empty && entry.kind === 'text')?.id ?? ''} {blocks} {station} {structure} {line} {vehicle} onpick={(target) => editor?.goto(target)} />
    </section>
  </div>
{/if}

<style>
  .head,
  .modes,
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  h1 {
    margin: 0;
    font-size: 26px;
    line-height: 1.2;
  }
  .state {
    margin-right: auto;
    font-size: 15px;
    color: var(--text-dim);
  }
  .chip {
    padding: 2px 10px;
    border: 1px solid currentColor;
    border-radius: 999px;
    font-size: 14px;
    font-weight: 600;
    color: var(--text-dim);
  }
  .chip.review,
  .chip.returned {
    color: var(--warn-text);
  }
  .danger {
    color: var(--danger-text);
  }
  .returned,
  .error {
    margin: 0;
  }
  .error {
    color: var(--danger-text);
  }
  .send {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 10px;
    padding: 14px 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .send label {
    display: grid;
    flex: 1 1 320px;
    gap: 4px;
  }
  .send span {
    font-size: 14px;
    color: var(--text-dim);
  }
  .segments {
    display: flex;
    gap: 3px;
    padding: 3px;
    border-radius: 11px;
    background: var(--bg-raised);
  }
  .segments button {
    padding: 5px 14px;
    border-color: transparent;
    background: none;
    font-weight: 600;
  }
  .segments [aria-pressed='true'] {
    background: var(--selected);
    color: #fff;
  }
  .narrow {
    display: none;
  }
  .problem {
    padding: 4px 10px;
    border-color: transparent;
    background: color-mix(in srgb, #e5484d 14%, transparent);
    color: var(--danger-text);
    font-size: 14px;
    text-align: left;
    white-space: normal;
  }
  .split {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    height: max(440px, calc(100vh - 218px));
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .split[hidden],
  .changes[hidden] {
    display: none;
  }
  section {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }
  .text {
    position: relative;
  }
  .preview {
    border-left: 1px solid var(--border);
  }
  .changes {
    display: grid;
    gap: 10px;
  }
  @media (max-width: 1150px) {
    .narrow {
      display: flex;
    }
    .split {
      grid-template-columns: minmax(0, 1fr);
    }
    .split.text .preview,
    .split.preview .text {
      display: none;
    }
    .preview {
      border-left: 0;
    }
  }
</style>
