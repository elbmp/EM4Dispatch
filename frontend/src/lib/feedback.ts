import type { EventFeedback } from './types';

export interface FeedbackEntry {
  id: string;
  at: string;
  kind: 'feedback' | 'command' | 'system' | 'radio' | 'speech';
  source: string;
  text: string;
  row?: EventFeedback;
}

export type FeedbackFilter = 'all' | 'own' | 'radio';
export type FeedbackLine = FeedbackEntry | { id: string; at: string; kind: 'folded'; entries: FeedbackEntry[] };

export const QUICK_FEEDBACK = ['Feuer unter Kontrolle', 'Feuer aus', 'Kräfte reichen aus'];
export const MORE_FEEDBACK = [
  'Lage erkundet',
  'Nachforderung nötig',
  'Menschenleben in Gefahr',
  'Alle Personen gerettet',
  'Patienten versorgt',
  'Keine Feststellung',
  'Einsatzstelle übergeben',
];

// Alte Server kennen is_system nicht, dann entscheidet wie früher der Text.
export function feedbackEntry(row: EventFeedback): FeedbackEntry {
  const system = row.is_system === undefined ? /^Einsatzleiter (?:FW|RD)\b/.test(row.content.trim()) : Boolean(Number(row.is_system));
  const base = { id: `feedback-${row.id}`, at: row.created_at, text: row.content };
  if (!system) return { ...base, kind: 'feedback', source: row.source ?? '', row };
  return /\bautomatisch\b/i.test(row.content) ? { ...base, kind: 'system', source: 'System' } : { ...base, kind: 'command', source: 'Einsatzleitung' };
}

// Der Rufname steht schon fett davor, "Rettung Elbstadt 02-48-01 mit Sprechwunsch" würde ihn wiederholen.
export function withoutSource(text: string, ...names: Array<string | null | undefined>): string {
  for (const name of names) {
    const at = name ? text.indexOf(name) : -1;
    if (!name || at < 0 || !/^(?:\p{Lu}\S*\s+){0,3}$/u.test(text.slice(0, at))) continue;
    return text.slice(at + name.length).replace(/^[\s:,-]+(?:mit\s+)?/, '') || text;
  }
  return text;
}

const isOwn = (entry: FeedbackEntry) => entry.kind === 'feedback';
const isRadio = (entry: FeedbackEntry) => entry.kind === 'radio' || entry.kind === 'speech';

export function feedbackCount(entries: FeedbackEntry[], filter: FeedbackFilter): number {
  return filter === 'all' ? entries.length : entries.filter(filter === 'own' ? isOwn : isRadio).length;
}

// Neueste zuerst, Angeheftetes davor. Mehrere Systemmeldungen hintereinander werden eine Zeile.
export function feedbackLines(entries: FeedbackEntry[], filter: FeedbackFilter): FeedbackLine[] {
  const pinned = (entry: FeedbackEntry) => Number(Boolean(Number(entry.row?.pinned ?? 0)));
  const rows = entries
    .filter((entry) => filter === 'all' || (filter === 'own' ? isOwn(entry) : isRadio(entry)))
    .sort((left, right) => pinned(right) - pinned(left) || right.at.localeCompare(left.at) || right.id.localeCompare(left.id, 'de', { numeric: true }));
  const lines: FeedbackLine[] = [];
  for (let index = 0; index < rows.length; ) {
    let end = index;
    while (end < rows.length && (rows[end].kind === 'system' || rows[end].kind === 'command')) end += 1;
    if (end - index > 1) {
      // Der älteste Eintrag bleibt beim Nachrücken gleich, so klappt die Gruppe nicht wieder zu.
      lines.push({ id: `folded-${rows[end - 1].id}`, at: rows[index].at, kind: 'folded', entries: rows.slice(index, end) });
      index = end;
    } else {
      lines.push(rows[index]);
      index += 1;
    }
  }
  return lines;
}
