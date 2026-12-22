import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sources = readdirSync(import.meta.dirname, { recursive: true })
  .map(String)
  .filter((name) => name.endsWith('.tsx') && !name.endsWith('.test.tsx'));

describe('forms (NFR-08)', () => {
  it('NFR-08 every form is a POST, so one sent before its script runs never puts its fields in the address', () => {
    const forms = sources.flatMap((name) =>
      [...readFileSync(join(import.meta.dirname, name), 'utf8').matchAll(/<form\b[^>]*/g)].map(
        ([tag]) => ({ name, post: tag.includes('method="post"') }),
      ),
    );
    expect(forms.length).toBeGreaterThan(15);
    expect(forms.filter((form) => !form.post)).toEqual([]);
  });
});
