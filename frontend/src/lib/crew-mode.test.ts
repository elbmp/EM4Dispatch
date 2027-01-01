import { describe, expect, it } from 'vitest';
import { modeBlocker, possibleMode } from './crew-mode';
import type { Vehicle } from './types';

const car = (id: number, game_vehicle_id: string, name: string, status: number, modes: string | null = null) =>
  ({ id, game_vehicle_id, name, status, modes }) as Vehicle;

const RW = 'Mit Angriffstrupp,Ohne Angriffstrupp';
const GWW = 'Mit Taucher,Ohne Taucher';

function fleet(status: Record<string, number> = {}): Vehicle[] {
  const s = (id: string, normal = 2) => status[id] ?? normal;
  return [
    car(1, '2_RW_1', '02-52-01', s('2_RW_1'), RW),
    car(2, '2_TLF_1', '02-25-01', s('2_TLF_1')),
    car(3, '2_RTW_5', '02-85-01', s('2_RTW_5')),
    car(4, '3_GWW_1', '03-58-01', s('3_GWW_1'), GWW),
    car(5, '3_HLF_1', '03-48-01', s('3_HLF_1')),
    car(6, '2_ITW_9', '02-86-01', s('2_ITW_9', 6)),
    car(7, '41_RTW_9', '64-83-09', s('41_RTW_9', 6)),
  ];
}

describe('modeBlocker', () => {
  it('lässt auf dem Hof alles zu', () => {
    const all = fleet();
    expect(modeBlocker(all[0], 'Mit Angriffstrupp', all, [])).toBe('');
    expect(modeBlocker(all[3], 'Mit Taucher', all, [])).toBe('');
  });

  it('sperrt die Springer, die woanders mitfahren', () => {
    const all = fleet({ '2_TLF_1': 4, '3_HLF_1': 3 });
    expect(modeBlocker(all[0], 'Mit Angriffstrupp', all, [])).toBe('Die Springer sind mit 02-25-01 unterwegs');
    expect(modeBlocker(all[0], 'Ohne Angriffstrupp', all, [])).toBe('');
    expect(modeBlocker(all[3], 'Mit Taucher', all, [])).toBe('Die Taucher sind mit 03-48-01 unterwegs');
  });

  it('sperrt nichts, solange die Alarmstufe erhöht ist', () => {
    const all = fleet({ '2_TLF_1': 4, '3_HLF_1': 3, '2_ITW_9': 2, '41_RTW_9': 3 });
    expect(modeBlocker(all[0], 'Mit Angriffstrupp', all, [])).toBe('');
    expect(modeBlocker(all[3], 'Mit Taucher', all, [])).toBe('');
  });

  it('gibt die Taucher frei, wenn der GW-W vor dem HLF vom gemeinsamen Einsatz zurück ist', () => {
    const all = fleet({ '3_HLF_1': 4 });
    const together = [{ event_id: 9, vehicle_id: 4 }, { event_id: 9, vehicle_id: 5 }];
    expect(modeBlocker(all[3], 'Mit Taucher', all, together)).toBe('');
  });

  it('sperrt unterwegs beide Modi, beim ITW und beim WLF keinen', () => {
    const all = fleet({ '2_RW_1': 1 });
    expect(modeBlocker(all[0], 'Mit Angriffstrupp', all, [])).toContain('Unterwegs');
    expect(modeBlocker(all[0], 'Ohne Angriffstrupp', all, [])).toContain('Unterwegs');
    expect(modeBlocker(car(8, '42_ITW_1', '04-87-01', 1), 'Mit Notarzt', all, [])).toBe('');
    expect(modeBlocker(car(9, '2_WLF_K_1', '02-67-01', 1), 'AB-Rüst', all, [])).toBe('');
  });
});

describe('possibleMode', () => {
  const rw = fleet()[0];

  it('nimmt den Wunsch, sonst den ersten freien Modus', () => {
    expect(possibleMode(rw, 'Mit Angriffstrupp', () => '')).toBe('Mit Angriffstrupp');
    expect(possibleMode(rw, 'Mit Angriffstrupp', (mode) => (mode.startsWith('Mit') ? 'weg' : ''))).toBe('Ohne Angriffstrupp');
  });

  it('schickt keinen Modus, wenn keiner geht', () => {
    expect(possibleMode(rw, undefined, () => 'unterwegs')).toBe('');
  });
});
