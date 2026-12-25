import { describe, expect, it } from 'vitest';
import { formatAnswer, readOnlyUrl } from '../../../src/console/assistant-ask.js';

describe('assistant:ask', () => {
  it('opens the database for reading only', () => {
    const url = new URL(readOnlyUrl('postgres://user:p%40ss@localhost:5432/reih'));
    expect(url.searchParams.get('options')).toBe('-c default_transaction_read_only=on');
    expect(url.pathname).toBe('/reih');
    expect(decodeURIComponent(url.password)).toBe('p@ss');
  });

  it('prints the whole answer with its options', () => {
    const printed = formatAnswer('x', 'سؤال', {
      conversationId: '6a1f3c1e-0000-4000-8000-000000000001',
      kind: 'CLARIFY',
      displayText: 'أي مكان \u20665\u2069 تقصد؟',
      speechText: 'أي مكان تقصد؟',
      general: false,
      notes: [],
      data: null,
      items: [],
      total: 0,
      options: [
        { id: '1', name: 'المزة' },
        { id: '2', name: 'المزرعة' },
      ],
      project: null,
      map: null,
      rate: null,
    });
    expect(printed).toContain('أي مكان 5 تقصد؟');
    expect(printed).toContain('المزة | المزرعة');
  });
});
