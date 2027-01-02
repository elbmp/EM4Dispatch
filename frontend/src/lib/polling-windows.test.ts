import { afterEach, expect, it, vi } from 'vitest';
import { app } from './state.svelte';

const apiGet = vi.hoisted(() => vi.fn());
vi.mock('./api', () => ({ api: vi.fn().mockResolvedValue({ ok: true }), apiGet, fetchMapImage: vi.fn() }));
vi.mock('./sounds', () => ({
  getSoundAlertConfig: () => ({ unassignedVehicleStatuses: [], unassignedVehicleExceptions: [], vehicleCTimeoutOverrides: {} }),
  playPhone: vi.fn(),
  playSoundCue: vi.fn(),
  playSoundCues: vi.fn(),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('gibt Funk und Zustand des Spiels an ein zweites Fenster weiter', async () => {
  vi.useFakeTimers();
  const sent: { type: string; rows?: unknown[]; adapter?: unknown }[] = [];
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      addEventListener() {}
      // Der echte Kanal klont und wirft bei einem Svelte-Proxy.
      postMessage(message: (typeof sent)[number]) {
        sent.push(structuredClone(message));
      }
    },
  );
  const speechRequest = {
    id: 30,
    type: 'vehicle',
    entity_id: '2_HLF_1',
    event_id: null,
    message: 'Sprechwunsch',
    long_message: 'FW ELB 02 48 01 mit Sprechwunsch',
    state: 'active',
    updated_at: '2027-01-02 15:23:00',
  };
  apiGet.mockImplementation(async (action: string) => {
    if (action !== 'logs') throw new Error('offline');
    return { logs: [speechRequest], adapter: { game: true, round: true, version: '2.16.13', age: 0, game_features: { commands: [98, 99] } } };
  });
  const { pollingSnapshot, pollLogs, startPolling, switchSession } = await import('./polling');
  startPolling();
  await switchSession('../backend/api.php', 'demo', '');
  await pollLogs();

  expect(app.logError).toBe('');
  expect(app.logsHealthy).toBe(true);
  expect(sent.filter((message) => message.type === 'logs').at(-1)).toMatchObject({ rows: [{ id: 30 }], adapter: { commands: [98, 99] } });
  expect(structuredClone(pollingSnapshot()).adapter).toMatchObject({ commands: [98, 99] });
});
