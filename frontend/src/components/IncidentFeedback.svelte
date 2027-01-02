<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity';
  import { api } from '../lib/api';
  import { isHiddenUnit, vehicleDisplayName, vehicleDisplayNameForIdentifier } from '../lib/classify';
  import {
    MORE_FEEDBACK,
    QUICK_FEEDBACK,
    feedbackCount,
    feedbackEntry,
    feedbackLines,
    withoutSource,
    type FeedbackEntry,
    type FeedbackFilter,
  } from '../lib/feedback';
  import { Check, ChevronDown, CornerDownLeft, Pencil, Thumbtack, Trash2, X } from '../lib/fontawesome-icons';
  import { buildSpeechRequestEntries } from '../lib/speech-requests';
  import { app, canWrite } from '../lib/state.svelte';
  import { decodeEntities } from '../lib/text';
  import type { EventFeedback, LogRow } from '../lib/types';
  import CallSign from './CallSign.svelte';
  import EmptyState from './EmptyState.svelte';
  import FaIcon from './FaIcon.svelte';

  // Der Alarmierungsdialog reicht alle Meldungen des Einsatzes herein, app.logs kennt nur die letzten.
  let { eventId, logs = app.logs }: { eventId: number; logs?: LogRow[] } = $props();

  let rows = $state<EventFeedback[]>([]);
  let filter = $state<FeedbackFilter>('all');
  let text = $state('');
  let sourceId = $state('');
  let more = $state(false);
  let busy = $state(false);
  let errorMsg = $state('');
  let input = $state<HTMLTextAreaElement>();
  let editing = $state<{ id: number; text: string } | null>(null);
  let confirmDelete = $state<number | null>(null);
  const unfolded = new SvelteSet<string>();

  export function focus(): void {
    input?.focus();
  }

  const speechRequests = $derived(
    buildSpeechRequestEntries(logs, app.vehicles, app.events, app.assignments).filter((entry) => entry.event?.id === eventId),
  );
  const entries = $derived.by(() => {
    const list: FeedbackEntry[] = rows.map(feedbackEntry);
    for (const entry of speechRequests) {
      const source = entry.vehicle ? vehicleDisplayName(entry.vehicle) : entry.row.entity_id || 'Fahrzeug';
      list.push({ id: `speech-${entry.key}`, at: entry.requestedAt, kind: 'speech', source, text: withoutSource(decodeEntities(entry.row.long_message || entry.row.message), source, entry.row.entity_id) });
    }
    const speechIds = new Set(speechRequests.flatMap((entry) => entry.rows.map((row) => row.id)));
    for (const row of logs) {
      if (Number(row.event_id) !== eventId || speechIds.has(row.id)) continue;
      const source = vehicleDisplayNameForIdentifier(row.entity_id, app.vehicles, 'Funk');
      list.push({ id: `radio-${row.id}`, at: row.created_at || row.updated_at, kind: 'radio', source, text: withoutSource(decodeEntities(row.long_message || row.message), source, row.entity_id) });
    }
    return list;
  });
  const lines = $derived(feedbackLines(entries, filter));
  const filters = $derived<Array<{ id: FeedbackFilter; label: string; count: number }>>([
    { id: 'all', label: 'Alle', count: 0 },
    { id: 'own', label: 'Eigene', count: feedbackCount(entries, 'own') },
    { id: 'radio', label: 'Funk', count: feedbackCount(entries, 'radio') },
  ]);
  const sources = $derived.by(() => {
    const ids = new Set(app.assignments.filter((item) => Number(item.event_id) === eventId).map((item) => Number(item.vehicle_id)));
    return app.vehicles.filter((vehicle) => ids.has(vehicle.id) && !isHiddenUnit(vehicle));
  });

  $effect(() => {
    const id = eventId;
    rows = [];
    text = '';
    sourceId = '';
    editing = null;
    errorMsg = '';
    void load(id);
    const timer = window.setInterval(() => void load(id), 5000);
    return () => window.clearInterval(timer);
  });

  // Rückt das gewählte Fahrzeug ab, gilt die Meldung wieder als eigene Notiz der Leitstelle.
  $effect(() => {
    if (sourceId && !sources.some((vehicle) => String(vehicle.id) === sourceId)) sourceId = '';
  });

  async function load(id: number): Promise<void> {
    try {
      const response = await api<{ feedback: EventFeedback[] }>('events_get_feedback', { event_id: id });
      // Eine Antwort von vor dem Absenden oder Löschen würde den neuen Stand kurz zurückdrehen.
      if (eventId === id && !busy) rows = response.feedback ?? [];
    } catch {
      // Der nächste Abgleich versucht es erneut.
    }
  }

  async function run(action: () => Promise<void>): Promise<void> {
    if (busy || !canWrite()) return;
    busy = true;
    errorMsg = '';
    try {
      await action();
    } catch (error) {
      errorMsg = (error as Error).message;
    } finally {
      busy = false;
    }
  }

  function send(content: string, typed = false): Promise<void> {
    const id = eventId;
    return run(async () => {
      if (!content.trim()) return;
      const response = await api<{ feedback: EventFeedback }>('events_add_feedback', {
        event_id: id,
        content: content.trim(),
        ...(sourceId ? { vehicle_id: Number(sourceId) } : {}),
      });
      if (eventId !== id) return;
      rows = [...rows, response.feedback];
      more = false;
      if (typed) text = '';
      if (filter === 'radio') filter = 'all';
    });
  }

  function update(row: EventFeedback, change: { content?: string; pinned?: boolean }): Promise<void> {
    return run(async () => {
      const response = await api<{ feedback: EventFeedback }>('events_update_feedback', { event_id: row.event_id, id: row.id, ...change });
      rows = rows.map((item) => (item.id === row.id ? response.feedback : item));
      editing = null;
    });
  }

  function remove(row: EventFeedback): Promise<void> {
    return run(async () => {
      await api('events_delete_feedback', { event_id: row.event_id, id: row.id });
      rows = rows.filter((item) => item.id !== row.id);
      confirmDelete = null;
    });
  }

  function saveEdit(row: EventFeedback): void {
    const content = editing?.text.trim();
    if (!content || content === row.content) editing = null;
    else void update(row, { content });
  }

  function focusEnd(node: HTMLTextAreaElement): void {
    node.focus();
    node.setSelectionRange(node.value.length, node.value.length);
  }

  function onEnter(event: KeyboardEvent, action: () => void): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    // Strg+Enter würde im Alarmierungsdialog sonst auch alarmieren.
    event.stopPropagation();
    action();
  }
