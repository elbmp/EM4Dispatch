import { describe, expect, it } from 'vitest';
import type { Vehicle } from './types';
import { groundedHelicopters } from './weather';

const heli = (id: string, status: number, game_status = status): Vehicle => ({
  id: Number(id), game_vehicle_id: `Christoph_${id}`, name: `Christoph ${id}`, type: 'RTH', modes: null, x: 0, y: 0, status, game_status, assigned_player_id: null,
});
const at = (hours: number) => ({ time_hours: hours, time_minutes: 0 });
const names = (vehicles: Vehicle[], hours: number, mod = 'AUBPlus') => groundedHelicopters(mod, vehicles, at(hours)).map((v) => v.name);

describe('Unwetter', () => {
  it('erkennt es an den Hubschraubern', () => {
    expect(names([heli('82', 6), heli('84', 6)], 12)).toEqual(['Christoph 82', 'Christoph 84']);
    expect(names([heli('82', 6), heli('84', 4)], 18)).toEqual(['Christoph 82']);
    expect(names([heli('82', 2), heli('84', 2)], 12)).toEqual([]);
  });

  it('hält Nachtruhe und Außerdienststellung nicht für Unwetter', () => {
    expect(names([heli('82', 6), heli('84', 2)], 22)).toEqual([]);
    expect(names([heli('82', 6), heli('84', 6)], 22)).toEqual(['Christoph 82', 'Christoph 84']);
    expect(names([heli('84', 6, 2)], 12)).toEqual([]);
  });

  it('gilt nur für Elbstadt', () => {
    expect(names([heli('84', 6)], 12, 'AUBMP')).toEqual([]);
  });
});
