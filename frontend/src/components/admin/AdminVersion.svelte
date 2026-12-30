<script lang="ts">
  import {
    ANNOUNCED_CHANNEL,
    channelLabel,
    fetchModVersionDetail,
    formatBytes,
    formatLogTime,
    MOD_VERSION_STATUS_LABELS,
    parseNotes,
    resendModAnnouncement,
    setModVersionNotes,
    updateModVersion,
    type AdminModChannel,
    type AdminModVersion,
    type ModFileChange,
    type ModVersionDetail,
  } from '../../lib/admin';
  import { formatCount } from '../../lib/admin-statistics';
  import { askConfirm } from '../../lib/state.svelte';

  const {
    key,
    channel,
    version,
    channels,
    busy,
    run,
    publish,
    withdraw,
    remove,
    close,
  }: {
    key: string;
    channel: AdminModChannel;
    version: AdminModVersion;
    /** Alle Kanäle derselben Mod. */
    channels: AdminModChannel[];
    busy: boolean;
    run: (task: () => Promise<unknown>) => Promise<boolean>;
    publish: () => void;
    withdraw: () => void;
    remove: () => void;
    close: () => void;
  } = $props();

  type FileKind = 'changed' | 'added' | 'removed';
  const FILE_KINDS: { id: FileKind; label: string }[] = [
    { id: 'changed', label: 'Geändert' },
    { id: 'added', label: 'Neu' },
    { id: 'removed', label: 'Entfallen' },
  ];
  const SECTIONS = ['Neu', 'Geändert', 'Behoben', 'Hinweis'];

  let detail = $state<ModVersionDetail | null>(null);
  let detailError = $state('');
  let compareId = $state(0);
  let kind = $state<FileKind>('changed');
  let search = $state('');
  // svelte-ignore state_referenced_locally
  let notes = $state(version.notes);
  // svelte-ignore state_referenced_locally
  let number = $state(version.version);
  // svelte-ignore state_referenced_locally
  let target = $state(channel.id);
  // svelte-ignore state_referenced_locally
  let publishAt = $state(toLocalInput(version.publish_at));
  // svelte-ignore state_referenced_locally
  let quiet = $state(version.publish_quiet);
  // svelte-ignore state_referenced_locally
  let internalNote = $state(version.internal_note);
  let editor = $state<HTMLTextAreaElement>();

  const draft = $derived(version.status === 'draft');
  const notesChanged = $derived(notes.trim() !== version.notes);
  const draftChanged = $derived(
    number.trim() !== version.version || target !== channel.id || publishAt !== toLocalInput(version.publish_at) || quiet !== version.publish_quiet,
  );
  const noteChanged = $derived(internalNote.trim() !== version.internal_note);
  const unsaved = $derived(notesChanged || noteChanged || (draft && draftChanged));
  const others = $derived(
    channels.flatMap((c) => c.versions.filter((v) => v.version !== version.version).map((v) => ({ id: v.id, label: `${v.version} (${channelLabel(c.name)})` }))),
  );
  const announced = $derived(channel.name === ANNOUNCED_CHANNEL);
  const targetAnnounced = $derived(channels.find((c) => c.id === target)?.name === ANNOUNCED_CHANNEL);

  // Nach Ordner gruppiert, der größte Block zuerst.
  const folders = $derived.by(() => {
    const needle = search.trim().toLowerCase();
    const groups = new Map<string, ModFileChange[]>();
    for (const file of detail?.files?.[kind] ?? []) {
      if (needle && !file.path.toLowerCase().includes(needle)) continue;
      const slash = file.path.indexOf('/');
      const folder = slash === -1 ? 'Hauptordner' : file.path.slice(0, slash);
      groups.set(folder, [...(groups.get(folder) ?? []), file]);
    }
    return [...groups]
      .map(([name, files]) => ({ name, files, bytes: files.reduce((sum, file) => sum + file.size, 0) }))
      .sort((a, b) => b.files.length - a.files.length);
  });

  $effect(() => {
    void loadDetail(version.id, compareId);
  });

  async function loadDetail(id: number, compare: number): Promise<void> {
    try {
      const loaded = await fetchModVersionDetail(key, id, compare);
      if (id !== version.id || compare !== compareId) return;
      detail = loaded;
      detailError = '';
    } catch (cause) {
      detailError = (cause as Error).message;
    }
  }

  // 2026-12-31 05:00:00 -> 2026-12-31T05:00
  function toLocalInput(value: string | null): string {
    return value ? value.slice(0, 16).replace(' ', 'T') : '';
  }

  // Setzt an der Schreibmarke ein; execCommand statt value, damit Strg+Z erhalten bleibt.
  function insert(text: string): void {
    if (!editor) return;
    editor.focus();
    const before = editor.value.slice(0, editor.selectionStart);
    const lead = before === '' || before.endsWith('\n') ? '' : '\n';
    if (!document.execCommand('insertText', false, lead + text)) editor.setRangeText(lead + text, editor.selectionStart, editor.selectionEnd, 'end');
    notes = editor.value;
  }

  function saveNotes(): Promise<boolean> {
    return run(() => setModVersionNotes(key, version.id, notes));
  }

  function saveDraft(): Promise<boolean> {
    return run(() => updateModVersion(key, version.id, { version: number.trim(), channel_id: target, publish_at: publishAt, publish_quiet: quiet }));
  }

  function saveInternalNote(): Promise<boolean> {
    return run(() => updateModVersion(key, version.id, { internal_note: internalNote }));
  }

  function toggleStandalone(): Promise<boolean> {
    return run(async () => {
      if (!version.standalone) {
        const ok = await askConfirm(
          `${version.version} auch ohne AUBMP anbieten? Der Hub lädt dann die Dateien aus AUBMP mit, wenn sie auf dem PC fehlen. Wer AUBMP hat, nimmt weiter seine eigenen. Dafür brauchst du die Erlaubnis von OG Experience.`,
        );
        if (!ok) return;
      }
      await updateModVersion(key, version.id, { standalone: !version.standalone });
    });
  }

  function announce(): Promise<boolean> {
    return run(async () => {
      if (await askConfirm(`${version.version} jetzt bei Discord melden? Eine frühere Meldung bleibt stehen.`)) await resendModAnnouncement(key, version.id);
    });
  }

  async function leave(): Promise<void> {
    if (!unsaved || (await askConfirm('Du hast Änderungen, die noch nicht gespeichert sind. Trotzdem zurück?'))) close();
  }
