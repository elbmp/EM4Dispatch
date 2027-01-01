import { eventNumber } from './event-number';
import { api } from './api';
import { refreshState } from './polling';
import { app, showNotice } from './state.svelte';
import type { Vehicle } from './types';

// Eigener Typ, damit ein Einsatz schon beim Darüberziehen weiß, ob er das Fahrzeug annimmt.
export const REASSIGN_DRAG_TYPE = 'application/x-aublst-reassign';

// Dieselbe Regel hat das Backend: nur auf Anfahrt oder an der Einsatzstelle.
export function canReassign(vehicle: Vehicle): boolean {
  return [3, 4].includes(Number(vehicle.status));
}

export async function reassignVehicle(vehicle: Vehicle, eventId: number): Promise<void> {
  await api('events_reassign', { vehicle_id: vehicle.id, event_id: eventId });
  const target = app.events.find((event) => event.id === eventId);
  showNotice(`${vehicle.name || vehicle.game_vehicle_id} ist jetzt ${target?.name || `Einsatz ${target ? eventNumber(target) : eventId}`} zugeordnet`);
}

export function startReassignDrag(event: DragEvent, vehicle: Vehicle): void {
  event.dataTransfer?.setData(REASSIGN_DRAG_TYPE, String(vehicle.id));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

export function acceptsReassign(event: DragEvent): boolean {
  if (!event.dataTransfer?.types.includes(REASSIGN_DRAG_TYPE)) return false;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  return true;
}

export async function dropReassign(event: DragEvent, eventId: number): Promise<void> {
  const id = Number(event.dataTransfer?.getData(REASSIGN_DRAG_TYPE));
  const vehicle = app.vehicles.find((item) => item.id === id);
  if (!vehicle) return;
  event.preventDefault();
  if (app.assignments.some((item) => Number(item.vehicle_id) === id && Number(item.event_id) === eventId)) return;
  try {
    await reassignVehicle(vehicle, eventId);
    await refreshState();
  } catch (error) {
    app.lastError = (error as Error).message;
  }
}
