import { resolve } from 'node:path';
import { chromium, request } from '@playwright/test';
import { assertLocalStack, readLocalStackEnv } from './local-stack';
import { ContentApi, isE2eProject, leftBehind } from './tests/e2e-content';
import { createDataOperator, OPS } from './tests/support';

const REPO_ROOT = resolve(import.meta.dirname, '../..');

const stateOf = async (api: ContentApi) => ({
  published: await api.publishedProjects(),
  developers: await api.activeE2eDevelopers(),
  areas: await api.activeE2eAreas(),
});

/**
 * Before the tests: takes off the map what an earlier run could not clean up (a run that was killed).
 * The owner's standing permission of 2026-12-19 (docs/plans/phase-8.md, Q2 and Q3) covers exactly
 * this: through the API, on a local stack only, only names starting with "E2E ", and every row printed.
 *
 * After the tests (the function it returns, which Playwright runs as the global teardown, also when
 * tests failed): the run fails when the published projects are not the ones found at the start, or
 * when there are more active e2e developers or areas.
 */
export default async function contentGuard(): Promise<() => Promise<void>> {
  assertLocalStack(readLocalStackEnv(REPO_ROOT));
  // A Data Operator of the real invitation flow. Only the session is kept, in memory.
  const browser = await chromium.launch();
  let session: Awaited<ReturnType<typeof request.newContext>>;
  try {
    const { operator } = await createDataOperator(browser);
    session = await request.newContext({
      ignoreHTTPSErrors: true,
      baseURL: OPS,
      storageState: await operator.context().storageState(),
    });
  } finally {
    await browser.close();
  }
  const api = new ContentApi(session);

  const found = await stateOf(api);
  const projects = found.published.filter(isE2eProject);
  const { developers, areas } = found;
  const ids = (rows: { id: string }[]) => rows.map((row) => row.id);
  for (const [what, rows] of [
    ['archives the project', projects],
    ['archives the developer', developers],
    ['deactivates the area', areas],
  ] as const) {
    for (const row of rows) console.log(`[e2e sweep] ${what} ${row.id} ${row.nameEn}`);
  }
  const problems = await api.retire({
    projects: ids(projects),
    developers: ids(developers),
    areas: ids(areas),
  });
  if (problems.length > 0) throw new Error(`The e2e sweep failed:\n${problems.join('\n')}`);
  const before = await stateOf(api);
  console.log(
    `[e2e sweep] ${projects.length} projects, ${developers.length} developers and ${areas.length} ` +
      `areas of earlier runs; ${before.published.length} published projects at the start`,
  );

  return async () => {
    try {
      const after = await stateOf(api);
      const left = leftBehind(before, after);
      if (left.length > 0) {
        throw new Error(`The e2e run changed the development database:\n${left.join('\n')}`);
      }
      console.log(
        `[e2e teardown] the same ${after.published.length} published projects as at the start; ` +
          `${after.developers.length} active e2e developers and ${after.areas.length} areas`,
      );
    } finally {
      await session.dispose();
    }
  };
}
