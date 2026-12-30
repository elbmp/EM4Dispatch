<script lang="ts">
  import AdminVersion from './AdminVersion.svelte';
  import {
    ANNOUNCED_CHANNEL,
    channelLabel,
    copyModVersion,
    createChannel,
    createChannelCode,
    deleteChannelCode,
    deleteModVersion,
    fetchDiscordRoles,
    fetchModReleases,
    formatBytes,
    formatLogTime,
    MOD_VERSION_STATUS_LABELS,
    resendModAnnouncement,
    saveMod,
    setModVersionStatus,
    updateChannel,
    type AdminModChannel,
    type AdminModCode,
    type AdminModReleases,
    type AdminModVersion,
    type DiscordRole,
  } from '../../lib/admin';
  import FaIcon from '../FaIcon.svelte';
  import { ChevronDown } from '../../lib/fontawesome-icons';
  import { askConfirm } from '../../lib/state.svelte';

  const { key }: { key: string } = $props();

  let data = $state<AdminModReleases | null>(null);
  let roles = $state<DiscordRole[]>([]);
  let error = $state('');
  let busy = $state(false);
  let shownCode = $state<{ channelId: number; label: string; value: string } | null>(null);
  let codeLabels = $state<Record<number, string>>({});
  let roleDrafts = $state<Record<number, string>>({});
  let rename = $state<{ target: string; value: string } | null>(null);
  let newChannel = $state<{ modId: string; value: string } | null>(null);
  let openId = $state(0);

  // Je Kanal stehen nur die neuesten Versionen da, ganze Mods lassen sich einklappen.
  const RECENT = 3;
  const FOLDED_KEY = 'adminFoldedMods';
  let folded = $state<string[]>(JSON.parse(localStorage.getItem(FOLDED_KEY) ?? '[]'));
  let unfolded = $state<number[]>([]);

  function toggle<T>(list: T[], entry: T): T[] {
    return list.includes(entry) ? list.filter((other) => other !== entry) : [...list, entry];
  }

  function foldMod(modId: string): void {
    folded = toggle(folded, modId);
    localStorage.setItem(FOLDED_KEY, JSON.stringify(folded));
  }

  const opened = $derived.by(() => {
    for (const channel of data?.channels ?? []) {
      const version = channel.versions.find((v) => v.id === openId);
      if (version) return { channel, version };
    }
    return null;
  });

  // Kanäle kommen flach vom Server, die Seite zeigt sie je Mod.
  const mods = $derived.by(() => {
    const groups = new Map<string, AdminModChannel[]>();
    for (const channel of data?.channels ?? []) groups.set(channel.mod_id, [...(groups.get(channel.mod_id) ?? []), channel]);
    return [...groups].map(([modId, channels]) => ({
      modId,
      name: data?.mod_names[modId] ?? modId,
      channels,
      drafts: channels.flatMap((channel) => channel.versions.filter((v) => v.status === 'draft').map((version) => ({ channel, version }))),
    }));
  });

  $effect(() => {
    void load(key);
    fetchDiscordRoles(key).then(
      (list) => (roles = list),
      () => (roles = []),
    );
  });

  async function load(current: string): Promise<void> {
    try {
      data = await fetchModReleases(current);
      error = '';
    } catch (cause) {
      error = (cause as Error).message;
    }
  }

  async function run(task: () => Promise<unknown>): Promise<boolean> {
    busy = true;
    try {
      await task();
      await load(key);
      return true;
    } catch (cause) {
      // Neu laden, damit Felder wie die Rollenauswahl wieder den Stand des Servers zeigen.
      const message = (cause as Error).message;
      await load(key);
      error = message;
      return false;
    } finally {
      busy = false;
    }
  }

  function foldedSummary(channels: AdminModChannel[]): string {
    return channels
      .map((channel) => {
        const count = channel.versions.length;
        return `${channelLabel(channel.name)}: ${count} ${count === 1 ? 'Version' : 'Versionen'}`;
      })
      .join(', ');
  }

  function siblings(channel: AdminModChannel): AdminModChannel[] {
    return data?.channels.filter((c) => c.mod_id === channel.mod_id && c.id !== channel.id) ?? [];
  }

  function hasVersion(channel: AdminModChannel, version: string): boolean {
    return channel.versions.some((v) => v.version === version);
  }

  function copyTargets(channel: AdminModChannel, version: AdminModVersion): AdminModChannel[] {
    return version.status === 'published' ? siblings(channel).filter((c) => !hasVersion(c, version.version)) : [];
  }

  function stableTarget(channel: AdminModChannel, version: AdminModVersion): AdminModChannel | undefined {
    return copyTargets(channel, version).find((c) => c.name === ANNOUNCED_CHANNEL);
  }

  function alsoIn(channel: AdminModChannel, version: AdminModVersion): string[] {
    return siblings(channel)
      .filter((c) => c.versions.some((v) => v.version === version.version && v.status === 'published'))
      .map((c) => channelLabel(c.name));
  }

  function roleName(id: string): string {
    return roles.find((role) => role.id === id)?.name ?? `${id.slice(0, 4)}…${id.slice(-4)}`;
  }

  function togglePublic(channel: AdminModChannel): Promise<boolean> {
    return run(async () => {
      if (!channel.public) {
        const ok = await askConfirm(
          `Kanal ${channelLabel(channel.name)} öffentlich machen? Jeder Hub sieht dann die neueste Version, ohne Code.`,
        );
        if (!ok) return;
      }
      await updateChannel(key, channel.id, { public: !channel.public });
    });
  }

  function saveRename(save: () => Promise<void>): Promise<boolean> {
    return run(async () => {
      await save();
      rename = null;
    });
  }

  function addChannel(): Promise<boolean> {
    const draft = newChannel;
    if (!draft) return Promise.resolve(false);
    return run(async () => {
      await createChannel(key, draft.modId, draft.value.trim());
      newChannel = null;
    });
  }

  function setRole(channel: AdminModChannel, roleId: string): Promise<boolean> {
    return run(async () => {
      await updateChannel(key, channel.id, { discord_role_id: roleId.trim() });
      delete roleDrafts[channel.id];
    });
  }

  function makeCode(channel: AdminModChannel): Promise<boolean> {
    const label = (codeLabels[channel.id] ?? '').trim();
    return run(async () => {
      shownCode = { channelId: channel.id, label, value: await createChannelCode(key, channel.id, label) };
      codeLabels[channel.id] = '';
    });
  }

  function blockCode(channel: AdminModChannel, code: AdminModCode): Promise<boolean> {
    return run(async () => {
      const ok = await askConfirm(`Code für ${code.label} in ${channelLabel(channel.name)} sperren? Wer ihn eingetragen hat, sieht den Kanal dann nicht mehr.`);
      if (ok) await deleteChannelCode(key, code.id);
    });
  }

  function setStatus(version: AdminModVersion, status: 'published' | 'withdrawn'): Promise<boolean> {
    return run(() => setModVersionStatus(key, version.id, status, version.publish_quiet));
  }

  function promote(version: AdminModVersion, target: AdminModChannel, quiet = false): Promise<boolean> {
    return run(async () => {
      const who = target.public ? `Jeder Hub sieht ${version.version} dann ohne Code.` : `Wer ${channelLabel(target.name)} sehen darf, bekommt ${version.version}.`;
      const discord = target.name !== ANNOUNCED_CHANNEL ? '' : quiet ? ' Bei Discord erscheint nichts.' : ' Die Discord-Meldung für Stable geht raus.';
      const ok = await askConfirm(
        `${version.version} nach ${channelLabel(target.name)} befördern? ${who} Es wird nichts neu hochgeladen, wer ${version.version} schon hat, ist aktuell.${discord}`,
      );
      if (ok) await copyModVersion(key, version.id, target.id, quiet);
    });
  }

  function resend(version: AdminModVersion): Promise<boolean> {
    return run(() => resendModAnnouncement(key, version.id));
  }

  function remove(channel: AdminModChannel, version: AdminModVersion): Promise<boolean> {
    return run(async () => {
      const ok = await askConfirm(
        `Version ${version.version} aus ${channelLabel(channel.name)} löschen? Dateien, die keine andere Version braucht, räumt der Server danach weg.`,
      );
      if (ok) await deleteModVersion(key, version.id);
    });
  }

  function closeMenu(event: Event): void {
    (event.currentTarget as HTMLElement).closest('details')?.removeAttribute('open');
  }
