import base from '@reih/config/eslint/base';
import boundaries from 'eslint-plugin-boundaries';

// The layers of CLAUDE.md (Architecture), adopted in docs/plans/laravel-mvc.md.
const NOT_ALLOWED =
  'CLAUDE.md: this import is not among the allowed directions (controllers -> services -> repositories -> models).';
const LAYERED =
  'CLAUDE.md: controllers -> services -> repositories -> models; a layer never imports the one above it.';
const OWNERSHIP =
  'CLAUDE.md: only repositories/<area>/ and the <area> seeder may import models/<area>/ (table ownership).';
const CROSS_AREA = 'CLAUDE.md: another area is reached only through services/<area>/index.ts.';
const PURE_POLICY =
  'CLAUDE.md: policies/ is pure TypeScript: no @nestjs/*, no drizzle-orm, no other layer.';
const MIDDLEWARE =
  'CLAUDE.md: middleware/ reaches a service only through services/<area>/index.ts.';
const SUPPORT = 'CLAUDE.md: support/ imports no area, no middleware and no providers.';
const ONE_WAY_AUTH =
  'docs/decisions.md (P3.1): auth imports no other area; it reaches them through its ports, bound in providers/identity-ports.module.ts.';
const ONE_WAY_AGENCY =
  'docs/decisions.md (P3.1): agency may not import admin; admin imports agency.';
const ONE_WAY_CONTENT =
  'docs/decisions.md (P4.1): content may import only admin among the areas; the areas that read content import it.';
const NOT_INTO_CONTENT =
  'docs/decisions.md (P4.1): admin and agency may not import content; content imports admin.';

/** The layers that hold one folder per area. */
const AREA_LAYERS = ['controller', 'service', 'repository', 'model', 'policy'];
/**
 * The areas that seed their own tables, each from src/database/seeders/<area>.seeder.ts. The seeders
 * folder is one element (a boundaries element is a folder), so ownership is checked by file name.
 */
const SEEDING_AREAS = ['admin', 'agency', 'audit', 'auth', 'content'];
const seederOf = (area) => ({
  element: { type: 'seeders', fileInternalPath: `${area}.seeder.ts` },
});
const sameArea = (type) => ({
  element: { type, captured: { area: '{{ from.element.captured.area }}' } },
});
/** An area by name; '!' and globs as in micromatch. */
const areaNamed = (area) => ({ element: { type: AREA_LAYERS, captured: { area } } });
const publicService = { element: { type: 'service', fileInternalPath: 'index.ts' } };
/** Infrastructure any layer may use. */
const infrastructure = [{ element: { type: ['support', 'config'] } }];

