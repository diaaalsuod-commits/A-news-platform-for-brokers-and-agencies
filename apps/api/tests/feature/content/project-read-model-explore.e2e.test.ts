import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  type PublishedProjectFilter,
  ProjectReadModel,
} from '../../../src/services/content/index.js';
import { contentFixtures } from '../../support/content-fixtures.js';
import { useIdentityApp } from '../../support/identity-app.js';

type Bbox = PublishedProjectFilter['bbox'];
type UnitFilter = NonNullable<PublishedProjectFilter['unit']>;

/**
 * content's map, search and filter queries for explore (Phase 5): every test places its projects
 * in a box of its own, so the tests do not see each other's rows.
 */
describe('ProjectReadModel for the map and search (FR-MAP, FR-FLT, BR-08, BR-09)', () => {
  const h = useIdentityApp();
  const fixtures = contentFixtures(h);
  let readModel: ProjectReadModel;
  let operatorId: string;
  let developerId: string;
  let governorateId: string;
  let districtId: string;
  let apartment: string;
  let villa: string;
  let oneBed: string;
  let twoBed: string;
  let spots = 0;

  beforeAll(async () => {
    readModel = h.app.get(ProjectReadModel);
    operatorId = (await h.createUser({ role: 'data_operator' })).id;
    developerId = await fixtures.developer();
    governorateId = await fixtures.governorate();
    districtId = await fixtures.district(governorateId);
    apartment = await fixtures.reference('property_types');
    villa = await fixtures.reference('property_types');
    oneBed = await fixtures.reference('layouts');
    twoBed = await fixtures.reference('layouts');
  });

  /** A point of its own and a box of ±0.005° around it. */
  function spot(): { lng: number; lat: number; bbox: Bbox } {
    spots += 1;
    const lng = 52 + spots * 0.02;
    const lat = 23.5;
    return {
      lng,
      lat,
      bbox: { minLng: lng - 0.005, minLat: lat - 0.005, maxLng: lng + 0.005, maxLat: lat + 0.005 },
    };
  }

  const filter = (
    bbox: Bbox,
    more: Partial<PublishedProjectFilter> = {},
  ): PublishedProjectFilter => ({
    bbox,
    governorateIds: [],
    districtIds: [],
    developerIds: [],
    stages: [],
    handover: null,
    unit: null,
    ...more,
  });

  const unitFilter = (more: Partial<UnitFilter>): UnitFilter => ({
    priceMinSyp: null,
    priceMaxSyp: null,
    propertyTypeIds: [],
    layoutIds: [],
    sizeMinSqm: null,
    sizeMaxSqm: null,
    ...more,
  });

  type ProjectInput = Partial<Parameters<typeof fixtures.project>[0]>;
  const project = (at: { lng: number; lat: number }, input: ProjectInput = {}) =>
    fixtures.project({ developerId, districtId, createdBy: operatorId, location: at, ...input });

  type UnitInput = Partial<Parameters<typeof fixtures.unit>[1]>;
  const unit = (projectId: string, input: UnitInput = {}) =>
    fixtures.unit(projectId, { propertyTypeId: apartment, layoutId: oneBed, ...input });

  /** The ids found, sorted, and a check that the count agrees (FR-FLT-09). */
  async function found(f: PublishedProjectFilter): Promise<string[]> {
    const markers = await readModel.findInBounds(f);
    expect(await readModel.countInBounds(f)).toBe(markers.length);
    return markers.map((marker) => marker.id).sort();
  }
  const sorted = (...ids: string[]) => [...ids].sort();
  const token = () => `Qz${randomUUID().slice(0, 6)}`;

  it('BR-08 a draft or archived project is never on the map', async () => {
    const at = spot();
    const shown = await project(at);
    await project(at, { status: 'draft' });
    await project(at, { status: 'archived' });
    expect(await found(filter(at.bbox))).toEqual([shown]);
  });

  it('FR-MAP-04 only projects inside the box, its edges included', async () => {
    const at = spot();
    const inside = await project(at);
    const onEdge = await project({ lng: at.bbox.maxLng, lat: at.bbox.minLat });
    await project({ lng: at.bbox.maxLng + 0.0001, lat: at.lat });
    await project({ lng: at.lng, lat: at.bbox.minLat - 0.0001 });
    expect(await found(filter(at.bbox))).toEqual(sorted(inside, onEdge));
  });

  it('FR-MAP-02 a marker has its stage, location and lowest available price', async () => {
    const at = spot();
    const upcoming = await project(at, {
      stage: 'upcoming',
      nameEn: 'Dune Gate',
      nameAr: 'بوابة الكثبان',
    });
    const priced = await project(at);
    await unit(priced, { priceSyp: '2500000.00' });
    await unit(priced, { priceSyp: '1450000.50' });
    await unit(priced, { priceSyp: '900000.00', status: 'sold' });
    await unit(priced, { priceSyp: '950000.00', status: 'reserved' });

    const markers = await readModel.findInBounds(filter(at.bbox));
    expect(markers.find((marker) => marker.id === upcoming)).toEqual({
      id: upcoming,
      nameAr: 'بوابة الكثبان',
      nameEn: 'Dune Gate',
      stage: 'upcoming',
      lng: at.lng,
      lat: at.lat,
      minPriceSyp: null,
    });
    expect(markers.find((marker) => marker.id === priced)?.minPriceSyp).toBe('1450000.50');
  });

  it('FR-FLT-02 location: a district, a whole governorate, or both', async () => {
    const at = spot();
    const otherGovernorate = await fixtures.governorate();
    const districtB = await fixtures.district(otherGovernorate);
    const districtC = await fixtures.district(otherGovernorate);
    const inA = await project(at);
    const inB = await project(at, { districtId: districtB });
    const inC = await project(at, { districtId: districtC });

    expect(await found(filter(at.bbox, { districtIds: [districtB] }))).toEqual([inB]);
    expect(await found(filter(at.bbox, { governorateIds: [otherGovernorate] }))).toEqual(
      sorted(inB, inC),
    );
    expect(
      await found(filter(at.bbox, { governorateIds: [governorateId], districtIds: [districtC] })),
    ).toEqual(sorted(inA, inC));
  });

  it('FR-FLT-03 only projects of the selected developers remain', async () => {
    const at = spot();
    const second = await fixtures.developer();
    const third = await fixtures.developer();
    const first = await project(at);
    const ofSecond = await project(at, { developerId: second });
    await project(at, { developerId: third });
    expect(await found(filter(at.bbox, { developerIds: [developerId, second] }))).toEqual(
      sorted(first, ofSecond),
    );
  });

  it('FR-FLT-04 a price range keeps projects with an available unit inside it, bounds exact', async () => {
    const at = spot();
    const exact = await project(at);
    await unit(exact, { priceSyp: '1000000.00' });
    const pricier = await project(at);
    await unit(pricier, { priceSyp: '3000000.00' });

    const range = (priceMinSyp: string | null, priceMaxSyp: string | null) =>
      found(filter(at.bbox, { unit: unitFilter({ priceMinSyp, priceMaxSyp }) }));
    expect(await range('1000000.00', '2000000')).toEqual([exact]);
    // No rounding before the comparison: a thousandth above or below the price leaves it out.
    expect(await range('1000000.001', null)).toEqual([pricier]);
    expect(await range(null, '999999.999')).toEqual([]);
    expect(await range('999999.995', '1000000')).toEqual([exact]);
  });

  it('FR-FLT-05 handover: a range, Ready, or both (OR); only the expected handover counts (BR-05)', async () => {
    const at = spot();
    const q3of2027 = await project(at, { handover: { quarter: 3, year: 2027 } });
    const q1of2029 = await project(at, { handover: { quarter: 1, year: 2029 } });
    const ready = await project(at, { stage: 'ready', handover: null });
    // Delivered early: its actual handover is in 2027, its expected handover in 2030.
    await project(at, { handover: { quarter: 1, year: 2030 }, actualHandoverDate: '2027-06-01' });

    const range = { from: 2027 * 4 + 0, to: 2028 * 4 + 3 };
    expect(await found(filter(at.bbox, { handover: { ...range, ready: false } }))).toEqual([
      q3of2027,
    ]);
    expect(
      await found(filter(at.bbox, { handover: { from: null, to: null, ready: true } })),
    ).toEqual([ready]);
    expect(await found(filter(at.bbox, { handover: { ...range, ready: true } }))).toEqual(
      sorted(q3of2027, ready),
    );
    expect(
      await found(filter(at.bbox, { handover: { from: 2029 * 4, to: null, ready: false } })),
    ).toHaveLength(2);
    expect(
      await found(filter(at.bbox, { handover: { from: null, to: 2029 * 4, ready: false } })),
    ).toEqual(sorted(q3of2027, q1of2029));
  });

  it('FR-FLT-06 choosing Upcoming shows only upcoming projects', async () => {
    const at = spot();
    const upcoming = await project(at, { stage: 'upcoming' });
    const ready = await project(at, { stage: 'ready' });
    await project(at, { stage: 'under_construction' });
    expect(await found(filter(at.bbox, { stages: ['upcoming'] }))).toEqual([upcoming]);
    expect(await found(filter(at.bbox, { stages: ['upcoming', 'ready'] }))).toEqual(
      sorted(upcoming, ready),
    );
  });

  it('FR-FLT-07 unit filters: property type, layout and internal area', async () => {
    const at = spot();
    const villas = await project(at);
    await unit(villas, { propertyTypeId: villa, layoutId: twoBed, internalAreaSqm: '250.00' });
    const flats = await project(at);
    await unit(flats, { propertyTypeId: apartment, layoutId: oneBed, internalAreaSqm: '60.50' });

    const by = (more: Partial<UnitFilter>) => found(filter(at.bbox, { unit: unitFilter(more) }));
    expect(await by({ propertyTypeIds: [villa] })).toEqual([villas]);
    expect(await by({ layoutIds: [oneBed, twoBed] })).toEqual(sorted(villas, flats));
    expect(await by({ sizeMinSqm: '60.50', sizeMaxSqm: '60.50' })).toEqual([flats]);
    expect(await by({ sizeMinSqm: '100' })).toEqual([villas]);
  });

  it('BR-09 a project with one matching available unit stays', async () => {
    const at = spot();
    const id = await project(at);
    await unit(id, { layoutId: twoBed, priceSyp: '1800000.00' });
    await unit(id, { layoutId: oneBed, priceSyp: '900000.00' });
    const matches = filter(at.bbox, {
      unit: unitFilter({ layoutIds: [twoBed], priceMaxSyp: '2000000' }),
    });
    expect(await found(matches)).toEqual([id]);
    // The marker's price is the lowest of the units that match, not of all units.
    expect((await readModel.findInBounds(matches))[0]?.minPriceSyp).toBe('1800000.00');
  });

  it('BR-09 a project whose only matching unit is sold disappears', async () => {
    const at = spot();
    const id = await project(at);
    await unit(id, { layoutId: twoBed, priceSyp: '1800000.00', status: 'sold' });
    await unit(id, { layoutId: oneBed, priceSyp: '900000.00' });
    expect(await found(filter(at.bbox, { unit: unitFilter({ layoutIds: [twoBed] }) }))).toEqual([]);
  });

  it('BR-09 one unit must match every unit filter: price on one unit and layout on another is no match', async () => {
    const at = spot();
    const id = await project(at);
    await unit(id, { layoutId: oneBed, priceSyp: '900000.00' }); // the price only
    await unit(id, { layoutId: twoBed, priceSyp: '2500000.00' }); // the layout only
    const both = unitFilter({ layoutIds: [twoBed], priceMaxSyp: '1000000' });
    expect(await found(filter(at.bbox, { unit: both }))).toEqual([]);
  });

  it('FR-FLT-04 an on_request unit never gives a price nor matches a price filter, even with a stored price', async () => {
    const at = spot();
    const id = await project(at);
    await unit(id, { status: 'on_request', priceSyp: '500000.00' });
    expect((await readModel.findInBounds(filter(at.bbox)))[0]?.minPriceSyp).toBeNull();
    expect(await found(filter(at.bbox, { unit: unitFilter({ priceMaxSyp: '1000000' }) }))).toEqual(
      [],
    );
    expect(await found(filter(at.bbox, { unit: unitFilter({ priceMinSyp: '1' }) }))).toEqual([]);
  });

  it('FR-FLT-09 without filters every published project of the box comes back, with or without units', async () => {
    const at = spot();
    const noUnits = await project(at, { stage: 'upcoming' });
    const soldOut = await project(at);
    await unit(soldOut, { status: 'sold' });
    const selling = await project(at);
    await unit(selling);
    expect(await found(filter(at.bbox))).toEqual(sorted(noUnits, soldOut, selling));
  });

  describe('search suggestions (FR-FLT-01)', () => {
    it('FR-FLT-01 partial, case-insensitive matches in English and Arabic, with names that start with it first', async () => {
      const at = spot();
      const word = token();
      const starts = await project(at, { nameEn: `${word} Residences`, nameAr: 'مساكن الواحة' });
      const contains = await project(at, { nameEn: `The ${word} Gate`, nameAr: 'بوابة الواحة' });

      const english = await readModel.suggest(word.toUpperCase(), 8);
      expect(english.projects.map((item) => item.id)).toEqual([starts, contains]);
      const partial = await readModel.suggest(word.slice(2).toUpperCase(), 8);
      expect(partial.projects.map((item) => item.id).sort()).toEqual(sorted(starts, contains));

      const arabicWord = `واحة${randomUUID().slice(0, 4)}`;
      await h.db.query('UPDATE projects SET name_ar = $1 WHERE id = $2', [
        `برج ${arabicWord}`,
        starts,
      ]);
      const arabic = await readModel.suggest(arabicWord.slice(0, 6), 8);
      expect(arabic.projects.map((item) => item.id)).toEqual([starts]);
      expect(arabic.projects[0]).toMatchObject({
        stage: 'under_construction',
        location: { lng: at.lng, lat: at.lat },
        district: { nameAr: expect.any(String), nameEn: expect.any(String) },
        developer: { nameAr: expect.any(String), nameEn: expect.any(String) },
      });
    });

    it('BR-06 an upcoming project is suggested with its stage', async () => {
      const word = token();
      await project(spot(), { stage: 'upcoming', nameEn: `${word} Heights` });
      expect((await readModel.suggest(word, 8)).projects.map((item) => item.stage)).toEqual([
        'upcoming',
      ]);
    });

    it('FR-FLT-01 at most the given number of each kind', async () => {
      const word = token();
      const at = spot();
      for (let index = 0; index < 9; index += 1) {
        await project(at, { nameEn: `${word} Tower ${index}` });
      }
      expect((await readModel.suggest(word, 8)).projects).toHaveLength(8);
    });

    it('FR-FLT-01 % and _ in the text are matched literally', async () => {
      const word = token();
      const at = spot();
      const literal = await project(at, { nameEn: `${word} 100% Living` });
      await project(at, { nameEn: `${word} 1000 Living` });
      expect((await readModel.suggest('0% L', 8)).projects.map((item) => item.id)).toEqual([
        literal,
      ]);
      expect((await readModel.suggest(`${word}_`, 8)).projects).toEqual([]);
    });

    it('BR-08 drafts, archived projects and developers without a published project are never suggested', async () => {
      const word = token();
      const at = spot();
      await project(at, { status: 'draft', nameEn: `${word} Draft` });
      await project(at, { status: 'archived', nameEn: `${word} Archived` });
      const lonely = await fixtures.developer();
      await h.db.query('UPDATE developers SET name_en = $1 WHERE id = $2', [
        `${word} Builders`,
        lonely,
      ]);
      await project(at, { developerId: lonely, status: 'draft' });

      const result = await readModel.suggest(word, 8);
      expect(result.projects).toEqual([]);
      expect(result.developers).toEqual([]);

      const shown = await fixtures.developer();
      await h.db.query('UPDATE developers SET name_en = $1 WHERE id = $2', [
        `${word} Homes`,
        shown,
      ]);
      await project(at, { developerId: shown });
      expect((await readModel.suggest(word, 8)).developers.map((item) => item.id)).toEqual([shown]);
    });

    it('FR-FLT-01 districts are suggested with their governorate and centre', async () => {
      const word = token();
      const id = await fixtures.district(governorateId);
      await h.db.query('UPDATE areas SET name_en = $1 WHERE id = $2', [`${word} Bay`, id]);
      const [suggested] = (await readModel.suggest(word, 8)).districts;
      expect(suggested).toMatchObject({
        id,
        nameEn: `${word} Bay`,
        governorate: { nameEn: expect.stringContaining('Fixture Governorate') },
        center: { lng: 55.14, lat: 25.08 },
      });
    });
  });

  describe('deactivated areas and reference items (Phase 5 answer 1)', () => {
    const deactivate = (table: 'areas' | 'layouts', id: string) =>
      h.db.query(`UPDATE ${table} SET is_active = false WHERE id = $1`, [id]);

    it('FR-FLT-02 a deactivated district with a published project is offered; one without is not', async () => {
      const word = token();
      const governorate = await fixtures.governorate();
      const kept = await fixtures.district(governorate);
      const hidden = await fixtures.district(governorate);
      const draftOnly = await fixtures.district(governorate);
      for (const id of [kept, hidden, draftOnly]) {
        await h.db.query("UPDATE areas SET name_en = name_en || ' ' || $1 WHERE id = $2", [
          word,
          id,
        ]);
        await deactivate('areas', id);
      }
      await project(spot(), { districtId: kept });
      await project(spot(), { districtId: draftOnly, status: 'draft' });

      const offered = (await readModel.listFilterAreas()).find((item) => item.id === governorate);
      expect(offered?.districts.map((item) => item.id)).toEqual([kept]);
      expect((await readModel.suggest(word, 8)).districts.map((item) => item.id)).toEqual([kept]);
    });

    it('FR-FLT-02 a deactivated governorate stays offered while one of its districts has a published project', async () => {
      const kept = await fixtures.governorate();
      const keptDistrict = await fixtures.district(kept);
      await deactivate('areas', kept);
      await deactivate('areas', keptDistrict);
      await project(spot(), { districtId: keptDistrict });
      const hidden = await fixtures.governorate();
      await fixtures.district(hidden);
      await deactivate('areas', hidden);

      const ids = (await readModel.listFilterAreas()).map((item) => item.id);
      expect(ids).toContain(kept);
      expect(ids).not.toContain(hidden);
      // An active governorate with no project at all is offered: it is active.
      expect(ids).toContain(governorateId);
    });

    it('FR-FLT-07 a layout is used while an available unit of a published project has it', async () => {
      const used = await fixtures.reference('layouts', false);
      const soldOnly = await fixtures.reference('layouts', false);
      const draftOnly = await fixtures.reference('layouts', false);
      const at = spot();
      await unit(await project(at), { layoutId: used });
      await unit(await project(at), { layoutId: soldOnly, status: 'sold' });
      await unit(await project(at, { status: 'draft' }), { layoutId: draftOnly });

      const { layoutIds, propertyTypeIds } = await readModel.usedUnitReferenceIds();
      expect(layoutIds).toContain(used);
      expect(layoutIds).not.toContain(soldOnly);
      expect(layoutIds).not.toContain(draftOnly);
      expect(propertyTypeIds).toContain(apartment);
    });

    it('FR-FLT-03 the developer options are the developers with a published project', async () => {
      const shown = await fixtures.developer();
      const draftOnly = await fixtures.developer();
      await project(spot(), { developerId: shown });
      await project(spot(), { developerId: draftOnly, status: 'draft' });
      const ids = (await readModel.listFilterDevelopers()).map((item) => item.id);
      expect(ids).toContain(shown);
      expect(ids).not.toContain(draftOnly);
    });
  });
});