</script>

{#if error}<p class="error" role="alert">{error}</p>{/if}

{#if opened}
  {@const { channel, version } = opened}
  {#key version.id}
    <AdminVersion
      {key}
      {channel}
      {version}
      channels={[channel, ...siblings(channel)]}
      {busy}
      {run}
      publish={() => void setStatus(version, 'published')}
      withdraw={() => void setStatus(version, 'withdrawn')}
      remove={() => void remove(channel, version)}
      close={() => (openId = 0)}
    />
  {/key}
{:else if data}
  {#if !data.enabled}
    <p class="warn">
      Der Mod-Download ist auf diesem Server nicht eingerichtet. Dafür braucht die Backend-Konfiguration MOD_STORE_DIR und
      DL_SIGNING_KEY.
    </p>
  {/if}
  <p class="hint">
    Im Speicher liegen {data.store.files} Dateien mit {formatBytes(data.store.bytes)}{#if data.uploads}, {data.uploads} Uploads
      sind noch offen{/if}. Neue Versionen lädst du im Hub unter „Veröffentlichen“ hoch.
  </p>

  {#each mods as mod (mod.modId)}
    <div class="modhead">
      {#if rename?.target === `mod:${mod.modId}`}
        <form class="inline" onsubmit={(event) => { event.preventDefault(); void saveRename(() => saveMod(key, { mod_id: mod.modId, name: rename?.value.trim() ?? '' })); }}>
          <input aria-label="Anzeigename" bind:value={rename.value} placeholder={mod.modId} />
          <button type="submit" class="primary" disabled={busy}>Speichern</button>
          <button type="button" class="ghost" onclick={() => (rename = null)}>Abbrechen</button>
        </form>
      {:else}
        <h2>
          <button class="fold" aria-expanded={!folded.includes(mod.modId)} onclick={() => foldMod(mod.modId)}><FaIcon icon={ChevronDown} size={14} />{mod.name}</button>
        </h2>
        {#if folded.includes(mod.modId)}<span class="hint">{foldedSummary(mod.channels)}</span>{/if}
        {#if mod.name !== mod.modId}<code>{mod.modId}</code>{/if}
        <button class="ghost small" disabled={busy} onclick={() => (rename = { target: `mod:${mod.modId}`, value: data?.mod_names[mod.modId] ?? '' })}>Umbenennen</button>
      {/if}
      <span class="actions">
        {#if newChannel?.modId === mod.modId}
          <form class="inline" onsubmit={(event) => { event.preventDefault(); void addChannel(); }}>
            <input aria-label="Name des neuen Kanals" bind:value={newChannel.value} placeholder="z. B. Beta" />
            <button type="submit" class="primary" disabled={busy || !newChannel.value.trim()}>Anlegen</button>
            <button type="button" class="ghost" onclick={() => (newChannel = null)}>Abbrechen</button>
          </form>
        {:else}
          <button class="ghost" disabled={busy} onclick={() => (newChannel = { modId: mod.modId, value: '' })}>Kanal anlegen</button>
        {/if}
      </span>
    </div>

    {#each mod.drafts as { channel, version } (version.id)}
      <div class="draft">
        <span>Entwurf <b>{version.version}</b> für {channelLabel(channel.name)}, angelegt {formatLogTime(version.created_at)}, {version.file_count} Dateien{#if version.publish_at}, erscheint {formatLogTime(version.publish_at).slice(0, -3)}{/if}</span>
        <span class="actions">
          <button class="ghost" onclick={() => (openId = version.id)}>Bearbeiten</button>
          <button class="ghost danger" disabled={busy} onclick={() => remove(channel, version)}>Löschen</button>
          <button class="primary" disabled={busy} onclick={() => setStatus(version, 'published')}>Veröffentlichen</button>
        </span>
      </div>
    {/each}

    {#each folded.includes(mod.modId) ? [] : mod.channels as channel (channel.id)}
      {@const listed = channel.versions.filter((v) => v.status !== 'draft')}
      {@const all = unfolded.includes(channel.id) || listed.length <= RECENT + 1}
      <section class="sheet">
        <header>
          {#if rename?.target === `channel:${channel.id}`}
            <form class="inline" onsubmit={(event) => { event.preventDefault(); void saveRename(() => updateChannel(key, channel.id, { name: rename?.value.trim() ?? '' })); }}>
              <input aria-label="Kanalname" bind:value={rename.value} />
              <button type="submit" class="primary" disabled={busy || !rename.value.trim()}>Speichern</button>
              <button type="button" class="ghost" onclick={() => (rename = null)}>Abbrechen</button>
            </form>
          {:else}
            <h3>{channelLabel(channel.name)}</h3>
          {/if}
          <span class="hint">{channel.public ? 'Jeder Hub sieht die neueste Version.' : 'Nur mit Code oder Tester-Rolle.'}</span>
          <span class="actions">
            <button class="ghost" disabled={busy} onclick={() => (rename = { target: `channel:${channel.id}`, value: channel.name })}>Umbenennen</button>
            <button class="switch" role="switch" aria-checked={channel.public} aria-label="{channelLabel(channel.name)} ist öffentlich" disabled={busy} onclick={() => togglePublic(channel)}>
              <i></i>Öffentlich
            </button>
          </span>
        </header>

        {#if !channel.public}
          <div class="access">
            <div>
              <h4>Discord-Rolle</h4>
              {#if roles.length}
                <select
                  aria-label="Discord-Rolle für {channelLabel(channel.name)}"
                  value={channel.discord_role_id ?? ''}
                  disabled={busy}
                  onchange={(event) => setRole(channel, event.currentTarget.value)}
                >
                  <option value="">Keine Rolle</option>
                  {#if channel.discord_role_id && !roles.some((r) => r.id === channel.discord_role_id)}
                    <option value={channel.discord_role_id}>{roleName(channel.discord_role_id)}</option>
                  {/if}
                  {#each roles as role (role.id)}<option value={role.id}>{role.name}</option>{/each}
                </select>
              {:else}
                <div class="inline">
                  <input
                    aria-label="Discord-Rolle (ID) für {channelLabel(channel.name)}"
                    inputmode="numeric"
                    value={roleDrafts[channel.id] ?? channel.discord_role_id ?? ''}
                    oninput={(event) => (roleDrafts[channel.id] = event.currentTarget.value)}
                  />
                  <button class="ghost" disabled={busy} onclick={() => setRole(channel, roleDrafts[channel.id] ?? channel.discord_role_id ?? '')}>Speichern</button>
                </div>
              {/if}
              <p class="hint">Wer die Rolle hat und im Hub mit Discord angemeldet ist, sieht den Kanal.</p>
            </div>
            <div>
              <h4>Zugangscodes</h4>
              {#if channel.codes.length}
                <table class="codes">
                  <thead><tr><th>Für</th><th>Angelegt</th><th>Zuletzt genutzt</th><th></th></tr></thead>
                  <tbody>
                    {#each channel.codes as code (code.id)}
                      <tr>
                        <td>{code.label}</td>
                        <td>{formatLogTime(code.created_at)}</td>
                        <td>{code.last_used_at ? formatLogTime(code.last_used_at) : 'noch nie'}</td>
                        <td class="actions"><button class="ghost danger" disabled={busy} onclick={() => blockCode(channel, code)}>Sperren</button></td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              {:else}
                <p class="hint">Noch kein Code.</p>
              {/if}
              <form class="inline" onsubmit={(event) => { event.preventDefault(); void makeCode(channel); }}>
                <input aria-label="Name für den neuen Code in {channelLabel(channel.name)}" placeholder="Name, z. B. Tester" bind:value={codeLabels[channel.id]} />
                <button type="submit" class="ghost" disabled={busy || !(codeLabels[channel.id] ?? '').trim()}>Code erzeugen</button>
              </form>
              {#if shownCode?.channelId === channel.id}
                <p class="code" role="status">
                  Code für {shownCode.label}: <code>{shownCode.value}</code> Wird nur jetzt angezeigt.
                  <button class="ghost" onclick={() => void navigator.clipboard?.writeText(shownCode?.value ?? '')}>Kopieren</button>
                  <button class="ghost" onclick={() => (shownCode = null)}>Ausblenden</button>
                </p>
              {/if}
            </div>
          </div>
        {/if}

        <table>
          <thead>
            <tr>
              <th>Version</th>
              <th>Stand</th>
              <th>AUBMP</th>
              <th class="number">Download</th>
              <th>Veröffentlicht</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {#each all ? listed : listed.slice(0, RECENT) as version (version.id)}
              {@const stable = stableTarget(channel, version)}
              {@const targets = copyTargets(channel, version)}
              <tr class:dim={version.status !== 'published'}>
                <td>
                  <button class="open" onclick={() => (openId = version.id)}>{version.version}</button>
                  {#if version.internal_note}<span class="tag" title={version.internal_note}>Notiz</span>{/if}
                  {#each alsoIn(channel, version) as other (other)}<span class="tag">auch in {other}</span>{/each}
                </td>
                <td>{MOD_VERSION_STATUS_LABELS[version.status]}</td>
                <td>{version.base_label}</td>
                <td class="number">{formatBytes(version.download_bytes)}</td>
                <td>{version.published_at ? formatLogTime(version.published_at) : 'noch nicht'}</td>
                <td class="actions">
                  <button class="ghost" onclick={() => (openId = version.id)}>Bearbeiten</button>
                  {#if stable}
                    <button class="ghost" disabled={busy} onclick={() => promote(version, stable)}>Nach {channelLabel(stable.name)}</button>
                  {/if}
                  {#if version.status === 'published'}
                    <button class="ghost" disabled={busy} onclick={() => setStatus(version, 'withdrawn')}>Zurückziehen</button>
                  {:else}
                    <button class="ghost" disabled={busy} onclick={() => setStatus(version, 'published')}>Veröffentlichen</button>
                  {/if}
                  <details class="more">
                    <summary class="ghost" aria-label="Weitere Aktionen zu {version.version}">⋯</summary>
                    <div class="menu">
                      {#each targets as target (target.id)}
                        <button disabled={busy} onclick={(event) => { closeMenu(event); void promote(version, target); }}>Nach {channelLabel(target.name)} befördern</button>
                        {#if target.name === ANNOUNCED_CHANNEL}
                          <button disabled={busy} onclick={(event) => { closeMenu(event); void promote(version, target, true); }}>Nach {channelLabel(target.name)} ohne Discord-Meldung</button>
                        {/if}
                      {/each}
                      {#if targets.length}<hr />{/if}
                      <button class="danger" disabled={busy} onclick={(event) => { closeMenu(event); void remove(channel, version); }}>Löschen</button>
                    </div>
                  </details>
                </td>
              </tr>
              {#if version.discord_error}
                <tr>
                  <td colspan="6" class="discord">
                    Discord-Meldung fehlgeschlagen: {version.discord_error}
                    <button class="ghost" disabled={busy} onclick={() => resend(version)}>Erneut senden</button>
                  </td>
                </tr>
              {/if}
            {/each}
            {#if !listed.length}
              <tr><td colspan="6" class="hint">Keine Version in diesem Kanal.</td></tr>
            {/if}
          </tbody>
        </table>
        {#if listed.length > RECENT + 1}
          <button class="fold older" aria-expanded={all} onclick={() => (unfolded = toggle(unfolded, channel.id))}>
            <FaIcon icon={ChevronDown} size={13} />{all ? 'Ältere einklappen' : `${listed.length - RECENT} ältere Versionen`}
          </button>
        {/if}
      </section>
    {/each}
  {/each}
  {#if !data.channels.length}
    <p class="hint">Noch kein Kanal. Den ersten legt EM4DispatchHub.exe --publish mit der ersten Version an.</p>
  {/if}
{:else if !error}
  <p class="hint">Downloads werden geladen.</p>
{/if}

<style>
  .modhead {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .modhead h2 {
    margin: 0;
    font-size: 20px;
  }
  .sheet {
    padding: 18px 20px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--panel);
    overflow-x: auto;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-bottom: 8px;
  }
  h3 {
    margin: 0;
    font-size: 16px;
  }
  h4 {
    margin: 0 0 6px;
    font-size: 14px;
    font-weight: 600;
    color: var(--text-dim);
  }
  .tag {
    padding: 2px 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    font-size: 14px;
    color: var(--text-dim);
  }
  .tag {
    margin-left: 6px;
  }
  .fold {
    gap: 10px;
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    color: inherit;
  }
  .fold :global(svg) {
    color: var(--text-dim);
    transition: transform 160ms ease;
  }
  .fold[aria-expanded='false'] :global(svg) {
    transform: rotate(-90deg);
  }
  /* Der Knopf steht unter der Liste, sie klappt nach oben zu. */
  .fold.older[aria-expanded='false'] :global(svg) {
    transform: none;
  }
  .fold.older[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }
  .fold.older {
    margin-top: 10px;
    padding: 6px 10px;
    color: var(--text-dim);
    font-size: 15px;
    font-weight: 600;
  }
  .fold.older:hover {
    background: var(--bg-raised);
    color: var(--text);
  }
  .open {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font-weight: 700;
  }
  .open:hover {
    text-decoration: underline;
  }
  .draft {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border: 1px solid var(--warn-text);
    border-radius: var(--radius);
    font-size: 15px;
  }
  .access {
    display: grid;
    grid-template-columns: minmax(200px, 1fr) 2fr;
    gap: 20px;
    margin-bottom: 12px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border);
    font-size: 15px;
  }
  .inline {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 6px;
  }
  .modhead .inline,
  header .inline {
    margin-top: 0;
  }
  .actions {
    display: flex;
    gap: 6px;
    margin-left: auto;
  }
  /* Als Flexbox säße die Trennlinie der Zelle auf einer anderen Höhe. */
  td.actions {
    display: table-cell;
    text-align: right;
  }
  td.actions > :global(*) {
    display: inline-flex;
    margin-left: 6px;
    vertical-align: middle;
  }
  .small {
    padding: 2px 8px;
    font-size: 14px;
  }
  .danger {
    color: var(--danger-text);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 15px;
  }
  th,
  td {
    padding: 8px 10px;
    text-align: left;
    border-bottom: 1px solid var(--border);
    white-space: nowrap;
  }
  th {
    font-weight: 600;
    color: var(--text-dim);
  }
  .codes th,
  .codes td {
    padding: 5px 8px;
  }
  .number {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  tr.dim td {
    color: var(--text-dim);
  }
  .more {
    position: relative;
  }
  .more summary {
    list-style: none;
    cursor: pointer;
    padding: 7px 12px;
    border-radius: var(--radius-sm);
    background: var(--bg-raised);
  }
  .more summary::-webkit-details-marker {
    display: none;
  }
  .menu {
    position: absolute;
    right: 0;
    z-index: 5;
    display: flex;
    flex-direction: column;
    min-width: 200px;
    padding: 4px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--panel);
  }
  table:not(.codes) tbody tr:last-child td {
    border-bottom: 0;
  }
  @media (max-width: 700px) {
    .sheet {
      padding: 16px;
    }
    .access {
      grid-template-columns: minmax(0, 1fr);
    }
    table:not(.codes),
    table:not(.codes) tbody {
      display: block;
    }
    table:not(.codes) thead {
      display: none;
    }
    table:not(.codes) tr {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 14px;
      padding: 12px 0;
      border-top: 1px solid var(--border);
    }
    table:not(.codes) td {
      padding: 0;
      border: 0;
    }
    table:not(.codes) td.actions {
      display: flex;
      flex: 1 0 100%;
      flex-wrap: wrap;
      gap: 6px;
      margin: 8px 0 0;
    }
    td.actions > :global(*) {
      margin-left: 0;
    }
    .codes th,
    .codes td {
      padding: 6px 4px;
      white-space: normal;
    }
  }
  .menu button {
    border: 0;
    background: none;
    text-align: left;
  }
  .menu hr {
    width: 100%;
    margin: 4px 0;
    border: 0;
    border-top: 1px solid var(--border);
  }
  .code {
    margin: 8px 0 0;
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    font-size: 15px;
  }
  .code code {
    font-size: 17px;
    user-select: all;
  }
  .error {
    margin: 0;
    color: var(--danger-text);
    font-size: 15px;
  }
  .discord {
    color: var(--danger-text);
  }
  .warn {
    margin: 0;
    color: var(--warn-text);
    font-size: 15px;
  }
  .hint {
    margin: 0;
    color: var(--text-dim);
    font-size: 15px;
  }
</style>
