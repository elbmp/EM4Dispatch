import { isHospitalTransportUnit } from './classify';
import { app } from './state.svelte';
import type { HospitalReservation, Vehicle } from './types';

// Meldet die Mod diesen Code, nimmt auch Christoph Elbstadt eine Klinik an. Christoph 112 fliegt immer nach Lichtenau.
const RTH_HOSPITAL_FEATURE = 509;

export function canAssignHospital(vehicle: Vehicle): boolean {
  if (vehicle.game_vehicle_id === 'Christoph_82') return Boolean(app.adapter?.commands?.includes(RTH_HOSPITAL_FEATURE));
  return vehicle.game_vehicle_id !== 'Christoph_84' && isHospitalTransportUnit(vehicle);
}

export function reservationAffectsCapacity(reservation: HospitalReservation, vehicles: Vehicle[]): boolean {
  if (reservation.status === 'reserved') return true;
  if (reservation.status !== 'arrived') return false;
  return Number(vehicles.find((vehicle) => vehicle.id === reservation.vehicle_id)?.status) === 8;
}
