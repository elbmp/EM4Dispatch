import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setVehicleStatus, statusBlocker } from './set-status';
import { app, resetSessionData } from './state.svelte';
import type { Vehicle } from './types';

vi.mock('./api', () => ({ api: vi.fn().mockResolvedValue({ ok: true }) }));

const vehicle = (extra: Partial<Vehicle> = {}): Vehicle => ({
  id: 1, game_vehicle_id: '1_RTW_1', name: '01-83-01', type: 'RTW', modes: null, x: 5000, y: 0, status: 4, assigned_player_id: null, home_x: 0, home_y: 0, ...extra,
});

describe('Status von Hand', () => {
  it('lässt Status 2 nur ohne Einsatz und am Standort zu', () => {
    expect(statusBlocker(vehicle({ x: 100 }), 2, false)).toBeNull();
    expect(statusBlocker(vehicle({ x: 100 }), 2, true)).toBe('Ist einem Einsatz zugeordnet');
    expect(statusBlocker(vehicle(), 2, false)).toBe('Steht nicht am Standort');
    expect(statusBlocker(vehicle({ home_x: null }), 2, false)).toBe('Steht nicht am Standort');
  });

  it('nennt bei den übrigen Status den Grund', () => {
    expect(statusBlocker(vehicle(), 1, true)).toBeNull();
    expect(statusBlocker(vehicle({ x: 100 }), 1, false)).toBe('Steht am Standort');
    expect(statusBlocker(vehicle({ status: 1 }), 4, false)).toBe('Ist keinem Einsatz zugeordnet');
    expect(statusBlocker(vehicle(), 3, true)).toBeNull();
    expect(statusBlocker(vehicle(), 4, true)).toBe('Aktueller Status');
    expect(statusBlocker(vehicle({ status: 2 }), 6, false)).toBeNull();
    expect(statusBlocker(vehicle({ status: 6, unavailable_override: 2 }), 1, false)).toBe('Erst wieder in Dienst nehmen');
  });
});

describe('Antwort des Spiels', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetSessionData();
    app.notices = [];
    app.vehicles = [vehicle()];
  });
  afterEach(() => vi.useRealTimers());

  const refused = (updated_at: string) => ({
    id: 9, type: 'vehicle' as const, entity_id: '1_RTW_1', event_id: null, message: 'Status abgelehnt',
    long_message: 'Status 1 für 01-83-01 nicht übernommen: Patient an Bord', state: 'disabled' as const, updated_at,
  });

  it('zeigt den Grund, aber keine alte Ablehnung', async () => {
    app.logs = [refused('12:00:00')];
    await setVehicleStatus(vehicle(), 1);
    vi.advanceTimersByTime(2000);
    expect(app.notices).toHaveLength(0);
    app.logs = [refused('12:00:05')];
    vi.advanceTimersByTime(500);
    expect(app.notices.at(-1)).toMatchObject({ kind: 'error', message: 'Status 1 für 01-83-01 nicht übernommen: Patient an Bord' });
  });

  it('bleibt still, wenn der Status kommt, und meldet eine fehlende Antwort', async () => {
    await setVehicleStatus(vehicle(), 1);
    app.vehicles = [vehicle({ status: 1 })];
    vi.advanceTimersByTime(30_000);
    expect(app.notices).toHaveLength(0);
    await setVehicleStatus(vehicle(), 3);
    vi.advanceTimersByTime(21_000);
    expect(app.notices.at(-1)?.message).toContain('keine Antwort vom Spiel');
  });
});
