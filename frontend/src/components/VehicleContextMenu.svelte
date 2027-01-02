<script lang="ts">
  import { eventNumber } from '../lib/event-number';
  import FaIcon from './FaIcon.svelte';
  import { Check, CircleCheck, Construction, Crosshair, Hospital, Route, ShieldCheck, Undo2 } from '../lib/fontawesome-icons';
  import { api } from '../lib/api';
  import { canStage, mainTab } from '../lib/classify';
  import { focusTrap } from '../lib/focus';
  import { canAssignHospital } from '../lib/hospital-reservations';
  import { isElbstadt } from '../lib/mod-brand';
  import { refreshState } from '../lib/polling';
  import { canReassign, reassignVehicle } from '../lib/reassign';
  import { roadLocationLabel } from '../lib/routing';
  import { canSetStatus, setVehicleStatus, SETTABLE_STATUSES, statusBlocker, type SettableStatus } from '../lib/set-status';
  import { canSendHome, statusDisplay } from '../lib/status';
  import { app, assignedEventForVehicle, canWrite, closeVehicleMenu, focusVehicle, showNotice, toggleDispatchVehicle } from '../lib/state.svelte';
  import type { IncidentLeaderRole } from '../lib/types';
  import StatusBadge from './StatusBadge.svelte';

  const menu = app.contextMenu!;
  const vehicle = $derived(app.vehicles.find((v) => v.id === menu.vehicleId));

  const isTransportUnit = $derived(Boolean(vehicle && canAssignHospital(vehicle)));
  const hospitalReservation = $derived(vehicle ? app.hospitalReservations.find((item) => item.vehicle_id === vehicle.id && item.status === 'reserved') : undefined);
  const canManageHospital = $derived(Boolean(vehicle && isTransportUnit && ([3, 4, 5, 7].includes(Number(vehicle.status)) || hospitalReservation)));
  const currentEvent = $derived(vehicle ? assignedEventForVehicle(vehicle.id) : undefined);
  const vehicleLocation = $derived(vehicle ? roadLocationLabel(vehicle, app.routing) : null);
  const leaderEvent = $derived(menu.eventId === undefined ? undefined : app.events.find((event) => event.id === menu.eventId && event.status === 'active'));
  const leaderAssignment = $derived(vehicle && leaderEvent ? app.assignments.find((assignment) => Number(assignment.event_id) === leaderEvent.id && Number(assignment.vehicle_id) === vehicle.id) : undefined);
  const eligibleLeaderRole = $derived.by((): IncidentLeaderRole | null => {
    if (!vehicle || !leaderAssignment || ![3, 4].includes(Number(vehicle.status))) return null;
    return mainTab(vehicle) === 'rescue' ? 'medical' : 'fire';
  });
  const reassignableEvents = $derived(app.events.filter((event) => event.status === 'active' && event.id !== currentEvent?.id));
  const staged = $derived(Boolean(vehicle && app.dispatchVehicleIds.includes(vehicle.id)));
  const canToggleStage = $derived(Boolean(isElbstadt(app.modId) && app.assignEvent && vehicle && (staged || canStage(vehicle))));
  // Status 6 vom Disponenten lässt sich zurücknehmen; Status 6 aus dem Spiel bleibt unangetastet.
  const manualUnavailable = $derived(Boolean(vehicle && Number(vehicle.unavailable_override ?? 0)));
  const gameReportsUnavailable = $derived(Boolean(vehicle && Number(vehicle.status) === 6 && !manualUnavailable));
  const settable = $derived(canSetStatus());
  const restoredStatus = $derived(vehicle?.game_status ?? 2);

  let el: HTMLDivElement | undefined = $state();
  let pos = $state({ x: menu.x, y: menu.y });
  let choosingEvent = $state(false);
  let reassigning = $state(false);
  let changingLeader = $state(false);
  let changingAvailability = $state(false);

  $effect(() => {
    if (!vehicle) {
      closeVehicleMenu();
      return;
    }
    if (!el) return;
    const rect = el.getBoundingClientRect();
    pos = {
      x: Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 8)),
      y: Math.max(8, Math.min(menu.y, window.innerHeight - rect.height - 8)),
    };
  });

  function focus(): void {
    if (vehicle) focusVehicle(vehicle);
    closeVehicleMenu();
  }

  function assignHospital(): void {
    if (!vehicle) return;
    app.hospitalAssignmentVehicleId = vehicle.id;
    closeVehicleMenu();
  }

  function toggleStage(): void {
    if (vehicle) toggleDispatchVehicle(vehicle.id);
    closeVehicleMenu();
  }

  function chooseEvent(): void {
    if (!isElbstadt(app.modId)) {
      choosingEvent = !choosingEvent;
      return;
    }
    if (vehicle) app.reassignVehicleId = vehicle.id;
    closeVehicleMenu();
  }

  async function sendHome(): Promise<void> {
    if (!vehicle) return;
    closeVehicleMenu();
    try {
      await api('events_unassign', {
        ...(menu.eventId === undefined ? {} : { event_id: menu.eventId }),
        vehicle_ids: [vehicle.id],
      });
      await refreshState();
    } catch (err) {
      app.lastError = (err as Error).message;
    }
  }

  async function reassign(eventId: number): Promise<void> {
    if (!vehicle || reassigning) return;
    reassigning = true;
    try {
      await reassignVehicle(vehicle, eventId);
      closeVehicleMenu();
      await refreshState();
    } catch (err) {
      app.lastError = (err as Error).message;
      reassigning = false;
    }
  }

  async function setUnavailable(unavailable: boolean): Promise<void> {
    if (!vehicle || changingAvailability) return;
    changingAvailability = true;
    const label = vehicle.name || vehicle.game_vehicle_id;
    try {
      await api('vehicles_set_unavailable', { vehicle_id: vehicle.id, unavailable });
      showNotice(unavailable ? `${label} außer Dienst gesetzt` : `${label} wieder in Dienst`);
      closeVehicleMenu();
      await refreshState();
    } catch (err) {
      app.lastError = (err as Error).message;
      changingAvailability = false;
    }
  }

  async function setStatus(status: SettableStatus): Promise<void> {
    if (!vehicle) return;
    if (status === 6) return setUnavailable(true);
    const target = vehicle;
    closeVehicleMenu();
    try {
      await setVehicleStatus(target, status);
    } catch (err) {
      showNotice((err as Error).message, 'error');
    }
  }

  function leaderActionLabel(role: IncidentLeaderRole): string {
    if (leaderAssignment?.leader_role !== role) return role === 'fire' ? 'Als Einsatzleiter FW setzen' : 'Als Einsatzleiter RD setzen';
    return leaderAssignment.leader_source === 'manual'
      ? `Einsatzleiter ${role === 'fire' ? 'FW' : 'RD'} automatisch bestimmen`
      : `Einsatzleiter ${role === 'fire' ? 'FW' : 'RD'} manuell festlegen`;
  }

  async function setLeader(role: IncidentLeaderRole): Promise<void> {
    if (!vehicle || !leaderEvent || changingLeader) return;
    changingLeader = true;
    const resetRole = leaderAssignment?.leader_role === role && leaderAssignment.leader_source === 'manual';
    try {
      await api('events_set_leader', {
        event_id: leaderEvent.id,
        vehicle_id: resetRole ? null : vehicle.id,
        role,
      });
      showNotice(resetRole
        ? `Einsatzleiter ${role === 'fire' ? 'FW' : 'RD'} wird wieder automatisch bestimmt`
        : `${vehicle.name || vehicle.game_vehicle_id} ist Einsatzleiter ${role === 'fire' ? 'FW' : 'RD'}`);
      closeVehicleMenu();
      await refreshState();
    } catch (err) {
      app.lastError = (err as Error).message;
      changingLeader = false;
    }
  }

  function onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      closeVehicleMenu();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...(el?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])];
    const current = items.indexOf(document.activeElement as HTMLElement);
    const direction = e.key === 'ArrowDown' ? 1 : -1;
    items[(current + direction + items.length) % items.length]?.focus();
  }
