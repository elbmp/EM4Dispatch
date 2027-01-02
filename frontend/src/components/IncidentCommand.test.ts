import { cleanup, render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ api: vi.fn(), refreshState: vi.fn() }));
vi.mock('../lib/api', () => ({ api: mocks.api }));
vi.mock('../lib/polling', () => ({ refreshState: mocks.refreshState }));

import { app } from '../lib/state.svelte';
import type { Vehicle } from '../lib/types';
import IncidentCommand from './IncidentCommand.svelte';

function vehicle(id: number, name: string, type: string, status: number): Vehicle {
  return { id, game_vehicle_id: name.replaceAll('-', '_'), name, type, modes: null, x: 0, y: 0, status, assigned_player_id: null };
}

beforeEach(() => {
  app.sessionToken = 'test';
  app.stateHealthy = true;
  app.connected = true;
  app.lastSuccessfulSync = Date.now();
  app.vehicles = [vehicle(1, '1-HLF-1', 'HLF', 4), vehicle(2, '1-ELW-1', 'ELW', 3), vehicle(3, '1-RTW-A', 'RTW', 4), vehicle(4, '1-DLK-1', 'DLK', 1)];
  app.assignments = [
    { event_id: 9, vehicle_id: 1, leader_role: 'fire', leader_source: 'manual' },
    { event_id: 9, vehicle_id: 2 },
    { event_id: 9, vehicle_id: 3 },
    { event_id: 9, vehicle_id: 4 },
  ];
  mocks.api.mockReset().mockResolvedValue({ ok: true });
  mocks.refreshState.mockReset().mockResolvedValue(undefined);
});
afterEach(() => cleanup());

const options = (label: string) => Array.from(screen.getByLabelText<HTMLSelectElement>(label).options, (option) => option.textContent);

describe('Einsatzleitung', () => {
  it('bietet nur passende Fahrzeuge in Status 3 und 4 an', () => {
    render(IncidentCommand, { eventId: 9 });
    expect(options('Einsatzleiter FW')).toEqual(['1-HLF-1', '1-ELW-1', 'Automatisch bestimmen']);
    expect(options('Einsatzleiter RD')).toEqual(['wählen', '1-RTW-A']);
  });

  it('setzt einen anderen Einsatzleiter und gibt die Rolle wieder an die Automatik', async () => {
    const user = userEvent.setup();
    render(IncidentCommand, { eventId: 9 });
    await user.selectOptions(screen.getByLabelText('Einsatzleiter FW'), '1-ELW-1');
    expect(mocks.api).toHaveBeenLastCalledWith('events_set_leader', { event_id: 9, vehicle_id: 2, role: 'fire' });
    await user.selectOptions(screen.getByLabelText('Einsatzleiter FW'), 'Automatisch bestimmen');
    expect(mocks.api).toHaveBeenLastCalledWith('events_set_leader', { event_id: 9, vehicle_id: null, role: 'fire' });
  });

  it('springt nach einer Absage des Servers auf den alten Einsatzleiter zurück', async () => {
    mocks.api.mockRejectedValue(new Error('Ein Einsatzleiter muss Status 3 oder 4 haben.'));
    render(IncidentCommand, { eventId: 9 });
    const select = screen.getByLabelText<HTMLSelectElement>('Einsatzleiter FW');
    await userEvent.setup().selectOptions(select, '1-ELW-1');
    expect(select.value).toBe('1');
  });
});
