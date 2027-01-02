<script lang="ts">
  import FaIcon from './FaIcon.svelte';
  import { Check, X } from '../lib/fontawesome-icons';
  import { api } from '../lib/api';
  import { vehicleDisplayName } from '../lib/classify';
  import { focusTrap } from '../lib/focus';
  import { hospitalBedFor } from '../lib/hospital-capacity';
  import { reservationAffectsCapacity } from '../lib/hospital-reservations';
  import { isElbstadt } from '../lib/mod-brand';
  import { refreshState } from '../lib/polling';
  import { untrack } from 'svelte';
  import { createRouteCalculator, formatDistance, metricDistance, offMapExit, usesDirectLine, type RouteDistance } from '../lib/routing';
  import { app, canWrite, showNotice } from '../lib/state.svelte';
  import type { Hospital as HospitalRow } from '../lib/types';
  import CallSign from './CallSign.svelte';
  import EmptyState from './EmptyState.svelte';

  const vehicleId = app.hospitalAssignmentVehicleId!;
  const vehicle = $derived(app.vehicles.find((item) => item.id === vehicleId));
  const routeFromVehicle = $derived(vehicle ? createRouteCalculator(vehicle, app.routing) : null);
  const current = $derived(app.hospitalReservations.find((item) => item.vehicle_id === vehicleId && item.status === 'reserved'));
  let busy = $state(false);
  let errorMsg = $state('');

  function distanceFor(hospital: HospitalRow): RouteDistance | null {
    if (!vehicle) return null;
    const exit = isElbstadt(app.modId) && !usesDirectLine(vehicle) ? offMapExit(hospital, app.mapBounds) : null;
    const road = exit && routeFromVehicle?.(exit, vehicle);
    if (road && !road.fallback) return { ...road, meters: road.meters + metricDistance(exit, hospital, app.routing) };
    return routeFromVehicle?.(hospital, vehicle) ?? null;
  }

  function distanceMeters(hospital: HospitalRow): number | null {
    return distanceFor(hospital)?.meters ?? null;
  }

  function distanceText(hospital: HospitalRow): string {
    return formatDistance(distanceFor(hospital)) || 'Entfernung unbekannt';
  }

  function close(): void {
    if (!busy) app.hospitalAssignmentVehicleId = null;
  }

  function reserved(hospitalId: number, bedType: 'ward' | 'icu'): number {
    return app.hospitalReservations.filter((item) =>
      item.hospital_id === hospitalId
      && item.bed_type === bedType
      && item.vehicle_id !== vehicleId
      && reservationAffectsCapacity(item, app.vehicles),
    ).length;
  }

  function free(hospital: HospitalRow, bedType: 'ward' | 'icu'): number {
    const reported = bedType === 'icu' ? Number(hospital.icu_available) : Number(hospital.ward_available);
    return reported - reserved(hospital.id, bedType);
  }

  function bookable(hospital: HospitalRow, bedType: 'ward' | 'icu'): 'ward' | 'icu' | null {
    return hospitalBedFor(bedType, free(hospital, 'ward'), free(hospital, 'icu'));
  }

  function hasBed(hospital: HospitalRow): boolean {
    return Boolean(bookable(hospital, 'ward') || bookable(hospital, 'icu'));
  }

  // Die Reihenfolge steht beim Öffnen fest, sonst rutscht beim nächsten Abgleich eine andere Klinik unter die Maus.
  const order = untrack(() => new Map(
    app.hospitals
      .map((hospital) => ({ id: hospital.id, full: !hasBed(hospital), meters: distanceMeters(hospital) ?? Infinity }))
      .sort((a, b) => Number(a.full) - Number(b.full) || (a.meters === b.meters ? 0 : a.meters - b.meters))
      .map((item, index) => [item.id, index]),
  ));
  const hospitals = $derived([...app.hospitals].sort((a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size)));
  const nearestId = $derived.by(() => {
    let nearest: { id: number; meters: number } | null = null;
    for (const hospital of app.hospitals) {
      const meters = hasBed(hospital) ? distanceMeters(hospital) : null;
      if (meters !== null && (!nearest || meters < nearest.meters)) nearest = { id: hospital.id, meters };
    }
    return nearest?.id ?? null;
  });

  async function assign(hospital: HospitalRow, bedType: 'ward' | 'icu'): Promise<void> {
    if (busy || !bookable(hospital, bedType)) return;
    busy = true;
    errorMsg = '';
    try {
      const result = await api<{ bed_type?: 'ward' | 'icu' }>('hospital_reservation_set', { vehicle_id: vehicleId, hospital_id: hospital.id, bed_type: bedType });
      await refreshState();
      const onIcu = result?.bed_type === 'icu' && bedType === 'ward' ? ' (Intensiv)' : '';
      showNotice(`${vehicle?.name || vehicle?.game_vehicle_id} für ${hospital.name || 'Klinik'} vorgemerkt${onIcu}`);
      app.hospitalAssignmentVehicleId = null;
    } catch (error) {
      errorMsg = (error as Error).message;
    } finally {
      busy = false;
    }
  }

  async function clear(): Promise<void> {
    if (busy) return;
    busy = true;
    errorMsg = '';
    try {
      await api('hospital_reservation_clear', { vehicle_id: vehicleId });
      await refreshState();
      showNotice('Klinikvormerkung aufgehoben');
      app.hospitalAssignmentVehicleId = null;
    } catch (error) {
      errorMsg = (error as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

{#snippet bed(hospital: HospitalRow, bedType: 'ward' | 'icu', label: string)}
  {@const count = Math.max(0, free(hospital, bedType))}
  {@const total = Number(bedType === 'icu' ? hospital.icu_total : hospital.ward_total) || 0}
  {@const active = current?.hospital_id === hospital.id && current?.bed_type === bedType}
  <button class="bed" class:active aria-pressed={active} disabled={busy || !canWrite() || !bookable(hospital, bedType)} onclick={() => void assign(hospital, bedType)}>
    <span class="bed-label">{#if active}<FaIcon icon={Check} size={13} />{/if}{label}</span>
    {#if bookable(hospital, bedType) === 'icu' && bedType === 'ward'}
      <span class="bed-switch">auf Intensiv</span>
    {:else}
      <span class="bed-count"><b>{count}</b> von {total}</span>
    {/if}
    <span class="bed-bar" class:low={total > 0 && count / total < 0.3}><i style:width={`${total ? Math.min(100, (count / total) * 100) : 0}%`}></i></span>
  </button>
{/snippet}

<div class="backdrop" role="presentation" onclick={(event) => event.target === event.currentTarget && close()} onkeydown={(event) => event.key === 'Escape' && close()} use:focusTrap={{ initial: '[data-autofocus]' }} tabindex="-1">
  <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="hospital-assignment-title">
    <header>
      <div>
        <h3 id="hospital-assignment-title">Klinik für <CallSign name={vehicle ? vehicleDisplayName(vehicle) : 'Fahrzeug'} /></h3>
        <span>{current ? `Jetzt: ${current.hospital_name || 'Klinik'}, ${current.bed_type === 'icu' ? 'Intensiv' : 'Normal'}` : 'Noch keine Klinik zugewiesen'}</span>
      </div>
      <button class="ghost" data-autofocus data-tooltip="Schließen" aria-label="Schließen" disabled={busy} onclick={close}><FaIcon icon={X} size={16} /></button>
    </header>

    <div class="body">
      <div class="hospital-list">
        {#each hospitals as hospital (hospital.id)}
          {@const nearest = hospital.id === nearestId}
          <div class="hospital-row" class:nearest class:full={!hasBed(hospital)} title={nearest ? 'Nächste Klinik mit freiem Bett' : undefined}>
            <div class="hospital-name">
              <strong>{hospital.name || 'Krankenhaus'}</strong>
              <span>{distanceText(hospital)}{hasBed(hospital) ? '' : ', voll belegt'}</span>
            </div>
            {@render bed(hospital, 'ward', 'Normal')}
            {@render bed(hospital, 'icu', 'Intensiv')}
          </div>
        {/each}
        {#if !app.hospitals.length}<EmptyState title="Keine Kliniken gemeldet" description="Sobald EM4 Kliniken übermittelt, können hier Plätze reserviert werden." />{/if}
      </div>
      {#if errorMsg}<div class="error" role="alert">{errorMsg}</div>{/if}
    </div>

    <footer>
      {#if current}
        <button class="danger" disabled={busy || !canWrite()} onclick={() => void clear()}>Zuweisung aufheben</button>
      {/if}
      <span></span>
      <button disabled={busy} onclick={close}>Abbrechen</button>
    </footer>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; padding: 18px; background: rgba(4, 6, 10, 0.6); }
  .dialog { width: min(680px, 96vw); max-height: min(760px, 92vh); display: flex; flex-direction: column; overflow: hidden; background: var(--panel); border: 1px solid var(--border-strong); border-radius: var(--radius); box-shadow: var(--shadow); }
  header { display: flex; align-items: flex-start; gap: 9px; padding: 12px 14px; border-bottom: 1px solid var(--border); background: var(--panel-header); }
  header div { flex: 1; min-width: 0; }
  h3 { margin: 0; color: var(--text); font-size: 15px; }
  header span { color: var(--text-dim); font-size: 12px; }
  header h3 :global(.call-prefix) { font-size: inherit; }
  .body { padding: 8px; overflow: auto; }
  .hospital-list { display: grid; gap: 2px; }
  .hospital-row { display: grid; grid-template-columns: minmax(140px, 1fr) 150px 150px; gap: 8px; align-items: center; padding: 8px; border-radius: var(--radius-sm); }
  .hospital-row.nearest { background: color-mix(in srgb, var(--good) 12%, transparent); }
  .hospital-name { display: flex; flex-direction: column; min-width: 0; }
  .hospital-name strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13.5px; }
  .hospital-name span { color: var(--text-dim); font-size: 12px; }
  .hospital-row.full strong { color: var(--text-dim); font-weight: 600; }
  .bed { display: grid; grid-template-columns: 1fr auto; gap: 5px 8px; align-items: baseline; height: auto; min-height: 44px; padding: 6px 10px; text-align: left; font-size: 12.5px; }
  .bed-label { display: inline-flex; align-items: center; gap: 5px; }
  .bed-count { color: var(--text-dim); font-variant-numeric: tabular-nums; }
  .bed-count b { color: var(--text); font-size: 15px; }
  .bed-switch { color: var(--danger-text); }
  .bed-bar { grid-column: 1 / -1; height: 4px; border-radius: 2px; background: var(--border-strong); overflow: hidden; }
  .bed-bar i { display: block; height: 100%; background: var(--good); }
  .bed-bar.low i { background: var(--hospital-capacity-low); }
  .bed.active { border-color: var(--selection); background: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--selection); }
  .error { margin-top: 10px; padding: 8px 10px; border-left: 3px solid var(--danger); background: rgba(255, 82, 82, 0.08); color: var(--danger); font-size: 12px; }
  footer { display: flex; gap: 8px; padding: 10px 14px; border-top: 1px solid var(--border); }
  footer span { flex: 1; }
  .danger { color: var(--danger); }
  @media (max-width: 620px) { .hospital-row { grid-template-columns: 1fr 1fr; } .hospital-name { grid-column: 1 / -1; } }
</style>