export default [
  ...base,
  {
    files: ['src/**/*.ts', 'tests/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'boundaries/root-path': import.meta.dirname,
      'import/resolver': { typescript: { project: './tsconfig.json' } },
      'boundaries/elements': [
        { type: 'tests', pattern: 'tests', partialMatch: false },
        {
          type: 'controller',
          pattern: 'src/controllers/*',
          partialMatch: false,
          capture: ['area'],
        },
        { type: 'service', pattern: 'src/services/*', partialMatch: false, capture: ['area'] },
        {
          type: 'repository',
          pattern: 'src/repositories/*',
          partialMatch: false,
          capture: ['area'],
        },
        { type: 'model', pattern: 'src/models/*', partialMatch: false, capture: ['area'] },
        { type: 'policy', pattern: 'src/policies/*', partialMatch: false, capture: ['area'] },
        { type: 'seeders', pattern: 'src/database/seeders', partialMatch: false },
        { type: 'middleware', pattern: 'src/middleware', partialMatch: false },
        { type: 'providers', pattern: 'src/providers', partialMatch: false },
        { type: 'support', pattern: 'src/support/*', partialMatch: false, capture: ['area'] },
        { type: 'config', pattern: 'src/config', partialMatch: false },
        { type: 'events', pattern: 'src/events', partialMatch: false },
        { type: 'listeners', pattern: 'src/listeners', partialMatch: false },
        { type: 'mail', pattern: 'src/mail', partialMatch: false },
        { type: 'console', pattern: 'src/console', partialMatch: false },
      ],
      // main.ts and app.setup.ts start the application; the Nest wiring is in src/providers and the
      // commands are in src/console.
      'boundaries/files': [{ pattern: ['src/*.ts'], category: 'app' }],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          // checkInternals covers imports inside one element, such as a model importing a repository
          // of its own area. checkAllOrigins covers packages, which the pure policies restrict.
          checkInternals: true,
          checkAllOrigins: true,
          default: 'disallow',
          message: NOT_ALLOWED,
          // The last policy that matches decides.
          policies: [
            { allow: { to: { module: { origin: ['external', 'core'] } } } },

            // Every allowed import, by layer. Anything not allowed here is refused by the default.
            {
              from: { element: { type: 'controller' } },
              allow: {
                to: [
                  sameArea('controller'),
                  sameArea('service'),
                  sameArea('policy'),
                  publicService,
                  { element: { type: 'middleware' } },
                  ...infrastructure,
                ],
              },
            },
            {
              from: { element: { type: 'service' } },
              allow: {
                to: [
                  sameArea('service'),
                  sameArea('repository'),
                  sameArea('policy'),
                  publicService,
                  { element: { type: ['events', 'mail'] } },
                  ...infrastructure,
                ],
              },
            },
            {
              from: { element: { type: 'repository' } },
              allow: {
                to: [
                  sameArea('repository'),
                  sameArea('model'),
                  sameArea('policy'),
                  ...infrastructure,
                ],
              },
            },
            {
              from: { element: { type: 'model' } },
              allow: {
                to: [
                  sameArea('model'),
                  { element: { type: 'support', captured: { area: 'database' } } },
                ],
              },
            },
            {
              from: { element: { type: 'policy' } },
              allow: {
                to: [
                  sameArea('policy'),
                  { element: { type: 'support', captured: { area: 'localization' } } },
                  {
                    element: {
                      type: 'support',
                      captured: { area: 'files' },
                      fileInternalPath: 'file-types.ts',
                    },
                  },
                ],
              },
            },
            // A seeder writes its own area's tables; seed-helpers.ts is shared by all of them.
            {
              from: { element: { type: 'seeders' } },
              allow: { to: [{ element: { type: 'seeders' } }, ...infrastructure] },
            },
            ...SEEDING_AREAS.map((area) => ({
              from: seederOf(area),
              allow: {
                to: [
                  { element: { type: ['model', 'policy'], captured: { area } } },
                  { element: { type: 'seeders', fileInternalPath: 'seed-helpers.ts' } },
                ],
              },
            })),
            {
              from: { element: { type: 'middleware' } },
              allow: {
                to: [
                  { element: { type: ['middleware', 'policy'] } },
                  publicService,
                  ...infrastructure,
                ],
              },
            },
            // rate-limit.ts also defines RateLimitModule (docs/plans/laravel-mvc.md, Q12), which needs
            // RedisModule. The one import of providers/ outside providers/.
            {
              from: { element: { type: 'middleware', fileInternalPath: 'rate-limit.ts' } },
              allow: {
                to: { element: { type: 'providers', fileInternalPath: 'redis.module.ts' } },
              },
            },
            {
              from: { element: { type: 'support' } },
              allow: { to: [{ element: { type: ['support', 'config'] } }] },
            },
            {
              from: { element: { type: ['config', 'events', 'mail'] } },
              allow: {
                to: [{ element: { type: ['config', 'events', 'mail'] } }, ...infrastructure],
              },
            },
            {
              from: { element: { type: 'listeners' } },
              allow: {
                to: [
                  { element: { type: ['listeners', 'events'] } },
                  publicService,
                  ...infrastructure,
                ],
              },
            },
            // Wiring: the Nest modules, the app files and the commands may import any layer.
            {
              from: [
                { element: { type: ['providers', 'console'] } },
                { file: { categories: 'app' } },
              ],
              allow: { to: [{ element: { type: ['*'] } }, { file: { categories: 'app' } }] },
            },
            // Tests may import any file they test, and share their setup in tests/support.
            {
              from: { element: { type: 'tests' } },
              allow: { to: [{ element: { type: ['*'] } }, { file: { categories: 'app' } }] },
            },

            // Refusals with their own message. Last, so they win over the allows above.
            {
              from: { element: { type: ['repository', 'model', 'policy', 'seeders'] } },
              disallow: {
                to: { element: { type: ['controller', 'service', 'middleware', 'providers'] } },
              },
              message: LAYERED,
            },
            {
              from: { element: { type: 'service' } },
              disallow: { to: { element: { type: ['controller', 'middleware', 'providers'] } } },
              message: LAYERED,
            },
            {
              from: { element: { type: 'model' } },
              disallow: { to: { element: { type: 'repository' } } },
              message: LAYERED,
            },
            {
              from: { element: { type: ['controller', 'middleware'] } },
              disallow: { to: { element: { type: ['repository', 'model', 'seeders'] } } },
              message: LAYERED,
            },
            {
              from: { element: { type: 'repository' } },
              disallow: {
                to: {
                  element: {
                    type: 'model',
                    captured: { area: '!{{ from.element.captured.area }}' },
                  },
                },
              },
              message: OWNERSHIP,
            },
            ...SEEDING_AREAS.map((area) => ({
              from: seederOf(area),
              disallow: { to: { element: { type: 'model', captured: { area: `!${area}` } } } },
              message: OWNERSHIP,
            })),
            {
              from: { element: { type: 'seeders', fileInternalPath: 'seed-helpers.ts' } },
              disallow: { to: { element: { type: 'model' } } },
              message: OWNERSHIP,
            },
            {
              from: { element: { type: ['service', 'console', 'listeners'] } },
              disallow: { to: { element: { type: 'model' } } },
              message: OWNERSHIP,
            },
            {
              from: { element: { type: ['controller', 'service'] } },
              disallow: {
                to: {
                  element: {
                    type: AREA_LAYERS,
                    captured: { area: '!{{ from.element.captured.area }}' },
                    fileInternalPath: '!index.ts',
                  },
                },
              },
              message: CROSS_AREA,
            },
            {
              from: { element: { type: 'policy' } },
              disallow: {
                to: [
                  {
                    module: {
                      origin: 'external',
                      source: ['@nestjs/*', 'drizzle-orm', 'drizzle-orm/*'],
                    },
                  },
                  { element: { type: ['controller', 'service', 'repository', 'model'] } },
                ],
              },
              message: PURE_POLICY,
            },
            {
              from: { element: { type: 'middleware' } },
              disallow: {
                to: { element: { type: 'service', fileInternalPath: '!index.ts' } },
              },
              message: MIDDLEWARE,
            },
            {
              from: { element: { type: 'support' } },
              disallow: {
                to: { element: { type: [...AREA_LAYERS, 'middleware', 'providers', 'seeders'] } },
              },
              message: SUPPORT,
            },

            // The graph runs one way: admin -> agency -> auth, content -> admin
            // (tests/unit/architecture/area-graph.test.ts).
            {
              from: areaNamed('auth'),
              disallow: { to: areaNamed('!auth') },
              message: ONE_WAY_AUTH,
            },
            {
              from: areaNamed('agency'),
              disallow: { to: areaNamed('admin') },
              message: ONE_WAY_AGENCY,
            },
            {
              from: areaNamed('content'),
              disallow: { to: areaNamed('!(content|admin)') },
              message: ONE_WAY_CONTENT,
            },
            {
              from: [areaNamed('admin'), areaNamed('agency')],
              disallow: { to: areaNamed('content') },
              message: NOT_INTO_CONTENT,
            },
          ],
        },
      ],
    },
  },
];
