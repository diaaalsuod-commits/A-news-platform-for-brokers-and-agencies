import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type UserRole, userRoleValues } from '@reih/contracts';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import type { RateLimitOptions } from '../../../src/middleware/rate-limit.js';
import { useIdentityApp } from '../../support/identity-app.js';
import { registeredRoutes, type Route, routeName } from '../../support/routes.js';

const TESTS = join(import.meta.dirname, '../..');
const TABLE = join(import.meta.dirname, '../../../../../docs/security-endpoints.md');

interface Scope {
  /** What the table shows. */
  label: string;
  why: string;
  /** Tests that prove it: the file under apps/api/tests and a part of the test's name. */
  tests: [file: string, name: string][];
  routes: string[];
}

/**
 * Whose data each route reaches (NFR-09, BR-12). Written by hand, route by route: a new endpoint fails
 * the first test below until somebody decides its scope here and names the test that proves it.
 */
const SCOPES: Scope[] = [
  {
    label: 'Own catalogs',
    why: "Each catalog belongs to its owner (BR-12). Another user's catalog is 404, also inside the same agency and for an Agency Admin.",
    tests: [['feature/catalog/catalog.e2e.test.ts', 'BR-12 FR-CAT-07 another user cannot see']],
    routes: [
      'GET catalogs',
      'POST catalogs',
      'GET catalogs/:catalogId',
      'PATCH catalogs/:catalogId',
      'DELETE catalogs/:catalogId',
      'POST catalogs/:catalogId/duplicate',
      'POST catalogs/:catalogId/generate',
      'POST catalogs/:catalogId/items',
      'PUT catalogs/:catalogId/items/order',
      'PATCH catalogs/:catalogId/items/:itemId',
      'DELETE catalogs/:catalogId/items/:itemId',
      'GET catalogs/:catalogId/versions/:versionNo',
      'POST catalogs/:catalogId/versions/:versionNo/retry',
    ],
  },
  {
    label: 'Own agency',
    why: "The agency comes from the session, never from the request. Another agency's member or invitation is 404.",
    tests: [
      ['feature/agency/agency-access.e2e.test.ts', "FR-AGY-03 another agency's member is not in"],
      ['feature/agency/agency-access.e2e.test.ts', "FR-AGY-04 another agency's member cannot be"],
      ['feature/agency/agency-access.e2e.test.ts', "FR-AGY-02 another agency's invitation is not"],
      ['feature/agency/agency-access.e2e.test.ts', 'FR-AGY-01 an Agency Admin sees and edits only'],
      ['feature/agency/agency-access.e2e.test.ts', 'FR-AGY-02 an invitation always goes into'],
    ],
    routes: [
      'GET agency/branding',
      'PUT agency/branding',
      'GET agency/branding/logo',
      'PUT agency/branding/logo',
      'DELETE agency/branding/logo',
      'GET agency/invitations',
      'POST agency/invitations',
      'POST agency/invitations/:id/cancel',
      'POST agency/invitations/:id/resend',
      'GET agency/members',
      'GET agency/members/:id',
      'PATCH agency/members/:id/role',
      'PATCH agency/members/:id/status',
    ],
  },
  {
    label: 'Own agency (logged)',
    why: 'Sales contacts are the same for every agency. The user and the agency written in the reveal log come from the session, and the agency must be active (BR-10).',
    tests: [
      ['feature/contacts/contact-reveal.e2e.test.ts', 'NFR-09 the agency comes from the session'],
      ['feature/contacts/contact-reveal.e2e.test.ts', 'BR-10 a broker of an agency suspended'],
    ],
    routes: ['POST contacts/:contactId/reveal'],
  },
  {
    label: 'Own account',
    why: 'No route takes a user id, so there is no other account to ask for.',
    tests: [['feature/auth/account.e2e.test.ts', 'NFR-09 every role edits only its own account']],
    routes: [
      'GET me',
      'PATCH me',
      'POST me/password',
      'GET me/photo',
      'PUT me/photo',
      'DELETE me/photo',
      'PATCH me/preferences',
    ],
  },
  {
    label: 'Own conversation',
    why: "The answers are of published content, the same for every agency (BR-08). A conversation is kept under its user, so another user's id finds nothing. The agency must be active.",
    tests: [
      ['feature/assistant/assistant.e2e.test.ts', "NFR-09 another user's conversation is never"],
      ['feature/assistant/assistant.e2e.test.ts', 'BR-13 an agency suspended meanwhile'],
      ['feature/assistant/assistant.e2e.test.ts', 'BR-08 a draft project is not known'],
    ],
    routes: ['POST assistant/messages'],
  },
  {
    label: 'Published content',
    why: 'Not scoped: published projects are the same for every agency. A draft or archived project is 404 (BR-08).',
    tests: [
      ['feature/explore/explore.e2e.test.ts', 'NFR-09 published projects are global content'],
      ['feature/explore/explore.e2e.test.ts', 'BR-08 drafts and archived projects never appear'],
      ['feature/projects/project-query.e2e.test.ts', 'NFR-09 projects are global content'],
      ['feature/projects/project-query.e2e.test.ts', 'FR-PRJ-01 BR-08 a draft, an archived'],
    ],
    routes: [
      'GET map/filter-options',
      'GET map/projects',
      'GET map/projects/count',
      'GET projects/:projectId',
      'GET projects/:projectId/units',
      'GET projects/:projectId/units/:unitId',
      'GET search',
    ],
  },
  {
    label: 'All content',
    why: 'Not scoped: content belongs to no agency and no owner, and every Data Operator edits all of it.',
    tests: [['feature/content/content-access.e2e.test.ts', 'covers all 44 endpoints']],
    routes: [
      'GET content/areas',
      'POST content/areas',
      'GET content/areas/:id',
      'PATCH content/areas/:id',
      'DELETE content/areas/:id',
      'GET content/developers',
      'POST content/developers',
      'GET content/developers/:id',
      'PATCH content/developers/:id',
      'DELETE content/developers/:id',
      'GET content/developers/:id/logo',
      'PUT content/developers/:id/logo',
      'DELETE content/developers/:id/logo',
      'GET content/projects',
      'POST content/projects',
      'GET content/projects/:id',
      'PATCH content/projects/:id',
      'POST content/projects/:id/archive',
      'POST content/projects/:id/publish',
      'POST content/projects/:id/restore',
      'POST content/projects/:id/unpublish',
      'POST content/projects/:id/verify',
      'GET content/projects/needs-verification',
      'GET content/reference/:kind',
      'GET content/sales-contacts',
      'POST content/sales-contacts',
      'GET content/sales-contacts/:id',
      'PATCH content/sales-contacts/:id',
    ],
  },
  {
    label: 'All content, inside its project',
    why: 'Not scoped to a user, but the item must belong to the project in the address; through another project it is 404.',
    tests: [
      ['feature/content/content-media.e2e.test.ts', 'NFR-09 a media file is not read, changed or'],
      ['feature/content/content-payment-plans.e2e.test.ts', 'a plan of another project answers'],
      ['feature/content/content-units.e2e.test.ts', 'a unit of another project answers 404'],
    ],
    routes: [
      'GET content/projects/:projectId/media',
      'POST content/projects/:projectId/media',
      'PATCH content/projects/:projectId/media/:mediaId',
      'DELETE content/projects/:projectId/media/:mediaId',
      'GET content/projects/:projectId/media/:mediaId/file',
      'GET content/projects/:projectId/payment-plans',
      'POST content/projects/:projectId/payment-plans',
      'GET content/projects/:projectId/payment-plans/:planId',
      'PUT content/projects/:projectId/payment-plans/:planId',
      'DELETE content/projects/:projectId/payment-plans/:planId',
      'POST content/projects/:projectId/payment-plans/:planId/default',
      'GET content/projects/:projectId/units',
      'POST content/projects/:projectId/units',
      'GET content/projects/:projectId/units/:unitId',
      'PATCH content/projects/:projectId/units/:unitId',
      'DELETE content/projects/:projectId/units/:unitId',
    ],
  },
  {
    label: 'Whole platform',
    why: 'Not scoped: the Platform Admin manages every agency, the staff, the reference data and the settings.',
    tests: [
      ['feature/admin/admin-access.e2e.test.ts', 'is refused %s %s with 403'],
      ['feature/admin/admin-staff.e2e.test.ts', 'FR-ADM-03 agency users are not staff'],
    ],
    routes: [
      'GET admin/agencies',
      'POST admin/agencies',
      'GET admin/agencies/:id',
      'PATCH admin/agencies/:id',
      'GET admin/agencies/:id/invitations',
      'POST admin/agencies/:id/invitations',
      'POST admin/agencies/:id/reactivate',
      'POST admin/agencies/:id/suspend',
      'GET admin/currencies',
      'PATCH admin/currencies/:code',
      'GET admin/currencies/:code/rates',
      'POST admin/currencies/:code/rates',
      'POST admin/invitations/:id/cancel',
      'POST admin/invitations/:id/resend',
      'GET admin/reference/:kind',
      'POST admin/reference/:kind',
      'GET admin/reference/:kind/:id',
      'PATCH admin/reference/:kind/:id',
      'DELETE admin/reference/:kind/:id',
      'GET admin/settings',
      'PATCH admin/settings',
      'GET admin/staff',
      'GET admin/staff/:id',
      'POST admin/staff/:id/deactivate',
      'POST admin/staff/:id/reactivate',
      'PATCH admin/staff/:id/role',
      'POST admin/staff/invitations',
    ],
  },
  {
    label: 'Shared list',
    why: 'Not scoped: the enabled display currencies are the same for everybody.',
    tests: [['feature/auth/account.e2e.test.ts', 'FR-ACC-06 GET /currencies lists the enabled']],
    routes: ['GET currencies'],
  },
  {
    label: 'The emailed link',
    why: 'No session: the single-use token of the email names the account. It expires, and only its hash is stored.',
    tests: [
      ['feature/auth/account.e2e.test.ts', 'FR-ACC-01 a used link is refused'],
      ['feature/auth/account.e2e.test.ts', 'FR-ACC-03 a used link fails'],
    ],
    routes: ['POST auth/activate', 'GET auth/invitations/:token', 'POST auth/reset'],
  },
  {
    label: 'The signed link',
    why: "No session: the signature covers the file and its expiry (five to ten minutes), and only an answer to a logged-in user carries one. A catalog's PDF link is given to its owner only.",
    tests: [
      ['feature/files/files-download.e2e.test.ts', 'SRS 3.2 an expired, changed or unsigned link'],
    ],
    routes: ['GET files/*key'],
  },
  {
    label: 'No data',
    why: 'Before a login there is nothing to scope. Login and "forgot password" answer the same for a known and an unknown email.',
    tests: [
      ['feature/auth/auth.e2e.test.ts', 'FR-ACC-02 the login error does not reveal'],
      ['feature/auth/account.e2e.test.ts', 'FR-ACC-03 the reset form answers the same way'],
      ['feature/health/health.e2e.test.ts', 'answers without a login'],
    ],
    routes: [
      'GET auth/csrf',
      'POST auth/forgot',
      'POST auth/login',
      'POST auth/logout',
      'GET health',
    ],
  },
];

