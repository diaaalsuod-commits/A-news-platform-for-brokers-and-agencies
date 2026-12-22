import base from '@reih/config/eslint/base';

// The report of a run holds Playwright's own scripts.
export default [{ ignores: ['test-results/**'] }, ...base];
