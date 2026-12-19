import { type APIRequestContext, type BrowserContext, expect, type Page } from '@playwright/test';

/**
 * What the e2e tests do with the content they create: every spec takes its own off the map and out of
 * the brokers' filters in afterAll (retireCreated), and the global setup does the same for what an
 * earlier run could not clean up (content-guard.ts). Always through the API, never SQL.
 *
 * Nothing here deletes: the API has no delete for a project, and the unit history, the reveal log and
 * the rate history only grow (BR-16, FR-CNT-01, FR-ADM-05). Those rows belong to names and users of one
 * run, so a later run never meets them.
 */

const OPS = 'https://ops.localhost';
/** Every name the e2e tests give a project, a developer or an area starts with this; no seed's does. */
const E2E_NAME = 'E2E ';
const PAGE_SIZE = 100;

interface Named {
  id: string;
  nameEn: string;
}
export interface PublishedProject extends Named {
  developer: Named;
}

/** Only content the e2e tests made may be swept: for a project, its developer's name counts too. */
export const isE2eName = (nameEn: string): boolean => nameEn.startsWith(E2E_NAME);
export const isE2eProject = (project: { nameEn: string; developer: { nameEn: string } }): boolean =>
  isE2eName(project.nameEn) && isE2eName(project.developer.nameEn);

/** What brokers can see of the content, and the e2e rows that are still active. */
export interface ContentState {
  published: Named[];
  developers: Named[];
  areas: Named[];
}

/** What differs after a run: one line for each project, and for e2e rows when there are more. */
export function leftBehind(before: ContentState, after: ContentState): string[] {
  const missingFrom = (rows: Named[], others: Named[]) => {
    const ids = new Set(others.map((row) => row.id));
    return rows.filter((row) => !ids.has(row.id));
  };
  const lines = (what: string, rows: Named[]) =>
    rows.map((row) => `${what}: ${row.id} ${row.nameEn}`);
  const grown = (what: string, then: Named[], now: Named[]) =>
    now.length > then.length ? lines(what, missingFrom(now, then)) : [];
  return [
    ...lines(
      'published by the run and still published',
      missingFrom(after.published, before.published),
    ),
    ...lines(
      'published before the run and no longer',
      missingFrom(before.published, after.published),
    ),
    ...grown('e2e developer still active', before.developers, after.developers),
    ...grown('e2e area still active', before.areas, after.areas),
  ];
}

/** The content API with a Data Operator's session: a page's own, or a saved one. */
export class ContentApi {
  constructor(private readonly request: APIRequestContext) {}

  private async get<T>(path: string): Promise<T> {
    const response = await this.request.get(`${OPS}/api/v1${path}`);
    if (response.status() !== 200) throw new Error(`GET ${path} answered ${response.status()}`);
    return (await response.json()) as T;
  }

  private async all<T>(path: string): Promise<T[]> {
    const found: T[] = [];
    for (let page = 1; ; page += 1) {
      const { items, total } = await this.get<{ items: T[]; total: number }>(
        `${path}&pageSize=${PAGE_SIZE}&page=${page}`,
      );
      found.push(...items);
      if (items.length === 0 || found.length >= total) return found;
    }
  }

  publishedProjects = () => this.all<PublishedProject>('/content/projects?status=published');
  activeE2eDevelopers = async () =>
    (await this.all<Named>('/content/developers?status=active')).filter((row) =>
      isE2eName(row.nameEn),
    );
  activeE2eAreas = async () =>
    (await this.all<Named & { level: string }>('/content/areas?active=true')).filter((row) =>
      isE2eName(row.nameEn),
    );

  /** Null when it is done, or when there was nothing left to do; otherwise what went wrong. */
  private async change(
    method: 'post' | 'patch',
    path: string,
    data: object,
    alreadyDone?: string,
  ): Promise<string | null> {
    const { token } = await this.get<{ token: string }>('/auth/csrf');
    const response = await this.request[method](`${OPS}/api/v1${path}`, {
      headers: { 'x-csrf-token': token },
      data,
    });
    const status = response.status();
    // 404: the test that made it also deleted it.
    if (status === 200 || status === 404) return null;
    const text = await response.text();
    return alreadyDone && text.includes(`"${alreadyDone}"`)
      ? null
      : `${method} ${path} answered ${status}: ${text}`;
  }

  /**
   * In this order, because a developer with published projects cannot be archived: the projects
   * archived, the developers archived, the areas deactivated. Each one is tried whatever happened to
   * the others. Returns what went wrong.
   */
  async retire(content: {
    projects: Iterable<string>;
    developers: Iterable<string>;
    areas: Iterable<string>;
  }): Promise<string[]> {
    const problems: (string | null)[] = [];
    const attempt = async (work: Promise<string | null>) =>
      problems.push(await work.catch((error: unknown) => String(error)));
    for (const id of content.projects) {
      await attempt(this.change('post', `/content/projects/${id}/archive`, {}, 'PROJECT_ARCHIVED'));
    }
    for (const id of content.developers) {
      await attempt(this.change('patch', `/content/developers/${id}`, { status: 'archived' }));
    }
    for (const id of content.areas) {
      await attempt(this.change('patch', `/content/areas/${id}`, { isActive: false }));
    }
    return problems.filter((problem) => problem !== null);
  }
}

interface Created {
  projects: Set<string>;
  developers: Set<string>;
  areas: Set<string>;
  /** Answers still being read. */
  reading: Promise<void>[];
  problems: string[];
}
const createdBy = new WeakMap<BrowserContext, Created>();
const CREATE = /^(?:\/api\/v1)?\/content\/(projects|developers|areas)$/;

/** Notes a project, a developer or an area made by a request of this page, as soon as it exists. */
export function noteCreated(page: Page, path: string, status: number, body: unknown): void {
  const kind = CREATE.exec(path)?.[1] as 'projects' | 'developers' | 'areas' | undefined;
  if (kind && status === 201) createdBy.get(page.context())?.[kind].add((body as Named).id);
}

/**
 * From now on, remembers what this Data Operator creates, on the screens as well as with apiCall, so
 * that afterAll also finds the rows of a set-up or a test that stopped halfway.
 */
export function trackCreated(operator: Page): void {
  const created: Created = {
    projects: new Set(),
    developers: new Set(),
    areas: new Set(),
    reading: [],
    problems: [],
  };
  createdBy.set(operator.context(), created);
  operator.context().on('response', (response) => {
    const path = new URL(response.url()).pathname;
    if (response.request().method() !== 'POST' || !CREATE.test(path)) return;
    if (response.status() !== 201) return;
    created.reading.push(
      response.json().then(
        (body) => noteCreated(operator, path, 201, body),
        (error: unknown) => {
          created.problems.push(`the answer of POST ${path} could not be read: ${String(error)}`);
        },
      ),
    );
  });
}

/** Everything this Data Operator created: projects and developers archived, areas deactivated. */
export async function retireCreated(operator: Page | undefined): Promise<void> {
  const created = operator && createdBy.get(operator.context());
  if (!created) return;
  await Promise.all(created.reading);
  const problems = await new ContentApi(operator.request).retire(created);
  expect([...created.problems, ...problems], 'the content of this spec is retired').toEqual([]);
}

/** Runs every step, also after one that fails, then fails with all that went wrong. */
export async function runAll(...steps: (() => unknown)[]): Promise<void> {
  const errors: unknown[] = [];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) {
    throw new AggregateError(errors, errors.map((error) => String(error)).join('\n'));
  }
}
