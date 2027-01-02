import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app, resetSessionData } from '../lib/state.svelte';
import SpeechRequestsPanel from './SpeechRequestsPanel.svelte';

const mocks = vi.hoisted(() => ({ acknowledgeLog: vi.fn(), dismissLog: vi.fn() }));
vi.mock('../lib/polling', () => ({
  acknowledgeLog: mocks.acknowledgeLog,
  dismissLog: mocks.dismissLog,
}));

beforeEach(() => {
  vi.useFakeTimers();
  resetSessionData();
  app.sessionToken = '758c';
  app.mapFollowsEvent = true;
  app.stateHealthy = true;
  app.lastSuccessfulSync = Date.now();
  app.vehicles = [
    {
      id: 4,
      game_vehicle_id: '4_RTW_B',
      name: '4-RTW-B',
      type: 'RTW',
      modes: null,
      x: 0,
      y: 0,
      status: 5,
      assigned_player_id: null,
    },
  ];
  app.events = [
    { id: 1030, game_event_id: '30', name: 'Verkehrsunfall', x: 0, y: 0, status: 'active', created_by: 'game' },
  ];
  app.assignments = [{ event_id: 1030, vehicle_id: 4 }];
  app.logs = [
    {
      id: 21,
      occurrence_id: 101,
      type: 'vehicle',
      entity_id: '4_RTW_B',
      event_id: 1030,
      message: 'Sprechwunsch',
      long_message: 'Rettung Auenburg 4-RTW-B mit Sprechwunsch',
      state: 'active',
      acknowledged: false,
      created_at: '2026-08-10 10:00:00',
      updated_at: '2026-08-10 10:00:00',
    },
  ];
  mocks.acknowledgeLog.mockReset().mockResolvedValue(undefined);
  mocks.dismissLog.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Sprechwunsch-Kacheln', () => {
  it('kennzeichnet einen neuen Sprechwunsch als unbearbeitet', () => {
    render(SpeechRequestsPanel);

    expect(screen.getByText('4-RTW-B').closest('button')?.classList.contains('alert')).toBe(true);
    expect(screen.queryByText('Verkehrsunfall')).toBeNull();
  });

  it('öffnet und bestätigt einen Sprechwunsch mit einfachem Klick', async () => {
    render(SpeechRequestsPanel);

    await fireEvent.click(screen.getByText('4-RTW-B'));
    await vi.advanceTimersByTimeAsync(220);

    expect(app.assignEvent?.id).toBe(1030);
    expect(app.highlightedVehicleId).toBe(4);
    expect(app.focusPoint).toMatchObject({ x: 0, y: 0 });
    expect(mocks.acknowledgeLog).toHaveBeenCalledWith(21);
  });

  it('fokussiert auch einen Sprechwunsch ohne Einsatzbezug auf der Karte', async () => {
    app.assignments = [];
    app.logs = [{ ...app.logs[0], event_id: null }];
    render(SpeechRequestsPanel);

    await fireEvent.click(screen.getByText('4-RTW-B'));
    await vi.advanceTimersByTimeAsync(220);

    expect(app.assignEvent).toBeNull();
    expect(app.highlightedVehicleId).toBe(4);
    expect(app.focusPoint).toMatchObject({ x: 0, y: 0 });
  });

  it('lässt die Karte bei ausgeschaltetem Springen stehen', async () => {
    app.mapFollowsEvent = false;
    render(SpeechRequestsPanel);

    await fireEvent.click(screen.getByText('4-RTW-B'));
    await vi.advanceTimersByTimeAsync(220);

    expect(app.assignEvent?.id).toBe(1030);
    expect(app.highlightedVehicleId).toBe(4);
    expect(mocks.acknowledgeLog).toHaveBeenCalledWith(21);
    expect(app.focusPoint).toBeNull();
  });

  it('erledigt einen Sprechwunsch mit Doppelklick', async () => {
    render(SpeechRequestsPanel);

    await fireEvent.dblClick(screen.getByText('4-RTW-B'));

    expect(app.assignEvent?.id).toBe(1030);
    expect(mocks.dismissLog).toHaveBeenCalledWith(21);
    expect(mocks.acknowledgeLog).not.toHaveBeenCalled();
  });

  it('zeigt die Klinikzuweisung im Rechtsklick-Menü', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    render(SpeechRequestsPanel);

    await fireEvent.contextMenu(screen.getByText('4-RTW-B'), { clientX: 100, clientY: 100 });
    await user.click(screen.getByRole('menuitem', { name: 'Klinik zuweisen' }));

    await waitFor(() => expect(app.hospitalAssignmentVehicleId).toBe(4));
  });

  it('zentriert beim ausdrücklichen Öffnen des Einsatzes auf den Einsatzort', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    render(SpeechRequestsPanel);

    await fireEvent.contextMenu(screen.getByText('4-RTW-B'), { clientX: 100, clientY: 100 });
    await user.click(screen.getByRole('menuitem', { name: 'Einsatz öffnen' }));

    expect(app.focusPoint).toMatchObject({ x: 0, y: 0 });
    expect(app.highlightedVehicleId).toBeNull();
  });

  it('hebt Status 0 als eigene Kachel hervor, ohne Zusatzzeichen am Fahrzeug', () => {
    app.logs = [{ ...app.logs[0], meta: '{"priority":"urgent"}' }];
    render(SpeechRequestsPanel);
    const tile = screen.getByRole('button', { name: /^Status 0, 4-RTW-B/ });
    expect(tile.classList.contains('urgent')).toBe(true);
    expect(tile.querySelector('.tile-name')?.textContent?.trim()).toBe('4-RTW-B');
  });

  it('unterscheidet Anrufe von Sprechwünschen und blinkt nach der Sprechaufforderung nicht mehr', () => {
    app.logs = [{ ...app.logs[0], acknowledged: true, meta: '{"priority":"call"}' }];
    render(SpeechRequestsPanel);
    const tile = screen.getByRole('button', { name: /^Anruf, 4-RTW-B/ });
    expect(tile.classList.contains('call')).toBe(true);
    expect(tile.classList.contains('alert')).toBe(false);
    expect(tile.textContent).toContain('ANRUF');
  });
});
