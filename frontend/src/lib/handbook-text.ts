// Das Handbuch liegt als HTML im Repo der Website, geschrieben wird es hier als Text mit wenigen
// Zeichen. Was sich nicht verlustfrei hin und zurück wandeln lässt (Rechner, Karten, Tabellen aus
// den Fahrzeugdaten), bleibt ein fester Baustein und lässt sich nur verschieben oder entfernen.

export interface HandbookText {
  text: string;
  parts: Record<string, string>;
}

export interface TextBlock {
  /** Erste Zeile im Text, ab 0. */
  line: number;
  html: string;
}

const BOXES = { Hinweis: 'hinweis', Tipp: 'tipp', Wichtig: 'wichtig' } as const;
const PART_NAMES: [RegExp, string][] = [
  [/@hubkarte@/, 'Download des Hubs'],
  [/@bmaPlaene@/, 'Pläne der Brandmeldeanlagen'],
  [/@bmaKarte@/, 'Karte der Brandmeldeanlagen'],
  [/@pooltabelle@/, 'Tabelle der Springer'],
  [/@materialtabelle@/, 'Ausrüstungsliste'],
  [/@kreuze@/, 'Farben des Krankenhaussymbols'],
  [/@standortKnoepfe@/, 'Stadtplan'],
  [/@druckliste@/, 'Liste zum Drucken'],
  [/<img/, 'Bild'],
  [/^<(hinweis|tipp|wichtig)/, 'Kasten mit Liste'],
  [/<input|<button|class="wahl"/, 'Rechner'],
];

const LINK = /^(#[\w-]+|\/[\w./#-]*|https:\/\/[^\s"<>]+)$/;

function escapeHtml(text: string): string {
  return text.replace(/&(?!nbsp;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function inlineHtml(text: string): string {
  // Code zuerst herausnehmen, darin gilt keine andere Auszeichnung.
  const code: string[] = [];
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, (_, inner: string) => `\uE000${code.push(inner) - 1}\uE000`)
    .replace(/\[\[([^\]]+)\]\]/g, '<kbd>$1</kbd>')
    .replace(/\{nur Web: ([^}]+)\}/g, '<span class="nur-web">$1</span>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*([^*\s](?:[^*]*[^*\s])?)\*/g, '<i>$1</i>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, label: string, url: string) => (LINK.test(url) ? `<a href="${url}">${label}</a>` : all))
    .replace(/\uE000(\d+)\uE000/g, (_, index: string) => `<code>${code[Number(index)]}</code>`);
}

export function inlineText(html: string): string {
  return html
    .replace(/<code>(.*?)<\/code>/g, '`$1`')
    .replace(/<kbd>(.*?)<\/kbd>/g, '[[$1]]')
    .replace(/<span class="nur-web">(.*?)<\/span>/g, '{nur Web: $1}')
    .replace(/<b>(.*?)<\/b>/g, '**$1**')
    .replace(/<i>(.*?)<\/i>/g, '*$1*')
    .replace(/<a href="([^"]+)">(.*?)<\/a>/g, '[$2]($1)')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function cells(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

function row(line: string, tag: 'td' | 'th'): string {
  return `<tr>${cells(line).map((cell) => `<${tag}>${inlineHtml(cell)}</${tag}>`).join('')}</tr>`;
}

export type LineKind = 'text' | 'heading' | 'list' | 'steps' | 'check' | 'table' | 'quote' | 'rule' | 'hinweis' | 'tipp' | 'wichtig' | 'part';

export function lineKind(line: string): LineKind {
  if (/^- \[ \] /.test(line)) return 'check';
  if (/^- /.test(line)) return 'list';
  if (/^\d+\. /.test(line)) return 'steps';
  if (/^\|/.test(line)) return 'table';
  if (/^## /.test(line)) return 'heading';
  if (/^---\s*$/.test(line)) return 'rule';
  if (/^\{\{.+\}\}\s*$/.test(line)) return 'part';
  const box = /^> (?:(Hinweis|Tipp|Wichtig)(?: \([^)]+\))?: )?/.exec(line);
  if (box) return box[1] ? BOXES[box[1] as keyof typeof BOXES] : 'quote';
  return 'text';
}

