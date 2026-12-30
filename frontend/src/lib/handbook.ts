import { operatorPost } from './admin';
import { inlineHtml, inlineText, toText } from './handbook-text';

export type HandbookRole = 'admin' | 'editor';
export type DraftStatus = 'draft' | 'review' | 'returned';

export const DRAFT_STATUS_LABELS: Record<DraftStatus, string> = {
  draft: 'Entwurf',
  review: 'Wartet auf Freigabe',
  returned: 'Zurückgegeben',
};

/** Rufname, Bild, Besatzung, Besonderheiten. Einträge trennt ", ". */
export type HandbookVehicle = [call: string, image: string, crew: string, extra: string];

/** Eine Wache aus den Fahrzeugdaten. Unbekannte Felder (Lage, Springer) bleiben, wie sie sind. */
export interface HandbookStation {
  name: string;
  ort: string;
  text: string[];
  poolText?: string;
  fz: HandbookVehicle[];
  ab?: HandbookVehicle[];
  [key: string]: unknown;
}

export interface HandbookArticle {
  id: string;
  title: string;
  /** Ein Satz für Suche und Übersicht. */
  text: string;
  kind: 'text' | 'station' | 'structure';
  /** Angelegt, aber noch ohne veröffentlichten Text: auf der Website nicht zu sehen. */
  empty?: boolean;
}

export interface HandbookGroup {
  name: string;
  articles: HandbookArticle[];
}

export type HandbookContent = { html: string } | { station: HandbookStation } | { structure: HandbookGroup[] };

/** Das Menü einer Version durchläuft dieselben Schritte wie ein Artikel. */
export const STRUCTURE: HandbookArticle = { id: '@menue', title: 'Menü und Kategorien', text: '', kind: 'structure' };

export function articleId(title: string): string {
  const letters: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
  return (
    title
      .toLowerCase()
      .replace(/[äöüß]/g, (letter) => letters[letter]!)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'artikel'
  );
}

export interface HandbookDraft {
  id: number;
  version: string;
  article: string;
  title: string;
  author: string;
  /** Vom angemeldeten Konto, das darf ihn auch ohne Admin-Rechte löschen. */
  mine: boolean;
  status: DraftStatus;
  note: string;
  comment: string;
  /** Kennung des veröffentlichten Stands, auf dem der Entwurf beruht. */
  base: string;
  updated_at: string;
}

export interface HandbookChange {
  id: string;
  version: string;
  article: string;
  title: string;
  author: string;
  approved_by: string;
  note: string;
  created_at: string;
}

export interface HandbookOverview {
  version: string;
  versions: { version: string; channel: string }[];
  groups: HandbookGroup[];
  /** Sprungziele, auf die ein Link zeigen darf. */
  anchors: string[];
  drafts: HandbookDraft[];
  history: HandbookChange[];
}

export interface HandbookArticleContent {
  published: HandbookContent;
  base: string;
  draft: (HandbookDraft & { content: HandbookContent; revision: number }) | null;
}

export const fetchHandbook = (key: string, version: string): Promise<HandbookOverview> => operatorPost('admin_handbook', key, { version });
export const fetchHandbookArticle = (key: string, version: string, article: string): Promise<HandbookArticleContent> =>
  operatorPost('admin_handbook_article', key, { version, article });
export const saveHandbookDraft = (key: string, version: string, article: string, content: HandbookContent, revision: number, base = ''): Promise<{ id: number; revision: number }> =>
  operatorPost('admin_handbook_save', key, { version, article, content, revision, base });
export const setHandbookDraft = (key: string, id: number, action: 'submit' | 'return' | 'publish' | 'discard', text = ''): Promise<void> =>
  operatorPost('admin_handbook_draft', key, { draft_id: id, do: action, text });
export const fetchHandbookDiff = (key: string, what: { draft_id: number } | { change_id: string }): Promise<{ before: HandbookContent; after: HandbookContent }> =>
  operatorPost('admin_handbook_diff', key, what);

function stationText(station: HandbookStation): string {
  const vehicle = ([call, , crew, extra]: HandbookVehicle): string => [call, crew, extra].filter(Boolean).join(' | ');
  return [
    ...station.text.map(inlineText),
    ...(station.poolText ? [`Springer: ${inlineText(station.poolText)}`] : []),
    ...station.fz.map(vehicle),
    ...(station.ab ?? []).map(vehicle),
  ].join('\n');
}

/** Der Inhalt als Zeilen, so wie ihn der Vergleich zeigt. */
export function contentText(content: HandbookContent): string {
  if ('html' in content) return toText(content.html).text;
  if ('station' in content) return stationText(content.station);
  return content.structure.map((group) => [`## ${group.name}`, ...group.articles.map((article) => [article.title, article.text].filter(Boolean).join(' | '))].join('\n')).join('\n\n');
}

/** Für die Vorschau: Die Seite setzt Besatzung und Besonderheiten ungeprüft ein. */
export function safeStation(station: HandbookStation): HandbookStation {
  const plain = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const vehicles = (list: HandbookVehicle[]): HandbookVehicle[] => 
    list.map((fields) => fields.map((text, index) => (index === 3 ? inlineHtml(inlineText(text)) : plain(text))) as HandbookVehicle);
  return { ...station, fz: vehicles(station.fz), ...(station.ab ? { ab: vehicles(station.ab) } : {}) };
}

export { inlineHtml, inlineText };
