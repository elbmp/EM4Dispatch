<script lang="ts">
  import FaIcon from './FaIcon.svelte';
  import { bmaZonesForEvent } from '../lib/bma';
  import { Bell } from '../lib/fontawesome-icons';
  import type { BmaZone } from '../lib/routing';
  import { app, focusPlace, openAssign, setHighlightedEvent } from '../lib/state.svelte';

  const rows = $derived.by(() => {
    const zones = app.routing.bma_zones ?? [];
    const eventsByZone = new Map<string, (typeof app.events)[number]>();
    for (const event of app.events) {
      for (const zone of bmaZonesForEvent(zones, event, app.routing)) {
        if (!eventsByZone.has(zone.id)) eventsByZone.set(zone.id, event);
      }
    }
    return zones
      .map((zone) => ({ zone, event: eventsByZone.get(zone.id) }))
      .sort(
        (a, b) => Number(Boolean(b.event)) - Number(Boolean(a.event)) || a.zone.name.localeCompare(b.zone.name, 'de'),
      );
  });

  function showZone(zone: BmaZone): void {
    const count = zone.points.length;
    if (!count) return;
    focusPlace(
      zone.points.reduce((sum, point) => sum + point.x, 0) / count,
      zone.points.reduce((sum, point) => sum + point.y, 0) / count,
    );
  }
</script>

<section class="panel bma-panel">
  <div class="panel-header"><h2>BMAs</h2></div>
  <div class="panel-body" aria-live="polite">
    <div class="tile-grid" role="group" aria-label="Brandmeldeanlagen">
      {#each rows as row (row.zone.id)}
        <button
          type="button"
          class="tile"
          class:alert={Boolean(row.event)}
          onclick={() => (row.event ? openAssign(row.event) : showZone(row.zone))}
          onmouseenter={() => row.event && setHighlightedEvent(row.event.id)}
          onmouseleave={() => row.event && setHighlightedEvent(null)}
          aria-label={`${row.zone.name}, ${row.event ? 'ausgelöst' : 'ohne Alarm, auf der Karte zeigen'}`}
        >
          {#if row.event}<FaIcon icon={Bell} size={13} />{/if}
          <span class="tile-name">{row.zone.name}</span>
        </button>
      {/each}
    </div>
    {#if !rows.length}
      <div class="empty-hint">Noch keine BMA-Zonen für diese Karte hinterlegt</div>
    {/if}
  </div>
</section>

<style>
  .tile.alert {
    --alert-bg: var(--speech-alert-bg);
    --alert-text: var(--speech-alert-text);
  }
</style>
