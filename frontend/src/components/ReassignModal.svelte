<script lang="ts">
  import { eventNumber } from '../lib/event-number';
  import FaIcon from './FaIcon.svelte';
  import { Route, Search, X } from '../lib/fontawesome-icons';
  import { eventCategory, vehicleDisplayName, vehicleTypeLabel } from '../lib/classify';
  import { focusTrap } from '../lib/focus';
  import { refreshState } from '../lib/polling';
  import { reassignVehicle } from '../lib/reassign';
  import { createRouteCalculator, formatDistance, roadLocationLabel } from '../lib/routing';
  import { app, assignedEventForVehicle, canWrite } from '../lib/state.svelte';
  import { ageText } from '../lib/text';
  import type { EventItem } from '../lib/types';
  import { searchTerms } from '../lib/vehicle-search';

  const vehicleId = app.reassignVehicleId!;
  const vehicle = $derived(app.vehicles.find((item) => item.id === vehicleId));
  const currentEvent = $derived(assignedEventForVehicle(vehicleId));
  let query = $state('');
  let chosen = $state(0);
  let busy = $state(false);
  let errorMsg = $state('');
  let list: HTMLDivElement | undefined = $state();

  // Einmal beim Öffnen gemessen: Das Fahrzeug fährt weiter, die Liste soll dabei nicht umspringen.
  const start = app.vehicles.find((item) => item.id === vehicleId);
  const distanceFrom = start ? createRouteCalculator(start, app.routing) : null;
  const distances = new Map(app.events.map((event) => [event.id, start && distanceFrom ? distanceFrom({ x: Number(event.x), y: Number(event.y) }, start) : null]));
  const meters = (event: EventItem) => distances.get(event.id)?.meters ?? Number.POSITIVE_INFINITY;

  const targets = $derived.by(() => {
    const terms = searchTerms(query);
    return app.events
      .filter((event) => event.status === 'active' && event.id !== currentEvent?.id)
      .map((event) => ({ event, place: roadLocationLabel(event, app.routing), vehicles: app.assignments.filter((item) => Number(item.event_id) === event.id).length }))
      .filter(({ event, place }) => {
        const text = `${event.name ?? ''} ${place ?? ''} ${eventNumber(event)}`.toLocaleLowerCase('de');
        return terms.every((term) => text.includes(term));
      })
      .sort((a, b) => meters(a.event) - meters(b.event) || a.event.id - b.event.id);
  });
  const active = $derived(Math.min(chosen, Math.max(0, targets.length - 1)));

  function close(): void {
    if (!busy) app.reassignVehicleId = null;
  }

  $effect(() => {
    if (!vehicle) app.reassignVehicleId = null;
  });

  async function assign(event: EventItem | undefined): Promise<void> {
    if (!vehicle || !event || busy || !canWrite()) return;
    busy = true;
    errorMsg = '';
    try {
      await reassignVehicle(vehicle, event.id);
      app.reassignVehicleId = null;
      await refreshState();
    } catch (error) {
      errorMsg = (error as Error).message;
    } finally {
      busy = false;
    }
  }

  function onSearchKey(e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      void assign(targets[active]?.event);
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && targets.length) {
      e.preventDefault();
      chosen = (active + (e.key === 'ArrowDown' ? 1 : -1) + targets.length) % targets.length;
      list?.children[chosen]?.scrollIntoView?.({ block: 'nearest' });
    }
  }
</script>

