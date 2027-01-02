import { describe, expect, it } from 'vitest';
import { feedbackLines, withoutSource, type FeedbackEntry } from './feedback';

const entry = (id: number, kind: FeedbackEntry['kind']): FeedbackEntry => ({ id: `feedback-${id}`, at: `15:0${id}`, kind, source: '', text: '' });

describe('Rückmeldungen ordnen', () => {
  it('nimmt den Rufnamen nur am Anfang der Meldung heraus', () => {
    expect(withoutSource('Rettung Elbstadt 02-87-01 mit Sprechwunsch', '02-87-01')).toBe('Sprechwunsch');
    expect(withoutSource('7_RTW_1 mit Sprechwunsch', '64-83-01', '7_RTW_1')).toBe('Sprechwunsch');
    expect(withoutSource('1-HLF-1 an der Einsatzstelle', '1-HLF-1')).toBe('an der Einsatzstelle');
    expect(withoutSource('Patient an 02-87-01 übergeben', '02-87-01')).toBe('Patient an 02-87-01 übergeben');
    expect(withoutSource('02-87-01', '02-87-01')).toBe('02-87-01');
  });

  it('faltet nur aufeinanderfolgende Systemmeldungen', () => {
    const lines = feedbackLines([entry(1, 'system'), entry(2, 'command'), entry(3, 'feedback'), entry(4, 'system')], 'all');
    expect(lines.map((line) => line.id)).toEqual(['feedback-4', 'feedback-3', 'folded-feedback-1']);
  });
});
