import base from '@reih/config/eslint/base';
import boundaries from 'eslint-plugin-boundaries';

const RULE_1 = 'CLAUDE.md rule 1: a module may import another module only through its index.ts.';
const RULE_3 =
  'CLAUDE.md rule 3: models/rules/ is pure TypeScript and may not import @nestjs/*, drizzle-orm or the other models/ folders.';
const DIRECTION =
  'CLAUDE.md rule 3: inside a module the direction is controllers/ -> services/ -> models/; of models/, a controller may use only models/rules/.';
const RULE_5 = 'CLAUDE.md rule 5: shared/ may not import a module.';
const ONE_WAY_IDENTITY =
  'docs/decisions.md (P3.1): identity (area auth) imports no other module; it reaches them through its ports, bound in identity-ports.module.ts.';
const ONE_WAY_AGENCY =
  'docs/decisions.md (P3.1): agency may not import admin; admin imports agency.';
const ONE_WAY_CONTENT =
  'docs/decisions.md (P4.1): content may import only admin among the modules; the modules that read content import it.';
const NOT_INTO_CONTENT =
  'docs/decisions.md (P4.1): admin and agency may not import content; content imports admin.';

// The layout of docs/plans/laravel-mvc.md. Until its cleanup commit, the modules not moved yet keep
// the rules above, and the two layouts may import each other only through the public files.
const LAYERED =
  'docs/plans/laravel-mvc.md: controllers -> services -> repositories -> models; a layer never imports the one above it.';
const OWNERSHIP =
  'docs/plans/laravel-mvc.md: only repositories/<area>/ and the <area> seeder may import models/<area>/ (table ownership).';
const CROSS_AREA =
  'docs/plans/laravel-mvc.md: another area is reached only through services/<area>/index.ts.';
const PURE_POLICY =
  'docs/plans/laravel-mvc.md: policies/ is pure TypeScript: no @nestjs/*, no drizzle-orm, no other layer.';
const MIDDLEWARE =
  'docs/plans/laravel-mvc.md: middleware/ reaches a service only through services/<area>/index.ts.';
const SUPPORT =
  'docs/plans/laravel-mvc.md: support/ imports no area, no middleware and no providers.';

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
/** An old module, or an area of the layered layout, by name; '!' and globs as in micromatch. */
const moduleNamed = (module) => ({ element: { type: 'module', captured: { module } } });
const areaNamed = (area) => ({ element: { type: AREA_LAYERS, captured: { area } } });
const publicService = { element: { type: 'service', fileInternalPath: 'index.ts' } };
const moduleIndex = { element: { type: 'module', fileInternalPath: 'index.ts' } };
/** Infrastructure any layer may use: the old shared/ until it has moved, and its new folders. */
const infrastructure = [{ element: { type: ['shared', 'support', 'config'] } }];

