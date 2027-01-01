import { isElbstadt } from './mod-brand';
import { app } from './state.svelte';
import type { EventItem } from './types';

/**
 * Elbstadt: die laufende Nummer aus dem Spiel, sie beginnt mit jeder Runde bei 1 und steht dort auch im Lauftext.
 * Ein Einsatz der Leitstelle bekommt sie erst, wenn das Spiel ihn übernommen hat. Sonst die Nummer der Datenbank.
 */
export function eventNumber(event: Pick<EventItem, 'id' | 'game_event_id'>, modId: string | null = app.modId): string {
  if (!isElbstadt(modId)) return String(event.id);
  return String(event.game_event_id ?? '').trim() || 'neu';
}