/** What each limit counts, by its name in @RateLimit. A new limit fails the table until it is here. */
const COUNTED_PER: Record<string, string> = {
  'login-ip': 'address',
  'login-email': 'email',
  'forgot-ip': 'address',
  'forgot-email': 'email',
  'reset-ip': 'address',
  'reset-token': 'link',
  'invitation-ip': 'address',
  'invitation-token': 'link',
  'password-change': 'user',
  'contact-reveal': 'user',
  'assistant-hour': 'user',
};

const ROLE_NAMES: Record<UserRole, string> = {
  broker: 'Broker',
  agency_admin: 'Agency Admin',
  data_operator: 'Data Operator',
  platform_admin: 'Platform Admin',
};

/** The roles that may call it. FR-ACC-04: an Agency Admin has every Broker right. */
function allowedRoles(route: Route): UserRole[] {
  const declared = route.roles ?? [];
  return userRoleValues.filter(
    (role) => declared.includes(role) || (role === 'agency_admin' && declared.includes('broker')),
  );
}

/** Routes that say neither who may call them nor that anyone may; or both. */
const undeclared = (routes: Route[]): string[] =>
  routes
    .filter((route) => route.public === (route.roles !== null && route.roles.length > 0))
    .map(routeName);

function limitText(limit: RateLimitOptions): string {
  const per = COUNTED_PER[limit.name];
  if (!per) throw new Error(`COUNTED_PER does not say what the limit "${limit.name}" counts`);
  return `${limit.limit} per ${per} in ${limit.windowSeconds / 60} min`;
}

