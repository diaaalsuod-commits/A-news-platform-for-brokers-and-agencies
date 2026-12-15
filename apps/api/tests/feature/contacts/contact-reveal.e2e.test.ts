import { randomUUID } from 'node:crypto';
import { revealedContactSchema, type UserRole } from '@reih/contracts';
import { messages } from '@reih/i18n';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { RateLimiter } from '../../../src/middleware/rate-limit.js';
import { contentFixtures } from '../../../test/support/content-fixtures.js';
import { useIdentityApp } from '../../../test/support/identity-app.js';

const PHONE = '+971502223344';
const WHATSAPP = '+971505556677';
const EMAIL = 'layla.reveal@seller.test';

interface RevealRow {
  user_id: string;
  agency_id: string;
  sales_contact_id: string;
  project_id: string;
  revealed_at: Date;
}

/** POST /contacts/:id/reveal (UC-02.8): the only way to a sales contact's numbers for a broker. */
describe('contact reveal (FR-CNT-01, BR-10, NFR-08, NFR-09)', () => {
  const h = useIdentityApp();
  const fixtures = contentFixtures(h);
  let operatorId: string;
  let developerId: string;
  let communityId: string;
  let projectId: string;
  let contactId: string;

  beforeAll(async () => {
    operatorId = (await h.createUser({ role: 'data_operator' })).id;
    developerId = await fixtures.developer();
    communityId = await fixtures.community(await fixtures.emirate());
    projectId = await project();
    contactId = await contact([projectId]);
  });

  const project = (status: 'draft' | 'published' | 'archived' = 'published') =>
    fixtures.project({
      developerId,
      communityId,
      createdBy: operatorId,
      verifiedAt: new Date(),
      status,
    });
  const contact = (projectIds: string[], isActive = true) =>
    fixtures.salesContact(developerId, {
      fullName: 'Layla Reveal',
      phone: PHONE,
      whatsapp: WHATSAPP,
      email: EMAIL,
      isActive,
      projectIds,
    });

  /** A new user and session, so one test's reveals and limits are not another's. */
  async function signedIn(role: UserRole = 'broker', agencyId?: string) {
    const user = await h.createUser(agencyId ? { role, agencyId } : { role });
    return { ...user, session: await h.sessionFor(user.email) };
  }
  const reveal = (
    session: string | undefined,
    id = contactId,
    body: object = { projectId },
    language = 'en',
  ) => h.post(`/contacts/${id}/reveal`, { ...(session ? { session } : {}), body, language });
  const rows = async (userId: string) =>
    (await h.db.query<RevealRow>('SELECT * FROM contact_reveals WHERE user_id = $1', [userId]))
      .rows;
  const expectNoNumber = (text: string) => {
    for (const secret of [PHONE, PHONE.slice(1), WHATSAPP, WHATSAPP.slice(1), EMAIL]) {
      expect(text).not.toContain(secret);
    }
  };

  it('FR-CNT-01 a reveal returns the numbers and is logged with user, agency, contact, project and time', async () => {
    for (const role of ['broker', 'agency_admin'] as const) {
      const user = await signedIn(role, h.agencies.other);
      const before = Date.now();
      const response = await reveal(user.session);
      expect(response.status, role).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      const revealed = revealedContactSchema.parse(response.body);
      expect(response.body).toEqual({
        contactId,
        projectId,
        fullName: 'Layla Reveal',
        title: 'Sales Manager',
        languages: ['Arabic', 'English'],
        phone: PHONE,
        whatsapp: WHATSAPP,
        email: EMAIL,
        revealedAt: revealed.revealedAt,
      });

      const logged = await rows(user.id);
      expect(logged).toHaveLength(1);
      expect(logged[0]).toMatchObject({
        user_id: user.id,
        agency_id: h.agencies.other,
        sales_contact_id: contactId,
        project_id: projectId,
      });
      const at = (logged[0] as RevealRow).revealed_at;
      expect(at.toISOString()).toBe(revealed.revealedAt);
      expect(Math.abs(at.getTime() - before)).toBeLessThan(60_000);
    }
  });

  it('FR-CNT-01 every reveal is logged, the same contact twice too', async () => {
    const { id, session } = await signedIn();
    await reveal(session);
    await reveal(session);
    expect(await rows(id)).toHaveLength(2);
  });

  it('FR-CNT-03 a contact without WhatsApp or email says so', async () => {
    const { session } = await signedIn();
    const bare = await fixtures.salesContact(developerId, {
      fullName: 'Bare Contact',
      phone: PHONE,
      projectIds: [projectId],
    });
    expect((await reveal(session, bare)).body).toMatchObject({
      phone: PHONE,
      whatsapp: null,
      email: null,
    });
  });

  it('NFR-09 other roles get 403, no session 401, and no CSRF token 403; nothing is logged', async () => {
    const count = async () =>
      (await h.db.query<{ n: number }>('SELECT count(*)::int AS n FROM contact_reveals')).rows[0]
        ?.n;
    const before = await count();
    for (const role of ['data_operator', 'platform_admin'] as const) {
      const response = await reveal((await signedIn(role)).session);
      expect(response.status, role).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }
    expect((await reveal(undefined)).status).toBe(401);
    const { session } = await signedIn();
    const noToken = await request(h.server())
      .post(h.path(`/contacts/${contactId}/reveal`))
      .set('Cookie', session)
      .send({ projectId });
    expect(noToken.status).toBe(403);
    expectNoNumber(noToken.text);
    expect(await count()).toBe(before);
  });

  it('BR-10 a broker of an agency suspended while the session is open gets 403, and nothing is logged', async () => {
    const agencyId = await h.createAgency('active');
    const { id, session } = await signedIn('broker', agencyId);
    expect((await reveal(session)).status).toBe(200);

    // Straight in the database: suspending through the API would end the session too (BR-13).
    await h.db.query(
      "UPDATE agencies SET status = 'suspended', status_reason = 'Test' WHERE id = $1",
      [agencyId],
    );
    for (const language of ['en', 'ar'] as const) {
      const refused = await reveal(session, contactId, { projectId }, language);
      expect(refused.status).toBe(403);
      expect(refused.body.error).toMatchObject({
        code: 'AGENCY_SUSPENDED',
        message: messages[language].errors.AGENCY_SUSPENDED,
      });
      expectNoNumber(refused.text);
    }
    expect(await rows(id)).toHaveLength(1);
  });

  it('BR-10 FR-DAT-02 a contact that is inactive, unassigned or on another project is refused', async () => {
    const { id, session } = await signedIn();
    const other = await project();
    const draft = await project('draft');
    const archived = await project('archived');
    for (const [name, contactOf, on] of [
      ['inactive', await contact([projectId], false), projectId],
      ['unassigned', await contact([]), projectId],
      ['of another project', await contact([other]), projectId],
      ['on a draft project', await contact([draft]), draft],
      ['on an archived project', await contact([archived]), archived],
      ['on an unknown project', contactId, randomUUID()],
      ['unknown', randomUUID(), projectId],
    ] as const) {
      for (const language of ['en', 'ar'] as const) {
        const response = await reveal(session, contactOf, { projectId: on }, language);
        expect(response.status, name).toBe(403);
        expect(response.body.error, name).toMatchObject({
          code: 'CONTACT_NOT_AVAILABLE',
          message: messages[language].errors.CONTACT_NOT_AVAILABLE,
        });
        expectNoNumber(response.text);
      }
    }
    expect(await rows(id)).toHaveLength(0);
  });

  it('NFR-09 the agency comes from the session: a body that names one is refused', async () => {
    const { id, session } = await signedIn();
    for (const body of [
      { projectId, agencyId: h.agencies.other },
      { projectId, userId: randomUUID() },
      { projectId: 'not-an-id' },
      {},
    ]) {
      const response = await reveal(session, contactId, body);
      expect(response.status, JSON.stringify(body)).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_FAILED');
    }
    expect((await reveal(session, 'not-an-id')).status).toBe(400);
    expect(await rows(id)).toHaveLength(0);
  });

  it('FR-CNT-01 when the reveal cannot be logged, the request fails and no number is returned', async () => {
    const { session } = await signedIn();
    await h.db.query('ALTER TABLE contact_reveals RENAME TO contact_reveals_away');
    try {
      const response = await reveal(session);
      expect(response.status).toBe(500);
      expect(response.body.error.code).toBe('INTERNAL_ERROR');
      expectNoNumber(response.text);
    } finally {
      await h.db.query('ALTER TABLE contact_reveals_away RENAME TO contact_reveals');
    }
    expect((await reveal(session)).status).toBe(200);
  });

  it('NFR-08 a user may reveal 20 times in 15 minutes, then gets 429; another user is not affected', async () => {
    const { id, session } = await signedIn();
    for (let i = 1; i <= 20; i += 1) {
      expect((await reveal(session)).status, `reveal ${i}`).toBe(200);
    }
    const refused = await reveal(session);
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expectNoNumber(refused.text);
    expect(await rows(id)).toHaveLength(20);
    expect((await reveal((await signedIn()).session)).status).toBe(200);
  });

  it('NFR-08 without Redis the reveal answers 503 and returns no number', async () => {
    const { id, session } = await signedIn();
    const consume = vi
      .spyOn(h.app.get(RateLimiter), 'consume')
      .mockRejectedValue(new Error('connect ECONNREFUSED'));
    try {
      const response = await reveal(session);
      expect(response.status).toBe(503);
      expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
      expectNoNumber(response.text);
    } finally {
      consume.mockRestore();
    }
    expect(await rows(id)).toHaveLength(0);
  });

  it('NFR-08 NFR-11 no number or email of any reveal above reached the log', async () => {
    const { session } = await signedIn();
    await reveal(session);
    await vi.waitFor(() =>
      expect(
        h.logLines.filter((line) => line.includes(`/contacts/${contactId}/reveal`)),
      ).not.toEqual([]),
    );
    expectNoNumber(h.logLines.join('\n'));
  });
});