</script>

<svelte:window onbeforeunload={(event) => unsaved && event.preventDefault()} />

<div class="head">
  <button class="ghost" onclick={leave}>Zurück</button>
  <h2>{version.version}</h2>
  <span class="chip {version.status}">{MOD_VERSION_STATUS_LABELS[version.status]}</span>
  <span class="hint">
    {channelLabel(channel.name)},
    {#if version.published_at}veröffentlicht {formatLogTime(version.published_at)}{:else}angelegt {formatLogTime(version.created_at)}{/if}
  </span>
  <span class="actions">
    <button class="ghost danger" disabled={busy} onclick={remove}>Löschen</button>
    {#if version.status === 'published'}
      <button class="ghost" disabled={busy} onclick={withdraw}>Zurückziehen</button>
    {:else}
      <button class="primary" disabled={busy || (draft && draftChanged)} title={draft && draftChanged ? 'Erst den Entwurf speichern' : undefined} onclick={publish}>
        {draft ? 'Jetzt veröffentlichen' : 'Wieder veröffentlichen'}
      </button>
    {/if}
  </span>
</div>

<div class="layout">
  <div class="column">
    <section>
      <header>
        <h3>Hinweise</h3>
        <span class="tools">
          {#each SECTIONS as section (section)}
            <button class="ghost small" onclick={() => insert(`# ${section}\n- `)}>{section}</button>
          {/each}
          <button class="ghost small" onclick={() => insert('- ')}>Punkt</button>
        </span>
      </header>
      <div class="notes">
        <textarea aria-label="Versionshinweise" bind:this={editor} bind:value={notes}></textarea>
        <div class="preview" aria-label="Vorschau">
          {#each parseNotes(notes) as block, index (index)}
            {#if block.kind === 'heading'}<h4>{block.text}</h4>
            {:else if block.kind === 'item'}<p class="item">{block.text}</p>
            {:else}<p>{block.text}</p>{/if}
          {:else}
            <p class="hint">Hier steht, was Spieler im Hub lesen.</p>
          {/each}
        </div>
      </div>
      <footer>
        <span class="hint">Gilt in allen Kanälen, im Hub und auf der Seite Neuigkeiten.</span>
        <button class="primary" disabled={busy || !notesChanged} onclick={saveNotes}>Hinweise speichern</button>
      </footer>
    </section>

    <section>
      <header>
        <h3>Dateien</h3>
        <label class="compare">
          Verglichen mit
          <select bind:value={compareId}>
            <option value={0}>{compareId === 0 && detail?.compared_with ? `${detail.compared_with.version} (davor)` : 'Version davor'}</option>
            {#each others as other (other.id)}<option value={other.id}>{other.label}</option>{/each}
          </select>
        </label>
      </header>
      {#if detailError}
        <p class="error" role="alert">{detailError}</p>
      {:else if !detail}
        <p class="hint">Dateien werden verglichen.</p>
      {:else if !detail.files}
        <p class="hint">Davor gab es keine Version. Wähle oben eine andere zum Vergleichen.</p>
      {:else}
        <div class="filter">
          <div class="seg" role="group" aria-label="Art der Änderung">
            {#each FILE_KINDS as entry (entry.id)}
              <button class:on={kind === entry.id} aria-pressed={kind === entry.id} onclick={() => (kind = entry.id)}>
                {entry.label} {formatCount(detail.files[entry.id].length)}
              </button>
            {/each}
          </div>
          <input aria-label="Dateien filtern" placeholder="Nach Name filtern" bind:value={search} />
        </div>
        {#each folders as folder (folder.name)}
          <details open={search.trim() !== ''}>
            <summary><b>{folder.name}</b> <span class="hint">{formatCount(folder.files.length)} Dateien, {formatBytes(folder.bytes)}</span></summary>
            <ul>
              {#each folder.files as file (file.path)}
                <li>
                  <span>{file.path}</span>
                  <span class="hint">{file.old_size !== undefined && file.old_size !== file.size ? `${formatBytes(file.old_size)} auf ` : ''}{formatBytes(file.size)}</span>
                </li>
              {/each}
            </ul>
          </details>
        {:else}
          <p class="hint">Keine Datei gefunden.</p>
        {/each}
      {/if}
    </section>
  </div>

  <div class="column">
    {#if draft}
      <section>
        <h3>Entwurf</h3>
        <label>Versionsnummer<input bind:value={number} /></label>
        {#if number.trim() !== version.version}<p class="hint">Im Spiel steht die Nummer, die beim Hochladen galt.</p>{/if}
        <label>
          Kanal
          <select bind:value={target}>
            {#each channels as entry (entry.id)}<option value={entry.id}>{channelLabel(entry.name)}</option>{/each}
          </select>
        </label>
        <label>Automatisch veröffentlichen<input type="datetime-local" bind:value={publishAt} /></label>
        <p class="hint">Leer lassen, wenn du selbst veröffentlichst. Der Termin gilt auf fünf Minuten genau.</p>
        {#if targetAnnounced}
          <label class="check"><input type="checkbox" bind:checked={quiet} /> Ohne Meldung bei Discord</label>
        {/if}
        <button class="primary" disabled={busy || !draftChanged || !number.trim()} onclick={saveDraft}>Entwurf speichern</button>
      </section>
    {/if}

    <section>
      <h3>Installation ohne AUBMP</h3>
      <button class="switch" role="switch" aria-checked={version.standalone} disabled={busy} onclick={toggleStandalone}><i></i>Erlaubt</button>
      <p class="hint">
        {#if version.base_bytes !== null}
          Ohne AUBMP lädt der Hub {formatBytes(version.download_bytes + version.base_bytes)} statt {formatBytes(version.download_bytes)}, entpackt gerechnet.
        {:else}
          Die Dateien aus AUBMP liegen für diese Version noch nicht auf dem Server. Lade sie im Hub unter Veröffentlichen mit hoch.
        {/if}
      </p>
    </section>

    <section>
      <h3>Zahlen</h3>
      <dl>
        {#if detail}
          <div><dt>Neu installiert</dt><dd>{formatCount(detail.installs.new)}</dd></div>
          <div><dt>Aktualisiert</dt><dd>{formatCount(detail.installs.update)}</dd></div>
        {/if}
        <div><dt>Dateien</dt><dd>{formatCount(version.file_count)}</dd></div>
        <div><dt>Download, entpackt</dt><dd>{formatBytes(version.download_bytes)}</dd></div>
        {#if detail}
          <div><dt>Auf dem Server</dt><dd>{formatBytes(detail.stored_bytes)}</dd></div>
          <div><dt>Wird beim Löschen frei</dt><dd>{detail.own_bytes ? formatBytes(detail.own_bytes) : 'nichts'}</dd></div>
        {/if}
        <div><dt>Gebaut für AUBMP</dt><dd>{version.base_label}</dd></div>
      </dl>
    </section>

    {#if announced && version.status === 'published'}
      <section>
        <h3>Discord</h3>
        {#if version.discord_error}<p class="error">Die Meldung ist fehlgeschlagen: {version.discord_error}</p>{/if}
        <button class="ghost" disabled={busy} onclick={announce}>Bei Discord melden</button>
      </section>
    {/if}

    <section>
      <h3>Interne Notiz</h3>
      <textarea class="note" aria-label="Interne Notiz" placeholder="Sieht nur, wer in die Verwaltung darf" bind:value={internalNote}></textarea>
      <button class="ghost" disabled={busy || !noteChanged} onclick={saveInternalNote}>Notiz speichern</button>
    </section>
  </div>
</div>

<style>
  .head,
  header,
  footer,
  .filter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .head h2 {
    margin: 0 0 0 4px;
    font-size: 24px;
  }
  .actions,
  .tools,
  .compare,
  footer button {
    margin-left: auto;
  }
  .actions,
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chip {
    padding: 2px 10px;
    border: 1px solid currentColor;
    border-radius: 999px;
    font-size: 14px;
    font-weight: 600;
  }
  .chip.published {
    color: var(--good-text);
  }
  .chip.draft {
    color: var(--warn-text);
  }
  .chip.withdrawn {
    color: var(--text-dim);
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 320px;
    align-items: start;
    gap: 16px;
  }
  .column {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
  section {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    justify-items: start;
    gap: 12px;
    padding: 18px 20px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--panel);
    font-size: 15px;
  }
  section > :global(header),
  section > :global(footer),
  section > :global(div),
  section > :global(details),
  section > :global(dl),
  section > :global(label:not(.check)),
  section > textarea {
    width: 100%;
  }
  h3 {
    margin: 0;
    font-size: 16px;
  }
  p {
    margin: 0;
  }
  label:not(.check, .compare) {
    display: grid;
    gap: 5px;
    font-weight: 600;
  }
  .check,
  .compare {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .notes {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 12px;
  }
  textarea {
    min-height: 320px;
    font-family: ui-monospace, Consolas, monospace;
    font-size: 15px;
    resize: vertical;
  }
  textarea.note {
    min-height: 90px;
    font-family: inherit;
  }
  input[type='datetime-local'] {
    padding: 8px 11px;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--bg);
    color: var(--text);
    font: inherit;
  }
  .preview {
    /* Der Text darf die Zeile nicht höher machen als das Eingabefeld daneben. */
    height: 0;
    min-height: 100%;
    overflow-y: auto;
    padding: 8px 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
  }
  .preview h4 {
    margin: 10px 0 4px;
    font-size: 15px;
  }
  .preview .item {
    position: relative;
    margin: 3px 0;
    padding-left: 14px;
  }
  .preview .item::before {
    content: '•';
    position: absolute;
    left: 0;
  }
  .filter input {
    flex: 1;
    min-width: 160px;
  }
  .seg {
    display: flex;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
  }
  .seg button {
    border: 0;
    border-radius: 0;
    background: none;
    color: var(--text-dim);
  }
  .seg button.on {
    background: var(--selected);
    color: #fff;
  }
  details {
    border-top: 1px solid var(--border);
    padding-top: 10px;
  }
  summary {
    cursor: pointer;
  }
  ul {
    margin: 8px 0 0;
    padding: 0;
    max-height: 420px;
    overflow-y: auto;
    list-style: none;
  }
  li {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 3px 0;
    font-size: 14px;
  }
  li span:first-child {
    overflow-wrap: anywhere;
  }
  li .hint {
    flex: none;
    font-variant-numeric: tabular-nums;
  }
  dl {
    margin: 0;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }
  dl div:last-child {
    border-bottom: 0;
  }
  dt {
    color: var(--text-dim);
  }
  dd {
    margin: 0;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .small {
    padding: 4px 10px;
    font-size: 14px;
  }
  .danger,
  .error {
    color: var(--danger-text);
  }
  .hint {
    color: var(--text-dim);
  }
  @media (max-width: 1100px) {
    .layout {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (max-width: 700px) {
    .notes {
      grid-template-columns: minmax(0, 1fr);
    }
    .preview {
      height: auto;
      min-height: 0;
    }
    .actions,
    .tools,
    .compare {
      margin-left: 0;
    }
    section {
      padding: 16px;
    }
    textarea {
      min-height: 220px;
    }
  }
</style>
