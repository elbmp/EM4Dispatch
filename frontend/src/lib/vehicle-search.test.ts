import { describe, expect, it } from 'vitest';
import type { Vehicle } from './types';
import { matchesTerms, parseCountQuery, pickByCount, searchTerms } from './vehicle-search';

const vehicle = (id: number, name: string, type: string): Vehicle => ({
  id, game_vehicle_id: name.replaceAll('-', '_'), name, type, modes: null, x: 0, y: 0, status: 2, assigned_player_id: null,
});

describe('matchesTerms', () => {
  it('findet Fahrzeuge von Elbstadt über ihre Art', () => {
    const dlk = { ...vehicle(1, '1-DLK-1', '7'), name: '01/30-01' };
    for (const query of ['dlk', 'drehleiter', 'dlk 01/30', '30-01']) expect(matchesTerms(dlk, searchTerms(query)), query).toBe(true);
    expect(matchesTerms({ ...vehicle(2, '4-ORGL-1', '7'), name: '97/08-01' }, ['orgl'])).toBe(true);
    expect(matchesTerms(dlk, ['hlf'])).toBe(false);
    expect(matchesTerms(vehicle(3, '1-DLK-1', '7'), ['drehleiter'])).toBe(false);
  });

  it('zeigt bei ITW keine Einsatzleitwagen', () => {
    const elw = { ...vehicle(1, '1-ELW-1', '7'), name: '01/11-01' };
    const itw = { ...vehicle(2, '42-ITW-1', '7'), name: '42/86-01' };
    expect(matchesTerms(elw, ['itw'])).toBe(false);
    expect(matchesTerms(itw, ['itw'])).toBe(true);
    for (const query of ['elw', 'einsatzleitwagen', 'leitw']) expect(matchesTerms(elw, [query]), query).toBe(true);
  });

  it('findet die Kampfmittelbeseitigung über Namen und Kürzel', () => {
    const kmb = { ...vehicle(1, 'KMB', ''), name: 'Kampfmittelbeseitigung' };
    for (const query of ['kmb', 'KMB', 'Kampfmittelbeseitigung', 'kampfm']) expect(matchesTerms(kmb, searchTerms(query)), query).toBe(true);
  });
});

describe('parseCountQuery', () => {
  it('liest Anzahl und Typ paarweise', () => {
    expect(parseCountQuery('2 hlf 1 dlk')).toEqual([{ count: 2, terms: ['hlf'] }, { count: 1, terms: ['dlk'] }]);
    expect(parseCountQuery(' 1  RTW  b ')).toEqual([{ count: 1, terms: ['rtw', 'b'] }]);
  });

  it('lässt normale Suchen und unvollständige Eingaben in Ruhe', () => {
    expect(parseCountQuery('hlf')).toBeNull();
    expect(parseCountQuery('74-rtw-b')).toBeNull();
    expect(parseCountQuery('2')).toBeNull();
    expect(parseCountQuery('2 hlf 1')).toBeNull();
    expect(parseCountQuery('0 hlf')).toBeNull();
  });
});

describe('pickByCount', () => {
  const list = [vehicle(1, '2-HLF-1', 'HLF'), vehicle(2, '1-HLF-1', 'HLF'), vehicle(3, '1-DLK-1', 'DLK')];

  it('nimmt je Gruppe die vordersten Treffer und keinen doppelt', () => {
    const pick = pickByCount(parseCountQuery('1 hlf 2 1-')!, list);
    expect(pick.vehicles.map((v) => v.id)).toEqual([1, 2, 3]);
    expect(pick.missing).toEqual([]);
  });

  it('meldet, was fehlt', () => {
    const pick = pickByCount(parseCountQuery('3 hlf 1 rw')!, list);
    expect(pick.vehicles.map((v) => v.id)).toEqual([1, 2]);
    expect(pick.missing.map((item) => [item.group.terms.join(' '), item.count])).toEqual([['hlf', 1], ['rw', 1]]);
  });
});
