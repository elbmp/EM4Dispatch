import { describe, expect, it } from 'vitest';
import { checkText, inlineSpan, lineKind, lineTokens, moveBlock, moveTargets, pastedText, splitHtml, textBlocks, textParts, toHtml, toText, withLineKind } from './handbook-text';

const ARTICLE = [
  '<h2 id="erhoehen">Alarmstufe erhöhen</h2>',
  '<p>Taste <kbd>Strg</kbd> und <b>fett</b>, siehe <a href="#orgl">OrgL</a>.</p>',
  '<ul class="punkte">\n  <li>eins</li>\n  <li>zwei &lt; drei</li>\n</ul>',
  '<div class="zwei">\n  <div id="rechner"></div>\n</div>',
  '<tipp titel="Wenn es ruckelt">Schatten aus.</tipp>',
  '<hr>',
  '<blockquote>\n  <p>Erste <i>Zeile</i></p>\n  <p>Zweite</p>\n  <footer>Funkspruch</footer>\n</blockquote>',
].join('\n');

describe('Handbuchtext', () => {
  it('kommt nach dem Hin und Zurück unverändert an', () => {
    const { text, parts } = toText(ARTICLE);
    expect(text).toContain('## Alarmstufe erhöhen {#erhoehen}');
    expect(text).toContain('- zwei < drei');
    expect(text).toContain('> Tipp (Wenn es ruckelt): Schatten aus.');
    expect(text).toContain('> Erste *Zeile*\n> Zweite\n> Quelle: Funkspruch');
    expect(Object.keys(parts)).toEqual(['Tabelle']);
    expect(splitHtml(toHtml(text, parts))).toEqual(splitHtml(ARTICLE));
  });

  it('macht aus getipptem HTML Text', () => {
    const html = toHtml('Hallo <img src=x onerror=alert(1)> [x](javascript:alert(1))', {});
    expect(html).not.toContain('<img');
    expect(html).not.toMatch(/href="javascript/);
  });

  it('wechselt die Art einer Zeile und behält den Text', () => {
    const line = '> Tipp (Wenn es ruckelt): Schatten aus.';
    expect(lineKind(line)).toBe('tipp');
    expect(withLineKind(line, 'quote')).toBe('> Schatten aus.');
    expect(withLineKind('## Titel {#a}', 'steps', 3)).toBe('3. Titel');
    expect(withLineKind('- [ ] Punkt', 'text')).toBe('Punkt');
  });

  it('merkt sich je Block die Zeile', () => {
    expect(textBlocks('Eins\n\n- a\n- b\n\nZwei', {}).map((block) => block.line)).toEqual([0, 2, 5]);
  });

  it('meldet unbekannte Ziele mit Zeile', () => {
    expect(checkText('Gut\n\n[x](#fehlt)', {}, new Set(['orgl']))).toEqual([expect.objectContaining({ line: 2 })]);
  });

  it.each(['## Titel {#a}', '- [ ] **fett** und `code` [[Strg]]', '| a | b |', '> Tipp (A): Text [x](#y).', '{{Rechner}}', '> Quelle: *Funk*', '---', 'nur Text'])('färbt %s, ohne ein Zeichen zu verlieren', (line) => {
    expect(lineTokens(line).map((token) => token.text).join('')).toBe(line);
  });
});

describe('inlineSpan', () => {
  const at = (line: string, style: Parameters<typeof inlineSpan>[1], needle: string) =>
    inlineSpan(line, style, line.indexOf(needle), line.indexOf(needle) + needle.length)?.inner ?? null;

  it('erkennt die Auszeichnung um die Auswahl', () => {
    expect(at('ein **fettes** Wort', 'bold', 'fettes')).toBe('fettes');
    expect(at('ein **fettes** Wort', 'italic', 'fettes')).toBeNull();
    expect(at('ein **fettes** Wort', 'bold', 'Wort')).toBeNull();
    expect(at('[[Strg]] drücken', 'key', 'Strg')).toBe('Strg');
    expect(at('[[Strg]] drücken', 'link', 'Strg')).toBeNull();
    expect(at('siehe [Kliniken](#kliniken)', 'link', 'Klin')).toBe('Kliniken');
  });

  it('trennt fett und kursiv, wenn beides zusammenkommt', () => {
    expect(at('***beides***', 'italic', 'beides')).toBe('beides');
    expect(at('***beides***', 'bold', 'beides')).toBe('*beides');
  });

  it('gilt auch für die Schreibmarke, aber nicht direkt davor oder dahinter', () => {
    expect(inlineSpan('`a.txt` da', 'code', 3, 3)?.inner).toBe('a.txt');
    expect(inlineSpan('`a.txt` da', 'code', 0, 0)).toBeNull();
    expect(inlineSpan('`a.txt` da', 'code', 7, 7)).toBeNull();
  });
});

describe('Blöcke verschieben', () => {
  const text = 'Vorab\n\n## Eins\n\n- a\n- b\n\nText\n\n## Zwei\n\n- c\n';

  it('nimmt bei einer Überschrift den ganzen Abschnitt mit', () => {
    expect(moveBlock(text, 1, 6)).toEqual({ text: 'Vorab\n\n## Zwei\n\n- c\n\n## Eins\n\n- a\n- b\n\nText\n', line: 6 });
    expect(moveTargets(textParts(text), 1)).toEqual([0, 1, 4, 6]);
  });

  it('bewegt eine Liste allein und lässt sie nicht mit einer anderen zusammenwachsen', () => {
    expect(moveBlock(text, 2, 6)).toEqual({ text: 'Vorab\n\n## Eins\n\nText\n\n## Zwei\n\n- c\n\n- a\n- b\n', line: 10 });
  });

  it('behält den Abstand unbeteiligter Zeilen', () => {
    expect(moveBlock('a\nb\n\n\nc\n\nd', 3, 0)?.text).toBe('d\n\na\nb\n\n\nc');
  });

  it('tut nichts, wenn der Block dort schon steht', () => {
    expect(moveBlock(text, 1, 1)).toBeNull();
    expect(moveBlock(text, 1, 4)).toBeNull();
  });
});

describe('pastedText', () => {
  it('übersetzt Überschriften, Listen, Tabellen und Auszeichnungen', () => {
    const html = '<style>p{color:red}</style><h1><b>Titel</b></h1><p>Ein <strong>fetter</strong> und <em>kursiver</em> Text mit <a href="https://elbmp.de/">Link</a>.</p><ol><li><p>eins</p></li><li>zwei</li></ol><table><tr><th>A</th><th>B</th></tr><tr><td>1|2</td><td>3</td></tr></table>';
    expect(pastedText(html)).toBe('## Titel\n\nEin **fetter** und *kursiver* Text mit [Link](https://elbmp.de/).\n\n1. eins\n2. zwei\n\n| A | B |\n| 1/2 | 3 |');
  });

  it('nimmt die Hülle von Google Docs nicht als fett', () => {
    expect(pastedText('<b style="font-weight:normal"><p>Hallo</p><ul><li>Punkt</li></ul></b>')).toBe('Hallo\n\n- Punkt');
  });

  it('lässt unformatierten Text und unsichere Links in Ruhe', () => {
    expect(pastedText('<div><span>const a = 1;</span></div>')).toBeNull();
    expect(pastedText('<p><a href="javascript:alert(1)">klick</a></p>')).toBe('klick');
  });
});
