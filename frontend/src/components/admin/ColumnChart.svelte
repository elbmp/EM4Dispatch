<script lang="ts">
  import { formatCount, type TrendPoint } from '../../lib/admin-statistics';

  const {
    points,
    series,
    unit,
    per,
  }: { points: TrendPoint[]; series: { id: string; label: string; color: string }[]; unit: string; per: string } =
    $props();

  let hovered = $state<TrendPoint | null>(null);
  const peak = $derived(Math.max(1, ...points.map((point) => point.total)));
  const total = $derived(points.reduce((sum, point) => sum + point.total, 0));
</script>

<p class="readout" aria-live="polite">
  {#if hovered}
    <strong>{hovered.label}:</strong>
    {formatCount(hovered.total)}
    {unit}
    {#if series.length > 1}
      {#each series as entry (entry.id)}
        <span class="item"
          ><i style={`background:${entry.color}`}></i>{entry.label} {formatCount(hovered.values[entry.id] ?? 0)}</span
        >
      {/each}
    {/if}
  {:else}
    <strong>{formatCount(total)} {unit}</strong> im Zeitraum, höchstens {formatCount(peak)} {per}
  {/if}
</p>
<div
  class="chart"
  style={`gap:${points.length > 180 ? 0 : points.length > 60 ? 1 : 2}px`}
  role="img"
  aria-label={`${unit} ${per}`}
  onmouseleave={() => (hovered = null)}
>
  {#each points as point (point.key)}
    <div class="col" role="presentation" onmouseenter={() => (hovered = point)}>
      {#each series as entry (entry.id)}
        {#if point.values[entry.id]}
          <span style={`height:${(point.values[entry.id] / peak) * 100}%;background:${entry.color}`}></span>
        {/if}
      {/each}
    </div>
  {/each}
</div>
{#if points.length}
  <div class="axis">
    <span>{points[0].label}</span>
    <span>{points[points.length - 1].label}</span>
  </div>
{/if}
{#if series.length > 1}
  <div class="legend">
    {#each series as entry (entry.id)}
      <span><i style={`background:${entry.color}`}></i>{entry.label}</span>
    {/each}
  </div>
{/if}
<details>
  <summary>Als Tabelle</summary>
  <div class="table">
    <table>
      <thead><tr><th>Zeit</th>{#each series as entry (entry.id)}<th>{entry.label}</th>{/each}<th>Gesamt</th></tr></thead>
      <tbody>
        {#each points as point (point.key)}
          <tr>
            <td>{point.label}</td>
            {#each series as entry (entry.id)}<td>{formatCount(point.values[entry.id] ?? 0)}</td>{/each}
            <td>{formatCount(point.total)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</details>

<style>
  .readout {
    min-height: 24px;
    margin: 0 0 10px;
  }
  .readout .item {
    margin-left: 12px;
    color: var(--text-dim);
  }
  i {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    border-radius: 2px;
  }
  .chart {
    display: flex;
    align-items: flex-end;
    height: 200px;
    border-bottom: 1px solid var(--border-strong);
  }
  .col {
    display: flex;
    flex: 1 1 0;
    flex-direction: column-reverse;
    gap: 2px;
    min-width: 0;
    height: 100%;
  }
  .col span:last-child {
    border-radius: 4px 4px 0 0;
  }
  .col:hover {
    background: var(--accent-soft);
  }
  .axis,
  .legend {
    display: flex;
    justify-content: space-between;
    margin-top: 6px;
    font-size: 15px;
    color: var(--text-dim);
  }
  .legend {
    justify-content: flex-start;
    gap: 16px;
  }
  summary {
    width: fit-content;
    margin-top: 10px;
    font-size: 15px;
    color: var(--text-dim);
    cursor: pointer;
  }
  .table {
    max-height: 280px;
    margin-top: 8px;
    overflow: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 15px;
  }
  th,
  td {
    padding: 6px 10px;
    border-bottom: 1px solid var(--border);
    text-align: right;
  }
  th:first-child,
  td:first-child {
    text-align: left;
  }
</style>
