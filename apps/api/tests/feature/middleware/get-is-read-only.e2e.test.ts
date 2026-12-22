import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { UserRole } from '@reih/contracts';
import { beforeAll, describe, expect, it } from 'vitest';
import { SignedUrls } from '../../../src/support/files/index.js';
import { contentFixtures } from '../../support/content-fixtures.js';
import { useIdentityApp } from '../../support/identity-app.js';
import { registeredRoutes } from '../../support/routes.js';

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64),
]);

/**
 * The only columns a GET may change: a session's activity (FR-ACC-02), written at most once a minute.
 * Anything else that differs after the calls fails the test, whatever its table.
 */
const SESSION_ACTIVITY = ['sessions.last_activity_at', 'sessions.expires_at'];

type Row = Record<string, unknown>;
type Snapshot = Record<string, Map<string, Row>>;

/**
 * NFR-08: Caddy sends a GET again when its connection drops (docs/decisions.md, 2026-12-22), and a link
 * or an image can be loaded by anyone's page, so no GET may change business data. The routes are read
 * from the running application: a new GET fails the first test until it is called here.
 */
describe('NFR-08 no GET endpoint changes business data', () => {
  const h = useIdentityApp();
  const fixtures = contentFixtures(h);
  const sessions = {} as Record<UserRole, string>;
  /** One URL that answers 200 for each GET route, with the role that calls it. */
  let calls: Record<string, [role: UserRole | null, url: string]>;

  /** Every row of every table of the application, by table and primary key (or whole row). */
  async function snapshot(): Promise<Snapshot> {
    const { rows: tables } = await h.db.query<{ name: string }>(
      `SELECT table_name AS name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> 'spatial_ref_sys'
       ORDER BY table_name`,
    );
    const all: Snapshot = {};
    for (const { name } of tables) {
      const { rows } = await h.db.query<{ row: Row }>(`SELECT to_jsonb(t) AS row FROM "${name}" t`);
      all[name] = new Map(rows.map(({ row }) => [String(row.id ?? JSON.stringify(row)), row]));
    }
    return all;
  }

  /** "table.column" of every changed value, and "table +row" or "table -row" for added or removed rows. */
  function changes(before: Snapshot, after: Snapshot): string[] {
    const found = new Set<string>();
    for (const table of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const [old, now] = [before[table] ?? new Map(), after[table] ?? new Map()];
      for (const key of old.keys()) if (!now.has(key)) found.add(`${table} -row`);
      for (const [key, row] of now) {
        const previous = old.get(key);
        if (!previous) {
          found.add(`${table} +row`);
          continue;
        }
        for (const column of Object.keys(row)) {
          if (JSON.stringify(row[column]) !== JSON.stringify(previous[column])) {
            found.add(`${table}.${column}`);
          }
        }
      }
    }
    return [...found].sort();
  }

  const files = () => readdirSync(h.filesDir, { recursive: true }).map(String).sort();

  /** Every session was last active five minutes ago, so the next request writes its activity. */
  const makeSessionsIdle = () =>
    h.db.query(
      "UPDATE sessions SET last_activity_at = last_activity_at - interval '5 minutes', expires_at = expires_at - interval '5 minutes'",
    );

  beforeAll(async () => {
    const users = {} as Record<UserRole, { id: string; email: string }>;
    for (const role of ['broker', 'agency_admin', 'data_operator', 'platform_admin'] as const) {
      users[role] = await h.createUser({ role });
      sessions[role] = await h.sessionFor(users[role].email);
    }
    const operator = users.data_operator.id;

    // Files on disk: a project's image, and a photo and two logos through the API.
    const key = `project-media/${randomUUID()}.png`;
    mkdirSync(join(h.filesDir, 'project-media'), { recursive: true });
    writeFileSync(join(h.filesDir, key), PNG);
    const developerId = await fixtures.developer();
    const put = async (role: UserRole, path: string, field: string) => {
      const attach = { field, content: PNG, filename: 'x.png' };
      const response = await h.send('put', path, { session: sessions[role], attach });
      expect(response.status, path).toBe(200);
    };
    await put('broker', '/me/photo', 'photo');
    await put('agency_admin', '/agency/branding/logo', 'logo');
    await put('data_operator', `/content/developers/${developerId}/logo`, 'logo');

    const governorateId = await fixtures.governorate();
    const districtId = await fixtures.district(governorateId);
    const projectId = await fixtures.project({
      developerId,
      districtId,
      createdBy: operator,
      verifiedAt: new Date(),
      amenityIds: [await fixtures.amenity()],
    });
    const unitId = await fixtures.unit(projectId, {
      propertyTypeId: await fixtures.reference('property_types'),
      layoutId: await fixtures.reference('layouts'),
    });
    const planId = await fixtures.paymentPlan(projectId, { name: 'Standard', isDefault: true });
    const mediaId = await fixtures.media(projectId, operator, { key });
    const contactId = await fixtures.salesContact(developerId, {
      fullName: 'Read Only',
      phone: '+963901110009',
      projectIds: [projectId],
    });
    const amenityId = (await h.db.query('SELECT id FROM amenities LIMIT 1')).rows[0].id as string;

    await h.db.query(
      `INSERT INTO currencies (code, symbol, name_ar, name_en, is_enabled)
       VALUES ('EUR', '€', 'يورو', 'Euro', true)`,
    );
    await h.db.query(
      `INSERT INTO exchange_rates (currency_id, syp_per_unit, effective_at, entered_by)
       SELECT id, 12500, now() - interval '1 day', $1 FROM currencies WHERE code = 'EUR'`,
      [users.platform_admin.id],
    );

    // A catalog generated once; the version stays queued, because no worker runs here.
    const broker = { session: sessions.broker };
    const catalogId = (await h.post('/catalogs', { ...broker, body: { title: 'Read only' } })).body
      .id as string;
    await h.post(`/catalogs/${catalogId}/items`, { ...broker, body: { projectId, unitId } });
    expect((await h.post(`/catalogs/${catalogId}/generate`, broker)).status).toBe(202);

    // A pending invitation whose token the test knows.
    const invited = await h.createUser({ role: 'broker', status: 'invited', withPassword: false });
    const token = 'R'.repeat(43);
    await h.db.query(
      `INSERT INTO invitations (user_id, agency_id, email, role, token_hash, invited_by, expires_at)
       VALUES ($1, $2, $3, 'broker', $4, $5, now() + interval '7 days')`,
      [
        invited.id,
        h.agencies.active,
        invited.email,
        createHash('sha256').update(token).digest('hex'),
        users.agency_admin.id,
      ],
    );

    const bbox = 'bbox=35.5,32.2,42.5,37.4';
    const project = `/content/projects/${projectId}`;
    calls = {
      'admin/agencies': ['platform_admin', '/admin/agencies'],
      'admin/agencies/:id': ['platform_admin', `/admin/agencies/${h.agencies.active}`],
      'admin/agencies/:id/invitations': [
        'platform_admin',
        `/admin/agencies/${h.agencies.active}/invitations`,
      ],
      'admin/currencies': ['platform_admin', '/admin/currencies'],
      'admin/currencies/:code/rates': ['platform_admin', '/admin/currencies/EUR/rates'],
      'admin/reference/:kind': ['platform_admin', '/admin/reference/amenities'],
      'admin/reference/:kind/:id': ['platform_admin', `/admin/reference/amenities/${amenityId}`],
      'admin/settings': ['platform_admin', '/admin/settings'],
      'admin/staff': ['platform_admin', '/admin/staff'],
      'admin/staff/:id': ['platform_admin', `/admin/staff/${operator}`],
      'agency/branding': ['broker', '/agency/branding'],
      'agency/branding/logo': ['broker', '/agency/branding/logo'],
      'agency/invitations': ['agency_admin', '/agency/invitations'],
      'agency/members': ['agency_admin', '/agency/members'],
      'agency/members/:id': ['agency_admin', `/agency/members/${users.broker.id}`],
      'auth/csrf': [null, '/auth/csrf'],
      'auth/invitations/:token': [null, `/auth/invitations/${token}`],
      catalogs: ['broker', '/catalogs'],
      'catalogs/:catalogId': ['broker', `/catalogs/${catalogId}`],
      'catalogs/:catalogId/versions/:versionNo': ['broker', `/catalogs/${catalogId}/versions/1`],
      'content/areas': ['data_operator', '/content/areas'],
      'content/areas/:id': ['data_operator', `/content/areas/${districtId}`],
      'content/developers': ['data_operator', '/content/developers'],
      'content/developers/:id': ['data_operator', `/content/developers/${developerId}`],
      'content/developers/:id/logo': ['data_operator', `/content/developers/${developerId}/logo`],
      'content/projects': ['data_operator', '/content/projects'],
      'content/projects/:id': ['data_operator', project],
      'content/projects/:projectId/media': ['data_operator', `${project}/media`],
      'content/projects/:projectId/media/:mediaId/file': [
        'data_operator',
        `${project}/media/${mediaId}/file`,
      ],
      'content/projects/:projectId/payment-plans': ['data_operator', `${project}/payment-plans`],
      'content/projects/:projectId/payment-plans/:planId': [
        'data_operator',
        `${project}/payment-plans/${planId}`,
      ],
      'content/projects/:projectId/units': ['data_operator', `${project}/units`],
      'content/projects/:projectId/units/:unitId': ['data_operator', `${project}/units/${unitId}`],
      'content/projects/needs-verification': [
        'data_operator',
        '/content/projects/needs-verification',
      ],
      'content/reference/:kind': ['data_operator', '/content/reference/amenities'],
      'content/sales-contacts': ['data_operator', '/content/sales-contacts'],
      'content/sales-contacts/:id': ['data_operator', `/content/sales-contacts/${contactId}`],
      currencies: ['broker', '/currencies'],
      'files/*key': [null, h.app.get(SignedUrls).sign(key).replace('/api/v1', '')],
      health: [null, '/health'],
      'map/filter-options': ['broker', '/map/filter-options'],
      'map/projects': ['broker', `/map/projects?${bbox}`],
      'map/projects/count': ['broker', `/map/projects/count?${bbox}`],
      me: ['broker', '/me'],
      'me/photo': ['broker', '/me/photo'],
      'projects/:projectId': ['broker', `/projects/${projectId}`],
      'projects/:projectId/units': ['broker', `/projects/${projectId}/units`],
      'projects/:projectId/units/:unitId': ['broker', `/projects/${projectId}/units/${unitId}`],
      search: ['broker', '/search?q=Fixture'],
    };
  });

  it('NFR-08 every GET of the application is called by this test', () => {
    const routes = registeredRoutes(h.app).filter((route) => route.method === 'GET');
    expect(routes.length).toBeGreaterThan(40);
    expect(routes.map((route) => route.path).sort()).toEqual(Object.keys(calls).sort());
  });

  it('NFR-08 each GET, sent twice, changes no row, file or job; only the session activity moves', async () => {
    await makeSessionsIdle();
    const before = await snapshot();
    const filesBefore = files();
    // Redis was emptied before this test (useIdentityApp), so every key below is written by a GET.
    for (const [route, [role, url]] of Object.entries(calls)) {
      for (let time = 0; time < 2; time += 1) {
        const response = await h.get(url, role === null ? undefined : sessions[role]);
        expect(response.status, `${route}: ${JSON.stringify(response.body)}`).toBe(200);
      }
    }
    expect(changes(before, await snapshot())).toEqual([...SESSION_ACTIVITY].sort());
    expect(files()).toEqual(filesBefore);
    const keys = await h.redis.keys('*');
    expect(keys.filter((name) => !/^rate-limit:invitation-(ip|token):/.test(name))).toEqual([]);
  });

  it("FR-AGY-04 a GET of a user deactivated meanwhile ends that user's session, and nothing else", async () => {
    const user = await h.createUser();
    const session = await h.sessionFor(user.email);
    await h.db.query("UPDATE users SET status = 'deactivated' WHERE id = $1", [user.id]);
    const before = await snapshot();
    expect((await h.get('/me', session)).status).toBe(401);
    expect(changes(before, await snapshot())).toEqual(['sessions.ended_at']);
  });

  it('positive control: the same comparison finds a changed value and a new row', async () => {
    const before = await snapshot();
    const session = sessions.broker;
    expect((await h.send('patch', '/me', { session, body: { jobTitle: 'Changed' } })).status).toBe(
      200,
    );
    expect((await h.post('/catalogs', { session, body: { title: 'New row' } })).status).toBe(201);
    expect(changes(before, await snapshot())).toEqual(
      expect.arrayContaining(['catalogs +row', 'users.job_title']),
    );
  });
});
