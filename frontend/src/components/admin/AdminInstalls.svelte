<script lang="ts">
  import ColumnChart from './ColumnChart.svelte';
  import { channelLabel, fetchInstalls, formatLogTime, type InstallCount, type InstallSummary } from '../../lib/admin';
  import {
    dayString,
    formatCount,
    kpiChange,
    mondayOf,
    parseDay,
    shortDay,
    STATISTICS_RANGES,
    type TrendBucket,
    type TrendPoint,
  } from '../../lib/admin-statistics';

  const { key }: { key: string } = $props();

  const SERIES = [
    { id: 'new', label: 'Neu installiert', color: 'var(--chart-1)' },
    { id: 'update', label: 'Aktualisiert', color: 'var(--chart-2)' },
  ];

  let days = $state(30);
  let bucket = $state<TrendBucket>('day');
  let summary = $state<InstallSummary | null>(null);
  let error = $state('');

  $effect(() => {
    void load(key, days);
  });

  async function load(current: string, range: number): Promise<void> {
    try {
      summary = await fetchInstalls(current, range);
      error = '';
    } catch (cause) {
      error = (cause as Error).message;
    }
  }

  const sum = (rows: InstallCount[]): number => rows.reduce((total, row) => total + row.count, 0);
  const installs = $derived(summary?.installs ?? []);
  const fresh = $derived(sum(installs.filter((row) => row.kind === 'new')));
  const updates = $derived(sum(installs.filter((row) => row.kind === 'update')));
  const hub = $derived(summary?.hub ?? []);
  const hubTotal = $derived(hub.reduce((total, release) => total + release.downloads, 0));
  const kpis = $derived(
    summary
      ? [
          { label: 'Mod-Downloads', value: fresh + updates, previous: summary.previous.new + summary.previous.update },
          { label: 'Neu installiert', value: fresh, previous: summary.previous.new },
          { label: 'Aktualisiert', value: updates, previous: summary.previous.update },
        ]
      : [],
  );

  const trend = $derived.by(() => {
    if (!summary?.start) return [];
    const points = new Map<string, TrendPoint>();
    const keyOf = (day: string): string => (bucket === 'week' ? mondayOf(day) : day);
    for (let date = parseDay(summary.start); dayString(date) <= summary.end; date.setDate(date.getDate() + 1)) {
      const day = keyOf(dayString(date));
      if (!points.has(day))
        points.set(day, {
          key: day,
          label: bucket === 'week' ? `Woche ab ${shortDay(day < summary.start ? summary.start : day)}` : shortDay(day),
          total: 0,
          values: {},
        });
    }
    for (const row of installs) {
      const point = points.get(keyOf(row.day));
      if (!point) continue;
      point.total += row.count;
      point.values[row.kind] = (point.values[row.kind] ?? 0) + row.count;
    }
    return [...points.values()];
  });

  const versions = $derived.by(() => {
    const groups = new Map<string, { version: string; channel: string; new: number; update: number }>();
    for (const row of installs) {
      const id = `${row.version} ${row.channel}`;
      const group = groups.get(id) ?? { version: row.version, channel: channelLabel(row.channel), new: 0, update: 0 };
      group[row.kind] += row.count;
      groups.set(id, group);
    }
    return [...groups.values()].sort((a, b) => b.version.localeCompare(a.version, 'de', { numeric: true }));
  });
</script>