{#if vehicle}
  <div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && close()} onkeydown={(e) => e.key === 'Escape' && close()} use:focusTrap={{ initial: '[data-autofocus]' }} tabindex="-1">
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="reassign-title">
      <header>
        <FaIcon icon={Route} size={16} />
        <div>
          <h3 id="reassign-title">{vehicleDisplayName(vehicle)} {vehicleTypeLabel(vehicle)} zuordnen</h3>
          <span>{currentEvent ? `Bisher: ${currentEvent.name || `Einsatz ${eventNumber(currentEvent)}`}` : 'Bisher ohne Einsatz'}</span>
        </div>
        <button class="ghost" data-tooltip="Schließen" aria-label="Schließen" disabled={busy} onclick={close}><FaIcon icon={X} size={16} /></button>
      </header>
      <label class="search">
        <FaIcon icon={Search} size={14} />
        <span class="sr-only">Einsatz suchen</span>
        <input
          data-autofocus
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="reassign-targets"
          aria-activedescendant={targets.length ? `reassign-${targets[active].event.id}` : undefined}
          bind:value={query}
          oninput={() => (chosen = 0)}
          onkeydown={onSearchKey}
          placeholder="Stichwort, Straße oder Nummer"
        />
      </label>
      <div class="targets" id="reassign-targets" role="listbox" aria-label="Zieleinsatz" bind:this={list}>
        {#each targets as { event, place, vehicles }, i (event.id)}
          <button id={`reassign-${event.id}`} class="target {eventCategory(event.name)}" class:active={i === active} role="option" aria-selected={i === active} tabindex="-1" disabled={busy || !canWrite()} onclick={() => void assign(event)}>
            <i aria-hidden="true"></i>
            <span class="what">
              <strong>{event.name || 'Einsatz'}</strong>
              <small>{place ? `${place}, ` : ''}{vehicles ? `${vehicles} ${vehicles === 1 ? 'Fahrzeug' : 'Fahrzeuge'}` : 'noch ohne Fahrzeug'}</small>
            </span>
            <span class="where">
              {formatDistance(distances.get(event.id) ?? null, false)}
              <small>{ageText(event.created_at)}</small>
            </span>
          </button>
        {/each}
      </div>
      {#if !targets.length}<p>{query.trim() ? 'Kein passender Einsatz.' : 'Gerade läuft kein anderer Einsatz.'}</p>{/if}
      {#if errorMsg}<div class="error" role="alert">{errorMsg}</div>{/if}
    </div>
  </div>
{/if}

<style>
  .backdrop { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; padding: 18px; background: rgba(4, 6, 10, 0.6); }
  .dialog { width: min(560px, 96vw); max-height: min(620px, 92vh); display: flex; flex-direction: column; overflow: hidden; background: var(--panel); border: 1px solid var(--border-strong); border-radius: var(--radius); box-shadow: var(--shadow); }
  header { display: flex; align-items: center; gap: 9px; padding: 11px 14px; border-bottom: 1px solid var(--border); background: var(--panel-header); color: var(--accent); }
  header div { flex: 1; min-width: 0; }
  h3 { margin: 0; color: var(--text); font-size: 14px; }
  header span { color: var(--text-dim); font-size: 11px; }
  .search { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--border); color: var(--text-dim); }
  .search input { flex: 1; min-width: 0; }
  .targets { overflow: auto; padding: 6px; }
  .targets:empty { display: none; }
  .target { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto; align-items: center; gap: 10px; width: 100%; padding: 7px 8px; border-color: transparent; background: transparent; text-align: left; }
  .target.active, .target:hover:not(:disabled) { border-color: var(--selection); background: var(--accent-soft); }
  .target i { width: 10px; height: 10px; border-radius: 50%; background: var(--text-dim); }
  .target.fire i { background: var(--danger); }
  .target.hazard i { background: var(--warn); }
  .target.thl i { background: var(--accent); }
  .target.water i { background: var(--water); }
  .target.medical i { background: var(--good); }
  .what { min-width: 0; }
  .what strong, .what small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .what strong { font-size: 13px; font-weight: 600; }
  .target small { color: var(--text-dim); font-size: 11px; }
  .where { text-align: right; font-size: 12px; font-variant-numeric: tabular-nums; }
  .where small { display: block; }
  p { margin: 0; padding: 16px 14px; color: var(--text-dim); font-size: 12px; }
  .error { margin: 0 14px 12px; padding: 8px 10px; border-left: 3px solid var(--danger); background: rgba(255, 82, 82, 0.08); color: var(--danger-text); font-size: 12px; }
</style>