/** docs/security-endpoints.md, whole. */
function table(routes: Route[]): string {
  const scopeOf = (route: Route) =>
    SCOPES.find((scope) => scope.routes.includes(routeName(route)))?.label ?? '';
  const redisDown = (limits: RateLimitOptions[]) =>
    [...new Set(limits.map((limit) => limit.whenRedisDown))]
      .map((choice) => (choice === 'reject' ? '503' : 'allowed'))
      .join(', ');
  const rows = routes.map((route) =>
    [
      route.method,
      `\`/${route.path}\``,
      route.public
        ? 'Public'
        : allowedRoles(route)
            .map((role) => ROLE_NAMES[role])
            .join(', '),
      scopeOf(route),
      route.limits.map(limitText).join('; ') || '—',
      redisDown(route.limits) || '—',
      route.method === 'GET' ? '—' : 'Required',
    ].join(' | '),
  );
  const count = (test: (route: Route) => boolean) => routes.filter(test).length;
  return `# Endpoints of the API

Generated from the registered routes by \`apps/api/tests/feature/middleware/endpoints.e2e.test.ts\`; do not edit it
by hand. The test fails when this file and the routes differ. To write it again, in \`apps/api\`:
\`pnpm exec vitest run tests/feature/middleware/endpoints.e2e.test.ts -u\`.

${routes.length} routes under \`/api/v1\`: ${count((r) => r.method === 'GET')} GET, ${count((r) => r.method !== 'GET')} that change state, ${count((r) => r.public)} public.

The same test calls every route (NFR-09, FR-ACC-04, SRS 3.3): each allowed role passes the role check, every
other role gets 403, a call with no session gets 401, and a state-changing call with no CSRF token gets 403.
"Redis down" is what a limited route answers when its counter cannot be read.

| Method | Path | Roles | Scoping | Rate limit | Redis down | CSRF token |
| --- | --- | --- | --- | --- | --- | --- |
${rows.map((row) => `| ${row} |`).join('\n')}

## Scoping

| Scoping | Why | Tests (\`apps/api/tests\`) |
| --- | --- | --- |
${SCOPES.map(
  ({ label, why, tests }) =>
    `| ${label} | ${why} | ${tests.map(([file, name]) => `\`${file}\`: "${name}…"`).join('<br>')} |`,
).join('\n')}
`;
}

