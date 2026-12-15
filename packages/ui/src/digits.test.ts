import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asNullableNumber, asOptionalNumber, fieldNumber, latinDigits } from './utils/digits';

// Owner decision of 2026-12-05 (docs/decisions.md): digits in form fields are Latin (0–9) in both
// languages. Chromium writes a type="number" value in the browser's own digits, so no field may use it.

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return tsxFiles(path);
    return name.endsWith('.tsx') ? [path] : [];
  });
}

describe('Latin digits in number fields (owner decision 2026-12-05)', () => {
  it('no screen uses type="number", whose digits follow the browser language', () => {
    const offenders = tsxFiles(import.meta.dirname).filter((file) =>
      /type=["{']+number["}']/.test(readFileSync(file, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('Arabic-Indic and extended Arabic-Indic digits become 0–9, and ٫ becomes a point', () => {
    expect(latinDigits('٢٠٢٩')).toBe('2029');
    expect(latinDigits('۵۵٫۳۴۵۵')).toBe('55.3455');
    expect(latinDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
    expect(latinDigits('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789');
  });

  it('Latin text and other characters are left as they are', () => {
    expect(latinDigits('25.2005')).toBe('25.2005');
    expect(latinDigits('-1e3 abc')).toBe('-1e3 abc');
  });

  it('a field typed on an Arabic keyboard gives the same number as on a Latin one', () => {
    expect(fieldNumber('٢٥٫٢٠٠٥')).toBe(25.2005);
    expect(fieldNumber(' 2029 ')).toBe(2029);
    expect(fieldNumber('abc')).toBeNaN();
    expect(asOptionalNumber('١٤')).toBe(14);
    expect(asNullableNumber('۹۹')).toBe(99);
  });

  it('an empty field is not set (optional) or cleared (nullable), as before', () => {
    for (const empty of ['', null, undefined]) {
      expect(asOptionalNumber(empty)).toBeUndefined();
      expect(asNullableNumber(empty)).toBeNull();
    }
  });
});
