import { describe, expect, it } from 'vitest';
import { canSendHome, cancelPending, statusClass, statusCode, statusDisplay, statusLabel } from './status';

describe('Einrücken lassen', () => {
  it('geht auf Anfahrt und schon in C', () => {
    expect(canSendHome({ status: 3 }, null)).toBe(true);
    expect(canSendHome({ status: 0 }, null)).toBe(true);
    expect(canSendHome({ status: 'C' }, null)).toBe(true);
    expect(canSendHome({ status: 2 }, null)).toBe(false);
    expect(canSendHome({ status: 4 }, null)).toBe(false);
  });

  it('geht nur in Elbstadt auch in Status 1', () => {
    expect(canSendHome({ status: 1 }, 'ELBMP')).toBe(true);
    expect(canSendHome({ status: 1 }, null)).toBe(false);
    expect(canSendHome({ status: 1 }, 'AUBMP')).toBe(false);
    expect(canSendHome({ status: 2 }, 'ELBMP')).toBe(false);
    expect(canSendHome({ status: 4 }, 'ELBMP')).toBe(false);
  });

  it('wartet in C auf das Spiel, sobald der Abbruch angefordert ist', () => {
    const requested = { status: 0, cancel_requested_at: '2026-12-05 10:00:00' };
    expect(cancelPending(requested)).toBe(true);
    expect(canSendHome(requested, null)).toBe(false);
    expect(cancelPending({ ...requested, status: 2 })).toBe(false);
    expect(canSendHome({ ...requested, status: 3 }, null)).toBe(true);
  });
});

describe('Statusanzeige', () => {
  it('zeigt den internen Status 0 als C an', () => {
    expect(statusDisplay(0)).toBe('C');
    expect(statusDisplay('0')).toBe('C');
    expect(statusDisplay(2)).toBe('2');
  });

  it('ordnet auch ein direkt geliefertes C dem gelben Status 0 zu', () => {
    expect(statusCode('C')).toBe(0);
    expect(statusCode('c')).toBe(0);
    expect(statusCode('unbekannt')).toBeNull();
  });

  it('liefert die Bezeichnungen der Leitstellenanzeige zentral', () => {
    expect(statusLabel('C')).toBe('Alarmiert');
    expect(statusLabel(1)).toBe('Einsatzbereit Funk');
    expect(statusLabel(2)).toBe('Einsatzbereit Wache');
    expect(statusLabel(4)).toBe('An Einsatzstelle');
  });
});

describe('Spielstatus plus Buchstabe', () => {
  it('zeigt alarmierte Fahrzeuge nur als C, ohne den Status davor', () => {
    expect(statusDisplay(0, { alarmFrom: 2 })).toBe('C');
    expect(statusDisplay('C', { alarmFrom: 1 })).toBe('C');
    expect(statusDisplay(0, { alarmFrom: 2, called: true })).toBe('C');
  });

  it('hängt J an den Status bei einer Sprechaufforderung', () => {
    expect(statusDisplay(3, { called: true })).toBe('3J');
    expect(statusDisplay(3, { called: false })).toBe('3');
    expect(statusLabel(3, { called: true })).toBe('Sprechaufforderung');
    expect(statusLabel(3)).toBe('Einsatz übernommen');
    expect(statusLabel(0, { called: true })).toBe('Alarmiert');
  });

  it('liefert die Farbklasse für Badge und Kachel', () => {
    expect(statusClass(3, true)).toBe('status-called');
    expect(statusClass(3)).toBe('status-3');
    expect(statusClass('C')).toBe('status-0');
    expect(statusClass(0, true)).toBe('status-0');
    expect(statusClass('x')).toBe('status-unknown');
  });
});