{#if error}<p class="error" role="alert">{error}</p>{/if}

<div class="filters">
  <div class="seg" role="group" aria-label="Zeitraum">
    {#each STATISTICS_RANGES as range (range.days)}
      <button class:on={days === range.days} aria-pressed={days === range.days} onclick={() => (days = range.days)}
        >{range.label}</button
      >
    {/each}
  </div>
  {#if summary?.since}<span class="since">Gezählt seit {shortDay(summary.since)}{summary.since.slice(0, 4)}</span>{/if}
</div>

{#if summary}
  <div class="kpis">
    {#each kpis as kpi (kpi.label)}
      {@const change = kpiChange({ ...kpi, format: 'count' })}
      <section>
        <div class="label">{kpi.label}</div>
        <div class="value">{formatCount(kpi.value)}</div>
        <div class="delta" class:up={change !== null && change > 0} class:down={change !== null && change < 0}>
          {change === null ? 'Kein Vorzeitraum' : `${change > 0 ? '+' : ''}${change} % zum Vorzeitraum`}
        </div>
      </section>
    {/each}
    <section>
      <div class="label">Hub-Downloads</div>
      <div class="value">{formatCount(hubTotal)}</div>
      <div class="delta">Alle Versionen, laut GitHub</div>
    </section>
  </div>

  <section>
    <div class="head">
      <h2>Mod-Downloads</h2>
      <div class="seg" role="group" aria-label="Einteilung">
        <button class:on={bucket === 'day'} aria-pressed={bucket === 'day'} onclick={() => (bucket = 'day')}>Tag</button>
        <button class:on={bucket === 'week'} aria-pressed={bucket === 'week'} onclick={() => (bucket = 'week')}
          >Woche</button
        >
      </div>
    </div>
    <ColumnChart points={trend} series={SERIES} unit="Downloads" per={bucket === 'week' ? 'je Woche' : 'am Tag'} />
  </section>

  <div class="row">
    <section class="sheet">
      <h2>Versionen der Mod</h2>
      <table>
        <thead><tr><th>Version</th><th>Kanal</th><th>Neu</th><th>Update</th><th>Gesamt</th></tr></thead>
        <tbody>
          {#each versions as row (`${row.version} ${row.channel}`)}
            <tr>
              <td><b>{row.version}</b></td>
              <td>{row.channel}</td>
              <td>{formatCount(row.new)}</td>
              <td>{formatCount(row.update)}</td>
              <td>{formatCount(row.new + row.update)}</td>
            </tr>
          {:else}
            <tr><td colspan="5">Keine Downloads im Zeitraum.</td></tr>
          {/each}
        </tbody>
      </table>
    </section>
    <section class="sheet">
      <h2>Versionen des Hubs</h2>
      <table>
        <thead><tr><th>Version</th><th>Veröffentlicht</th><th>Downloads</th></tr></thead>
        <tbody>
          {#each hub.slice(0, 10) as release (release.version)}
            <tr>
              <td><b>{release.version}</b></td>
              <td>{formatLogTime(release.published_at.replace('T', ' ').slice(0, 19)).slice(0, 6)}</td>
              <td>{formatCount(release.downloads)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  </div>
  <p class="hint">
    Gezählt wird, wenn der Hub eine Installation oder ein Update fertig hat. Gespeichert werden nur Tag, Version und Art,
    keine Namen und keine IP-Adressen.
  </p>
{:else if !error}
  <p class="hint">Downloads werden geladen.</p>
{/if}

<style>
  .filters,
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .head {
    margin-bottom: 10px;
  }
  .since,
  .label,
  .delta,
  .hint {
    font-size: 15px;
    color: var(--text-dim);
  }
  .seg {
    display: inline-flex;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
  }
  .seg button {
    border: 0;
    border-radius: 0;
    color: var(--text-dim);
    font-size: 15px;
  }
  .seg button + button {
    border-left: 1px solid var(--border);
  }
  .seg button.on {
    background: var(--selected);
    color: #fff;
  }
  section {
    min-width: 0;
    padding: 18px 20px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--panel);
  }
  h2 {
    margin: 0;
    font-size: 17px;
  }
  .sheet h2 {
    margin-bottom: 10px;
  }
  .kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 16px;
  }
  .value {
    font-size: 32px;
    font-weight: 700;
    line-height: 1.25;
  }
  .delta.up {
    color: var(--good-text);
  }
  .delta.down {
    color: var(--danger-text);
  }
  .row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
    gap: 16px;
  }
  .sheet {
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 15px;
  }
  th,
  td {
    padding: 8px 10px;
    border-bottom: 1px solid var(--border);
    text-align: right;
    white-space: nowrap;
  }
  th {
    font-weight: 600;
    color: var(--text-dim);
  }
  th:first-child,
  td:first-child,
  .row section:first-child :is(th, td):nth-child(2) {
    text-align: left;
  }
  tbody tr:last-child td {
    border-bottom: 0;
  }
  @media (max-width: 700px) {
    section {
      padding: 16px;
    }
    th,
    td {
      padding: 8px 5px;
    }
  }
  .hint {
    max-width: 75ch;
    margin: 0;
  }
  .error {
    margin: 0;
    color: var(--danger-text);
  }
</style>
