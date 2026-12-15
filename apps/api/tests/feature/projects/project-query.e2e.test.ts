import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  type ProjectCard,
  projectCardSchema,
  type ProjectUnitCard,
  projectUnitCardSchema,
  type ProjectUnitListResponse,
  projectUnitListResponseSchema,
  type UserRole,
} from '@reih/contracts';
import pg from 'pg';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { uaeDate } from '../../../src/support/localization/index.js';
import { contentFixtures } from '../../../test/support/content-fixtures.js';
import { useIdentityApp } from '../../../test/support/identity-app.js';

const DAY = 24 * 60 * 60_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);
/** A signed link's time changes every five minutes; its file does not. */
const withoutSignatures = (value: unknown) =>
  JSON.stringify(value).replace(/\?expires=\d+&signature=[\w-]+/g, '');

/**
 * The project-query module through HTTP (UC-02.4 to UC-02.7): roles, the project card, the units
 * list and the unit card. The SQL behind them is tested on ProjectReadModel
 * (project-read-model-card.e2e.test.ts).
 */
describe('project card and units endpoints (FR-PRJ, FR-UNT, FR-LOC, NFR-09)', () => {
  const h = useIdentityApp();
  const fixtures = contentFixtures(h);
  const sessions = {} as Record<UserRole, string>;
  let otherAgencyBroker: string;
  let operatorId: string;
  let developerId: string;
  let communityId: string;
  let apartment: string;
  let villa: string;
  let studio: string;
  let oneBed: string;

  beforeAll(async () => {
    for (const role of ['broker', 'agency_admin', 'data_operator', 'platform_admin'] as const) {
      const user = await h.createUser({ role });
      sessions[role] = await h.sessionFor(user.email);
      if (role === 'data_operator') operatorId = user.id;
    }
    const other = await h.createUser({ role: 'broker', agencyId: h.agencies.other });
    otherAgencyBroker = await h.sessionFor(other.email);

    developerId = await fixtures.developer();
    communityId = await fixtures.community(await fixtures.emirate());
    apartment = await fixtures.reference('property_types');
    villa = await fixtures.reference('property_types');
    oneBed = await fixtures.reference('layouts');
    studio = await fixtures.reference('layouts');
    await h.db.query('UPDATE layouts SET bedrooms = 0 WHERE id = $1', [studio]);

    // FR-LOC-01: USD is enabled with a rate, SAR is enabled without one, EUR is not enabled.
    await h.db.query(
      `INSERT INTO currencies (code, symbol, name_ar, name_en, is_enabled) VALUES
         ('USD', '$', 'دولار أمريكي', 'US Dollar', true),
         ('SAR', 'SR', 'ريال سعودي', 'Saudi Riyal', true),
         ('EUR', '€', 'يورو', 'Euro', false)`,
    );
    await h.db.query(
      `INSERT INTO exchange_rates (currency_id, aed_per_unit, effective_at, entered_by)
       SELECT id, 3.6725, $2, $1 FROM currencies WHERE code IN ('USD', 'EUR')`,
      [operatorId, daysAgo(10)],
    );
  });

  afterEach(() => vi.restoreAllMocks());

  type ProjectInput = Partial<Parameters<typeof fixtures.project>[0]>;
  const project = (input: ProjectInput = {}) =>
    fixtures.project({
      developerId,
      communityId,
      createdBy: operatorId,
      verifiedAt: daysAgo(1),
      ...input,
    });
  type UnitInput = Partial<Parameters<typeof fixtures.unit>[1]>;
  const unit = (projectId: string, input: UnitInput = {}) =>
    fixtures.unit(projectId, { propertyTypeId: apartment, layoutId: oneBed, ...input });

  const read = async (path: string, language = 'en', session = sessions.broker) => {
    const response = await h.get(path, session).set('Accept-Language', language);
    expect(response.status, `${path}: ${JSON.stringify(response.body)}`).toBe(200);
    return response.body as unknown;
  };
  const card = async (id: string, query = '', language = 'en'): Promise<ProjectCard> =>
    projectCardSchema.parse(await read(`/projects/${id}${query}`, language));
  const units = async (id: string, query = ''): Promise<ProjectUnitListResponse> =>
    projectUnitListResponseSchema.parse(await read(`/projects/${id}/units${query}`));
  const unitCard = async (id: string, unitId: string, query = ''): Promise<ProjectUnitCard> =>
    projectUnitCardSchema.parse(await read(`/projects/${id}/units/${unitId}${query}`));
  const numbers = async (id: string, query: string) =>
    (await units(id, query)).items.map((item) => item.unitNumber);

  describe('who may read it', () => {
    it('NFR-09 brokers and agency admins read every endpoint; other roles get 403, no session 401', async () => {
      const id = await project();
      const unitId = await unit(id);
      for (const path of [
        `/projects/${id}`,
        `/projects/${id}/units`,
        `/projects/${id}/units/${unitId}`,
      ]) {
        for (const role of ['broker', 'agency_admin'] as const) {
          expect((await h.get(path, sessions[role])).status, `${role} ${path}`).toBe(200);
        }
        for (const role of ['data_operator', 'platform_admin'] as const) {
          const response = await h.get(path, sessions[role]);
          expect(response.status, `${role} ${path}`).toBe(403);
          expect(response.body.error.code).toBe('FORBIDDEN');
        }
        expect((await h.get(path)).status, path).toBe(401);
      }
    });

    it('NFR-09 projects are global content: another agency reads the same card', async () => {
      const id = await project();
      await unit(id);
      await fixtures.media(id, operatorId);
      const path = `/projects/${id}`;
      expect(withoutSignatures(await read(path, 'en', otherAgencyBroker))).toBe(
        withoutSignatures(await read(path)),
      );
    });

    it('FR-PRJ-01 BR-08 a draft, an archived and an unknown project are not found', async () => {
      const draft = await project({ status: 'draft' });
      const archived = await project({ status: 'archived' });
      for (const id of [draft, archived, randomUUID()]) {
        const unitId = id === draft ? await unit(draft) : randomUUID();
        for (const path of [
          `/projects/${id}`,
          `/projects/${id}/units`,
          `/projects/${id}/units?sort=layout`,
          `/projects/${id}/units/${unitId}`,
        ]) {
          const response = await h.get(path, sessions.broker);
          expect(response.status, path).toBe(404);
          expect(response.body.error.code).toBe('NOT_FOUND');
        }
      }
    });

    it('FR-UNT-02 a unit of another project is not found', async () => {
      const unitId = await unit(await project());
      const path = `/projects/${await project()}/units/${unitId}`;
      expect((await h.get(path, sessions.broker)).status).toBe(404);
    });

    it('a malformed id, currency, unit, sort, status or page answers 400 VALIDATION_FAILED', async () => {
      const id = await project();
      for (const path of [
        '/projects/not-an-id',
        `/projects/${id}?currency=US`,
        `/projects/${id}?areaUnit=acre`,
        `/projects/${id}/units?currency=DOLLAR`,
        `/projects/${id}/units?sort=view`,
        `/projects/${id}/units?order=up`,
        `/projects/${id}/units?status=gone`,
        `/projects/${id}/units?layoutId=studio`,
        `/projects/${id}/units?pageSize=101`,
        `/projects/${id}/units/not-an-id`,
      ]) {
        const response = await h.get(path, sessions.broker);
        expect(response.status, path).toBe(400);
        expect(response.body.error.code, path).toBe('VALIDATION_FAILED');
      }
    });
  });

  describe('the project card', () => {
    it('FR-PRJ-01 FR-PRJ-02 shows the project, its ranges and its available units', async () => {
      const id = await project({
        nameEn: 'Pearl Gate',
        description: { ar: null, en: 'A fictional tower by the sea.' },
        handover: { quarter: 4, year: 2028 },
        serviceChargeAedSqm: '161.46',
      });
      await unit(id, { priceAed: '2000000', internalAreaSqm: '100' });
      await unit(id, { priceAed: '1500000', internalAreaSqm: '50', layoutId: studio });
      await unit(id, { priceAed: '100000', status: 'sold', propertyTypeId: villa });
      await unit(id, { priceAed: '9000000', status: 'reserved' });

      const found = await card(id);
      expect(found).toMatchObject({
        id,
        name: 'Pearl Gate',
        description: 'A fictional tower by the sea.',
        developer: { id: developerId },
        community: { id: communityId },
        stage: 'under_construction',
        isPreliminary: false,
        information: {
          expectedHandover: { quarter: 4, year: 2028 },
          ownershipType: 'freehold',
          priceRange: {
            min: { aed: '1500000.00', converted: null },
            max: { aed: '2000000.00', converted: null },
          },
          pricePerAreaRange: { min: { aed: '20000.00' }, max: { aed: '30000.00' } },
          availableUnits: 2,
          totalUnits: 4,
          serviceCharge: { aed: '161.46' },
        },
        areaUnit: 'sqm',
        rate: null,
      });
      expect(found.information.propertyTypes.map((type) => type.id).sort()).toEqual(
        [apartment, villa].sort(),
      );
    });

    it('FR-PRJ-02 a project with no available unit and no service charge shows neither', async () => {
      const id = await project();
      await unit(id, { status: 'sold' });
      expect((await card(id)).information).toMatchObject({
        priceRange: null,
        pricePerAreaRange: null,
        availableUnits: 0,
        totalUnits: 1,
        serviceCharge: null,
      });
    });

    it('FR-PRJ-03 BR-07 FR-ADM-06 the badge follows the age and the current threshold', async () => {
      const old = await project({ verifiedAt: daysAgo(20), verificationSource: 'Price list' });
      const recent = await project({ verifiedAt: daysAgo(14) });
      expect((await card(old)).verification).toEqual({
        date: uaeDate(daysAgo(20)),
        source: 'Price list',
        isStale: true,
        thresholdDays: 14,
      });
      expect((await card(recent)).verification.isStale).toBe(false);

      const threshold = (staleThresholdDays: number) =>
        h.send('patch', '/admin/settings', {
          session: sessions.platform_admin,
          body: { staleThresholdDays },
        });
      try {
        expect((await threshold(30)).status).toBe(200);
        expect((await card(old)).verification).toMatchObject({ isStale: false, thresholdDays: 30 });
        expect((await threshold(7)).status).toBe(200);
        expect((await card(recent)).verification.isStale).toBe(true);
      } finally {
        await threshold(14);
      }
    });

    it('FR-PRJ-04 lists only linked amenities under their categories, one deactivated later too', async () => {
      const [first, second, unlinked] = [
        await fixtures.amenity(),
        await fixtures.amenity(),
        await fixtures.amenity(),
      ];
      await h.db.query('UPDATE amenities SET is_active = false WHERE id = $1', [second]);
      const { rows } = await h.db.query<{ id: string; category_id: string }>(
        'SELECT id, category_id FROM amenities WHERE id = ANY($1)',
        [[first, second]],
      );
      const { amenityGroups } = await card(await project({ amenityIds: [first, second] }));
      const shown = amenityGroups.map((group) => [group.id, group.amenities.map((a) => a.id)]);
      expect(shown.sort()).toEqual(rows.map((row) => [row.category_id, [row.id]]).sort());
      expect(JSON.stringify(amenityGroups)).not.toContain(unlinked);
    });

    it('FR-PRJ-05 BR-02 shows every plan, the default first, each totalling 100%', async () => {
      const id = await project();
      await fixtures.paymentPlan(id, { name: 'Post-handover', percentages: ['33.33', '66.67'] });
      await fixtures.paymentPlan(id, { name: 'Standard', isDefault: true });
      const { paymentPlans } = await card(id);
      expect(paymentPlans.map((plan) => [plan.name, plan.isDefault])).toEqual([
        ['Standard', true],
        ['Post-handover', false],
      ]);
      for (const { milestones } of paymentPlans) {
        const total = milestones.reduce(
          (sum, m) => sum + Math.round(Number(m.percentage) * 100),
          0,
        );
        expect(total).toBe(10_000);
      }
      expect(paymentPlans[0]?.milestones[0]).toMatchObject({ seq: 1, label: 'Milestone 1' });
      const arabic = await card(id, '', 'ar');
      expect(arabic.paymentPlans[0]?.milestones[0]?.label).toBe('دفعة 1');
    });

    it('FR-PRJ-06 BR-14 lists licensed files only, each with links that work', async () => {
      const id = await project();
      const key = `project-media/${randomUUID()}.pdf`;
      mkdirSync(dirname(join(h.filesDir, key)), { recursive: true });
      writeFileSync(join(h.filesDir, key), '%PDF-1.4 fixture');
      const brochure = await fixtures.media(id, operatorId, {
        type: 'brochure',
        key,
        displayOrder: 1,
      });
      const video = await fixtures.media(id, operatorId, { type: 'video', displayOrder: 2 });
      const image = await fixtures.media(id, operatorId, { title: 'Facade' });
      // The API refuses such rows; they are written straight to the table.
      await fixtures.media(id, operatorId, { licenseNote: ' ' });
      await fixtures.media(id, operatorId, { type: 'master_plan', sourceNote: '' });

      const { documents, gallery } = await card(id);
      expect(documents.map((file) => [file.id, file.type])).toEqual([
        [brochure, 'brochure'],
        [video, 'video'],
      ]);
      expect(gallery.map((file) => [file.id, file.title])).toEqual([[image, 'Facade']]);

      const [file] = documents as [(typeof documents)[number]];
      const at = (url: string) => h.get(url.slice('/api/v1'.length));
      const viewed = await at(file.url);
      expect(viewed.status).toBe(200);
      expect(viewed.headers['content-disposition']).toBe('inline');
      expect((await at(file.downloadUrl)).headers['content-disposition']).toBe('attachment');
      expect((await at(file.url.replace('signature=', 'signature=x'))).status).toBe(403);
    });

    it('FR-PRJ-07 FR-DAT-02 the seller is the developer and the active assigned contacts, with no number', async () => {
      const id = await project();
      const otherProject = await project();
      const seller = { phone: '+971501230001', whatsapp: '+971501230002', email: 'a@seller.test' };
      const active = await fixtures.salesContact(developerId, {
        ...seller,
        fullName: 'Amal Active',
        languages: ['Arabic', 'English'],
        projectIds: [id],
      });
      await fixtures.salesContact(developerId, {
        ...seller,
        fullName: 'Idris Inactive',
        isActive: false,
        projectIds: [id],
      });
      await fixtures.salesContact(developerId, {
        ...seller,
        fullName: 'Omar Other',
        projectIds: [otherProject],
      });
      const { seller: shown } = await card(id);
      expect(shown).toEqual({
        developer: { id: developerId, name: expect.any(String), logoUrl: null },
        contacts: [
          {
            id: active,
            fullName: 'Amal Active',
            title: 'Sales Manager',
            languages: ['Arabic', 'English'],
          },
        ],
      });

      // FR-DAT-02: deactivated later, the contact leaves the card at once.
      await h.db.query('UPDATE sales_contacts SET is_active = false WHERE id = $1', [active]);
      expect((await card(id)).seller.contacts).toEqual([]);
    });

    it("FR-PRJ-07 the developer's logo is a signed link", async () => {
      const key = `developer-logos/${randomUUID()}.png`;
      const logoDeveloper = await fixtures.developer();
      await h.db.query('UPDATE developers SET logo_path = $1 WHERE id = $2', [key, logoDeveloper]);
      const { seller } = await card(await project({ developerId: logoDeveloper }));
      expect(seller.developer.logoUrl).toContain(`/api/v1/files/${key}?expires=`);
    });

    it('FR-PRJ-09 BR-06 an upcoming project is preliminary, with its launch date, on all three answers', async () => {
      const id = await project({ stage: 'upcoming', expectedLaunchDate: '2027-03-01' });
      const unitId = await unit(id);
      const label = { stage: 'upcoming', isPreliminary: true, expectedLaunchDate: '2027-03-01' };
      expect(await card(id)).toMatchObject(label);
      expect((await units(id)).project).toMatchObject(label);
      expect((await unitCard(id, unitId)).project).toMatchObject(label);
      for (const stage of ['under_construction', 'ready'] as const) {
        expect((await card(await project({ stage }))).isPreliminary, stage).toBe(false);
      }
    });

    it('FR-UNT-01 groups units by layout, studio first, with available counts and lowest prices', async () => {
      const id = await project();
      await unit(id, { priceAed: '1900000' });
      await unit(id, { priceAed: '1800000' });
      await unit(id, { priceAed: '900000', status: 'sold' });
      await unit(id, { priceAed: '700000', layoutId: studio, status: 'reserved' });
      const { unitGroups } = await card(id);
      expect(unitGroups).toEqual([
        {
          layout: { id: studio, name: expect.any(String), bedrooms: 0 },
          availableUnits: 0,
          totalUnits: 1,
          lowestPrice: null,
        },
        {
          layout: { id: oneBed, name: expect.any(String), bedrooms: 1 },
          availableUnits: 2,
          totalUnits: 3,
          lowestPrice: { aed: '1800000.00', converted: null },
        },
      ]);
    });
  });

  describe('the units list and the unit card', () => {
    it('FR-UNT-02 the unit card shows every field, with the floor plan and the first image', async () => {
      const id = await project({ nameEn: 'Dune Court' });
      const [tag, level, furnishing] = [
        await fixtures.reference('unit_tags'),
        await fixtures.reference('unit_levels'),
        await fixtures.reference('furnishing_types'),
      ];
      const unitId = await unit(id, {
        unitNumber: '1204',
        priceAed: '1500000',
        internalAreaSqm: '100',
        totalAreaSqm: '112.5',
        floor: { label: '12', sortKey: 13 },
        view: 'Marina',
        bathrooms: 2,
        unitLevelId: level,
        furnishingTypeId: furnishing,
        tagIds: [tag],
      });
      await fixtures.media(id, operatorId, { title: 'Second', displayOrder: 2 });
      const image = await fixtures.media(id, operatorId, { title: 'First', displayOrder: 1 });
      const plan = await fixtures.media(id, operatorId, { type: 'floor_plan', unitId });
      await fixtures.media(id, operatorId, { type: 'floor_plan' });

      expect(await unitCard(id, unitId, '?currency=USD')).toMatchObject({
        id: unitId,
        unitNumber: '1204',
        propertyType: { id: apartment },
        layout: { id: oneBed, bedrooms: 1 },
        size: '100.00',
        totalArea: '112.50',
        floorLabel: '12',
        view: 'Marina',
        price: { aed: '1500000.00', converted: { currency: 'USD', amount: '408441.12' } },
        pricePerArea: { aed: '15000.00', converted: { currency: 'USD', amount: '4084.41' } },
        status: 'available',
        tags: [{ id: tag }],
        bathrooms: 2,
        unitLevel: { id: level },
        furnishingType: { id: furnishing },
        floorPlan: { id: plan, type: 'floor_plan', mimeType: 'application/pdf' },
        image: { id: image, title: 'First' },
        project: { id, name: 'Dune Court' },
      });
    });

    it('FR-UNT-02 a unit with nothing optional shows null, and an unlicensed floor plan is not shown', async () => {
      const id = await project();
      const unitId = await unit(id);
      await fixtures.media(id, operatorId, { type: 'floor_plan', unitId, licenseNote: '' });
      expect(await unitCard(id, unitId)).toMatchObject({
        totalArea: null,
        floorLabel: null,
        view: null,
        bathrooms: null,
        unitLevel: null,
        furnishingType: null,
        floorPlan: null,
        image: null,
        tags: [],
      });
    });

    it('FR-UNT-03 sorts by floor, price, size and layout, and filters by status', async () => {
      const id = await project();
      await unit(id, {
        unitNumber: 'a',
        floor: { label: '10', sortKey: 11 },
        priceAed: '300000',
        internalAreaSqm: '30',
        layoutId: studio,
      });
      await unit(id, {
        unitNumber: 'b',
        floor: { label: 'G', sortKey: 0 },
        priceAed: '1000000',
        internalAreaSqm: '20',
      });
      await unit(id, {
        unitNumber: 'c',
        floor: { label: 'B', sortKey: -1 },
        priceAed: '200000',
        internalAreaSqm: '110',
        layoutId: studio,
        status: 'sold',
      });
      await unit(id, {
        unitNumber: 'd',
        floor: { label: '2', sortKey: 3 },
        priceAed: '400000',
        internalAreaSqm: '25',
      });
      const floors = (await units(id, '?sort=floor')).items.map((item) => item.floorLabel);
      expect(floors).toEqual(['B', 'G', '2', '10']);
      expect(await numbers(id, '?sort=price')).toEqual(['c', 'a', 'd', 'b']);
      expect(await numbers(id, '?sort=price&order=desc')).toEqual(['b', 'd', 'a', 'c']);
      expect(await numbers(id, '?sort=size')).toEqual(['b', 'd', 'a', 'c']);
      expect(await numbers(id, '?sort=layout')).toEqual(['a', 'c', 'b', 'd']);
      expect(await numbers(id, '?sort=layout&order=desc')).toEqual(['b', 'd', 'a', 'c']);
      expect(await numbers(id, '?sort=price&status=available')).toEqual(['a', 'd', 'b']);
      expect(await numbers(id, `?layoutId=${studio}`)).toEqual(['c', 'a']);
      const page = await units(id, '?sort=price&page=2&pageSize=3');
      expect(page).toMatchObject({ total: 4, page: 2, pageSize: 3, project: { id } });
      expect(page.items).toHaveLength(1);
    });

    it("FR-UNT-03 FR-UNT-02 an on_request unit's stored price is in no answer and never changes the order", async () => {
      const id = await project();
      await unit(id, { unitNumber: 'low', priceAed: '1000000', internalAreaSqm: '100' });
      await unit(id, { unitNumber: 'high', priceAed: '3000000', internalAreaSqm: '100' });
      // Between the two, so a sort that used it would put it in the middle.
      const hidden = await unit(id, {
        unitNumber: 'hidden',
        priceAed: '1765432.10',
        internalAreaSqm: '50',
        status: 'on_request',
      });
      // The only unit of its layout, so a price on that group could only be its own.
      await unit(id, { layoutId: studio, priceAed: '1765432.10', status: 'on_request' });

      const answers: unknown[] = [];
      for (const currency of ['AED', 'USD']) {
        for (const areaUnit of ['sqm', 'sqft']) {
          const query = `currency=${currency}&areaUnit=${areaUnit}`;
          answers.push(await card(id, `?${query}`), await unitCard(id, hidden, `?${query}`));
          for (const sort of ['floor', 'price', 'size', 'layout']) {
            for (const order of ['asc', 'desc']) {
              answers.push(await units(id, `?${query}&sort=${sort}&order=${order}`));
            }
          }
        }
      }
      const text = JSON.stringify(answers);
      // The price, the same in USD, and per m² and ft² of its 50 m².
      for (const amount of ['1765432', '480716', '35308.64', '3280.28']) {
        expect(text).not.toContain(amount);
      }
      const shown = answers[0] as ProjectCard;
      expect(shown.information.priceRange?.max.aed).toBe('3000000.00');
      expect(shown.unitGroups[0]).toMatchObject({ layout: { id: studio }, lowestPrice: null });
      expect(await unitCard(id, hidden)).toMatchObject({ price: null, pricePerArea: null });
      expect((await numbers(id, '?sort=price')).slice(0, 2)).toEqual(['low', 'high']);
      expect((await numbers(id, '?sort=price&order=desc')).slice(0, 2)).toEqual(['high', 'low']);
    });
  });

  describe('currency, area unit and language', () => {
    it('FR-LOC-01 BR-03 a USD user sees the latest rate with its date, next to the AED price', async () => {
      const id = await project();
      const unitId = await unit(id, { priceAed: '3672500', internalAreaSqm: '100' });
      const rate = {
        currency: 'USD',
        aedPerUnit: expect.stringMatching(/^3\.6725/),
        effectiveDate: uaeDate(daysAgo(10)),
      };
      const price = { aed: '3672500.00', converted: { currency: 'USD', amount: '1000000.00' } };
      const found = await card(id, '?currency=usd');
      expect(found.rate).toEqual(rate);
      expect(found.information.priceRange).toEqual({ min: price, max: price });
      expect(found.unitGroups[0]?.lowestPrice).toEqual(price);
      const list = await units(id, '?currency=USD');
      expect(list.rate).toEqual(rate);
      expect(list.items[0]?.price).toEqual(price);
      expect((await unitCard(id, unitId, '?currency=USD')).price).toEqual(price);
    });

    it('FR-LOC-01 a currency that is disabled, unknown or without a rate shows AED only, with no error', async () => {
      const id = await project();
      await unit(id, { priceAed: '3672500' });
      for (const currency of ['AED', 'EUR', 'SAR', 'XXX']) {
        const found = await card(id, `?currency=${currency}`);
        expect(found.rate, currency).toBeNull();
        expect(found.information.priceRange?.min, currency).toEqual({
          aed: '3672500.00',
          converted: null,
        });
      }
    });

    it('FR-ADM-05 a rate entered by the Platform Admin applies to the card at once', async () => {
      const id = await project();
      await unit(id, { priceAed: '4000000' });
      await h.db.query(
        `INSERT INTO currencies (code, symbol, name_ar, name_en, is_enabled)
         VALUES ('GBP', '£', 'جنيه إسترليني', 'Pound Sterling', true)`,
      );
      const today = uaeDate(new Date());
      for (const [aedPerUnit, amount] of [
        ['5', '800000.00'],
        ['4', '1000000.00'],
      ] as const) {
        const entered = await h.post('/admin/currencies/GBP/rates', {
          session: sessions.platform_admin,
          body: { aedPerUnit, effectiveDate: today },
        });
        expect(entered.status).toBe(201);
        const found = await card(id, '?currency=GBP');
        expect(found.rate).toMatchObject({ currency: 'GBP', effectiveDate: today });
        expect(found.information.priceRange?.min.converted).toEqual({ currency: 'GBP', amount });
      }
    });

    it('FR-LOC-02 BR-04 100 m² is 1076 ft², and prices per area and the service charge follow', async () => {
      const id = await project({ serviceChargeAedSqm: '161.46' });
      const unitId = await unit(id, {
        priceAed: '1500000',
        internalAreaSqm: '100',
        totalAreaSqm: '200',
      });
      const shown = await unitCard(id, unitId, '?areaUnit=sqft');
      expect(shown).toMatchObject({
        size: '1076',
        totalArea: '2153',
        pricePerArea: { aed: '1393.55' },
        areaUnit: 'sqft',
      });
      const found = await card(id, '?areaUnit=sqft');
      expect(found.information.pricePerAreaRange?.min).toEqual(shown.pricePerArea);
      expect(found.information.serviceCharge?.aed).toBe('15.00');
      expect((await units(id, '?areaUnit=sqft')).items[0]?.size).toBe('1076');
    });

    it('FR-LOC-03 names follow the language, and a missing one falls back to the other', async () => {
      const id = await project({
        nameEn: 'Coral Bay',
        nameAr: 'خليج المرجان',
        description: { ar: null, en: 'Only in English.' },
      });
      await unit(id);
      const arabic = await card(id, '', 'ar');
      expect(arabic.name).toBe('خليج المرجان');
      expect(arabic.description).toBe('Only in English.');
      expect(arabic.information.propertyTypes[0]?.name).toMatch(/^عنصر/);
      expect((await card(id)).name).toBe('Coral Bay');

      await h.db.query("UPDATE projects SET name_ar = ' ' WHERE id = $1", [id]);
      expect((await card(id, '', 'ar')).name).toBe('Coral Bay');
    });
  });

  describe('how the card is read', () => {
    /** Every statement one request runs, with the connection that ran it. */
    async function statements(path: string) {
      const seen: { client: unknown; text: string }[] = [];
      const query = pg.Client.prototype.query as unknown as (...args: unknown[]) => unknown;
      const spy = vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (
        this: unknown,
        ...args: unknown[]
      ) {
        const first = args[0] as string | { text: string };
        seen.push({ client: this, text: typeof first === 'string' ? first : first.text });
        return query.apply(this, args);
      } as never);
      await read(path);
      spy.mockRestore();
      return seen;
    }

    it('NFR-03 the card and a units page take the same statements for 5 and for 500 units', async () => {
      const ids = [await project(), await project()] as [string, string];
      for (const [id, n] of [
        [ids[0], 5],
        [ids[1], 500],
      ] as const) {
        await h.db.query(
          `INSERT INTO units (project_id, unit_number, property_type_id, layout_id,
             internal_area_sqm, price_aed)
           SELECT $1, 'N' || i, $2, $3, 50 + i, 1000000 + i FROM generate_series(1, $4::int) AS i`,
          [id, apartment, oneBed, n],
        );
      }
      await read(`/projects/${ids[0]}`); // The session's own bookkeeping is done once.
      for (const suffix of ['?currency=USD', '/units?pageSize=100&currency=USD']) {
        const few = await statements(`/projects/${ids[0]}${suffix}`);
        const many = await statements(`/projects/${ids[1]}${suffix}`);
        expect(few.length).toBeGreaterThan(5);
        expect(many.length, suffix).toBe(few.length);
      }
      expect((await card(ids[1])).information.totalUnits).toBe(500);
    });

    it('FR-PRJ-01 every statement of the card runs in one read-only REPEATABLE READ transaction', async () => {
      const id = await project({ amenityIds: [await fixtures.amenity()] });
      await unit(id);
      await fixtures.paymentPlan(id, { name: 'Standard', isDefault: true });
      const seen = await statements(`/projects/${id}?currency=USD`);
      const begin = seen.findIndex(({ text }) => /^begin/i.test(text));
      expect(seen[begin]?.text).toMatch(/isolation level repeatable read read only/i);
      const commit = seen.findIndex(({ text }) => /^commit/i.test(text));
      const inside = seen
        .slice(begin + 1, commit)
        .filter((statement) => statement.client === seen[begin]?.client);
      for (const table of [
        'projects',
        'units',
        'media_files',
        'payment_plans',
        'project_sales_contacts',
        'settings',
        'exchange_rates',
        'property_types',
        'layouts',
        'amenities',
        'amenity_categories',
      ]) {
        const reads = seen.filter(({ text }) => text.includes(`from "${table}"`));
        expect(reads.length, table).toBeGreaterThan(0);
        for (const statement of reads) expect(inside, table).toContain(statement);
      }
    });
  });
});
