import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeAnsweredSpeechRequests, notifySpeechRequests } from './notifications';
import { app } from './state.svelte';
import type { LogRow } from './types';

const page = window as { ipc?: unknown };
const row = (id: number, extra: Partial<LogRow> = {}): LogRow => ({
  id,
  type: 'vehicle',
  entity_id: `1_HLF_${id}`,
  event_id: null,
  message: 'Sprechwunsch',
  long_message: `1-HLF-${id} mit Sprechwunsch`,
  state: 'active',
  updated_at: '2026-12-28 12:00:00',
  ...extra,
});

let sent: Record<string, any>[];
const call = vi.fn(() => Promise.resolve());
const done = vi.fn(() => Promise.resolve());
const click = (tag: string, action: string) =>
  window.dispatchEvent(new CustomEvent('hub-toast', { detail: { tag, action } }));

beforeEach(() => {
  sent = [];
  page.ipc = { postMessage: (message: string) => sent.push(JSON.parse(message)) };
  vi.stubGlobal('Notification', { permission: 'granted' });
  vi.spyOn(document, 'hasFocus').mockReturnValue(false);
  app.desktopNotifications = true;
  app.sessionToken = 'demo';
  app.stateHealthy = true;
  app.lastSuccessfulSync = Date.now();
});

afterEach(() => {
  closeAnsweredSpeechRequests([]);
  delete page.ipc;
  app.sessionToken = '';
  app.desktopNotifications = false;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('Sprechwünsche als Windows-Meldung', () => {
  it('meldet jedes Fahrzeug einzeln und führt den Knopf genau einmal aus', () => {
    notifySpeechRequests([row(1), row(2), row(3, { acknowledged: 1 })], { call, done });
    expect(sent.map((message) => message.notify.tag)).toEqual(['speech-1', 'speech-2']);
    expect(sent[0].notify.actions.map((action: { id: string }) => action.id)).toEqual(['call', 'done']);

    click('speech-1', 'call');
    click('speech-1', 'call');
    click('speech-2', 'done');
    expect(call).toHaveBeenCalledExactlyOnceWith(1);
    expect(done).toHaveBeenCalledExactlyOnceWith(2);
    expect(sent.some((message) => message.focus)).toBe(false);
  });

  it('holt bei einem Klick auf die Meldung nur das Fenster nach vorn', () => {
    notifySpeechRequests([row(1)], { call, done });
    click('speech-1', '');
    expect(sent.at(-1)).toEqual({ focus: true });
    expect(call).not.toHaveBeenCalled();
    expect(done).not.toHaveBeenCalled();
  });

  it('nimmt die Meldung zurück, sobald der Sprechwunsch beantwortet ist', () => {
    notifySpeechRequests([row(1), row(2)], { call, done });
    closeAnsweredSpeechRequests([row(1), row(2)]);
    expect(sent).toHaveLength(2);
    closeAnsweredSpeechRequests([row(1, { acknowledged: true }), row(2)]);
    expect(sent.slice(2)).toEqual([{ unnotify: 'speech-1' }]);
  });

  it('lässt ohne Schreibrecht die Knöpfe weg', () => {
    app.stateHealthy = false;
    notifySpeechRequests([row(1)], { call, done });
    expect(sent[0].notify.actions).toEqual([]);
  });
});
