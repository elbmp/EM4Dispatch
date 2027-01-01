import { eventNumber } from './event-number';
import { focusWindow, inHub, tellHub } from './hub';
import { modBrand } from './mod-brand';
import { buildSpeechRequestEntries, isSpeechRequest, type SpeechRequestEntry } from './speech-requests';
import { app, canWrite, followVehicle, openAssign } from './state.svelte';
import type { EventItem, LogRow } from './types';

export function desktopNotificationsAvailable(): boolean {
  return typeof Notification !== 'undefined';
}

export async function setDesktopNotifications(enabled: boolean): Promise<string> {
  if (!enabled) {
    app.desktopNotifications = false;
    localStorage.setItem('desktopNotifications', 'false');
    return 'Desktop-Meldungen ausgeschaltet';
  }
  if (!desktopNotificationsAvailable()) return 'Dieser Browser unterstützt keine Desktop-Meldungen';
  const permission =
    Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  app.desktopNotifications = permission === 'granted';
  localStorage.setItem('desktopNotifications', String(app.desktopNotifications));
  return app.desktopNotifications ? 'Desktop-Meldungen eingeschaltet' : 'Benachrichtigungen wurden nicht freigegeben';
}

type Button = { id: string; label: string };
interface Shown {
  onClick: (action: string) => void;
  close: () => void;
}

const shown = new Map<string, Shown>();

/** Knöpfe zeigt nur der Hub, ein Browser erlaubt sie einer Seite nicht. Ein Klick auf die Meldung hat keine Aktion. */
function show(title: string, body: string, tag: string, onClick: Shown['onClick'], actions: Button[] = []): void {
  if (
    !app.desktopNotifications ||
    // Der Hub sieht selbst nach, ob gerade ein Fenster der Leitstelle vorn ist.
    (!inHub() && document.hasFocus()) ||
    !desktopNotificationsAvailable() ||
    Notification.permission !== 'granted'
  )
    return;
  if (inHub()) {
    tellHub(JSON.stringify({ notify: { tag, title, body, actions } }));
    shown.set(tag, { onClick, close: () => tellHub(JSON.stringify({ unnotify: tag })) });
    return;
  }
  const notification = new Notification(title, { body, tag, icon: modBrand(app.modId).logo });
  shown.set(tag, { onClick, close: () => notification.close() });
  notification.onclick = () => clicked(tag, '');
}

function clicked(tag: string, action: string): void {
  const message = shown.get(tag);
  if (!message) return;
  shown.delete(tag);
  message.close();
  if (!action) focusWindow();
  message.onClick(action);
}

window.addEventListener('hub-toast', (event) => {
  const { tag, action } = (event as CustomEvent<{ tag: string; action: string }>).detail;
  clicked(tag, action);
});

export function notifyNewIncidents(events: EventItem[]): void {
  if (!events.length) return;
  const body = events.length === 1 ? events[0].name || `Einsatz ${eventNumber(events[0])}` : `${events.length} neue Einsätze`;
  show('Neuer Einsatz', body, events.length === 1 ? `incident-${events[0].id}` : 'new-incidents', () => {
    if (events.length === 1) openAssign(events[0]);
  });
}

type Answer = (logId: number) => Promise<void>;

const SPEECH = 'speech-';

function speechTitle(entry: SpeechRequestEntry): string {
  if (entry.urgent) return 'Dringender Sprechwunsch';
  return entry.call ? 'Anruf' : 'Sprechwunsch';
}

export function notifySpeechRequests(logs: LogRow[], answers: { call: Answer; done: Answer }): void {
  for (const entry of buildSpeechRequestEntries(logs, app.vehicles, app.events, app.assignments)) {
    const { row } = entry;
    if (isAnswered(row)) continue;
    const onClick = (action: string) => {
      if (!action) {
        if (entry.event) openAssign(entry.event);
        if (entry.vehicle) followVehicle(entry.vehicle);
        return;
      }
      const answer = action === 'done' ? answers.done : answers.call;
      answer(row.id).catch((error: Error) => (app.lastError = error.message));
    };
    show(
      speechTitle(entry),
      row.long_message || row.entity_id || 'Neuer Sprechwunsch',
      `${SPEECH}${row.id}`,
      onClick,
      canWrite()
        ? [
            { id: 'call', label: 'Sprechaufforderung' },
            { id: 'done', label: 'Erledigt' },
          ]
        : [],
    );
  }
}

function isAnswered(row: LogRow): boolean {
  return row.state !== 'active' || row.acknowledged === true || Number(row.acknowledged) === 1;
}

/** Nimmt Meldungen zurück, deren Sprechwunsch schon jemand in der Leitstelle beantwortet hat. */
export function closeAnsweredSpeechRequests(logs: LogRow[]): void {
  const open = new Set(logs.filter((row) => isSpeechRequest(row) && !isAnswered(row)).map((row) => `${SPEECH}${row.id}`));
  for (const [tag, message] of shown) {
    if (!tag.startsWith(SPEECH) || open.has(tag)) continue;
    shown.delete(tag);
    message.close();
  }
}
