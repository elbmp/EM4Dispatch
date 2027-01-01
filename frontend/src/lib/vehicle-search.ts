import { optaTypeLabel } from './classify';
import type { Vehicle } from './types';

export const VEHICLE_DRAG_TYPE = 'application/x-aublst-vehicle';

export interface CountGroup {
  count: number;
  terms: string[];
}

export interface CountPick {
  vehicles: Vehicle[];
  missing: { group: CountGroup; count: number }[];
}

export function searchTerms(text: string): string[] {
  // Bis V0.7.1 schrieb Elbstadt 64/83-01, so tippen es viele noch.
  return text.replace(/\b(\d\d)\/(?=\d\d)/g, '$1-').trim().toLocaleLowerCase('de').split(/\s+/).filter(Boolean);
}

// Die Rufnamen von Elbstadt sind reine Zahlen, dort findet die Suche das Fahrzeug auch über seine Art.
const KIND_WORDS: Record<string, string> = {
  KdoW: 'Kommandowagen', ELW: 'Einsatzleitwagen', OrgL: 'Organisatorischer Leiter', HLF: 'Löschfahrzeug', KLF: 'Löschfahrzeug',
  VLF: 'Löschfahrzeug', TLF: 'Tanklöschfahrzeug', TLF4000: 'Tanklöschfahrzeug', DLK: 'Drehleiter', TMB: 'Teleskopmast', RW: 'Rüstwagen',
  WLF: 'Wechsellader', 'WLF-K': 'Wechsellader Kran', 'GW-AS': 'Atemschutz', 'GW-SAN': 'Sanität', 'GW-W': 'Wasserrettung Taucher',
  'GW-RH': 'Rettungshunde', 'GW-L': 'Logistik', KMB: 'Kampfmittel', FLB: 'Löschboot', MZB: 'Mehrzweckboot',
  RTW: 'Rettungswagen', NEF: 'Notarzt', ITW: 'Intensivtransport',
};

// „itw“ steckt auch in „Einsatzleitwagen“, wer den ITW sucht, will keine ELW sehen.
export function hasTerm(text: string, term: string): boolean {
  return (term === 'itw' ? text.replaceAll('einsatzleitwagen', '') : text).includes(term);
}

export function vehicleKindText(vehicle: Vehicle): string {
  const kind = optaTypeLabel(vehicle);
  return kind ? `${kind} ${KIND_WORDS[kind] ?? ''}` : '';
}

export function vehicleSearchText(vehicle: Vehicle): string {
  return `${vehicle.name ?? ''} ${vehicle.type ?? ''} ${vehicle.game_vehicle_id} ${vehicleKindText(vehicle)}`;
}

export function matchesTerms(vehicle: Vehicle, terms: string[]): boolean {
  const label = vehicleSearchText(vehicle).toLocaleLowerCase('de');
  return terms.every((term) => hasTerm(label, term));
}

// "2 hlf 1 dlk" -> two HLF and one DLK. Only a query that starts with a count counts.
export function parseCountQuery(text: string): CountGroup[] | null {
  const tokens = searchTerms(text);
  if (!tokens.length || !/^\d+$/.test(tokens[0])) return null;
  const groups: CountGroup[] = [];
  for (const token of tokens) {
    if (/^\d+$/.test(token)) groups.push({ count: Number(token), terms: [] });
    else groups[groups.length - 1].terms.push(token);
  }
  return groups.every((group) => group.count > 0 && group.count <= 20 && group.terms.length) ? groups : null;
}

// vehicles must already be in the order they should be picked, nearest first.
export function pickByCount(groups: CountGroup[], vehicles: Vehicle[]): CountPick {
  const picked = new Set<Vehicle>();
  const missing: CountPick['missing'] = [];
  for (const group of groups) {
    const matches = vehicles.filter((vehicle) => !picked.has(vehicle) && matchesTerms(vehicle, group.terms)).slice(0, group.count);
    matches.forEach((vehicle) => picked.add(vehicle));
    if (matches.length < group.count) missing.push({ group, count: group.count - matches.length });
  }
  return { vehicles: [...picked], missing };
}
