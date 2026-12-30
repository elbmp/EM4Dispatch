import { describe, expect, it } from 'vitest';
import { diffCount, diffLines, foldDiff } from './line-diff';

describe('Zeilenvergleich', () => {
  it('nummeriert beide Seiten und markiert nur die geänderten Wörter', () => {
    const lines = diffLines('a\nPort 80 offen\nc', 'a\nPort 81 offen\nc\nd');
    expect(lines.map((line) => [line.kind, line.old, line.new])).toEqual([
      ['same', 1, 1],
      ['del', 2, null],
      ['add', null, 2],
      ['same', 3, 3],
      ['add', null, 4],
    ]);
    expect(lines[2]!.pieces.filter((piece) => piece.changed).map((piece) => piece.text)).toEqual(['81']);
    expect(diffCount(lines)).toEqual({ added: 2, removed: 1 });
  });

  it('klappt lange unveränderte Strecken ein', () => {
    const before = Array.from({ length: 20 }, (_, index) => `Zeile ${index}`);
    const rows = foldDiff(diffLines(before.join('\n'), [...before, 'neu'].join('\n')));
    expect(rows[0]).toEqual({ kind: 'gap', count: 18 });
    expect(rows).toHaveLength(4);
  });
});
