import { randomUUID } from 'node:crypto';
import type { UserRole } from '@reih/contracts';
import { beforeAll, describe, expect, it } from 'vitest';
import { contentFixtures } from '../../support/content-fixtures.js';
import { useIdentityApp } from '../../support/identity-app.js';

const FAR_BBOX = '35.5,32.2,35.6,32.3';
/** Every explore endpoint, each with a query it accepts. */
const ENDPOINTS = [
  `/map/projects?bbox=${FAR_BBOX}`,
  `/map/projects/count?bbox=${FAR_BBOX}`,
  '/map/filter-options',
  '/search?q=zz',
];

/**
 * The explore module's endpoints (UC-02.1 to UC-02.3) through HTTP: roles, the conversions of the
 * price and size filters, validation, languages and logging. The filter semantics themselves are
 * tested on ProjectReadModel (project-read-model-explore.e2e.test.ts).
 */
describe('explore endpoints (FR-MAP, FR-FLT, NFR-09)', () => {
  const h = useIdentityApp();
  const fixtures = contentFixtures(h);
  const sessions = {} as Record<UserRole, string>;
  let otherAgencyBroker: string;
  let operatorId: string;
  let developerId: string;
  let governorateId: string;
  let districtId: string;
  let apartment: string;
  let oneBed: string;
  let spots = 0;

  beforeAll(async () => {
    for (const role of ['broker', 'agency_admin', 'data_operator', 'platform_admin'] as const) {
      const user = await h.createUser({ role });
      sessions[role] = await h.sessionFor(user.email);
      if (role === 'data_operator') operatorId = user.id;
    }
    const other = await h.createUser({ role: 'broker', agencyId: h.agencies.other });
    otherAgencyBroker = await h.sessionFor(other.email);

    developerId = await fixtures.developer();
    governorateId = await fixtures.governorate();
    districtId = await fixtures.district(governorateId);
    apartment = await fixtures.reference('property_types');
    oneBed = await fixtures.reference('layouts');

    // FR-LOC-01: EUR is enabled with two rates, the later one applies; TRY is not enabled.
    await h.db.query(
      `INSERT INTO currencies (code, symbol, name_ar, name_en, is_enabled) VALUES
         ('EUR', '€', 'يورو', 'Euro', true),
         ('TRY', '₺', 'ليرة تركية', 'Turkish Lira', false)`,
    );
    await h.db.query(
      `INSERT INTO exchange_rates (currency_id, syp_per_unit, effective_at, entered_by)
       SELECT id, rate, effective_at, $1 FROM currencies,
         (VALUES (3.6000::numeric, now() - interval '30 days'),
                 (3.6725::numeric, now() - interval '1 day')) AS r(rate, effective_at)
       WHERE code = 'EUR'`,
      [operatorId],
    );
  });

  /** A box of its own for each test. */
  function spot(): { lng: number; lat: number; bbox: string } {
    spots += 1;
    const lng = 38 + spots * 0.02;
    const lat = 34.2;
    return { lng, lat, bbox: [lng - 0.005, lat - 0.005, lng + 0.005, lat + 0.005].join(',') };
  }

  type ProjectInput = Partial<Parameters<typeof fixtures.project>[0]>;
  const project = (at: { lng: number; lat: number }, input: ProjectInput = {}) =>
    fixtures.project({ developerId, districtId, createdBy: operatorId, location: at, ...input });
  const unit = (projectId: string, input: Partial<Parameters<typeof fixtures.unit>[1]> = {}) =>
    fixtures.unit(projectId, { propertyTypeId: apartment, layoutId: oneBed, ...input });

  const get = (path: string, session = sessions.broker) => h.get(path, session);

  /** The ids on the map for a box and extra query, after checking total and the count endpoint. */
  async function ids(bbox: string, extra = ''): Promise<string[]> {
    const response = await get(`/map/projects?bbox=${bbox}${extra}`);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    const features = response.body.features as { properties: { id: string } }[];
    expect(response.body.total).toBe(features.length);
    const counted = await get(`/map/projects/count?bbox=${bbox}${extra}`);
    expect(counted.body).toEqual({ total: features.length });
    return features.map((feature) => feature.properties.id).sort();
  }

  describe('access (FR-ACC-04, NFR-09)', () => {
    it.each(ENDPOINTS)('FR-ACC-04 a Broker and an Agency Admin may read %s', async (path) => {
      for (const role of ['broker', 'agency_admin'] as const) {
        expect((await get(path, sessions[role])).status, role).toBe(200);
      }
    });

    it.each(ENDPOINTS)('FR-ACC-04 staff roles are refused %s with 403', async (path) => {
      for (const role of ['data_operator', 'platform_admin'] as const) {
        const response = await get(path, sessions[role]);
        expect(response.status, role).toBe(403);
        expect(response.body.error.code).toBe('FORBIDDEN');
      }
    });

    it.each(ENDPOINTS)('FR-ACC-04 without a session %s answers 401', async (path) => {
      expect((await h.get(path)).status).toBe(401);
    });

    it('NFR-09 published projects are global content: brokers of two agencies see the same map', async () => {
      const at = spot();
      await project(at);
      const mine = await get(`/map/projects?bbox=${at.bbox}`);
      const theirs = await get(`/map/projects?bbox=${at.bbox}`, otherAgencyBroker);
      expect(mine.body.total).toBe(1);
      expect(theirs.body).toEqual(mine.body);
    });
  });

  describe('map projects (FR-MAP-01 to FR-MAP-04)', () => {
    it('FR-MAP-02 a GeoJSON feature per published project: id, name, stage, lowest available price', async () => {
      const at = spot();
      const id = await project(at, {
        stage: 'upcoming',
        nameEn: 'Dune Gate',
        nameAr: 'بوابة الكثبان',
      });
      await unit(id, { priceSyp: '1450000.00' });
      const response = await get(`/map/projects?bbox=${at.bbox}`);
      expect(response.body).toEqual({
        type: 'FeatureCollection',
        total: 1,
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [at.lng, at.lat] },
            // No Accept-Language: the Arabic name (D-04).
            properties: { id, name: 'بوابة الكثبان', stage: 'upcoming', minPriceSyp: '1450000.00' },
          },
        ],
        priceFilter: null,
      });
    });

    it('FR-LOC-03 the name follows Accept-Language and falls back to the other language', async () => {
      const at = spot();
      const both = await project(at, { nameEn: 'Palm Crest', nameAr: 'قمة النخيل' });
      const english = await project(at, { nameEn: 'Only English', nameAr: '   ' });
      /** The name of each project, by id. */
      const names = async (language: string) => {
        const response = await h
          .get(`/map/projects?bbox=${at.bbox}`, sessions.broker)
          .set('Accept-Language', language);
        const features = response.body.features as { properties: { id: string; name: string } }[];
        return Object.fromEntries(
          features.map(({ properties }) => [properties.id, properties.name]),
        );
      };
      expect(await names('ar')).toEqual({ [both]: 'قمة النخيل', [english]: 'Only English' });
      expect(await names('en')).toEqual({ [both]: 'Palm Crest', [english]: 'Only English' });
    });

    it('BR-08 drafts and archived projects never appear in the map, the count or search', async () => {
      const at = spot();
      const word = `Qx${randomUUID().slice(0, 6)}`;
      const shown = await project(at, { nameEn: `${word} Shown` });
      await project(at, { status: 'draft', nameEn: `${word} Draft` });
      await project(at, { status: 'archived', nameEn: `${word} Archived` });
      expect(await ids(at.bbox)).toEqual([shown]);
      const search = await get(`/search?q=${word}`);
      expect(search.body.projects.map((item: { id: string }) => item.id)).toEqual([shown]);
    });

    it('FR-FLT-09 total equals the features and the count; no filter brings back every project of the box', async () => {
      const at = spot();
      const all = [await project(at), await project(at, { stage: 'ready' }), await project(at)];
      await unit(all[0] as string, { priceSyp: '5000000' });
      expect(await ids(at.bbox, '&priceMax=1000000')).toEqual([]);
      expect(await ids(at.bbox)).toEqual([...all].sort());
    });

    it('FR-FLT-02 to FR-FLT-07 each filter parameter narrows the map', async () => {
      const at = spot();
      const otherGovernorate = await fixtures.governorate();
      const otherDistrict = await fixtures.district(otherGovernorate);
      const otherDeveloper = await fixtures.developer();
      const twoBed = await fixtures.reference('layouts');
      const villa = await fixtures.reference('property_types');

      const base = await project(at, { handover: { quarter: 2, year: 2027 } });
      await unit(base, { priceSyp: '900000', internalAreaSqm: '60.00' });
      const elsewhere = await project(at, { districtId: otherDistrict, stage: 'ready' });
      const byOther = await project(at, {
        developerId: otherDeveloper,
        stage: 'upcoming',
        handover: { quarter: 4, year: 2029 },
      });
      await unit(byOther, {
        layoutId: twoBed,
        propertyTypeId: villa,
        priceSyp: '2500000',
        internalAreaSqm: '180.00',
      });

      expect(await ids(at.bbox, `&districtIds=${otherDistrict}`)).toEqual([elsewhere]);
      expect(await ids(at.bbox, `&governorateIds=${otherGovernorate}`)).toEqual([elsewhere]);
      expect(await ids(at.bbox, `&developerIds=${otherDeveloper}`)).toEqual([byOther]);
      expect(await ids(at.bbox, '&priceMin=2000000')).toEqual([byOther]);
      expect(await ids(at.bbox, '&handoverFrom=2027Q1&handoverTo=2027Q4')).toEqual([base]);
      expect(await ids(at.bbox, '&ready=true')).toEqual([elsewhere]);
      expect(await ids(at.bbox, '&handoverFrom=2029Q1&ready=true')).toEqual(
        [elsewhere, byOther].sort(),
      );
      expect(await ids(at.bbox, '&stages=upcoming')).toEqual([byOther]);
      expect(await ids(at.bbox, `&layoutIds=${twoBed}`)).toEqual([byOther]);
      expect(await ids(at.bbox, `&propertyTypeIds=${villa}`)).toEqual([byOther]);
      expect(await ids(at.bbox, '&sizeMax=100')).toEqual([base]);
      expect(await ids(at.bbox, `&layoutIds=${twoBed}&priceMax=1000000`)).toEqual([]);
    });

    it('FR-FLT-04 BR-03 a price in EUR is converted with the latest rate, exactly, and echoed', async () => {
      const at = spot();
      const id = await project(at);
      await unit(id, { priceSyp: '367.29' });
      // 100.01 EUR × 3.6725 = 367.286725 SYP. Rounded to 367.29 first, the unit would match.
      expect(await ids(at.bbox, '&currency=EUR&priceMax=100.01')).toEqual([]);
      expect(await ids(at.bbox, '&currency=EUR&priceMax=100.02')).toEqual([id]);
      expect(await ids(at.bbox, '&currency=EUR&priceMin=100.01')).toEqual([id]);
      // At the older rate of 3.60, 102 EUR would be 367.20 SYP and leave the unit out.
      expect(await ids(at.bbox, '&currency=eur&priceMin=100&priceMax=102')).toEqual([id]);

      const response = await get(`/map/projects?bbox=${at.bbox}&currency=EUR&priceMax=100.02`);
      expect(response.body.priceFilter).toEqual({
        currency: 'EUR',
        sypPerUnit: '3.6725',
        effectiveDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        minSyp: null,
        maxSyp: '367.32345',
      });
    });

    it('FR-FLT-04 a price in a currency that is not enabled answers 400 CURRENCY_NOT_ENABLED', async () => {
      for (const currency of ['TRY', 'XYZ']) {
        const response = await get(
          `/map/projects?bbox=${FAR_BBOX}&currency=${currency}&priceMin=1`,
        );
        expect(response.status, currency).toBe(400);
        expect(response.body.error.code).toBe('CURRENCY_NOT_ENABLED');
      }
      // Without a price the currency is not used.
      expect((await get(`/map/projects?bbox=${FAR_BBOX}&currency=TRY`)).status).toBe(200);
    });

    it('FR-FLT-07 BR-04 a size is in m², whatever unit the query names', async () => {
      const at = spot();
      const id = await project(at);
      await unit(id, { internalAreaSqm: '100.00' });
      expect(await ids(at.bbox, '&sizeMin=100')).toEqual([id]);
      expect(await ids(at.bbox, '&sizeMin=100.01')).toEqual([]);
      expect(await ids(at.bbox, '&sizeMax=100')).toEqual([id]);
      expect(await ids(at.bbox, '&areaUnit=sqft&sizeMin=100')).toEqual([id]);
      expect(await ids(at.bbox, '&areaUnit=sqft&sizeMin=1000')).toEqual([]);
    });

    it.each([
      ['no box', ''],
      ['a bad box', 'bbox=55,25,54,26'],
      ['a reversed price range', `bbox=${FAR_BBOX}&priceMin=3&priceMax=2`],
      ['a bad quarter', `bbox=${FAR_BBOX}&handoverFrom=2027Q5`],
      ['an unknown stage', `bbox=${FAR_BBOX}&stages=launched`],
      ['a bad id', `bbox=${FAR_BBOX}&developerIds=abc`],
    ])('FR-MAP-04 %s answers 400', async (_name, query) => {
      for (const path of ['/map/projects', '/map/projects/count']) {
        const response = await get(`${path}?${query}`);
        expect(response.status, path).toBe(400);
        expect(response.body.error.code).toBe('VALIDATION_FAILED');
      }
    });
  });

  describe('search (FR-FLT-01)', () => {
    it('FR-FLT-01 fewer than 2 characters answers 400', async () => {
      for (const q of ['', 'a', ' a ']) {
        const response = await get(`/search?q=${encodeURIComponent(q)}`);
        expect(response.status, JSON.stringify(q)).toBe(400);
      }
    });

    it('FR-FLT-01 BR-06 suggestions are grouped; a project carries its stage and location', async () => {
      const at = spot();
      const word = `Qy${randomUUID().slice(0, 6)}`;
      const id = await project(at, { stage: 'upcoming', nameEn: `${word} Heights` });
      const response = await get(`/search?q=${word.toLowerCase()}`);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        projects: [
          {
            id,
            nameEn: `${word} Heights`,
            nameAr: expect.any(String),
            stage: 'upcoming',
            developer: { nameAr: expect.any(String), nameEn: expect.any(String) },
            district: { nameAr: expect.any(String), nameEn: expect.any(String) },
            location: { lng: at.lng, lat: at.lat },
          },
        ],
        districts: [],
        developers: [],
      });
    });

    it('NFR-08 the search text is never written to the log', async () => {
      const word = `Qw${randomUUID().slice(0, 8)}`;
      expect((await get(`/search?q=${word}`)).status).toBe(200);
      expect(h.logLines.some((line) => line.includes(word))).toBe(false);
    });
  });

  describe('filter options (FR-FLT-02, FR-FLT-03, FR-FLT-07)', () => {
    it('FR-FLT-02 governorates come with their districts; a deactivated one is offered only with a published project', async () => {
      const governorate = await fixtures.governorate();
      const kept = await fixtures.district(governorate);
      const hidden = await fixtures.district(governorate);
      const active = await fixtures.district(governorate);
      await h.db.query('UPDATE areas SET is_active = false WHERE id = ANY($1)', [[kept, hidden]]);
      await project(spot(), { districtId: kept });

      const response = await get('/map/filter-options');
      expect(response.status).toBe(200);
      const offered = response.body.governorates.find(
        (item: { id: string }) => item.id === governorate,
      );
      expect(offered.districts.map((item: { id: string }) => item.id).sort()).toEqual(
        [kept, active].sort(),
      );
      expect(offered).toMatchObject({ center: { lng: 36.29, lat: 33.51 } });
    });

    it('FR-FLT-07 a deactivated layout is offered while an available unit of a published project uses it', async () => {
      const used = await fixtures.reference('layouts', false);
      const unused = await fixtures.reference('layouts', false);
      const active = await fixtures.reference('layouts');
      await unit(await project(spot()), { layoutId: used });

      const layouts = (await get('/map/filter-options')).body.layouts as { id: string }[];
      const offered = layouts.map((item) => item.id);
      expect(offered).toEqual(expect.arrayContaining([used, active]));
      expect(offered).not.toContain(unused);
      expect(layouts.find((item) => item.id === used)).toMatchObject({ bedrooms: 1 });
    });

    it('FR-FLT-03 developers are those with a published project', async () => {
      const shown = await fixtures.developer();
      const hidden = await fixtures.developer();
      await project(spot(), { developerId: shown });
      await project(spot(), { developerId: hidden, status: 'draft' });
      const developers = (await get('/map/filter-options')).body.developers as { id: string }[];
      expect(developers.map((item) => item.id)).toContain(shown);
      expect(developers.map((item) => item.id)).not.toContain(hidden);
    });
  });
});