// Diese Zeilen gehören zusammen, alle anderen sind für sich ein Block.
const GROUPED: ReadonlySet<LineKind> = new Set(['check', 'list', 'steps', 'table', 'quote']);

const PREFIX: Partial<Record<LineKind, string>> = { heading: '## ', list: '- ', check: '- [ ] ', quote: '> ', hinweis: '> Hinweis: ', tipp: '> Tipp: ', wichtig: '> Wichtig: ' };

/** Macht aus der Zeile eine andere Art von Absatz. `number` zählt die Schritte. */
export function withLineKind(line: string, kind: LineKind, number = 1): string {
  const text = line.replace(/^(?:## |- \[ \] |- |\d+\. |> (?:(?:Hinweis|Tipp|Wichtig)(?: \([^)]+\))?: )?)/, '').replace(/ \{#[\w-]+\}$/, '');
  return (kind === 'steps' ? `${number}. ` : (PREFIX[kind] ?? '')) + text;
}

function blockHtml(kind: LineKind, lines: string[], parts: Record<string, string>): string {
  const items = (strip: RegExp, wrap: (item: string) => string): string => lines.map((line) => `  <li>${wrap(inlineHtml(line.replace(strip, '').trim()))}</li>\n`).join('');
  if (kind === 'check') return `<ul class="check">\n${items(/^- \[ \] /, (item) => `<label><input type="checkbox"> ${item}</label>`)}</ul>`;
  if (kind === 'list') return `<ul class="punkte">\n${items(/^- /, (item) => item)}</ul>`;
  if (kind === 'steps') return `<ol class="schritte">\n${items(/^\d+\. /, (item) => item)}</ol>`;
  if (kind === 'quote') {
    const quoted = lines.map((line) => {
      const source = /^> Quelle: (.+)$/.exec(line);
      return source ? `  <footer>${inlineHtml(source[1]!)}</footer>\n` : `  <p>${inlineHtml(line.slice(2).trim())}</p>\n`;
    });
    return `<blockquote>\n${quoted.join('')}</blockquote>`;
  }
  if (kind === 'rule') return '<hr>';
  if (kind === 'table') {
    const body = lines.slice(1).map((line) => `    ${row(line, 'td')}\n`).join('');
    return `<table class="liste">\n  <thead>${row(lines[0]!, 'th')}</thead>\n  <tbody>\n${body}  </tbody>\n</table>`;
  }
  const line = lines[0]!.trim();
  const part = /^\{\{(.+)\}\}$/.exec(line);
  if (part) return parts[part[1]!] ?? '';
  const heading = /^## (.+?)(?: \{#([\w-]+)\})?$/.exec(line);
  if (heading) return `<h2${heading[2] ? ` id="${heading[2]}"` : ''}>${inlineHtml(heading[1]!)}</h2>`;
  const box = /^> (Hinweis|Tipp|Wichtig)(?: \(([^)]+)\))?: (.+)$/.exec(line);
  if (box) {
    const tag = BOXES[box[1] as keyof typeof BOXES];
    return `<${tag}${box[2] ? ` titel="${escapeHtml(box[2]).replace(/"/g, '&quot;')}"` : ''}>${inlineHtml(box[3]!)}</${tag}>`;
  }
  const web = /^\{nur Web\} (.+)$/.exec(line);
  if (web) return `<p class="nur-web">${inlineHtml(web[1]!)}</p>`;
  return `<p>${inlineHtml(line)}</p>`;
}

export interface TextPart {
  kind: LineKind;
  /** Erste Zeile und die erste danach. */
  from: number;
  to: number;
}

/** Die Blöcke als Zeilenbereiche: je Absatz, Überschrift, Liste oder Tabelle einer. */
export function textParts(text: string): TextPart[] {
  const lines = text.split('\n');
  const found: TextPart[] = [];
  for (let from = 0; from < lines.length; ) {
    if (!lines[from]!.trim()) {
      from += 1;
      continue;
    }
    const kind = lineKind(lines[from]!);
    let to = from + 1;
    while (GROUPED.has(kind) && to < lines.length && lineKind(lines[to]!) === kind) to += 1;
    found.push({ kind, from, to });
    from = to;
  }
  return found;
}

