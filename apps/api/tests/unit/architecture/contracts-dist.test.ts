import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as built from '@reih/contracts';
import { describe, expect, it } from 'vitest';

/**
 * The API reads @reih/contracts from its build (packages/contracts/dist), never from its source, and
 * Turborepo may restore that build from its cache. On 2026-12-03 a cached build held an empty
 * dist/queues.js, so catalogPdfQueueName was undefined and only a queue test failed, far from the
 * cause (docs/decisions.md). This test names the cause instead.
 *
 * The source is loaded through a dynamic import of its file URL, so neither the API's tsconfig nor
 * ESLint boundaries treat another package's src as an import of the API; Vitest compiles it.
 */
const SOURCE_INDEX = pathToFileURL(
  join(import.meta.dirname, '../../../../../packages/contracts/src/index.ts'),
).href;

const REBUILD =
  'The built @reih/contracts (packages/contracts/dist) is incomplete: rebuild @reih/contracts with --force ' +
  '(pnpm turbo run build --filter=@reih/contracts --force).';

describe('built @reih/contracts', () => {
  it('NFR-13 exports every name of packages/contracts/src/index.ts with a defined value', async () => {
    const source = (await import(SOURCE_INDEX)) as Record<string, unknown>;
    const exported = built as Record<string, unknown>;
    const names = Object.keys(source);
    expect(names.length, 'the contracts source exports names').toBeGreaterThan(0);

    const missing = names.filter((name) => exported[name] === undefined).sort();
    expect(missing, `${REBUILD} Missing or undefined: ${missing.join(', ')}`).toEqual([]);
  });
});