export default [
  ...base,
  {
    files: ['src/**/*.ts', 'test/**/*.ts', 'tests/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'boundaries/root-path': import.meta.dirname,
      'import/resolver': { typescript: { project: './tsconfig.json' } },
      'boundaries/elements': [
        { type: 'module', pattern: 'src/modules/*', partialMatch: false, capture: ['module'] },
        { type: 'shared', pattern: 'src/shared/*', partialMatch: false, capture: ['area'] },
        { type: 'test', pattern: 'test', partialMatch: false },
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
      // main.ts, app.module.ts and app.setup.ts wire the application together, and src/cli does the
      // same for the command-line seeds.
      'boundaries/files': [{ pattern: ['src/*.ts', 'src/cli/*.ts'], category: 'app' }],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          // checkInternals covers a models/rules/ file importing models/repositories/ or models/schema/
          // in its own module.
          // checkAllOrigins covers packages, which rule 3 restricts.
          checkInternals: true,
          checkAllOrigins: true,
          default: 'disallow',
          message: RULE_1,
          // The last policy that matches decides.
          policies: [
            { allow: { to: { module: { origin: ['external', 'core'] } } } },
            {
              from: { element: { type: 'module' } },
              allow: {
                to: {
                  element: {
                    type: 'module',
                    captured: { module: '{{ from.element.captured.module }}' },
                  },
                },
              },
            },
            {
              from: [{ element: { type: ['module', 'test'] } }, { file: { categories: 'app' } }],
              allow: { to: { element: { type: 'module', fileInternalPath: 'index.ts' } } },
            },
            {
              from: [
                { element: { type: ['module', 'shared', 'test'] } },
                { file: { categories: 'app' } },
              ],
              allow: { to: { element: { type: 'shared' } } },
            },
            {
              from: [{ element: { type: 'test' } }, { file: { categories: 'app' } }],
              allow: { to: { file: { categories: 'app' } } },
            },
            // Tests share their setup, for example test/support/identity-app.ts.
            {
              from: { element: { type: 'test' } },
              allow: { to: { element: { type: 'test' } } },
            },
            {
              from: { element: { type: 'shared' } },
              disallow: { to: { element: { type: 'module' } } },
              message: RULE_5,
            },
            {
              from: { element: { type: 'module', fileInternalPath: 'models/rules/**' } },
              disallow: {
                to: [
                  { module: { origin: 'external', source: ['@nestjs/*', 'drizzle-orm'] } },
                  { element: { type: 'module', fileInternalPath: 'models/!(rules)/**' } },
                ],
              },
              message: RULE_3,
            },
            // Rule 3, the direction: a layer never imports the one above it, and a controller reaches the
            // data only through a service. The module file at the root wires every layer.
            {
              from: { element: { type: 'module', fileInternalPath: 'controllers/**' } },
              disallow: {
                to: { element: { type: 'module', fileInternalPath: 'models/!(rules)/**' } },
              },
              message: DIRECTION,
            },
            {
              from: { element: { type: 'module', fileInternalPath: 'services/**' } },
              disallow: { to: { element: { type: 'module', fileInternalPath: 'controllers/**' } } },
              message: DIRECTION,
            },
            {
              from: { element: { type: 'module', fileInternalPath: 'models/**' } },
              disallow: {
                to: [
                  { element: { type: 'module', fileInternalPath: 'controllers/**' } },
                  { element: { type: 'module', fileInternalPath: 'services/**' } },
                ],
              },
              message: DIRECTION,
            },

            // ---- The layered layout (docs/plans/laravel-mvc.md) ----
            // Every allowed import, by layer. Anything not allowed here is refused by the default.
            {
              from: { element: { type: 'controller' } },
              allow: {
                to: [
                  sameArea('controller'),
                  sameArea('service'),
                  sameArea('policy'),
                  publicService,
                  moduleIndex,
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
                  moduleIndex,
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
                  { element: { type: ['shared', 'support'], captured: { area: 'database' } } },
                ],
              },
            },
            {
              from: { element: { type: 'policy' } },
              allow: {
                to: [
                  sameArea('policy'),
                  { element: { type: ['shared', 'support'], captured: { area: 'localization' } } },
                  {
                    element: {
                      type: ['shared', 'support'],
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
                  moduleIndex,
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
              allow: { to: [{ element: { type: ['support', 'config', 'shared'] } }] },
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
            // Until the cleanup: the modules not moved yet use the new folders as they use shared/.
            {
              from: { element: { type: ['module', 'shared'] } },
              allow: {
                to: [
                  publicService,
                  {
                    element: {
                      type: [
                        'providers',
                        'middleware',
                        'events',
                        'mail',
                        'support',
                        'config',
                        'seeders',
                      ],
                    },
                  },
                ],
              },
            },
            // Tests may import any file they test.
            {
              from: { element: { type: ['test', 'tests'] } },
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
              from: { element: { type: ['service', 'console', 'listeners', 'module', 'shared'] } },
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
                to: { element: { type: [...AREA_LAYERS, 'middleware', 'providers', 'module'] } },
              },
              message: SUPPORT,
            },

            // The graph runs one way: admin -> agency -> identity (tests/unit/architecture/area-graph.test.ts).
            // Each rule names the old module and its new area, so it holds in both layouts.
            {
              from: [moduleNamed('identity'), areaNamed('auth')],
              disallow: { to: [moduleNamed('!identity'), areaNamed('!auth')] },
              message: ONE_WAY_IDENTITY,
            },
            {
              from: [moduleNamed('agency'), areaNamed('agency')],
              disallow: { to: [moduleNamed('admin'), areaNamed('admin')] },
              message: ONE_WAY_AGENCY,
            },
            // content -> admin -> agency -> identity. Content reaches nothing else, and the
            // modules below it never reach back, which would close a cycle.
            {
              from: [moduleNamed('content'), areaNamed('content')],
              disallow: { to: [moduleNamed('!(content|admin)'), areaNamed('!(content|admin)')] },
              message: ONE_WAY_CONTENT,
            },
            {
              from: [
                moduleNamed('admin'),
                moduleNamed('agency'),
                areaNamed('admin'),
                areaNamed('agency'),
              ],
              disallow: { to: [moduleNamed('content'), areaNamed('content')] },
              message: NOT_INTO_CONTENT,
            },
          ],
        },
      ],
    },
  },
];