/** Der Block nach dem Abschnitt. Eine Überschrift nimmt alles bis zur nächsten mit, jeder andere Block steht für sich. */
export function sectionEnd(blocks: TextPart[], index: number): number {
  if (blocks[index]!.kind !== 'heading') return index + 1;
  const next = blocks.findIndex((block, at) => at > index && block.kind === 'heading');
  return next < 0 ? blocks.length : next;
}

/** Vor welche Blöcke dieser passt. Ein Abschnitt landet nie mitten in einem anderen. */
export function moveTargets(blocks: TextPart[], index: number): number[] {
  const all = [...blocks.keys(), blocks.length];
  return blocks[index]!.kind === 'heading' ? all.filter((at) => at === 0 || at === blocks.length || blocks[at]!.kind === 'heading') : all;
}

/** Setzt einen Block oder Abschnitt vor den Block `target`. `line` ist seine neue erste Zeile. */
export function moveBlock(text: string, index: number, target: number): { text: string; line: number } | null {
  const blocks = textParts(text);
  const end = sectionEnd(blocks, index);
  if (target >= index && target <= end) return null;
  const order = [...blocks.keys()];
  const moved = order.splice(index, end - index);
  order.splice(target > index ? target - moved.length : target, 0, ...moved);

  const lines = text.split('\n');
  let result = '';
  let line = 0;
  order.forEach((at, position) => {
    const block = blocks[at]!;
    const before = order[position - 1];
    // Nachbarn von vorher behalten ihren Abstand, sonst trennt eine Leerzeile. Zwei Listen wüchsen ohne sie zusammen.
    if (before !== undefined) result += before === at - 1 ? '\n'.repeat(block.from - blocks[before]!.to + 1) : '\n\n';
    if (at === index) line = result.split('\n').length - 1;
    result += lines.slice(block.from, block.to).join('\n');
  });
  return { text: result + '\n'.repeat(lines.length - blocks.at(-1)!.to), line };
}

export function textBlocks(text: string, parts: Record<string, string>): TextBlock[] {
  const lines = text.split('\n');
  return textParts(text)
    .map(({ kind, from, to }) => ({ line: from, html: blockHtml(kind, lines.slice(from, to), parts) }))
    .filter((block) => block.html);
}

export function toHtml(text: string, parts: Record<string, string>): string {
  return textBlocks(text, parts).map((block) => block.html).join('\n');
}

