import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app, resetSessionData } from '../lib/state.svelte';
import HospitalAssignmentModal from './HospitalAssignmentModal.svelte';

const mocks = vi.hoisted(() => ({ api: vi.fn(), refreshState: vi.fn() }));

vi.mock('../lib/api', () => ({ api: mocks.api }));
vi.mock('../lib/polling', () => ({ refreshState: mocks.refreshState }));

beforeEach(() => {
  resetSessionData();
  app.sessionToken = 'demo';
  app.stateHealthy = true;
  app.lastSuccessfulSync = Date.now();
  app.vehicles = [{ id: 1, game_vehicle_id: '72_RTW_1', name: '72-RTW-1', type: 'RTW', modes: null, x: 0, y: 0, status: 7, assigned_player_id: null }];
  app.hospitals = [
    { id: 2, name: 'Hanseklinik', x: 3000, y: 4000, ward_total: 10, ward_available: 5, icu_total: 4, icu_available: 2 },
    { id: 3, name: 'Uniklinik', x: 10000, y: 0, ward_total: 12, ward_available: 6, icu_total: 6, icu_available: 3 },
  ];
  app.hospitalReservations = [{
    id: 9,
    vehicle_id: 1,
    hospital_id: 2,
    bed_type: 'ward',
    status: 'reserved',
    created_at: '2026-08-09 12:00:00',
    updated_at: '2026-08-09 12:00:00',
    arrived_at: null,
    game_vehicle_id: '72_RTW_1',
    vehicle_name: '72-RTW-1',
    hospital_name: 'Hanseklinik',
  }];
  app.hospitalAssignmentVehicleId = 1;
  mocks.api.mockResolvedValue({ ok: true });
});

afterEach(() => cleanup());

describe('Klinikzuweisung', () => {
  it('rechnet in Elbstadt zur Klinik außerhalb der Karte über die Straße', () => {
    app.mapBounds = { min_x: -16384, min_y: -16384, max_x: 16384, max_y: 16384 };
    app.routing = {
      meters_per_world_unit: 0.1,
      nodes: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 0, y: -5952 }, { id: 'c', x: 16173, y: -5952 }],
      edges: [{ id: 'ab', from: 'a', to: 'b', kind: 'road' }, { id: 'bc', from: 'b', to: 'c', kind: 'road' }],
    };
    app.hospitals = [{ id: 4, name: 'Krankenhaus Lichtenau', x: 26173, y: -5952, ward_total: 12, ward_available: 6, icu_total: 6, icu_available: 3 }];
    app.modId = 'AUBMP';
    render(HospitalAssignmentModal);
    expect(screen.getByText('2,7 km · Luftlinie (Fallback)')).toBeTruthy();
    cleanup();
    app.modId = 'AUBPlus';
    render(HospitalAssignmentModal);
    expect(screen.getByText('3,2 km · Straße')).toBeTruthy();
  });

  it('sortiert nach Entfernung und hebt die nächste Klinik mit freiem Bett hervor, nicht die volle', () => {
    app.hospitals = [
      { id: 3, name: 'Uniklinik', x: 10000, y: 0, ward_total: 12, ward_available: 6, icu_total: 6, icu_available: 3 },
      { id: 4, name: 'Hansenstift', x: 1000, y: 0, ward_total: 8, ward_available: 0, icu_total: 4, icu_available: 0 },
      { id: 2, name: 'Hanseklinik', x: 3000, y: 4000, ward_total: 10, ward_available: 5, icu_total: 4, icu_available: 2 },
    ];
    const { container } = render(HospitalAssignmentModal);

    const rows = [...container.querySelectorAll('.hospital-row')];
    expect(rows.map((row) => row.querySelector('strong')?.textContent)).toEqual(['Hanseklinik', 'Uniklinik', 'Hansenstift']);
    expect(rows.map((row) => row.classList.contains('nearest'))).toEqual([true, false, false]);
    expect(rows[0].textContent).toContain('500 m · Luftlinie (Fallback)');
    expect(rows[2].textContent).toContain('voll belegt');
  });

  it('behält die Reihenfolge, wenn eine Klinik währenddessen voll wird', async () => {
    const { container } = render(HospitalAssignmentModal);
    app.hospitals = app.hospitals.map((hospital) => (hospital.id === 2 ? { ...hospital, ward_available: 0, icu_available: 0 } : hospital));
    await tick();

    const rows = [...container.querySelectorAll('.hospital-row')];
    expect(rows.map((row) => row.querySelector('strong')?.textContent)).toEqual(['Hanseklinik', 'Uniklinik']);
    expect(rows.map((row) => row.classList.contains('nearest'))).toEqual([false, true]);
  });

  it('bietet bei vollem Normalbereich das Intensivbett an, aber nie umgekehrt', async () => {
    const user = userEvent.setup();
    app.hospitals = [
      { id: 2, name: 'Hanseklinik', x: 3000, y: 4000, ward_total: 10, ward_available: 0, icu_total: 4, icu_available: 2 },
      { id: 3, name: 'Uniklinik', x: 10000, y: 0, ward_total: 12, ward_available: 6, icu_total: 6, icu_available: 0 },
      { id: 4, name: 'Krankenhaus Berg', x: 0, y: 9000, ward_total: 16, ward_available: 0, icu_total: 6, icu_available: 0 },
    ];
    app.hospitalReservations = [];
    render(HospitalAssignmentModal);

    const bed = (hospital: string, label: string) =>
      within(screen.getByText(hospital).closest('.hospital-row') as HTMLElement).getByRole('button', { name: new RegExp(label) });
    const hanseWard = bed('Hanseklinik', 'Normal');
    expect(hanseWard.hasAttribute('disabled')).toBe(false);
    expect(hanseWard.textContent).toContain('auf Intensiv');
    expect(bed('Uniklinik', 'Intensiv').hasAttribute('disabled')).toBe(true);
    expect(bed('Krankenhaus Berg', 'Normal').hasAttribute('disabled')).toBe(true);

    await user.click(hanseWard);
    await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('hospital_reservation_set', { vehicle_id: 1, hospital_id: 2, bed_type: 'ward' }));
  });

  it('kann eine bestehende Zuweisung nachträglich aufheben', async () => {
    const user = userEvent.setup();
    render(HospitalAssignmentModal);

    expect(screen.getByRole('heading', { name: 'Klinik für 72-RTW-1' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Zuweisung aufheben' }));

    await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('hospital_reservation_clear', { vehicle_id: 1 }));
  });
});
