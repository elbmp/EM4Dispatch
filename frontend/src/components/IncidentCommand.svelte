<script lang="ts">
  import type { Snippet } from 'svelte';
  import { api } from '../lib/api';
  import { mainTab, vehicleDisplayName } from '../lib/classify';
  import { refreshState } from '../lib/polling';
  import { app, canWrite, showNotice } from '../lib/state.svelte';
  import type { IncidentLeaderRole } from '../lib/types';

  let { eventId, children }: { eventId: number; children?: Snippet } = $props();
  let busy = $state(false);

  const ROLES: ReadonlyArray<{ role: IncidentLeaderRole; label: string; name: string }> = [
    { role: 'fire', label: 'EL FW', name: 'Einsatzleiter FW' },
    { role: 'medical', label: 'EL RD', name: 'Einsatzleiter RD' },
  ];
  const assigned = $derived(app.assignments.filter((item) => Number(item.event_id) === eventId));

  function leaderOf(role: IncidentLeaderRole) {
    return assigned.find((item) => item.leader_role === role);
  }

  // Der Server nimmt nur Fahrzeuge in Status 3 oder 4. Der jetzige Einsatzleiter bleibt in der Liste, auch wenn er schon fährt.
  function candidates(role: IncidentLeaderRole) {
    const ids = new Set(assigned.map((item) => Number(item.vehicle_id)));
    const leaderId = Number(leaderOf(role)?.vehicle_id ?? 0);
    return app.vehicles.filter((vehicle) =>
      vehicle.id === leaderId
      || (ids.has(vehicle.id) && [3, 4].includes(Number(vehicle.status)) && (mainTab(vehicle) === 'rescue') === (role === 'medical')));
  }

  async function setLeader(role: IncidentLeaderRole, name: string, select: HTMLSelectElement): Promise<void> {
    const vehicle = app.vehicles.find((item) => String(item.id) === select.value);
    busy = true;
    try {
      await api('events_set_leader', { event_id: eventId, vehicle_id: vehicle?.id ?? null, role });
      showNotice(vehicle ? `${vehicleDisplayName(vehicle)} ist ${name}` : `${name} wird wieder automatisch bestimmt`);
      await refreshState();
    } catch (error) {
      showNotice((error as Error).message, 'error');
    } finally {
      busy = false;
      select.value = String(leaderOf(role)?.vehicle_id ?? '');
    }
  }
</script>

<div class="incident-command" aria-label="Einsatzleitung">
  {#each ROLES as { role, label, name } (role)}
    {@const leader = leaderOf(role)}
    {@const options = candidates(role)}
    <label class="leader-pick" class:open={!leader} title={leader ? `${name}, ${leader.leader_source === 'manual' ? 'von Hand gesetzt' : 'automatisch bestimmt'}` : `${name} ist nicht bestimmt`}>
      <span class="leader-tag {role}">{label}</span>
      <select
        aria-label={name}
        value={String(leader?.vehicle_id ?? '')}
        disabled={busy || !canWrite() || !options.length}
        onchange={(event) => void setLeader(role, name, event.currentTarget)}
      >
        {#if !leader}<option value="">{options.length ? 'wählen' : 'keiner'}</option>{/if}
        {#each options as vehicle (vehicle.id)}<option value={String(vehicle.id)}>{vehicleDisplayName(vehicle)}</option>{/each}
        {#if leader?.leader_source === 'manual'}<option value="auto">Automatisch bestimmen</option>{/if}
      </select>
    </label>
  {/each}
  {@render children?.()}
</div>

<style>
  .incident-command { display: flex; flex-wrap: wrap; gap: 6px; padding: 6px 8px; border-bottom: 1px solid var(--border); font-size: 12px; }
  .incident-command :global(.leader-pick) { display: inline-flex; align-items: center; min-width: 0; height: 28px; padding-left: 6px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-raised); }
  .incident-command :global(.leader-pick.player) { padding-left: 0; }
  .incident-command :global(.leader-pick:focus-within) { outline: 2px solid var(--focus, var(--accent)); outline-offset: 1px; }
  .incident-command :global(.leader-pick select) { min-width: 0; max-width: 150px; height: 100%; padding: 0 4px 0 7px; border: 0; outline: 0; background: transparent; color: var(--text); font-size: inherit; font-weight: 600; cursor: pointer; }
  .incident-command :global(.leader-pick select:disabled) { cursor: default; opacity: 1; }
  .incident-command :global(.leader-pick.open select) { color: var(--text-dim); font-weight: 400; }
  .incident-command :global(.leader-pick option) { background: var(--panel); color: var(--text); font-weight: 400; }
  .leader-tag { padding: 1px 5px; border-radius: 4px; color: #fff; font-size: 11px; font-weight: 700; white-space: nowrap; }
  .leader-tag.fire { background: #a8322f; }
  .leader-tag.medical { background: #8a5c0c; }
</style>
