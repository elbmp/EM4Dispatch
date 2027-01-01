import { describe, expect, it } from 'vitest';
import { eventNumber } from './event-number';

describe('eventNumber', () => {
  it('nimmt bei Elbstadt die Nummer des Spiels, sonst die der Datenbank', () => {
    const event = { id: 30557, game_event_id: '12' };
    expect(eventNumber(event, 'AUBPlus')).toBe('12');
    expect(eventNumber(event, 'AUBMP')).toBe('30557');
    expect(eventNumber({ id: 30558, game_event_id: null }, 'ELBMP')).toBe('neu');
  });
});
