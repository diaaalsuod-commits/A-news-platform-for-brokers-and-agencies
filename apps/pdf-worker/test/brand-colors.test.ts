import { describe, expect, it } from 'vitest';
import {
  contrastOnWhite,
  DARK_TEXT,
  LARGE_TEXT,
  readableOnWhite,
  SMALL_TEXT,
} from '../src/render/brand-colors.js';
import { catalogHtml } from '../src/render/templates.js';
import { arabicSnapshot } from './fixtures.js';

const NAVY = '#1F3A5F';
const GOLD = '#C9A227';

describe('brand colours as text on white (NFR-14, FR-AGY-01)', () => {
  it('NFR-14 the contrast is the one of WCAG', () => {
    expect(contrastOnWhite('#000000')).toBeCloseTo(21, 5);
    expect(contrastOnWhite('#ffffff')).toBeCloseTo(1, 5);
    expect(contrastOnWhite('#767676')).toBeCloseTo(4.54, 2);
    expect(contrastOnWhite(GOLD)).toBeCloseTo(2.42, 2);
    expect(contrastOnWhite(DARK_TEXT)).toBeGreaterThan(14);
  });

  it('NFR-14 the default gold gives way to the default navy, at both sizes', () => {
    expect(readableOnWhite(GOLD, NAVY, LARGE_TEXT)).toBe(NAVY);
    expect(readableOnWhite(GOLD, NAVY, SMALL_TEXT)).toBe(NAVY);
    expect(readableOnWhite(NAVY, NAVY, SMALL_TEXT)).toBe(NAVY);
  });

  it('NFR-14 a light primary gives way to the dark text, alone and as the second choice', () => {
    expect(readableOnWhite('#FDE68A', '#FDE68A', SMALL_TEXT)).toBe(DARK_TEXT);
    expect(readableOnWhite(GOLD, '#FDE68A', LARGE_TEXT)).toBe(DARK_TEXT);
  });

  it('NFR-14 a dark secondary is kept, also beside a light primary', () => {
    expect(readableOnWhite('#134E4A', '#FDE68A', LARGE_TEXT)).toBe('#134E4A');
    expect(readableOnWhite('#134E4A', '#FDE68A', SMALL_TEXT)).toBe('#134E4A');
  });

  it('NFR-14 a colour between the two limits is kept for large text only', () => {
    const teal = '#0D9488';
    expect(contrastOnWhite(teal)).toBeGreaterThan(LARGE_TEXT);
    expect(contrastOnWhite(teal)).toBeLessThan(SMALL_TEXT);
    expect(readableOnWhite(teal, NAVY, LARGE_TEXT)).toBe(teal);
    expect(readableOnWhite(teal, NAVY, SMALL_TEXT)).toBe(NAVY);
  });

  it('NFR-14 FR-CAT-04 the page writes in the readable colours, and keeps the gold as a line', () => {
    const base = arabicSnapshot();
    const html = catalogHtml(
      { ...base, agency: { ...base.agency, primaryColor: NAVY, secondaryColor: GOLD } },
      {
        file: (key) => key,
        fontFaces: '',
        maps: { moduleUrl: '', cssUrl: '', style: '' },
      },
    );
    const rule = (selector: string) =>
      new RegExp(`(?:^|\\n)${selector.replace('.', '\\.')} \\{([^}]*)\\}`).exec(html)?.[1] ?? '';
    for (const selector of ['h1', 'h2', 'h3', '.kicker', '.agency']) {
      expect(rule(selector), selector).toContain(`color: ${NAVY};`);
      expect(rule(selector), selector).not.toContain(GOLD);
    }
    expect(rule('.brand')).toContain(`border-bottom: 2px solid ${GOLD}`);
  });
});