</script>

{#snippet line(entry: FeedbackEntry)}
  {@const row = entry.row}
  <div class="timeline-row {entry.kind}" class:pinned={Boolean(Number(row?.pinned ?? 0))}>
    <time>{entry.at.slice(11, 16)}</time>
    {#if row && editing?.id === row.id}
      <textarea
        class="edit"
        rows="2"
        aria-label="Rückmeldung ändern"
        bind:value={editing.text}
        use:focusEnd
        onkeydown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            editing = null;
          } else onEnter(event, () => saveEdit(row));
        }}></textarea>
      <span class="row-tools shown">
        <button class="ghost" data-tooltip="Speichern (Enter)" aria-label="Änderung speichern" disabled={busy} onclick={() => saveEdit(row)}><FaIcon icon={Check} size={13} /></button>
        <button class="ghost" data-tooltip="Verwerfen (Esc)" aria-label="Änderung verwerfen" onclick={() => (editing = null)}><FaIcon icon={X} size={13} /></button>
      </span>
    {:else}
      <span class="timeline-content">
        {#if entry.kind === 'speech'}<i class="dot" aria-hidden="true"></i>{/if}{#if entry.source}<strong class="source"><CallSign name={entry.source} /></strong>{/if}{entry.text}{#if row?.edited_at}<small class="edited" title={`Geändert um ${row.edited_at.slice(11, 16)}`}>(geändert)</small>{/if}
      </span>
      {#if row && canWrite()}
        {#if confirmDelete === row.id}
          <span class="row-tools shown">
            <button class="danger" disabled={busy} onclick={() => void remove(row)}>Löschen</button>
            <button class="ghost" aria-label="Nicht löschen" onclick={() => (confirmDelete = null)}><FaIcon icon={X} size={13} /></button>
          </span>
        {:else}
          {@const pinned = Boolean(Number(row.pinned ?? 0))}
          <span class="row-tools" class:has-pin={pinned}>
            <button class="ghost pin" class:on={pinned} aria-pressed={pinned} data-tooltip={pinned ? 'Nicht mehr anheften' : 'Oben anheften'} aria-label={pinned ? 'Nicht mehr anheften' : 'Oben anheften'} disabled={busy} onclick={() => void update(row, { pinned: !pinned })}><FaIcon icon={Thumbtack} size={13} /></button>
            <button class="ghost" data-tooltip="Ändern" aria-label="Rückmeldung ändern" onclick={() => { confirmDelete = null; editing = { id: row.id, text: row.content }; }}><FaIcon icon={Pencil} size={13} /></button>
            <button class="ghost" data-tooltip="Löschen" aria-label="Rückmeldung löschen" onclick={() => { editing = null; confirmDelete = row.id; }}><FaIcon icon={Trash2} size={13} /></button>
          </span>
        {/if}
      {/if}
    {/if}
  </div>
{/snippet}

<aside class="feedback-pane" aria-label="Rückmeldungen">
  <div class="feedback-head">
    <span class="title">Rückmeldungen</span>
    {#each filters as item (item.id)}
      <button class="ghost filter" class:on={filter === item.id} aria-pressed={filter === item.id} onclick={() => (filter = item.id)}>{item.label}{#if item.count}<small>{item.count}</small>{/if}</button>
    {/each}
  </div>
  <div class="timeline" aria-live="polite">
    {#each lines as item (item.id)}
      {#if item.kind === 'folded'}
        {@const open = unfolded.has(item.id)}
        <button class="ghost folded" aria-expanded={open} onclick={() => (open ? unfolded.delete(item.id) : unfolded.add(item.id))}>
          <time>{item.at.slice(11, 16)}</time><span>{item.entries.length} Systemmeldungen</span><span class="chevron" class:open><FaIcon icon={ChevronDown} size={12} /></span>
        </button>
        {#if open}{#each item.entries as entry (entry.id)}{@render line(entry)}{/each}{/if}
      {:else}
        {@render line(item)}
      {/if}
    {:else}
      <EmptyState
        compact
        title={filter === 'own' ? 'Noch keine eigenen Rückmeldungen' : 'Noch keine Rückmeldungen'}
        description={filter === 'own' ? 'Unten eintippen oder einen fertigen Text wählen.' : 'Funkmeldungen und Leitstellennotizen erscheinen hier.'}
      />
    {/each}
  </div>
  {#if errorMsg}<div class="feedback-error" role="alert">{errorMsg}</div>{/if}
  <div class="quick-feedback" class:more aria-label="Fertige Rückmeldungen">
    {#each more ? [...QUICK_FEEDBACK, ...MORE_FEEDBACK] : QUICK_FEEDBACK as content (content)}
      <button disabled={busy || !canWrite()} onclick={() => void send(content)}>{content}</button>
    {/each}
    <button class="toggle" aria-expanded={more} onclick={() => (more = !more)}>{more ? 'Weniger' : 'Mehr …'}</button>
  </div>
  <div class="feedback-form">
    <label class="from" title="Von wem kommt die Rückmeldung?">
      <span>von</span>
      <select aria-label="Rückmeldung von" bind:value={sourceId}>
        <option value="">Leitstelle</option>
        {#each sources as vehicle (vehicle.id)}<option value={String(vehicle.id)}>{vehicleDisplayName(vehicle)}</option>{/each}
      </select>
    </label>
    <textarea
      bind:this={input}
      bind:value={text}
      rows="1"
      aria-label="Rückmeldung"
      aria-keyshortcuts="F4"
      placeholder="Rückmeldung (F4)"
      onkeydown={(event) => onEnter(event, () => void send(text, true))}></textarea>
    <button class="primary send" data-tooltip="Hinzufügen (Enter)" aria-label="Rückmeldung hinzufügen" disabled={!text.trim() || busy || !canWrite()} onclick={() => void send(text, true)}><FaIcon icon={CornerDownLeft} size={14} /></button>
  </div>
</aside>

<style>
  .feedback-pane { container-type: inline-size; display: flex; flex-direction: column; min-width: 0; min-height: 0; font-size: 12px; }
  .feedback-head { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 4px 8px; border-bottom: 1px solid var(--border); color: var(--text-dim); }
  .title { margin-right: auto; font-size: 11px; font-weight: 600; }
  .filter { gap: 5px; min-height: 22px; padding: 1px 7px; border: 0; color: var(--text-dim); font-size: 11.5px; }
  .filter small { font-size: inherit; font-variant-numeric: tabular-nums; }
  .filter.on { background: var(--accent-soft); color: var(--text); font-weight: 700; }
  .timeline { flex: 1 1 auto; min-height: 70px; overflow: auto; }
  .timeline-row, .folded { display: grid; grid-template-columns: 34px minmax(0, 1fr); gap: 8px; align-items: baseline; position: relative; width: 100%; padding: 5px 8px; border: 0; border-bottom: 1px solid var(--border); border-radius: 0; line-height: 1.35; text-align: left; }
  .timeline-row:has(.edit) { grid-template-columns: 34px minmax(0, 1fr) auto; }
  .folded { grid-template-columns: 34px minmax(0, 1fr) auto; }
  time { color: var(--text-dim); font-variant-numeric: tabular-nums; }
  .timeline-content { min-width: 0; overflow-wrap: anywhere; white-space: pre-line; }
  .timeline-row.feedback { background: color-mix(in srgb, var(--warn) 13%, transparent); }
  .timeline-row.pinned { box-shadow: inset 3px 0 0 var(--warn); }
  .timeline-row:is(.system, .command), .folded { color: var(--text-dim); font-size: 11.5px; font-weight: 400; }
  .timeline-row.system strong { font-weight: 500; }
  .source { margin-right: 0.35em; }
  .dot { display: inline-block; width: 7px; height: 7px; margin-right: 6px; border-radius: 50%; background: var(--danger); }
  .edited { margin-left: 0.35em; color: var(--text-dim); font-size: inherit; }
  .chevron { display: inline-flex; }
  .chevron.open { transform: rotate(180deg); }
  .edit { min-height: 40px; resize: vertical; font-size: inherit; }
  .row-tools { display: inline-flex; gap: 1px; }
  .row-tools:not(.shown) { position: absolute; top: 2px; right: 4px; border-radius: var(--radius-sm); background: var(--panel); opacity: 0; }
  .timeline-row:is(:hover, :focus-within) .row-tools { opacity: 1; }
  .row-tools.shown { align-self: center; }
  .timeline-row:has(.danger) { grid-template-columns: 34px minmax(0, 1fr) auto; }
  .row-tools button { min-height: 24px; padding: 2px 6px; border-color: transparent; color: var(--text-dim); font-size: 11.5px; }
  .row-tools button:hover:not(:disabled), .row-tools .pin.on { color: var(--text); }
  .row-tools .danger { background: var(--danger); color: #fff; }
  .feedback-error { padding: 5px 8px; color: var(--danger-text); }
  .quick-feedback { display: flex; flex-wrap: wrap; gap: 4px; padding: 6px 6px 0; border-top: 1px solid var(--border); }
  .quick-feedback.more { max-height: 96px; overflow: auto; }
  .quick-feedback button { min-height: 24px; padding: 1px 8px; border-color: var(--border); font-size: 11.5px; }
  .quick-feedback .toggle { border-color: transparent; background: none; color: var(--text-dim); }
  .feedback-form { display: flex; align-items: stretch; gap: 5px; margin: 6px; padding: 3px; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-raised); }
  .feedback-form:focus-within { border-color: var(--accent); }
  .from { display: inline-flex; align-items: center; gap: 3px; flex: 0 1 auto; min-width: 0; padding-left: 5px; color: var(--text-dim); font-size: 11.5px; }
  .from select { min-width: 0; max-width: 104px; height: 24px; padding: 0 2px; border: 0; background: transparent; color: var(--text); font-size: inherit; }
  .from option { background: var(--panel); color: var(--text); }
  .feedback-form textarea { flex: 1 1 90px; min-width: 0; min-height: 26px; max-height: 96px; padding: 4px; border: 0; outline: 0; background: transparent; box-shadow: none; resize: none; field-sizing: content; font-size: 12px; line-height: 18px; }
  .send { flex: none; min-height: 26px; padding: 0 9px; }
  /* Neben der Fahrzeugliste bleiben oft nur gut 200 px. */
  @container (max-width: 300px) {
    .title { flex: 1 0 100%; }
    .feedback-head .filter:first-of-type { margin-left: -7px; }
    .quick-feedback:not(.more) button:nth-child(3) { display: none; }
    .feedback-form { flex-wrap: wrap; gap: 0 5px; }
    .from { order: 3; flex: 1 0 100%; }
    .from select { flex: 1; max-width: none; }
  }
  @media (hover: none) { .row-tools:not(.shown) { position: static; grid-column: 2; background: none; opacity: 1; } }
</style>
