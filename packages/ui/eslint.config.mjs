import base from '@reih/config/eslint/base';
import boundaries from 'eslint-plugin-boundaries';

// The folders of src/, as the README.md of each one describes them.
const NOT_ALLOWED =
  'packages/ui: this import is not among the allowed directions (views -> components, map -> hooks -> view-models -> utils); see the README.md of the folder.';
const NO_VIEWS = 'packages/ui: only views/ imports views/ (components/README.md).';
const NO_JSX_IN_HOOKS =
  'packages/ui: hooks/ has no JSX, so it imports no component (hooks/README.md).';
const PURE =
  'packages/ui: view-models/ is pure: no React, no component, no hook and no API call, only the error type of api/errors.ts (view-models/README.md).';
const SMALL_HELPERS =
  'packages/ui: utils/ has no JSX, no API call and no logic of one screen, only the error type of api/errors.ts (utils/README.md).';

const FOLDERS = ['views', 'components', 'map', 'hooks', 'view-models', 'api', 'utils'];
const to = (...types) => ({ element: { type: types } });
/** One file of a folder, by its name without the folder. */
const file = (type, fileInternalPath) => ({ element: { type, fileInternalPath } });
/** navigation.ts, routing.ts and the other files directly in src/. */
const root = { file: { categories: 'root' } };

export default [
  ...base,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { boundaries },
    settings: {
      'boundaries/root-path': import.meta.dirname,
      'import/resolver': { node: { extensions: ['.ts', '.tsx'] } },
      'boundaries/elements': FOLDERS.map((type) => ({
        type,
        pattern: `src/${type}`,
        partialMatch: false,
      })),
      'boundaries/files': [{ pattern: ['src/*.ts'], category: 'root' }],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          checkAllOrigins: true,
          default: 'disallow',
          message: NOT_ALLOWED,
          // The last policy that matches decides.
          policies: [
            { allow: { to: { module: { origin: ['external', 'core'] } } } },
            { from: root, allow: { to: [to('*'), root] } },
            { from: to('views'), allow: { to: [to('*'), root] } },
            {
              from: to('components', 'map'),
              allow: {
                to: [to('components', 'map', 'hooks', 'view-models', 'api', 'utils'), root],
              },
            },
            {
              from: to('hooks'),
              allow: { to: [to('map', 'view-models', 'api', 'utils'), root] },
            },
            { from: to('api'), allow: { to: [to('utils'), root] } },
            // Known exceptions of api/ (owner decision of 2026-12-19, docs/plans/phase-8.md, Q8). Both
            // are small shared values, not a way back up: the rich-text tags useErrorText() needs, and
            // the page size of every table.
            {
              from: file('api', 'hooks.tsx'),
              allow: { to: file('components', 'text.tsx') },
            },
            {
              from: file('api', 'lists.ts'),
              allow: { to: file('view-models', 'table-model.ts') },
            },
            {
              from: to('view-models'),
              allow: { to: [to('utils'), file('api', 'errors.ts')] },
            },
            { from: to('utils'), allow: { to: file('api', 'errors.ts') } },

            // Refusals with their own message. Last, so they win over the allows above.
            {
              from: to('components', 'map', 'hooks', 'view-models', 'api', 'utils'),
              disallow: { to: to('views') },
              message: NO_VIEWS,
            },
            {
              from: to('hooks'),
              disallow: { to: to('components') },
              message: NO_JSX_IN_HOOKS,
            },
            {
              from: to('view-models'),
              disallow: {
                to: [
                  {
                    module: {
                      origin: 'external',
                      source: ['react', 'react-dom', 'next', 'next/*', 'next-intl', '@tanstack/*'],
                    },
                  },
                  to('components', 'map', 'hooks'),
                  file('api', '!errors.ts'),
                ],
              },
              message: PURE,
            },
            {
              from: to('utils'),
              disallow: {
                to: [to('components', 'map', 'hooks', 'view-models'), file('api', '!errors.ts')],
              },
              message: SMALL_HELPERS,
            },
          ],
        },
      ],
    },
  },
];
