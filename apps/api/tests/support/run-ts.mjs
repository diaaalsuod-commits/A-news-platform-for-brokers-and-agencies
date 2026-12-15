// Runs an API command from its TypeScript source, for tests that spawn a command where no build
// exists (CI runs pnpm test before pnpm build, and Turborepo builds only the dependencies first):
//
//   node --import ./tests/support/run-ts.mjs src/console/<command>.ts
//
// A relative "./x.js" import from a .ts file resolves to "./x.ts", as TypeScript's NodeNext
// resolution does, and .ts files are compiled by @swc/core with the decorator options of
// vitest.config.ts, so NestJS gets its decorator metadata. Workspace packages resolve to their builds.
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { URL, fileURLToPath } from 'node:url';
import { transformSync } from '@swc/core';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier.startsWith('.') &&
      specifier.endsWith('.js') &&
      context.parentURL?.endsWith('.ts')
    ) {
      const candidate = new URL(`${specifier.slice(0, -3)}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(candidate))) {
        return { url: candidate.href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.startsWith('file:') || !url.endsWith('.ts')) {
      return nextLoad(url, context);
    }
    const filename = fileURLToPath(url);
    const { code } = transformSync(readFileSync(filename, 'utf8'), {
      filename,
      sourceMaps: 'inline',
      module: { type: 'es6' },
      jsc: {
        target: 'es2023',
        keepClassNames: true,
        parser: { syntax: 'typescript', decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    });
    return { format: 'module', source: code, shortCircuit: true };
  },
});
