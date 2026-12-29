import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REASSIGN_DRAG_TYPE } from '../lib/reassign';
import { app, resetSessionData } from '../lib/state.svelte';
import type { EventItem } from '../lib/types';
import EventsPanel from './EventsPanel.svelte';
import ReassignModal from './ReassignModal.svelte';

const mocks = vi.hoisted(() => ({ api: vi.fn(), refreshState: vi.fn() }));

vi.mock('../lib/api', () => ({ api: mocks.api }));
vi.mock('../lib/polling', () => ({ refreshState: mocks.refreshState }));

const event = (id: number, name: string, x: number): EventItem => ({ id, game_event_id: String(id), name, x, y: 0, status: 'active', created_by: 'game' });

beforeEach(() => {
  mocks.api.mockReset().mockResolvedValue({ ok: true });
  mocks.refreshState.mockReset();
  resetSessionData();
  app.sessionToken = 'demo';
  app.stateHealthy = true;
  app.connected = true;
  app.lastSuccessfulSync = Date.now();
  app.modId = 'ELBMP';
  app.vehicles = [{ id: 1, game_vehicle_id: '1_HLF_1', name: '01/48-01', type: '1', modes: null, x: 0, y: 0, status: 4, assigned_player_id: null }];
  app.events = [event(41, 'Wohnungsbrand', 0), event(42, 'Verkehrsunfall', 9000), event(43, 'Ölspur', 500), event(44, 'Atemnot', 4000)];
  app.assignments = [{ event_id: 41, vehicle_id: 1 }];
  app.reassignVehicleId = 1;
});

afterEach(() => cleanup());

describe('Fahrzeug umbuchen', () => {
  it('zeigt die anderen Einsätze, den nächsten zuerst', () => {
    render(ReassignModal);
    expect(screen.getAllByRole('option').map((option) => option.querySelector('strong')?.textContent)).toEqual(['Ölspur', 'Atemnot', 'Verkehrsunfall']);
    expect(screen.getByText('Bisher: Wohnungsbrand')).toBeTruthy();
  });

  it('sucht und ordnet mit Enter zu', async () => {
    const user = userEvent.setup();
    render(ReassignModal);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('combobox')));
    await user.keyboard('verkehr{Enter}');
    expect(mocks.api).toHaveBeenCalledExactlyOnceWith('events_reassign', { vehicle_id: 1, event_id: 42 });
    expect(app.reassignVehicleId).toBeNull();
  });

  it('wählt mit den Pfeiltasten', async () => {
    const user = userEvent.setup();
    render(ReassignModal);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('combobox')));
    await user.keyboard('{ArrowDown}{Enter}');
    expect(mocks.api).toHaveBeenCalledWith('events_reassign', { vehicle_id: 1, event_id: 44 });
  });

  it('bleibt bei einem Fehler offen und nennt ihn', async () => {
    const user = userEvent.setup();
    mocks.api.mockRejectedValue(new Error('Der ausgewählte Einsatz ist nicht mehr aktiv.'));
    render(ReassignModal);
    await user.click(screen.getByRole('option', { name: /Ölspur/ }));
    expect((await screen.findByRole('alert')).textContent).toBe('Der ausgewählte Einsatz ist nicht mehr aktiv.');
    expect(app.reassignVehicleId).toBe(1);
  });

  it('nimmt ein gezogenes Fahrzeug an der Einsatzkarte an, aber nicht am eigenen Einsatz', async () => {
    render(EventsPanel);
    const row = (name: string) => screen.getByText(name).closest('.row')!;
    const dataTransfer = { types: [REASSIGN_DRAG_TYPE], getData: () => '1', dropEffect: '' };

    expect(await fireEvent.dragOver(row('Ölspur'), { dataTransfer })).toBe(false);
    expect(await fireEvent.dragOver(row('Ölspur'), { dataTransfer: { types: ['application/x-aublst-vehicle'] } })).toBe(true);
    await fireEvent.drop(row('Wohnungsbrand'), { dataTransfer });
    expect(mocks.api).not.toHaveBeenCalled();
    await fireEvent.drop(row('Ölspur'), { dataTransfer });
    await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('events_reassign', { vehicle_id: 1, event_id: 43 }));
  });
});
