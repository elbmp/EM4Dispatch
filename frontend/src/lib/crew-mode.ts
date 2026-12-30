import { defaultMode, vehicleDisplayName } from './classify';
import type { Assignment, Vehicle } from './types';

// Wer mit wem die Springer teilt, wie TakeSpringer in FOXBFE.script der Mod.
// Der RW braucht für den Angriffstrupp alle vier, die Taucher des GW-W sind der Wassertrupp des HLF.
const SHARED_CREW: Record<string, { crew: string; partners: string[] }> = {
  '2_RW_1': { crew: 'Die Springer', partners: ['2_TLF_1', '2_RTW_5'] },
  '3_GWW_1': { crew: 'Die Taucher', partners: ['3_HLF_1'] },
};
// Diese beiden stehen ohne erhöhte Alarmstufe in Status 6. Sind sie frei, gilt das Teilen nicht.
const RESERVE = ['2_ITW_9', '41_RTW_9'];

const idOf = (vehicle: Vehicle): string => vehicle.game_vehicle_id.toUpperCase();

/** Warum das Spiel diesen Ausrückmodus gerade nicht annimmt, leer wenn er geht. */
export function modeBlocker(vehicle: Vehicle, mode: string, vehicles: Vehicle[], assignments: Assignment[]): string {
  const shared = SHARED_CREW[idOf(vehicle)];
  if (!shared) return '';
  if (Number(vehicle.status) !== 2) return 'Unterwegs, die Besatzung bleibt wie beim Ausrücken';
  if (!mode.startsWith('Mit ')) return '';

  const reserve = vehicles.filter((item) => RESERVE.includes(idOf(item)));
  if (!reserve.length || reserve.some((item) => Number(item.status) !== 6)) return '';

  const eventsOf = (id: number) => assignments.filter((item) => Number(item.vehicle_id) === id).map((item) => Number(item.event_id));
  const taken = vehicles.find((item) => {
    if (!shared.partners.includes(idOf(item)) || [2, 6].includes(Number(item.status))) return false;
    // Fuhren HLF und GW-W zum selben Einsatz, saßen die Taucher im GW-W und sind mit ihm zurück.
    const together = idOf(vehicle) === '3_GWW_1' && eventsOf(item.id).some((id) => eventsOf(vehicle.id).includes(id));
    return !together;
  });
  return taken ? `${shared.crew} sind mit ${vehicleDisplayName(taken)} unterwegs` : '';
}

/** Die Wahl des Disponenten, oder was davon noch geht. Leer: Das Fahrzeug fährt, wie es besetzt ist. */
export function possibleMode(vehicle: Vehicle, wished: string | undefined, blocker: (mode: string) => string, remembered?: string): string {
  const preferred = wished ?? defaultMode(vehicle, remembered);
  if (!blocker(preferred)) return preferred;
  return vehicle.modes?.split(',').find((mode) => !blocker(mode)) ?? '';
}
