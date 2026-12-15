import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The design tokens of docs/design/ui/README.md, read from styles.css, and the contrast each pair
 * must keep (WCAG 2.1 AA: 4.5:1 for text, 3:1 for the boundary of a control and the focus ring).
 */
const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const root = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
const tokens = Object.fromEntries(
  [...root.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [
    name,
    value!.trim().toUpperCase(),
  ]),
);

const token = (name: string): string => {
  const value = tokens[name];
  if (!value) throw new Error(`styles.css has no --${name}`);
  return value;
};

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

const WHITE = '#FFFFFF';

describe('design tokens (docs/design/ui/README.md)', () => {
  it('NFR-14 the README values, with the two contrast fixes', () => {
    expect({
      teal: token('teal'),
      'teal-ink': token('teal-ink'),
      'teal-tint': token('teal-tint'),
      navy: token('navy'),
      'navy-mute': token('navy-mute'),
      ink: token('ink'),
      mute: token('mute'),
      bg: token('bg'),
      surface: token('surface'),
      line: token('line'),
      field: token('field'),
      amber: token('amber'),
      'amber-ink': token('amber-ink'),
      'amber-tint': token('amber-tint'),
      danger: token('danger'),
    }).toEqual({
      teal: '#0F6B6B',
      'teal-ink': '#0B5050',
      'teal-tint': '#E6F2F1',
      navy: '#0F172A',
      'navy-mute': '#9CA3AF',
      ink: '#111827',
      // The PDF's #6B7280 is 4.43:1 on the background; #D1D5DB for fields is 1.47:1.
      mute: '#5B6472',
      bg: '#F4F5F7',
      surface: '#FFFFFF',
      line: '#E5E7EB',
      field: '#848B98',
      amber: '#B45309',
      'amber-ink': '#92400E',
      'amber-tint': '#FEF3C7',
      danger: '#B91C1C',
    });
  });

  const text: [string, string, string][] = [
    ['white on teal (primary buttons, active items)', WHITE, token('teal')],
    ['teal links on the surface', token('teal'), token('surface')],
    ['teal links on the background', token('teal'), token('bg')],
    ['teal text on its tint (verified, available)', token('teal-ink'), token('teal-tint')],
    ['white on navy (ops sidebar, dark buttons)', WHITE, token('navy')],
    ['navy-mute on navy (sidebar group, user line)', token('navy-mute'), token('navy')],
    ['text on the surface', token('ink'), token('surface')],
    ['text on the background', token('ink'), token('bg')],
    ['muted text on the background', token('mute'), token('bg')],
    ['muted text on the surface', token('mute'), token('surface')],
    ['muted text on table headers', token('mute'), token('subtle')],
    ['amber badge text on its tint', token('amber-ink'), token('amber-tint')],
    ['amber note text on the note tint', token('amber-ink'), token('note-tint')],
    ['danger text on the surface', token('danger'), token('surface')],
    ['danger text on its tint', token('danger'), token('danger-tint')],
    ['secondary text on a chip', token('ink-2'), token('chip')],
  ];
  it.each(text)('NFR-14 text contrast at least 4.5:1: %s', (_, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  const boundaries: [string, string, string][] = [
    ['form-field borders on the surface', token('field'), token('surface')],
    ['the focus ring on the surface', token('focus'), token('surface')],
    ['the focus ring on the background', token('focus'), token('bg')],
    ['the amber marker on the surface', token('amber'), token('surface')],
  ];
  it.each(boundaries)('NFR-14 non-text contrast at least 3:1: %s', (_, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3);
  });

  it('NFR-14 the README contrast figures', () => {
    const round = (value: number) => Math.round(value * 10) / 10;
    expect(round(contrast(WHITE, token('teal')))).toBe(6.3);
    expect(round(contrast(token('teal-ink'), token('teal-tint')))).toBe(8.1);
    expect(round(contrast(WHITE, token('navy')))).toBe(17.9);
    expect(round(contrast(token('navy-mute'), token('navy')))).toBe(7);
    expect(round(contrast(token('mute'), token('bg')))).toBe(5.5);
    expect(round(contrast(token('field'), token('surface')))).toBe(3.4);
    expect(round(contrast(token('amber'), token('surface')))).toBe(5);
    expect(round(contrast(token('amber-ink'), token('amber-tint')))).toBe(6.4);
    expect(round(contrast(token('danger'), token('surface')))).toBe(6.5);
  });
});
