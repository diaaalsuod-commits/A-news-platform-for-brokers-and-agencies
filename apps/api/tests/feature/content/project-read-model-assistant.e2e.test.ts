import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { seedAreas } from '../../../src/database/seeders/content.seeder.js';
import {
  type AvailableUnitsFilter,
  type PublishedProjectFilter,
  ProjectReadModel,
} from '../../../src/services/content/index.js';
import { DATABASE } from '../../../src/support/database/index.js';
import { contentFixtures } from '../../support/content-fixtures.js';
import { useIdentityApp } from '../../support/identity-app.js';

/** What the assistant reads of content, on the seeded areas of Syria (FR-AIA-01, FR-AIA-03, FR-AIA-05). */
describe('ProjectReadModel for the assistant', () => {
  const h = useIdentityApp();
  const fixtures = contentFixtures(h);
  let readModel: ProjectReadModel;
  let operatorId: string;
  let developerId: string;
  let apartment: string;
  let villa: string;
  let oneBed: string;
  const areas = new Map<string, string>();
  const area = (nameEn: string) => areas.get(nameEn) as string;

  beforeAll(async () => {
    readModel = h.app.get(ProjectReadModel);
    await seedAreas(h.app.get(DATABASE));
    const { rows } = await h.db.query<{ id: string; name_en: string }>(
      'SELECT id, name_en FROM areas',
    );
    for (const row of rows) areas.set(row.name_en, row.id);
    operatorId = (await h.createUser({ role: 'data_operator' })).id;
    developerId = await fixtures.developer();
    apartment = await fixtures.reference('property_types');
    villa = await fixtures.reference('property_types');
    oneBed = await fixtures.reference('layouts');
  });

  const project = (districtId: string, input: object = {}) =>
    fixtures.project({
      developerId,
      districtId,
      createdBy: operatorId,
      verifiedAt: new Date(),
      ...input,
    });
  const unit = (projectId: string, input: object = {}) =>
    fixtures.unit(projectId, { propertyTypeId: apartment, layoutId: oneBed, ...input });
  const filter = (over: Partial<AvailableUnitsFilter> = {}): AvailableUnitsFilter => ({
    projectId: null,
    governorateIds: [],
    districtIds: [],
    developerIds: [],
    stages: [],
    handover: null,
    unit: null,
    ...over,
  });
  const anyUnit = {
    priceMinSyp: null,
    priceMaxSyp: null,
    propertyTypeIds: [],
    layoutIds: [],
    sizeMinSqm: null,
    sizeMaxSqm: null,
  };
  const ids = async (f: AvailableUnitsFilter, limit = 50) =>
    (await readModel.searchAvailableUnits(f, 'cheapest', limit)).items.map(({ id }) => id);

  describe('searchAvailableUnits', () => {
    it('FR-AIA-01 BR-08 BR-09 only available units of published projects, never one on request', async () => {
      const districtIds = [area('Mezzeh')];
      const shown = await project(area('Mezzeh'));
      const wanted = await unit(shown, { priceSyp: '20000000' });
      for (const status of ['reserved', 'sold', 'on_request']) {
        await unit(shown, { status, priceSyp: '1000000' });
      }
      for (const status of ['draft', 'archived']) {
        await unit(await project(area('Mezzeh'), { status }), { priceSyp: '1000000' });
      }
      expect(await ids(filter({ districtIds }))).toEqual([wanted]);
    });

    it('FR-AIA-01 the bounds of a price are included, exactly', async () => {
      const districtIds = [area('Al-Malki')];
      const id = await project(area('Al-Malki'));
      const at = await unit(id, { priceSyp: '30000000.00' });
      await unit(id, { priceSyp: '30000000.01' });
      const unitFilter = { ...anyUnit, priceMaxSyp: '30000000' };
      expect(await ids(filter({ districtIds, unit: unitFilter }))).toEqual([at]);
    });

    it('counts all and returns the first, in the order asked for', async () => {
      const districtIds = [area('Dummar')];
      const old = await project(area('Dummar'));
      const recent = await project(area('Dummar'));
      await h.db.query(
        "UPDATE projects SET published_at = now() - interval '9 days' WHERE id = $1",
        [old],
      );
      await h.db.query('UPDATE projects SET published_at = now() WHERE id = $1', [recent]);
      const [a, b, c] = [
        await unit(old, { priceSyp: '10' }),
        await unit(recent, { priceSyp: '20' }),
        await unit(old, { priceSyp: '30' }),
      ];
      const search = async (sort: 'cheapest' | 'dearest' | 'newest') => {
        const { items, total } = await readModel.searchAvailableUnits(
          filter({ districtIds }),
          sort,
          2,
        );
        expect(total).toBe(3);
        return items.map(({ id }) => id);
      };
      expect(await search('cheapest')).toEqual([a, b]);
      expect(await search('dearest')).toEqual([c, b]);
      expect(await search('newest')).toEqual([b, a]);
    });

    it('a governorate is all its districts; a project, a developer and a stage narrow it', async () => {
      const other = await fixtures.developer();
      const jaramana = await project(area('Jaramana'), { stage: 'ready' });
      const sahnaya = await project(area('Sahnaya'), { developerId: other });
      const [first, second] = [
        await unit(jaramana, { priceSyp: '1' }),
        await unit(sahnaya, { priceSyp: '2' }),
      ];
      const governorateIds = [area('Rural Damascus')];
      expect(await ids(filter({ governorateIds }))).toEqual([first, second]);
      expect(await ids(filter({ governorateIds, developerIds: [other] }))).toEqual([second]);
      expect(await ids(filter({ governorateIds, stages: ['ready'] }))).toEqual([first]);
      expect(await ids(filter({ projectId: sahnaya }))).toEqual([second]);
    });

    it('finds the same projects as the map does with the same filters', async () => {
      const id = await project(area('Al-Midan'), { handover: { quarter: 2, year: 2027 } });
      await unit(id, { propertyTypeId: villa, internalAreaSqm: '150', priceSyp: '5000000' });
      await unit(id, { propertyTypeId: apartment, internalAreaSqm: '90', priceSyp: '9000000' });
      const groups = filter({
        handover: { from: 2027 * 4, to: 2027 * 4 + 3, ready: false },
        unit: { ...anyUnit, propertyTypeIds: [villa], sizeMinSqm: '100', priceMaxSyp: '6000000' },
      });
      const everywhere = { minLng: 30, minLat: 30, maxLng: 45, maxLat: 40 };
      const markers = await readModel.findInBounds({
        ...groups,
        bbox: everywhere,
      } as PublishedProjectFilter);
      const { items } = await readModel.searchAvailableUnits(groups, 'cheapest', 50);
      expect(items.map((item) => item.project.id)).toEqual([id]);
      expect(markers.map((marker) => [marker.id, marker.minPriceSyp])).toEqual([
        [id, items[0]?.priceSyp],
      ]);
    });

    it('answers nothing with a total of 0', async () => {
      const nothing = filter({ projectId: randomUUID() });
      expect(await readModel.searchAvailableUnits(nothing, 'cheapest', 5)).toEqual({
        items: [],
        total: 0,
      });
    });
  });

  it('highestAvailablePrice reads available units of published projects only', async () => {
    const id = await project(area('Al-Qassaa'));
    await unit(id, { priceSyp: '700000000' });
    await unit(id, { priceSyp: '800000000', status: 'sold' });
    await unit(await project(area('Al-Qassaa'), { status: 'draft' }), { priceSyp: '900000000' });
    expect(await readModel.highestAvailablePrice()).toBe('700000000.00');
  });

  describe('nameCandidates', () => {
    const best = async (text: string) => (await readModel.nameCandidates('place', text, 5))[0];

    it.each([
      ['المزة', 'Mezzeh'],
      ['المزه', 'Mezzeh'],
      ['مزة', 'Mezzeh'],
      ['المزّة', 'Mezzeh'],
      ['MEZZEH', 'Mezzeh'],
      ['المزرعه', 'Al-Mazraa'],
      ['كفرسوسة', 'Kafr Sousa'],
      ['كفر سوسه', 'Kafr Sousa'],
      ['kafrsousa', 'Kafr Sousa'],
      ['ابو رمانه', 'Abu Rummaneh'],
      ['malki', 'Al-Malki'],
      ['Al Malki', 'Al-Malki'],
      ['ركن الدين', 'Rukn al-Din'],
      ['دمشق', 'Damascus'],
      ['ريف دمشق', 'Rural Damascus'],
      ['حماه', 'Hama'],
    ])('FR-AIA-05 «%s» has the same letters as %s', async (text, nameEn) => {
      expect(await best(text)).toMatchObject({ id: area(nameEn), nameEn, exact: true });
    });

    it('a place carries its level, its governorate and its centre', async () => {
      expect((await best('المزة'))?.place).toEqual({
        level: 'district',
        governorateId: area('Damascus'),
        center: { lng: 36.2457, lat: 33.5022 },
      });
      expect((await best('حلب'))?.place).toMatchObject({
        level: 'governorate',
        governorateId: area('Aleppo'),
      });
    });

    it('another spelling is similar, not the same, and the nearest comes first', async () => {
      const candidate = await best('Mazzeh');
      expect(candidate).toMatchObject({ nameEn: 'Mezzeh', exact: false });
      expect(candidate?.similarity).toBeGreaterThan(0.3);
    });

    it('a text without letters is the same as no name', async () => {
      expect(await readModel.nameCandidates('place', '؟!', 5)).toEqual([]);
    });

    it('BR-08 only published projects, and only developers that have one', async () => {
      const own = await fixtures.developer();
      const names = { nameAr: 'واحة الغزلان', nameEn: 'Gazelle Oasis' };
      const shown = await project(area('Yaafour'), names);
      await project(area('Yaafour'), { ...names, status: 'draft', developerId: own });
      const found = await readModel.nameCandidates('project', 'واحه الغزلان', 5);
      expect(found.filter(({ exact }) => exact).map(({ id }) => id)).toEqual([shown]);
      expect(found[0]?.place).toBeNull();

      const { rows } = await h.db.query<{ name_en: string }>(
        'SELECT name_en FROM developers WHERE id = $1',
        [own],
      );
      const developers = await readModel.nameCandidates('developer', rows[0]?.name_en ?? '', 5);
      expect(developers.map(({ id }) => id)).not.toContain(own);
    });
  });

  describe('nearbyDistricts', () => {
    const names = async (nameEn: string) =>
      (await readModel.nearbyDistricts(area(nameEn), 5_000, 3)).map((near) => near.nameEn);

    it('FR-AIA-03 the three nearest within 5 km, the nearest first', async () => {
      expect(await names('Mezzeh')).toEqual(['Kafr Sousa', 'Al-Malki', 'Al-Muhajirin']);
      expect(await names('Qudsaya')).toEqual(['Dummar']);
    });

    it('FR-AIA-03 a district with no neighbour within 5 km has none', async () => {
      for (const alone of ['Yaafour', 'Sahnaya', 'Al-Tall']) expect(await names(alone)).toEqual([]);
    });

    it('a district that is not offered is no neighbour', async () => {
      const id = area('Kafr Sousa');
      await h.db.query('UPDATE areas SET is_active = false WHERE id = $1', [id]);
      try {
        expect(await names('Mezzeh')).not.toContain('Kafr Sousa');
      } finally {
        await h.db.query('UPDATE areas SET is_active = true WHERE id = $1', [id]);
      }
    });
  });
});