/** Elemente der obersten Ebene, Platzhalter wie @hubkarte@ zählen als eigenes. */
export function splitHtml(html: string): string[] {
  const blocks: string[] = [];
  for (let rest = html.replace(/\r/g, '').trim(); rest; rest = rest.trimStart()) {
    const tag = /^<([a-z]\w*)/.exec(rest)?.[1];
    let end = rest.indexOf('\n') + 1 || rest.length;
    if (tag === 'hr') end = rest.indexOf('>') + 1;
    else if (tag) {
      let depth = 0;
      for (const match of rest.matchAll(new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g'))) {
        depth += match[1] ? -1 : 1;
        if (depth === 0) {
          end = match.index + match[0].length;
          break;
        }
      }
    }
    blocks.push(rest.slice(0, end).trimEnd());
    rest = rest.slice(end);
  }
  return blocks;
}

function blockText(html: string): string {
  const list = (prefix: (index: number) => string): string =>
    [...html.matchAll(/<li>(?:<label><input type="checkbox"> )?(.*?)(?:<\/label>)?<\/li>/g)].map((item, index) => prefix(index) + inlineText(item[1]!)).join('\n');
  if (html.startsWith('<ul class="check">')) return list(() => '- [ ] ');
  if (html.startsWith('<ul class="punkte">')) return list(() => '- ');
  if (html.startsWith('<ol class="schritte">')) return list((index) => `${index + 1}. `);
  if (html === '<hr>') return '---';
  if (html.startsWith('<blockquote>')) return [...html.matchAll(/<(p|footer)>(.*?)<\/\1>/g)].map((line) => `> ${line[1] === 'footer' ? 'Quelle: ' : ''}${inlineText(line[2]!)}`).join('\n');
  if (html.startsWith('<table class="liste">')) {
    return [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map((line) => `| ${[...line[1]!.matchAll(/<t[dh]>(.*?)<\/t[dh]>/g)].map((cell) => inlineText(cell[1]!)).join(' | ')} |`).join('\n');
  }
  const heading = /^<h2(?: id="([\w-]+)")?>(.*)<\/h2>$/.exec(html);
  if (heading) return `## ${inlineText(heading[2]!)}${heading[1] ? ` {#${heading[1]}}` : ''}`;
  const box = /^<(hinweis|tipp|wichtig)(?: titel="([^"]+)")?>(.*)<\/\1>$/.exec(html);
  if (box) return `> ${box[1]![0]!.toUpperCase()}${box[1]!.slice(1)}${box[2] ? ` (${inlineText(box[2])})` : ''}: ${inlineText(box[3]!)}`;
  const paragraph = /^<p( class="nur-web")?>(.*)<\/p>$/.exec(html);
  return paragraph ? (paragraph[1] ? '{nur Web} ' : '') + inlineText(paragraph[2]!) : '';
}

export function toText(html: string): HandbookText {
  const parts: Record<string, string> = {};
  const blocks = splitHtml(html).map((block) => {
    const text = blockText(block);
    // Nur was genau so zurückkommt, wird zu Text. Sonst ginge beim Speichern etwas verloren.
    if (text && toHtml(text, {}) === block) return text;
    const label = PART_NAMES.find(([pattern]) => pattern.test(block))?.[1] ?? 'Tabelle';
    let name = label;
    for (let count = 2; name in parts; count += 1) name = `${label} ${count}`;
    parts[name] = block;
    return `{{${name}}}`;
  });
  return { text: blocks.join('\n\n'), parts };
}

export interface TextProblem {
  line: number;
  message: string;
}

/** Was den Bau der Seite anhielte oder ins Leere führte. */
export function checkText(text: string, parts: Record<string, string>, anchors: ReadonlySet<string>): TextProblem[] {
  const own = new Set([...text.matchAll(/^## .+\{#([\w-]+)\}$/gm)].map((match) => match[1]!));
  return text.split('\n').flatMap((line, index) => {
    const found: TextProblem[] = [];
    const add = (message: string): void => void found.push({ line: index, message });
    if (/[–—]/.test(line)) add('Gedankenstriche nutzt das Handbuch nicht.');
    const part = /^\{\{(.+)\}\}$/.exec(line.trim());
    if (part && !(part[1]! in parts)) add(`Den Baustein „${part[1]}“ gibt es nicht.`);
    for (const [, , url] of line.matchAll(/\[([^\]]+)\]\(([^)]*)\)/g)) {
      if (!LINK.test(url!)) add(`Der Link „${url}“ geht so nicht. Erlaubt sind #artikel und https://…`);
      else if (url!.startsWith('#') && !anchors.has(url!.slice(1)) && !own.has(url!.slice(1))) add(`Ein Ziel „${url}“ gibt es im Handbuch nicht.`);
    }
    return found;
  });
}

export type TokenKind = 'plain' | 'mark' | 'heading' | 'bold' | 'italic' | 'code' | 'link' | 'part';

/** Eine Zeile in Stücken für die Farben im Editor. Zusammen ergeben sie wieder genau die Zeile. */
export function lineTokens(line: string): { text: string; kind: TokenKind }[] {
  if (/^\{\{.+\}\}\s*$/.test(line)) return [{ text: line, kind: 'part' }];
  if (/^---\s*$/.test(line)) return [{ text: line, kind: 'mark' }];
  const heading = line.startsWith('## ');
  const tokens: { text: string; kind: TokenKind }[] = [];
  const pattern = /^(?:## |- \[ \] |- |\d+\. |> (?:(?:Hinweis|Tipp|Wichtig)(?: \([^)]+\))?: |Quelle: )?|\{nur Web\} )|\{nur Web: [^}]+\}|\{#[\w-]+\}$|`[^`]+`|\[\[[^\]]+\]\]|\*\*.+?\*\*|\*[^*\s](?:[^*]*[^*\s])?\*|\[[^\]]+\]\([^)\s]*\)|\|/g;
  let last = 0;
  for (const match of line.matchAll(pattern)) {
    if (match.index > last) tokens.push({ text: line.slice(last, match.index), kind: heading ? 'heading' : 'plain' });
    const text = match[0];
    tokens.push({ text, kind: /^[`]|^\[\[/.test(text) ? 'code' : text.startsWith('**') ? 'bold' : text.startsWith('*') ? 'italic' : text.startsWith('[') ? 'link' : 'mark' });
    last = match.index + text.length;
  }
  if (last < line.length) tokens.push({ text: line.slice(last), kind: heading ? 'heading' : 'plain' });
  return tokens;
}

export type InlineStyle = 'bold' | 'italic' | 'code' | 'key' | 'link';

const INLINE_SPANS: Record<InlineStyle, RegExp> = {
  bold: /\*\*(.+?)\*\*/g,
  // Der zweite Teil findet kursiv innerhalb von fett, also ***Text***.
  italic: /(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)|(?<=\*\*)\*(?!\*)(.+?)(?<!\*)\*(?=\*\*)/g,
  code: /`(.+?)`/g,
  key: /\[\[(.+?)\]\]/g,
  link: /(?<!\[)\[([^[\]]+)\]\([^)]+\)/g,
};

/** Die Auszeichnung um eine Auswahl oder Schreibmarke. from und to schließen die Zeichen mit ein. */
export function inlineSpan(line: string, style: InlineStyle, start: number, end: number): { from: number; to: number; inner: string } | null {
  for (const match of line.matchAll(INLINE_SPANS[style])) {
    const from = match.index;
    const to = from + match[0].length;
    const inside = start === end ? start > from && start < to : start >= from && end <= to;
    if (inside) return { from, to, inner: match[1] ?? match[2]! };
  }
  return null;
}

const HEADINGS = 'h1, h2, h3, h4, h5, h6';

/** Übersetzt Kopiertes aus Word, Google Docs oder einer Website. null heißt: ohne Formatierung, einfach einfügen. */
export function pastedText(html: string): string | null {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  if (!body.querySelector(`${HEADINGS}, li, table, blockquote, b, strong, i, em, a[href]`)) return null;

  const inline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent!.replace(/\s+/g, ' ');
    if (!(node instanceof Element) || node.matches('style, script, ul, ol, table')) return '';
    const inner = [...node.childNodes].map(inline).join('');
    const word = inner.trim();
    if (!word) return inner;
    const put = (before: string, after = before): string => inner.replace(word, () => before + word + after);
    if (node.matches('b, strong') && !word.includes('**')) return put('**');
    if (node.matches('i, em') && !word.includes('*')) return put('*');
    const url = node.matches('a') ? node.getAttribute('href')! : '';
    return url?.startsWith('https://') && !url.includes(')') && LINK.test(url) ? put('[', `](${url})`) : inner;
  };
  const line = (node: Node): string => inline(node).replace(/ +/g, ' ').trim();

  const found: string[] = [];
  let loose = '';
  const add = (block: string): void => {
    if (loose.trim()) found.push(loose.replace(/ +/g, ' ').trim());
    loose = '';
    if (block) found.push(block);
  };
  const walk = (parent: Element): void => {
    for (const node of parent.childNodes) {
      const element = node instanceof Element ? node : null;
      if (element?.matches('style, script, meta, title')) continue;
      if (element?.matches(HEADINGS)) add(`## ${line(element).replaceAll('**', '')}`);
      else if (element?.matches('ul, ol')) {
        const items = [...element.querySelectorAll('li')].map(line).filter(Boolean);
        add(items.map((item, index) => (element.matches('ol') ? `${index + 1}. ` : '- ') + item).join('\n'));
      } else if (element?.matches('table')) {
        add([...element.querySelectorAll('tr')].map((entry) => `| ${[...entry.children].map((cell) => line(cell).replaceAll('|', '/')).join(' | ')} |`).join('\n'));
      } else if (element?.matches('blockquote')) add(`> ${line(element)}`);
      else if (element?.matches('br')) add('');
      else if (element?.matches('p, div') || element?.querySelector(`p, div, br, ul, ol, table, blockquote, ${HEADINGS}`)) {
        add('');
        walk(element);
        add('');
      } else loose += inline(node);
    }
  };
  walk(body);
  add('');
  return found.join('\n\n');
}