</script>

{#if vehicle}
  <div
    class="backdrop"
    onpointerdown={closeVehicleMenu}
    oncontextmenu={(e) => {
      e.preventDefault();
      closeVehicleMenu();
    }}
    role="presentation"
  ></div>
  <div class="menu" bind:this={el} style="left: {pos.x}px; top: {pos.y}px;" role="menu" aria-label={`Aktionen für ${vehicle.name || vehicle.game_vehicle_id}`} onkeydown={onKeydown} use:focusTrap={{ initial: '[role="menuitem"]:not([disabled])', inertSiblings: false }} tabindex="-1">
    <div class="head">
      <StatusBadge value={vehicle.status} alarmFrom={vehicle.alarm_from_status} />
      <span class="vehicle-title">
        <span class="name">{vehicle.name || vehicle.type || vehicle.game_vehicle_id}</span>
        {#if currentEvent}<span class="assignment">{currentEvent.name || `Einsatz ${eventNumber(currentEvent)}`}</span>{/if}
        {#if vehicleLocation}<span class="assignment">{vehicleLocation}</span>{/if}
      </span>
    </div>
    {#if canToggleStage}
      <button class="item" role="menuitem" onclick={toggleStage}>
        <FaIcon icon={Check} size={14} />
        {staged ? 'Vormerkung entfernen' : `Für Einsatz ${app.assignEvent ? eventNumber(app.assignEvent) : ''} vormerken`}
      </button>
    {/if}
    <button class="item" role="menuitem" onclick={focus}>
      <FaIcon icon={Crosshair} size={14} />
      Auf Karte zentrieren
    </button>
    {#if canManageHospital}
      <button class="item" role="menuitem" disabled={!canWrite()} onclick={assignHospital}>
        <FaIcon icon={Hospital} size={14} />
        {hospitalReservation ? 'Klinikzuweisung ändern' : 'Klinik zuweisen'}
      </button>
    {/if}
    {#if eligibleLeaderRole}
      <button class="item" role="menuitem" disabled={!canWrite() || changingLeader} onclick={() => void setLeader(eligibleLeaderRole)}>
        <FaIcon icon={ShieldCheck} size={14} />
        {leaderActionLabel(eligibleLeaderRole)}
      </button>
    {/if}
    {#if canReassign(vehicle)}
      <button class="item" role="menuitem" aria-expanded={isElbstadt(app.modId) ? undefined : choosingEvent} disabled={!canWrite() || !reassignableEvents.length} onclick={chooseEvent}>
        <FaIcon icon={Route} size={14} />
        {currentEvent ? 'Anderem Einsatz zuordnen' : 'Einsatz zuordnen'}
      </button>
      {#if choosingEvent}
        <div class="event-list" aria-label="Zieleinsatz">
          {#each reassignableEvents as event (event.id)}
            <button class="event-item" role="menuitem" disabled={reassigning || !canWrite()} onclick={() => void reassign(event.id)}>
              <span class="event-name">{event.name || 'Einsatz'}</span>
              <small>Nr. {eventNumber(event)}</small>
            </button>
          {/each}
        </div>
      {/if}
    {/if}
    {#if canSendHome(vehicle, app.modId) || (Number(vehicle.status) === 4 && !isElbstadt(app.modId))}
      <button class="item" role="menuitem" disabled={!canWrite()} onclick={() => void sendHome()}>
        <FaIcon icon={Undo2} size={14} />
        Einrücken lassen
      </button>
    {/if}
    {#if manualUnavailable}
      <button class="item" role="menuitem" disabled={!canWrite() || changingAvailability} onclick={() => void setUnavailable(false)}>
        <FaIcon icon={CircleCheck} size={14} />
        {Number(restoredStatus) === 6 ? 'Wieder in Dienst' : `Wieder in Dienst (Status ${statusDisplay(restoredStatus)})`}
      </button>
    {:else if !gameReportsUnavailable && !settable}
      <button class="item" role="menuitem" disabled={!canWrite() || changingAvailability} onclick={() => void setUnavailable(true)}>
        <FaIcon icon={Construction} size={14} />
        Außer Dienst setzen (Status 6)
      </button>
    {/if}
    {#if settable && !manualUnavailable}
      <div class="statuses" role="group" aria-labelledby="set-status">
        <span class="statuses-title" id="set-status">Status setzen</span>
        {#each SETTABLE_STATUSES as { status, label } (status)}
          {@const blocker = statusBlocker(vehicle, status, Boolean(currentEvent))}
          <button
            class="item"
            role="menuitem"
            aria-label={`Status ${status} setzen, ${label}`}
            aria-current={Number(vehicle.status) === status ? 'true' : undefined}
            aria-disabled={blocker || !canWrite() ? 'true' : undefined}
            data-tooltip={blocker ?? undefined}
            onclick={() => { if (!blocker && canWrite()) void setStatus(status); }}
          >
            <span class="status-badge status-{status}">{status}</span>
            {label}
          </button>
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 70;
  }

  .menu {
    position: fixed;
    z-index: 71;
    width: min(300px, calc(100vw - 16px));
    max-width: calc(100vw - 16px);
    box-sizing: border-box;
    background: var(--panel);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-bottom: 1px solid var(--border);
    margin-bottom: 4px;
  }

  .head .name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .vehicle-title {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .assignment {
    color: var(--text-dim);
    font-size: 11px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .item {
    background: transparent;
    border: none;
    justify-content: flex-start;
    width: 100%;
    padding: 6px 8px;
    border-radius: var(--radius-sm);
  }

  .item:hover {
    background: var(--accent-soft);
  }

  .statuses {
    display: flex;
    flex-direction: column;
    gap: 1px;
    margin-top: 4px;
    padding-top: 6px;
    border-top: 1px solid var(--border);
  }

  .statuses-title {
    padding: 0 8px 3px;
    color: var(--text-dim);
    font-size: 11px;
  }

  .statuses .item {
    padding-block: 4px;
  }

  .statuses .item[aria-disabled] {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .statuses .item[aria-current] {
    background: var(--accent-soft);
    opacity: 1;
    font-weight: 600;
  }

  .event-list {
    max-height: 190px;
    overflow: auto;
    margin: 0 4px 3px 22px;
    padding-left: 6px;
    border-left: 1px solid var(--border-strong);
  }

  .event-item {
    width: 100%;
    min-width: 0;
    gap: 8px;
    justify-content: space-between;
    border: 0;
    background: transparent;
    padding: 5px 6px;
    text-align: left;
  }

  .event-item .event-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .event-item small {
    color: var(--text-dim);
    flex: 0 0 auto;
  }

</style>
