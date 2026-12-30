// Zeilenvergleich wie bei git, dazu die geänderten Wörter innerhalb einer Zeile.

export interface DiffPiece {
  text: string;
  changed: boolean;
}

export interface DiffLine {
  kind: 'same' | 'add' | 'del';
  old: number | null;
  new: number | null;
  pieces: DiffPiece[];
}

export interface DiffGap {
  kind: 'gap';
  count: number;
}

type Step<T> = { kind: DiffLine['kind']; value: T };

// shortcut: quadratische Tabelle, ein Artikel hat unter 100 Zeilen. Ab einigen Tausend Zeilen Myers nehmen.
function compare<T>(before: T[], after: T[]): Step<T>[] {
  const table = Array.from({ length: before.length + 1 }, () => new Uint32Array(after.length + 1));
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      table[i]![j] = before[i] === after[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
    }
  }
  const steps: Step<T>[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      steps.push({ kind: 'same', value: before[i]! });
      i += 1;
      j += 1;
    } else if (i < before.length && (j === after.length || table[i + 1]![j]! >= table[i]![j + 1]!)) {
      steps.push({ kind: 'del', value: before[i]! });
      i += 1;
    } else {
      steps.push({ kind: 'add', value: after[j]! });
      j += 1;
    }
  }
  return steps;
}

function words(before: string, after: string): [DiffPiece[], DiffPiece[]] {
  const split = (text: string): string[] => text.match(/[\p{L}\p{N}]+|\s+|./gu) ?? [];
  const steps = compare(split(before), split(after));
  const side = (skip: DiffLine['kind']): DiffPiece[] => {
    const pieces: DiffPiece[] = [];
    for (const step of steps) {
      if (step.kind === skip) continue;
      const changed = step.kind !== 'same';
      const last = pieces.at(-1);
      if (last && last.changed === changed) last.text += step.value;
      else pieces.push({ text: step.value, changed });
    }
    return pieces;
  };
  const same = steps.filter((step) => step.kind === 'same').reduce((sum, step) => sum + step.value.length, 0);
  // Haben die Zeilen kaum etwas gemeinsam, hilft Wort für Wort nicht.
  if (same * 3 < Math.max(before.length, after.length)) return [[{ text: before, changed: false }], [{ text: after, changed: false }]];
  return [side('add'), side('del')];
}

export function diffLines(before: string, after: string): DiffLine[] {
  const lines: DiffLine[] = [];
  let oldLine = 0;
  let newLine = 0;
  for (const step of compare(before.split('\n'), after.split('\n'))) {
    if (step.kind !== 'add') oldLine += 1;
    if (step.kind !== 'del') newLine += 1;
    lines.push({
      kind: step.kind,
      old: step.kind === 'add' ? null : oldLine,
      new: step.kind === 'del' ? null : newLine,
      pieces: [{ text: step.value, changed: false }],
    });
  }
  // Eine Gruppe aus gelöschten und neuen Zeilen gehört paarweise zusammen.
  for (let index = 0; index < lines.length; ) {
    let removed = index;
    while (lines[removed]?.kind === 'del') removed += 1;
    let added = removed;
    while (lines[added]?.kind === 'add') added += 1;
    for (let pair = 0; index + pair < removed && removed + pair < added; pair += 1) {
      const [left, right] = words(lines[index + pair]!.pieces[0]!.text, lines[removed + pair]!.pieces[0]!.text);
      lines[index + pair]!.pieces = left;
      lines[removed + pair]!.pieces = right;
    }
    index = Math.max(added, index + 1);
  }
  return lines;
}

/** Lange unveränderte Strecken zusammenfassen. */
export function foldDiff(lines: DiffLine[], context = 2): (DiffLine | DiffGap)[] {
  const near = lines.map((_, index) => lines.slice(Math.max(0, index - context), index + context + 1).some((line) => line.kind !== 'same'));
  const folded: (DiffLine | DiffGap)[] = [];
  lines.forEach((line, index) => {
    const last = folded.at(-1);
    if (near[index]) folded.push(line);
    else if (last?.kind === 'gap') last.count += 1;
    else folded.push({ kind: 'gap', count: 1 });
  });
  return folded;
}

export function diffCount(lines: DiffLine[]): { added: number; removed: number } {
  return { added: lines.filter((line) => line.kind === 'add').length, removed: lines.filter((line) => line.kind === 'del').length };
}
