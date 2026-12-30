import { isElbstadt } from './mod-brand';
import type { ClockTime, Vehicle } from './types';

// Das Spiel meldet das Wetter nicht. Christoph 84 setzt es aber nur bei Unwetter auf Status 6, Christoph 82
// auch von 19 bis 6 Uhr. Steht ein Hubschrauber von Hand auf Status 6, zählt sein Status im Spiel.
export function groundedHelicopters(modId: string | null, vehicles: Vehicle[], clock: ClockTime | null): Vehicle[] {
  if (!isElbstadt(modId)) return [];
  const hour = Number(clock?.time_hours ?? 0);
  const day = hour >= 6 && hour <= 18;
  const grounded = vehicles.filter((v) => /^Christoph_8[24]$/i.test(v.game_vehicle_id) && Number(v.game_status ?? v.status) === 6);
  return grounded.some((v) => day || v.game_vehicle_id.endsWith('84')) ? grounded : [];
}
