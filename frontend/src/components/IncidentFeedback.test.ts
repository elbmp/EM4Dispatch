import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ api: vi.fn(), refreshState: vi.fn() }));
vi.mock('../lib/api', () => ({ api: mocks.api }));
vi.mock('../lib/polling', () => ({ refreshState: mocks.refreshState }));

import { app } from '../lib/state.svelte';
import type { Vehicle } from '../lib/types';
import IncidentFeedback from './IncidentFeedback.svelte';

function vehicle(id: number, name: string, type: string, status: number): Vehicle {
  return { id, game_vehicle_id: name.replaceAll('-', '_'), name, type, modes: null, x: 0, y: 0, status, assigned_player_id: null };
}

const row = (id: number, content: string, extra = {}) => ({ id, event_id: 9, content, source: null, is_system: 0, pinned: 0, edited_at: null, created_at: `2027-01-02 15:0${id}:00`, ...extra });
let stored: ReturnType<typeof row>[];

beforeEach(() => {
  app.sessionToken = 'test';
  app.stateHealthy = true;
  app.connected = true;
  app.lastSuccessfulSync = Date.now();
  app.logs = [];
  app.vehicles = [vehicle(1, '1-HLF-1', 'HLF', 4), vehicle(2, '2-HLF-1', 'HLF', 4)];
  app.assignments = [{ event_id: 9, vehicle_id: 1 }];
  stored = [row(1, 'Lage erkundet'), row(2, 'Kräfte reichen aus')];
  mocks.api.mockReset().mockImplementation(async (action: string, data: Record<string, unknown>) => {
    if (action === 'events_get_feedback') return { feedback: stored };
    if (action === 'events_add_feedback') return { feedback: row(3, String(data.content), { source: data.vehicle_id ? '1-HLF-1' : null }) };
    if (action === 'events_update_feedback') return { feedback: { ...stored.find((item) => item.id === data.id)!, ...data, edited_at: data.content ? '2027-01-02 15:09:00' : null } };
    return { ok: true };
  });
});
afterEach(() => cleanup());

const texts = () => [...document.querySelectorAll('.timeline-content')].map((node) => node.textContent?.trim());

describe('Rückmeldungen', () => {
  it('sendet mit Enter und macht mit Umschalt+Enter eine neue Zeile', async () => {
    const user = userEvent.setup();
    render(IncidentFeedback, { eventId: 9 });
    const input = screen.getByLabelText<HTMLTextAreaElement>('Rückmeldung');
    await user.type(input, 'Zeile 1{Shift>}{Enter}{/Shift}Zeile 2');
    expect(input.value).toBe('Zeile 1\nZeile 2');
    await user.type(input, '{Enter}');
    expect(mocks.api).toHaveBeenCalledWith('events_add_feedback', { event_id: 9, content: 'Zeile 1\nZeile 2' });
    await waitFor(() => expect(input.value).toBe(''));
  });

  it('schickt fertige Texte für das gewählte Fahrzeug und lässt Getipptes stehen', async () => {
    const user = userEvent.setup();
    render(IncidentFeedback, { eventId: 9 });
    await user.type(screen.getByLabelText('Rückmeldung'), 'angefangen');
    const from = screen.getByLabelText<HTMLSelectElement>('Rückmeldung von');
    expect(Array.from(from.options, (option) => option.textContent)).toEqual(['Leitstelle', '1-HLF-1']);
    await user.selectOptions(from, '1-HLF-1');
    await user.click(screen.getByRole('button', { name: 'Feuer aus' }));
    expect(mocks.api).toHaveBeenCalledWith('events_add_feedback', { event_id: 9, content: 'Feuer aus', vehicle_id: 1 });
    await waitFor(() => expect(texts()[0]).toBe('1-HLF-1Feuer aus'));
    expect(screen.getByLabelText<HTMLTextAreaElement>('Rückmeldung').value).toBe('angefangen');
  });

  it('ändert, heftet an und löscht erst nach Rückfrage', async () => {
    const user = userEvent.setup();
    render(IncidentFeedback, { eventId: 9 });
    await waitFor(() => expect(texts()).toEqual(['Kräfte reichen aus', 'Lage erkundet']));

    await user.click(screen.getAllByRole('button', { name: 'Oben anheften' })[1]);
    await waitFor(() => expect(texts()).toEqual(['Lage erkundet', 'Kräfte reichen aus']));

    await user.click(screen.getAllByRole('button', { name: 'Rückmeldung ändern' })[1]);
    const edit = screen.getByRole('textbox', { name: 'Rückmeldung ändern' });
    await user.clear(edit);
    await user.type(edit, 'Kräfte reichen nicht{Enter}');
    expect(mocks.api).toHaveBeenCalledWith('events_update_feedback', { event_id: 9, id: 2, content: 'Kräfte reichen nicht' });

    await user.click(screen.getAllByRole('button', { name: 'Rückmeldung löschen' })[0]);
    expect(mocks.api.mock.calls.some(([action]) => action === 'events_delete_feedback')).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Löschen' }));
    expect(mocks.api).toHaveBeenCalledWith('events_delete_feedback', { event_id: 9, id: 1 });
  });

  it('filtert auf eigene Meldungen', async () => {
    stored = [...stored, row(4, 'Einsatzleiter FW automatisch bestimmt: 1-HLF-1', { is_system: 1 })];
    render(IncidentFeedback, { eventId: 9 });
    await waitFor(() => expect(texts()).toHaveLength(3));
    await fireEvent.click(screen.getByRole('button', { name: /^Eigene/ }));
    expect(texts()).toEqual(['Kräfte reichen aus', 'Lage erkundet']);
  });
});