/** An address of the route, with ids that belong to nothing. */
const urlOf = (route: Route): string =>
  `/${route.path
    .replace('*key', 'project-media/none.png')
    .replace(':kind', 'amenities')
    .replace(':code', 'EUR')
    .replace(':versionNo', '1')
    .replace(':token', 'x'.repeat(43))
    .replace(/:\w+/g, () => randomUUID())}`;

describe('every endpoint (NFR-09, FR-ACC-04, SRS 3.3)', () => {
  const h = useIdentityApp();
  const sessions = {} as Record<UserRole, string>;
  let routes: Route[];

  beforeAll(async () => {
    routes = registeredRoutes(h.app);
    for (const role of userRoleValues) {
      sessions[role] = await h.sessionFor((await h.createUser({ role })).email);
    }
  });

  const call = async (route: Route, session?: string) =>
    route.method === 'GET'
      ? await h.get(urlOf(route), session)
      : await h.send(route.method.toLowerCase() as 'post', urlOf(route), { session, body: {} });

  const describeAnswer = (route: Route, who: string, response: request.Response) =>
    `${routeName(route)} as ${who}: ${response.status} ${response.body?.error?.code ?? ''}`.trim();

  it('NFR-09 every endpoint declares @Roles or @Public, and its scoping', () => {
    // The list is really read: endpoints of the first and the last area are in it.
    expect(routes.map(routeName)).toEqual(
      expect.arrayContaining(['POST auth/login', 'GET catalogs/:catalogId']),
    );
    expect(undeclared(routes)).toEqual([]);
    const scoped = SCOPES.flatMap((scope) => scope.routes);
    expect(scoped).toHaveLength(new Set(scoped).size);
    expect(scoped.sort()).toEqual(routes.map(routeName).sort());
  });

  it('NFR-09 an endpoint with neither @Roles nor @Public, or with both, is found', () => {
    const route: Route = { method: 'GET', path: 'x', roles: null, public: false, limits: [] };
    expect(undeclared([route])).toEqual(['GET x']);
    expect(undeclared([{ ...route, roles: [] }])).toEqual(['GET x']);
    expect(undeclared([{ ...route, roles: ['broker'], public: true }])).toEqual(['GET x']);
    expect(undeclared([{ ...route, public: true }])).toEqual([]);
    expect(undeclared([{ ...route, roles: ['broker'] }])).toEqual([]);
  });

  it('NFR-09 every scoping names tests that exist', () => {
    for (const [file, name] of SCOPES.flatMap((scope) => scope.tests)) {
      const path = join(TESTS, file);
      expect(existsSync(path), file).toBe(true);
      expect(readFileSync(path, 'utf8').includes(name), `${file}: ${name}`).toBe(true);
    }
  });

  it('NFR-09 docs/security-endpoints.md is the table of these routes', async () => {
    await expect(table(routes)).toMatchFileSnapshot(TABLE);
  });

  it('NFR-09 every role outside the list gets 403, and no session gets 401', async () => {
    const wrong: string[] = [];
    for (const route of routes.filter((candidate) => !candidate.public)) {
      const anonymous = await call(route);
      if (anonymous.status !== 401 || anonymous.body.error.code !== 'UNAUTHORIZED') {
        wrong.push(describeAnswer(route, 'nobody', anonymous));
      }
      const allowed = allowedRoles(route);
      for (const role of userRoleValues.filter((candidate) => !allowed.includes(candidate))) {
        const response = await call(route, sessions[role]);
        if (response.status !== 403 || response.body.error.code !== 'FORBIDDEN') {
          wrong.push(describeAnswer(route, role, response));
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('FR-ACC-04 every allowed role passes the role check', async () => {
    const wrong: string[] = [];
    for (const route of routes.filter((candidate) => !candidate.public)) {
      for (const role of allowedRoles(route)) {
        const response = await call(route, sessions[role]);
        // A refusal with a code of its own (a contact that is not available) is past the role check.
        if (response.status === 401 || response.body?.error?.code === 'FORBIDDEN') {
          wrong.push(describeAnswer(route, role, response));
        }
        if (response.status >= 500) wrong.push(describeAnswer(route, role, response));
      }
    }
    expect(wrong).toEqual([]);
  });

  it('SRS 3.3 every state-changing endpoint refuses a missing or wrong CSRF token', async () => {
    const wrong: string[] = [];
    const { cookie, token } = await h.csrf();
    const otherToken = `${token.startsWith('x') ? 'y' : 'x'}${token.slice(1)}`;
    for (const route of routes.filter((candidate) => candidate.method !== 'GET')) {
      const session = sessions[allowedRoles(route)[0] ?? 'broker'];
      const attempts: [string, Record<string, string>][] = [
        ['no token', { Cookie: session }],
        ['no header', { Cookie: `${session}; ${cookie}` }],
        ['another token', { Cookie: `${session}; ${cookie}`, 'X-CSRF-Token': otherToken }],
      ];
      for (const [what, headers] of attempts) {
        const agent = request(h.server());
        const response = await agent[route.method.toLowerCase() as 'post'](h.path(urlOf(route)))
          .set(headers)
          .send({});
        if (response.status !== 403 || response.body.error.code !== 'CSRF_TOKEN_INVALID') {
          wrong.push(describeAnswer(route, what, response));
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});
