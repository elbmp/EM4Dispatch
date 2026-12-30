import { api } from './api';
import { app, showNotice } from './state.svelte';
import type { LogRow, Vehicle } from './types';

const SET_STATUS_COMMAND = 508;
const HOME_RADIUS = 400; // Spieleinheiten, zehn Meter
const ANSWER_TIMEOUT_MS = 20_000; // Am Standort räumt das Spiel vor der 2 erst auf.

export type SettableStatus = 1 | 2 | 3 | 4 | 6;
export const SETTABLE_STATUSES: readonly { status: SettableStatus; label: string }[] = [
  { status: 1, label: 'Einsatzbereit Funk' },
  { status: 2, label: 'Einsatzbereit Wache' },
  { status: 3, label: 'Auf Anfahrt' },
  { status: 4, label: 'Am Einsatzort' },
  { status: 6, label: 'Nicht einsatzbereit' },
];

export function canSetStatus(): boolean {
  return Boolean(app.adapter?.commands?.includes(SET_STATUS_COMMAND));
}

function nearHome(vehicle: Vehicle): boolean | null {
  if (vehicle.home_x == null || vehicle.home_y == null) return null;
  return Math.hypot(vehicle.x - vehicle.home_x, vehicle.y - vehicle.home_y) <= HOME_RADIUS;
}

/** Warum ein Status gerade nicht wählbar ist, null heißt wählbar. Patient und Besatzung kennt nur das Spiel. */
export function statusBlocker(vehicle: Vehicle, status: SettableStatus, assigned: boolean): string | null {
  const current = Number(vehicle.status);
  if (current === status) return 'Aktueller Status';
  if (Number(vehicle.unavailable_override ?? 0)) return 'Erst wieder in Dienst nehmen';
  if (status === 6) return null;
  if (current === 6) return 'Im Spiel außer Dienst';
  if (status === 1) return current === 2 || nearHome(vehicle) ? 'Steht am Standort' : null;
  if (status === 2) {
    if (assigned) return 'Ist einem Einsatz zugeordnet';
    return nearHome(vehicle) ? null : 'Steht nicht am Standort';
  }
  if (!assigned) return 'Ist keinem Einsatz zugeordnet';
  return current === 2 ? 'Ist nicht ausgerückt' : null;
}

function refusal(gameVehicleId: string): LogRow | undefined {
  return app.logs.find((row) => row.entity_id === gameVehicleId && row.message === 'Status abgelehnt');
}

/** Schickt den Status ins Spiel und meldet, wenn das Spiel ablehnt oder nicht antwortet. */
export async function setVehicleStatus(vehicle: Vehicle, status: SettableStatus): Promise<void> {
  const label = vehicle.name || vehicle.game_vehicle_id;
  const before = refusal(vehicle.game_vehicle_id)?.updated_at;
  await api('vehicles_set_status', { vehicle_id: vehicle.id, status });
  const deadline = Date.now() + ANSWER_TIMEOUT_MS;
  const timer = window.setInterval(() => {
    const row = refusal(vehicle.game_vehicle_id);
    const refused = row && row.updated_at !== before;
    const current = app.vehicles.find((item) => item.id === vehicle.id);
    if (current && !refused && Number(current.status) !== status && Date.now() < deadline) return;
    window.clearInterval(timer);
    if (refused) showNotice(row.long_message, 'error');
    else if (current && Number(current.status) !== status) showNotice(`Status ${status} für ${label} nicht übernommen: keine Antwort vom Spiel`, 'error');
  }, 500);
}
