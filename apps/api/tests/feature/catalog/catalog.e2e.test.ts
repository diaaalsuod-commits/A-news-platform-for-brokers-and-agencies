import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  catalogDetailSchema,
  catalogItemAddedSchema,
  catalogListResponseSchema,
  type CatalogSnapshot,
  catalogSnapshotSchema,
  catalogSummarySchema,
  catalogVersionSchema,
  catalogPdfQueueName,
} from '@reih/contracts';
import { Queue } from 'bullmq';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contentFixtures } from '../../support/content-fixtures.js';
import { useIdentityApp } from '../../support/identity-app.js';

type Body = Record<string, unknown>;

/** UC-03.1 to UC-03.7 (FR-CAT-01 to FR-CAT-07): a broker's catalogs, private to their owner. */
describe('catalogs (FR-CAT-01 to FR-CAT-07, BR-11, BR-12)', () => {
  const h = useIdentityApp();
  const fixtures = contentFixtures(h);
  let queue: Queue;
  let operator: { id: string; session: string };
  let admin: string;
  let developerId: string;
  let districtId: string;
  let apartment: string;
  let oneBed: string;

  /** A broker of their own, so one test's catalogs are not another's. */
  async function signedIn(
    role: 'broker' | 'agency_admin' | 'data_operator' | 'platform_admin' = 'broker',
    agencyId?: string,
  ) {
    const user = await h.createUser(agencyId ? { role, agencyId } : { role });
    return { ...user, session: await h.sessionFor(user.email) };
  }

  beforeAll(async () => {
    operator = await signedIn('data_operator');
    admin = (await signedIn('platform_admin')).session;
    developerId = await fixtures.developer();
    districtId = await fixtures.district(await fixtures.governorate());
    apartment = await fixtures.reference('property_types');
    oneBed = await fixtures.reference('layouts');
    await h.db.query(
      `INSERT INTO currencies (code, symbol, name_ar, name_en, is_enabled) VALUES
         ('EUR', '€', 'يورو', 'Euro', true),
         ('TRY', '₺', 'ليرة تركية', 'Turkish Lira', false)`,
    );
    await h.db.query(
      `INSERT INTO exchange_rates (currency_id, syp_per_unit, effective_at, entered_by)
       SELECT id, 3.6725, now() - interval '2 days', $1 FROM currencies WHERE code = 'EUR'`,
      [operator.id],
    );
    queue = new Queue(catalogPdfQueueName, { connection: { url: process.env.REDIS_URL } });
  });

  afterAll(async () => {
    await queue?.close();
  });

  const project = (input: Partial<Parameters<typeof fixtures.project>[0]> = {}) =>
    fixtures.project({
      developerId,
      districtId,
      createdBy: operator.id,
      verifiedAt: new Date('2026-12-01T08:00:00Z'),
      ...input,
    });
  const unit = (projectId: string, input: Partial<Parameters<typeof fixtures.unit>[1]> = {}) =>
    fixtures.unit(projectId, { propertyTypeId: apartment, layoutId: oneBed, ...input });

  const create = async (session: string, body: Body = { title: 'Marina options' }) => {
    const response = await h.post('/catalogs', { session, body });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return catalogSummarySchema.parse(response.body);
  };
  const add = (session: string, catalogId: string, body: Body) =>
    h.post(`/catalogs/${catalogId}/items`, { session, body });
  const detail = async (session: string, catalogId: string, language = 'en') => {
    const response = await h
      .get(`/catalogs/${catalogId}`, session)
      .set('Accept-Language', language);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return catalogDetailSchema.parse(response.body);
  };
  const generate = (session: string, catalogId: string) =>
    h.post(`/catalogs/${catalogId}/generate`, { session });
  const versionRow = async (catalogId: string, versionNo = 1) =>
    (
      await h.db.query<{
        id: string;
        status: string;
        attempts: number;
        snapshot: CatalogSnapshot;
        exchange_rate_id: string | null;
        syp_per_unit_used: string | null;
        error_message: string | null;
        requested_by: string;
      }>('SELECT * FROM catalog_versions WHERE catalog_id = $1 AND version_no = $2', [
        catalogId,
        versionNo,
      ])
    ).rows[0];

  /** A catalog with one published project and one of its units. */
  async function filled(session: string, catalogBody?: Body) {
    const projectId = await project();
    const unitId = await unit(projectId, { unitNumber: '1407', priceSyp: '2180000.00' });
    const catalog = await create(session, catalogBody);
    expect((await add(session, catalog.id, { projectId, unitId })).status).toBe(201);
    return { catalog, projectId, unitId };
  }

  describe('who may use it', () => {
    it('NFR-09 brokers and agency admins use catalogs; other roles get 403, no session 401', async () => {
      for (const role of ['broker', 'agency_admin'] as const) {
        const { session } = await signedIn(role);
        await create(session);
        expect((await h.get('/catalogs', session)).status, role).toBe(200);
      }
      for (const role of ['data_operator', 'platform_admin'] as const) {
        const { session } = await signedIn(role);
        expect((await h.get('/catalogs', session)).status, role).toBe(403);
        expect((await h.post('/catalogs', { session, body: { title: 'x' } })).status, role).toBe(
          403,
        );
      }
      expect((await h.get('/catalogs')).status).toBe(401);
    });

    it('BR-12 FR-CAT-07 another user cannot see or open the catalog: 404 on every route', async () => {
      const owner = await signedIn();
      const { catalog, projectId } = await filled(owner.session);
      expect((await generate(owner.session, catalog.id)).status).toBe(202);
      const [project] = (await detail(owner.session, catalog.id)).projects;

      const sameAgency = await signedIn('agency_admin');
      const otherAgency = await signedIn('broker', h.agencies.other);
      for (const { session } of [sameAgency, otherAgency]) {
        expect((await h.get('/catalogs', session)).body.total).toBe(0);
        const id = catalog.id;
        const item = project?.itemId as string;
        const answers = [
          await h.get(`/catalogs/${id}`, session),
          await h.send('patch', `/catalogs/${id}`, { session, body: { title: 'Mine now' } }),
          await h.post(`/catalogs/${id}/duplicate`, { session }),
          await add(session, id, { projectId }),
          await h.send('patch', `/catalogs/${id}/items/${item}`, {
            session,
            body: { note: 'x' },
          }),
          await h.send('put', `/catalogs/${id}/items/order`, {
            session,
            body: { projectItemId: null, itemIds: [item] },
          }),
          await h.send('delete', `/catalogs/${id}/items/${item}`, { session }),
          await generate(session, id),
          await h.get(`/catalogs/${id}/versions/1`, session),
          await h.post(`/catalogs/${id}/versions/1/retry`, { session }),
          await h.send('delete', `/catalogs/${id}`, { session }),
        ];
        expect(answers.map((answer) => answer.status)).toEqual(answers.map(() => 404));
      }
      // Nothing changed for the owner.
      const after = await detail(owner.session, catalog.id);
      expect(after.title).toBe('Marina options');
      expect(after.unitCount).toBe(1);
    });
  });

  describe('catalogs and items', () => {
    it("FR-CAT-01 a new catalog takes its title, client name and the broker's preferences", async () => {
      const broker = await signedIn();
      await h.send('patch', '/me/preferences', {
        session: broker.session,
        body: { language: 'ar', currency: 'EUR' },
      });
      const catalog = await create(broker.session, { title: 'Palm villas', clientName: 'Sami' });
      expect(catalog).toMatchObject({
        title: 'Palm villas',
        clientName: 'Sami',
        projectCount: 0,
        unitCount: 0,
        lastVersion: null,
      });
      expect((await detail(broker.session, catalog.id)).settings).toEqual({
        language: 'ar',
        currency: 'EUR',
        showPrices: true,
        showPaymentPlans: true,
        showAmenities: true,
        showDeveloper: true,
        showBrokerContact: true,
      });
      const bad = await h.post('/catalogs', { session: broker.session, body: { title: ' ' } });
      expect(bad.status).toBe(400);
    });

    it('FR-CAT-01 FR-PRJ-08 FR-UNT-04 an added unit appears under its project, with the counter', async () => {
      const { session } = await signedIn();
      const projectId = await project({ nameEn: 'Marina Vista' });
      const first = await unit(projectId, { unitNumber: '1407' });
      const second = await unit(projectId, { unitNumber: '0812' });
      const catalog = await create(session);

      const added = await add(session, catalog.id, { projectId, unitId: first });
      expect(added.status).toBe(201);
      const body = catalogItemAddedSchema.parse(added.body);
      expect(body).toMatchObject({ projectCount: 1, unitCount: 1 });
      const again = catalogItemAddedSchema.parse(
        (await add(session, catalog.id, { projectId, unitId: second })).body,
      );
      expect(again).toMatchObject({ projectItemId: body.projectItemId, unitCount: 2 });

      const shown = await detail(session, catalog.id);
      expect(shown.projects).toHaveLength(1);
      expect(shown.projects[0]).toMatchObject({
        itemId: body.projectItemId,
        projectId,
        name: 'Marina Vista',
        orphaned: false,
      });
      expect(shown.projects[0]?.units.map((item) => item.unitNumber)).toEqual(['1407', '0812']);
      expect((await h.get('/catalogs', session)).body.items[0]).toMatchObject({
        projectCount: 1,
        unitCount: 2,
      });
    });

    it('FR-PRJ-08 "Add to catalog" adds the project to the catalog the broker chooses', async () => {
      const { session } = await signedIn();
      const projectId = await project();
      const chosen = await create(session, { title: 'Chosen' });
      const other = await create(session, { title: 'Other' });
      expect((await add(session, chosen.id, { projectId })).status).toBe(201);
      expect((await detail(session, chosen.id)).projects.map((p) => p.projectId)).toEqual([
        projectId,
      ]);
      expect((await detail(session, other.id)).projects).toEqual([]);
    });

    it('FR-CAT-01 the same project or unit twice is 409 ALREADY_IN_CATALOG', async () => {
      const { session } = await signedIn();
      const { catalog, projectId, unitId } = await filled(session);
      for (const body of [{ projectId }, { projectId, unitId }]) {
        const response = await add(session, catalog.id, body);
        expect(response.status).toBe(409);
        expect(response.body.error.code).toBe('ALREADY_IN_CATALOG');
      }
    });

    it('BR-08 a draft project, an unknown one and a unit of another project are 404', async () => {
      const { session } = await signedIn();
      const catalog = await create(session);
      const draft = await project({ status: 'draft' });
      const projectId = await project();
      const elsewhere = await unit(await project());
      for (const body of [
        { projectId: draft },
        { projectId: randomUUID() },
        { projectId, unitId: elsewhere },
        { projectId: draft, unitId: await unit(draft) },
      ]) {
        expect((await add(session, catalog.id, body)).status, JSON.stringify(body)).toBe(404);
      }
      expect((await detail(session, catalog.id)).projects).toEqual([]);
    });

    it('FR-CAT-02 a unit can be removed; removing a project takes its units with it', async () => {
      const { session } = await signedIn();
      const { catalog, projectId } = await filled(session);
      await add(session, catalog.id, { projectId, unitId: await unit(projectId) });
      let shown = await detail(session, catalog.id);
      const unitItem = shown.projects[0]?.units[0]?.itemId as string;
      const remove = (itemId: string) =>
        h.send('delete', `/catalogs/${catalog.id}/items/${itemId}`, { session });
      expect((await remove(unitItem)).status).toBe(204);
      shown = await detail(session, catalog.id);
      expect(shown.unitCount).toBe(1);
      expect((await remove(shown.projects[0]?.itemId as string)).status).toBe(204);
      shown = await detail(session, catalog.id);
      expect([shown.projectCount, shown.unitCount]).toEqual([0, 0]);
      expect((await remove(unitItem)).status).toBe(404);
    });

    it('FR-CAT-02 projects and units are reordered; an out-of-date order is 409', async () => {
      const { session } = await signedIn();
      const catalog = await create(session);
      const projects = [await project(), await project(), await project()];
      for (const projectId of projects) await add(session, catalog.id, { projectId });
      const units = [await unit(projects[0] as string), await unit(projects[0] as string)];
      for (const unitId of units) {
        await add(session, catalog.id, { projectId: projects[0], unitId });
      }
      let shown = await detail(session, catalog.id);
      const [a, b, c] = shown.projects.map((p) => p.itemId);
      const order = (projectItemId: string | null, itemIds: (string | undefined)[]) =>
        h.send('put', `/catalogs/${catalog.id}/items/order`, {
          session,
          body: { projectItemId, itemIds },
        });

      expect((await order(null, [c, a, b])).status).toBe(204);
      shown = await detail(session, catalog.id);
      expect(shown.projects.map((p) => p.itemId)).toEqual([c, a, b]);

      const unitItems = shown.projects[1]?.units.map((u) => u.itemId) ?? [];
      expect((await order(a as string, [...unitItems].reverse())).status).toBe(204);
      shown = await detail(session, catalog.id);
      expect(shown.projects[1]?.units.map((u) => u.itemId)).toEqual([...unitItems].reverse());

      for (const stale of [
        [a, b],
        [a, b, c, c],
        [a, b, unitItems[0]],
      ]) {
        const response = await order(null, stale);
        expect(response.status).toBe(409);
        expect(response.body.error.code).toBe('ORDER_OUT_OF_DATE');
      }
      expect((await order(unitItems[0] as string, unitItems)).status).toBe(404);
    });

    it("FR-CAT-02 the plan shown is one of the project's plans; notes are for the client or internal", async () => {
      const { session } = await signedIn();
      const { catalog, projectId } = await filled(session);
      await fixtures.paymentPlan(projectId, { name: '60/40', isDefault: true });
      const other = await fixtures.paymentPlan(projectId, { name: '50/50' });
      const elsewhere = await fixtures.paymentPlan(await project(), { name: 'x', isDefault: true });
      const shown = await detail(session, catalog.id);
      const projectItem = shown.projects[0]?.itemId as string;
      const unitItem = shown.projects[0]?.units[0]?.itemId as string;
      const patch = (itemId: string, body: Body) =>
        h.send('patch', `/catalogs/${catalog.id}/items/${itemId}`, { session, body });

      expect(shown.projects[0]?.details?.paymentPlans.map((plan) => plan.name)).toEqual([
        '60/40',
        '50/50',
      ]);
      expect((await patch(projectItem, { paymentPlanId: other })).status).toBe(204);
      expect((await patch(projectItem, { paymentPlanId: elsewhere })).body.error.details).toEqual({
        issues: [{ path: 'paymentPlanId', code: 'not_found' }],
      });
      expect((await patch(unitItem, { paymentPlanId: other })).status).toBe(400);
      expect(
        (await patch(unitItem, { note: 'Bigger balcony', noteVisibility: 'client' })).status,
      ).toBe(204);
      expect((await patch(projectItem, { note: 'Owner may accept less' })).status).toBe(204);
      expect((await patch(projectItem, {})).status).toBe(400);

      const after = await detail(session, catalog.id);
      expect(after.projects[0]).toMatchObject({
        paymentPlanId: other,
        note: 'Owner may accept less',
        noteVisibility: 'internal',
      });
      expect(after.projects[0]?.units[0]).toMatchObject({
        note: 'Bigger balcony',
        noteVisibility: 'client',
      });
    });

    it('FR-CAT-03 settings change; a currency that is not enabled is refused', async () => {
      const { session } = await signedIn();
      const catalog = await create(session);
      const patch = (body: Body) => h.send('patch', `/catalogs/${catalog.id}`, { session, body });
      const changed = await patch({
        language: 'ar',
        currency: 'eur',
        showPrices: false,
        showPaymentPlans: false,
        showAmenities: false,
        showDeveloper: false,
        showBrokerContact: false,
      });
      expect(changed.status).toBe(200);
      expect((await detail(session, catalog.id)).settings).toEqual({
        language: 'ar',
        currency: 'EUR',
        showPrices: false,
        showPaymentPlans: false,
        showAmenities: false,
        showDeveloper: false,
        showBrokerContact: false,
      });
      // BR-04: areas are always in m², so there is no area unit to set.
      expect((await patch({ areaUnit: 'sqm' })).status).toBe(400);
      for (const currency of ['TRY', 'XYZ']) {
        const refused = await patch({ currency });
        expect(refused.status).toBe(400);
        expect(refused.body.error.code).toBe('CURRENCY_NOT_ENABLED');
      }
      expect((await patch({ currency: 'SYP' })).status).toBe(200);
      expect((await patch({})).status).toBe(400);
    });
  });

  describe('library', () => {
    it('FR-CAT-07 the library searches, renames, duplicates and deletes', async () => {
      const { session } = await signedIn();
      const { catalog } = await filled(session, {
        title: 'Creek 100% picks',
        clientName: 'Khalid',
      });
      await create(session, { title: 'Palm villas', clientName: 'Sami_R' });
      const list = async (q?: string) =>
        catalogListResponseSchema.parse(
          (await h.get(`/catalogs${q === undefined ? '' : `?q=${encodeURIComponent(q)}`}`, session))
            .body,
        );

      expect((await list()).total).toBe(2);
      expect((await list('khalid')).items.map((item) => item.id)).toEqual([catalog.id]);
      expect((await list('100%')).items.map((item) => item.id)).toEqual([catalog.id]);
      expect((await list('%')).total).toBe(1);
      expect((await list('_')).items.map((item) => item.title)).toEqual(['Palm villas']);

      const renamed = await h.send('patch', `/catalogs/${catalog.id}`, {
        session,
        body: { title: 'Creek picks', clientName: null },
      });
      expect(renamed.body).toMatchObject({ title: 'Creek picks', clientName: null });
      expect((await list()).items[0]?.id).toBe(catalog.id);

      await generate(session, catalog.id);
      const copied = await h.post(`/catalogs/${catalog.id}/duplicate`, {
        session,
        body: { title: 'Creek picks (copy)' },
      });
      expect(copied.status).toBe(201);
      const copy = catalogSummarySchema.parse(copied.body);
      expect(copy).toMatchObject({ projectCount: 1, unitCount: 1, lastVersion: null });
      expect((await detail(session, copy.id)).projects[0]?.units).toHaveLength(1);

      expect((await h.send('delete', `/catalogs/${catalog.id}`, { session })).status).toBe(204);
      expect((await h.get(`/catalogs/${catalog.id}`, session)).status).toBe(404);
      expect((await list()).items.map((item) => item.id)).not.toContain(catalog.id);
      // BR-11: a deleted catalog keeps its versions.
      expect(await versionRow(catalog.id)).toBeDefined();
    });

    it('FR-CAT-07 the library shows the last generation status and date', async () => {
      const { session } = await signedIn();
      const { catalog } = await filled(session);
      await generate(session, catalog.id);
      const [item] = catalogListResponseSchema.parse(
        (await h.get('/catalogs', session)).body,
      ).items;
      expect(item?.lastVersion).toMatchObject({ versionNo: 1, status: 'queued', progress: 0 });
      expect(item?.lastVersion?.generatedAt).toBeNull();
    });
  });

  describe('generation', () => {
    it('FR-CAT-05 generate answers 202 queued and puts one job on the catalog-pdf queue', async () => {
      const broker = await signedIn();
      const { catalog } = await filled(broker.session);
      const response = await generate(broker.session, catalog.id);
      expect(response.status).toBe(202);
      const version = catalogVersionSchema.parse(response.body);
      expect(version).toMatchObject({
        versionNo: 1,
        status: 'queued',
        progress: 0,
        errorCode: null,
        downloadUrl: null,
        canRetry: false,
      });
      const row = await versionRow(catalog.id);
      expect(row?.requested_by).toBe(broker.id);
      const job = await queue.getJob(`${row?.id}-0`);
      expect(job?.data).toEqual({ catalogVersionId: row?.id });
      expect(job?.opts.attempts).toBe(3);
    });

    it('FR-CAT-05 a second generation while one runs is 409; the next one is version 2', async () => {
      const { session } = await signedIn();
      const { catalog } = await filled(session);
      expect((await generate(session, catalog.id)).status).toBe(202);
      const second = await generate(session, catalog.id);
      expect(second.status).toBe(409);
      expect(second.body.error.code).toBe('GENERATION_IN_PROGRESS');
      await h.db.query("UPDATE catalog_versions SET status = 'ready' WHERE catalog_id = $1", [
        catalog.id,
      ]);
      expect((await generate(session, catalog.id)).body.versionNo).toBe(2);
    });

    it('FR-CAT-05 an empty catalog, or one with no published project left, is 400 CATALOG_EMPTY', async () => {
      const { session } = await signedIn();
      const empty = await create(session);
      const { catalog, projectId } = await filled(session);
      await h.send('post', `/content/projects/${projectId}/unpublish`, {
        session: operator.session,
      });
      for (const id of [empty.id, catalog.id]) {
        const response = await generate(session, id);
        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('CATALOG_EMPTY');
      }
    });

    it('FR-CAT-05 a failed version is retried from the same snapshot, as a new job', async () => {
      const { session } = await signedIn();
      const { catalog } = await filled(session);
      await generate(session, catalog.id);
      const before = await versionRow(catalog.id);
      const retry = () => h.post(`/catalogs/${catalog.id}/versions/1/retry`, { session });

      const running = await retry();
      expect(running.status).toBe(409);
      expect(running.body.error.code).toBe('VERSION_NOT_RETRYABLE');

      await h.db.query(
        "UPDATE catalog_versions SET status = 'failed', attempts = 3, error_message = 'MAP_UNAVAILABLE' WHERE id = $1",
        [before?.id],
      );
      const failed = catalogVersionSchema.parse(
        (await h.get(`/catalogs/${catalog.id}/versions/1`, session)).body,
      );
      expect(failed).toMatchObject({
        status: 'failed',
        errorCode: 'MAP_UNAVAILABLE',
        canRetry: true,
      });

      const retried = await retry();
      expect(retried.status).toBe(202);
      expect(retried.body).toMatchObject({ versionNo: 1, status: 'queued', errorCode: null });
      const after = await versionRow(catalog.id);
      expect(after?.snapshot).toEqual(before?.snapshot);
      expect(await queue.getJob(`${before?.id}-3`)).toBeDefined();
      expect((await retry()).status).toBe(409);
    });

    it('FR-CAT-05 a version with no update for 10 minutes is lost: it blocks nothing and can be retried', async () => {
      const { session } = await signedIn();
      const { catalog } = await filled(session);
      await generate(session, catalog.id);
      await h.db.query(
        "UPDATE catalog_versions SET status = 'generating', updated_at = now() - interval '11 minutes' WHERE catalog_id = $1",
        [catalog.id],
      );
      expect((await h.get(`/catalogs/${catalog.id}/versions/1`, session)).body.canRetry).toBe(true);
      expect((await h.post(`/catalogs/${catalog.id}/versions/1/retry`, { session })).status).toBe(
        202,
      );
    });

    it.each([
      [
        'catalog-pdfs/<version>/<run>.pdf, one name per run',
        (id: string) => `catalog-pdfs/${id}/${randomUUID()}.pdf`,
      ],
      [
        'catalog-pdfs/<version>.pdf, as before 2026-12-19',
        (id: string) => `catalog-pdfs/${id}.pdf`,
      ],
    ])(
      'FR-CAT-05 a ready version gives a signed download link to its PDF: %s',
      async (_, keyOf) => {
        const { session } = await signedIn();
        const { catalog } = await filled(session);
        await generate(session, catalog.id);
        const row = await versionRow(catalog.id);
        const key = keyOf(row?.id as string);
        const pdf = `%PDF-1.7\n%${key}\n`;
        mkdirSync(dirname(join(h.filesDir, key)), { recursive: true });
        writeFileSync(join(h.filesDir, key), pdf);
        await h.db.query(
          "UPDATE catalog_versions SET status = 'ready', progress = 100, pdf_path = $2, generated_at = now() WHERE id = $1",
          [row?.id, key],
        );
        const version = catalogVersionSchema.parse(
          (await h.get(`/catalogs/${catalog.id}/versions/1`, session)).body,
        );
        expect(version).toMatchObject({ status: 'ready', progress: 100, canRetry: false });
        expect(version.downloadUrl).toMatch(/^\/api\/v1\/files\/catalog-pdfs\/.+&download=1$/);
        const download = await h.get((version.downloadUrl as string).replace('/api/v1', ''));
        expect(download.status).toBe(200);
        expect(download.headers['content-type']).toBe('application/pdf');
        expect(download.headers['content-disposition']).toMatch(/^attachment/);
        expect((download.body as Buffer).toString()).toBe(pdf);
        expect((await h.get('/catalogs/' + catalog.id + '/versions/2', session)).status).toBe(404);
      },
    );
  });

  describe('the frozen snapshot (UC-03.6)', () => {
    it('FR-CAT-04 an item whose project is no longer published is marked and left out of new versions', async () => {
      const { session } = await signedIn();
      const { catalog, projectId } = await filled(session);
      const kept = await project({ nameEn: 'Still published' });
      await add(session, catalog.id, { projectId: kept });
      const unpublished = await h.send('post', `/content/projects/${projectId}/unpublish`, {
        session: operator.session,
      });
      expect(unpublished.status).toBe(200);

      const shown = await detail(session, catalog.id);
      expect(shown.projects.map((p) => [p.orphaned, p.details === null])).toEqual([
        [true, true],
        [false, false],
      ]);
      expect(shown.projects[0]?.name).not.toBe('');
      expect(shown.projects[0]?.units[0]).toMatchObject({ unitNumber: '1407', details: null });

      expect((await generate(session, catalog.id)).status).toBe(202);
      const snapshot = (await versionRow(catalog.id))?.snapshot;
      expect(snapshot?.projects.map((p) => p.name)).toEqual(['Still published']);

      // Published again (straight to the row: the fixture lacks the FR-DAT-05 publish checklist),
      // and the mark is gone, because it is worked out from the status on each read.
      await h.db.query("UPDATE projects SET status = 'published' WHERE id = $1", [projectId]);
      expect((await detail(session, catalog.id)).projects[0]?.orphaned).toBe(false);
    });

    it('FR-CAT-06 BR-11 a price changed after generation does not change the stored snapshot', async () => {
      const broker = await signedIn();
      const { catalog, projectId, unitId } = await filled(broker.session);
      await h.send('patch', `/catalogs/${catalog.id}`, {
        session: broker.session,
        body: { currency: 'EUR' },
      });
      await generate(broker.session, catalog.id);
      const before = await versionRow(catalog.id);
      expect(before?.snapshot.projects[0]?.units[0]?.price?.syp).toBe('2180000.00');

      const priced = await h.send('patch', `/content/projects/${projectId}/units/${unitId}`, {
        session: operator.session,
        body: { priceSyp: '2500000.00' },
      });
      expect(priced.status, JSON.stringify(priced.body)).toBe(200);
      await h.db.query(
        `INSERT INTO exchange_rates (currency_id, syp_per_unit, effective_at, entered_by)
         SELECT id, 3.70, now() - interval '1 minute', $1 FROM currencies WHERE code = 'EUR'`,
        [operator.id],
      );
      await h.send('put', '/agency/branding', {
        session: (await signedIn('agency_admin')).session,
        body: {
          marketingName: 'Renamed Realty',
          primaryColor: '#123456',
          secondaryColor: '#654321',
        },
      });

      const after = await versionRow(catalog.id);
      expect(after?.snapshot).toEqual(before?.snapshot);
      expect([after?.exchange_rate_id, after?.syp_per_unit_used]).toEqual([
        before?.exchange_rate_id,
        before?.syp_per_unit_used,
      ]);
      // A new version takes the new price, rate and branding.
      await h.db.query("UPDATE catalog_versions SET status = 'ready' WHERE id = $1", [before?.id]);
      await generate(broker.session, catalog.id);
      const next = (await versionRow(catalog.id, 2))?.snapshot;
      expect(next?.projects[0]?.units[0]?.price?.syp).toBe('2500000.00');
      expect(next?.rate?.sypPerUnit).toBe('3.7');
      expect(next?.agency.marketingName).toBe('Renamed Realty');
    });

    it('FR-ADM-05 each version records the rate it used and its date; SYP records none', async () => {
      const { session } = await signedIn();
      const { catalog } = await filled(session);
      await generate(session, catalog.id);
      expect(await versionRow(catalog.id)).toMatchObject({
        exchange_rate_id: null,
        syp_per_unit_used: null,
      });

      const eur = await filled(session);
      await h.send('patch', `/catalogs/${eur.catalog.id}`, { session, body: { currency: 'EUR' } });
      const version = catalogVersionSchema.parse((await generate(session, eur.catalog.id)).body);
      const latest = (
        await h.db.query<{ id: string; syp_per_unit: string }>(
          `SELECT r.id, r.syp_per_unit FROM exchange_rates r JOIN currencies c ON c.id = r.currency_id
           WHERE c.code = 'EUR' ORDER BY r.effective_at DESC LIMIT 1`,
        )
      ).rows[0];
      const row = await versionRow(eur.catalog.id);
      expect(row?.exchange_rate_id).toBe(latest?.id);
      expect(Number(row?.syp_per_unit_used)).toBe(Number(latest?.syp_per_unit));
      expect(version.rate).toEqual(row?.snapshot.rate);
      expect(version.rate?.effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('FR-CAT-02 FR-CAT-03 BR-06 the snapshot holds client notes only, the settings, and Preliminary', async () => {
      const broker = await signedIn();
      const catalog = await create(broker.session);
      const upcoming = await project({
        stage: 'upcoming',
        expectedLaunchDate: '2027-03-01',
        nameEn: 'Upcoming Towers',
      });
      const unitId = await unit(upcoming, { unitNumber: 'U-1' });
      await add(broker.session, catalog.id, { projectId: upcoming, unitId });
      const shown = await detail(broker.session, catalog.id);
      const patch = (itemId: string, body: Body) =>
        h.send('patch', `/catalogs/${catalog.id}/items/${itemId}`, {
          session: broker.session,
          body,
        });
      await patch(shown.projects[0]?.itemId as string, { note: 'Internal: low offer ok' });
      await patch(shown.projects[0]?.units[0]?.itemId as string, {
        note: 'Great view',
        noteVisibility: 'client',
      });
      await h.send('patch', `/catalogs/${catalog.id}`, {
        session: broker.session,
        body: { showPrices: false, showBrokerContact: false },
      });
      await generate(broker.session, catalog.id);
      const snapshot = catalogSnapshotSchema.parse((await versionRow(catalog.id))?.snapshot);
      const text = JSON.stringify(snapshot);
      expect(text).not.toContain('Internal: low offer ok');
      expect(snapshot.projects[0]?.units[0]?.note).toBe('Great view');
      expect(snapshot.projects[0]).toMatchObject({
        isPreliminary: true,
        expectedLaunchDate: '2027-03-01',
      });
      expect(snapshot.projects[0]?.units[0]?.price).toBeNull();
      expect(snapshot.broker).toBeNull();
      expect(text).not.toContain(broker.email);
    });

    it('FR-CAT-04 the snapshot has the agency branding and the broker profile when shown', async () => {
      const broker = await signedIn();
      await h.send('patch', '/me', {
        session: broker.session,
        body: { fullName: 'Omar Haddad', mobile: '+963950000001', brokerLicenseNo: 'BL-7' },
      });
      const { catalog } = await filled(broker.session);
      await generate(broker.session, catalog.id);
      const snapshot = (await versionRow(catalog.id))?.snapshot;
      expect(snapshot?.broker).toMatchObject({
        fullName: 'Omar Haddad',
        mobile: '+963950000001',
        email: broker.email,
        brokerLicenseNo: 'BL-7',
      });
      expect(snapshot?.agency.name).toMatch(/^Agency /);
      expect(snapshot?.catalog).toMatchObject({ id: catalog.id, versionNo: 1 });
    });

    it('FR-CAT-05 the version answer never carries free text from a failure', async () => {
      const { session } = await signedIn();
      const { catalog } = await filled(session);
      await generate(session, catalog.id);
      await h.db.query(
        "UPDATE catalog_versions SET status = 'failed', error_message = 'connect ECONNREFUSED 10.0.0.5:6379' WHERE catalog_id = $1",
        [catalog.id],
      );
      const response = await h.get(`/catalogs/${catalog.id}/versions/1`, session);
      expect(response.body.errorCode).toBeNull();
      expect(JSON.stringify(response.body)).not.toContain('ECONNREFUSED');
    });

    it('NFR-09 the admin of the platform cannot read catalog versions either', async () => {
      const response = await h.get(`/catalogs/${randomUUID()}/versions/1`, admin);
      expect(response.status).toBe(403);
    });
  });
});
