import { beforeAll, describe, expect, it } from 'vitest';
import { ProjectReadModel, type PublishedUnitsQuery } from '../../../src/services/content/index.js';
import { DatabaseService } from '../../../src/support/database/index.js';
import { contentFixtures } from '../../../test/support/content-fixtures.js';
import { useIdentityApp } from '../../../test/support/identity-app.js';

const FLOORS = { B2: -2, B1: -1, G: 0, M: 1, '1': 2, '2': 3, '10': 11 };

/** content's project, unit and plan queries for project-query (Phase 6). */
describe('ProjectReadModel for the project card and units (FR-PRJ, FR-UNT, BR-08)', () => {
  const h = useIdentityApp();
  const fixtures = contentFixtures(h);
  let readModel: ProjectReadModel;
  let operatorId: string;
  let developerId: string;
  let communityId: string;
  let apartment: string;
  let villa: string;
  let oneBed: string;
  let twoBed: string;

  beforeAll(async () => {
    readModel = h.app.get(ProjectReadModel);
    operatorId = (await h.createUser({ role: 'data_operator' })).id;
    developerId = await fixtures.developer();
    communityId = await fixtures.community(await fixtures.emirate());
    apartment = await fixtures.reference('property_types');
    villa = await fixtures.reference('property_types');
    oneBed = await fixtures.reference('layouts');
    twoBed = await fixtures.reference('layouts');
  });

  type ProjectInput = Partial<Parameters<typeof fixtures.project>[0]>;
  const project = (input: ProjectInput = {}) =>
    fixtures.project({
      developerId,
      communityId,
      createdBy: operatorId,
      verifiedAt: new Date(),
      ...input,
    });

  type UnitInput = Partial<Parameters<typeof fixtures.unit>[1]>;
  const unit = (projectId: string, input: UnitInput = {}) =>
    fixtures.unit(projectId, { propertyTypeId: apartment, layoutId: oneBed, ...input });

  /** The unit numbers of a page, in the order given. */
  async function numbers(projectId: string, query: Partial<PublishedUnitsQuery>) {
    const { items } = await readModel.listPublishedUnits({
      projectId,
      sort: 'floor',
      order: 'asc',
      layoutOrder: [],
      page: 1,
      pageSize: 100,
      ...query,
    });
    return items.map((item) => item.unitNumber);
  }

  describe('unitSummary', () => {
    it('FR-PRJ-02 FR-UNT-01 prices and lowest prices come from available units only', async () => {
      const id = await project();
      await unit(id, { priceAed: '2000000', internalAreaSqm: '100' });
      await unit(id, { priceAed: '1500000', internalAreaSqm: '50', layoutId: twoBed });
      await unit(id, { priceAed: '500000', status: 'sold' });
      await unit(id, { priceAed: '9000000', status: 'reserved', propertyTypeId: villa });
      await unit(id, { priceAed: '1', status: 'on_request' });

      const summary = await readModel.unitSummary(id);
      expect(summary).toMatchObject({
        total: 5,
        available: 2,
        price: { min: '1500000.00', max: '2000000.00' },
        perSqm: {
          min: { priceAed: '2000000.00', internalAreaSqm: '100.00' },
          max: { priceAed: '1500000.00', internalAreaSqm: '50.00' },
        },
      });
      expect([...summary.propertyTypeIds].sort()).toEqual([apartment, villa].sort());
      expect(summary.layouts).toHaveLength(2);
      expect(summary.layouts).toEqual(
        expect.arrayContaining([
          { layoutId: oneBed, total: 4, available: 1, lowestPriceAed: '2000000.00' },
          { layoutId: twoBed, total: 1, available: 1, lowestPriceAed: '1500000.00' },
        ]),
      );
    });

    it('FR-PRJ-02 a project with no available unit has no price, and one with no unit counts zero', async () => {
      const sold = await project();
      await unit(sold, { status: 'sold' });
      expect(await readModel.unitSummary(sold)).toMatchObject({
        total: 1,
        available: 0,
        price: null,
        perSqm: null,
        layouts: [{ layoutId: oneBed, available: 0, lowestPriceAed: null }],
      });
      expect(await readModel.unitSummary(await project())).toEqual({
        total: 0,
        available: 0,
        propertyTypeIds: [],
        price: null,
        perSqm: null,
        layouts: [],
      });
    });
  });

  describe('listPublishedUnits', () => {
    it('FR-UNT-03 sorts floors B2, B1, G, M, 1, 2, 10, with no floor last in both directions', async () => {
      const id = await project();
      for (const label of ['10', '1', 'M', 'B1', '2', 'G', 'B2'] as const) {
        await unit(id, { unitNumber: label, floor: { label, sortKey: FLOORS[label] } });
      }
      await unit(id, { unitNumber: 'none' });
      const ordered = ['B2', 'B1', 'G', 'M', '1', '2', '10'];
      expect(await numbers(id, { sort: 'floor' })).toEqual([...ordered, 'none']);
      expect(await numbers(id, { sort: 'floor', order: 'desc' })).toEqual([
        ...[...ordered].reverse(),
        'none',
      ]);
    });

    it('FR-UNT-03 sorts by price and by size as numbers, ties by unit number', async () => {
      const id = await project();
      await unit(id, { unitNumber: 'c', priceAed: '900000', internalAreaSqm: '100' });
      await unit(id, { unitNumber: 'b', priceAed: '10000000', internalAreaSqm: '95.5' });
      await unit(id, { unitNumber: 'a', priceAed: '10000000', internalAreaSqm: '9' });
      expect(await numbers(id, { sort: 'price' })).toEqual(['c', 'a', 'b']);
      expect(await numbers(id, { sort: 'price', order: 'desc' })).toEqual(['a', 'b', 'c']);
      expect(await numbers(id, { sort: 'size' })).toEqual(['a', 'b', 'c']);
    });

    it('FR-UNT-03 sorts by layout in the order it is given', async () => {
      const id = await project();
      await unit(id, { unitNumber: 'two', layoutId: twoBed });
      await unit(id, { unitNumber: 'one', layoutId: oneBed });
      const sort = 'layout';
      expect(await numbers(id, { sort, layoutOrder: [oneBed, twoBed] })).toEqual(['one', 'two']);
      expect(await numbers(id, { sort, layoutOrder: [twoBed, oneBed] })).toEqual(['two', 'one']);
      expect(await numbers(id, { sort, layoutOrder: [oneBed, twoBed], order: 'desc' })).toEqual([
        'two',
        'one',
      ]);
    });

    it('FR-UNT-03 FR-UNT-02 an on_request unit has no price and no place in the price sort, whatever is stored', async () => {
      const id = await project();
      await unit(id, { unitNumber: 'mid', priceAed: '2000000' });
      await unit(id, { unitNumber: 'low', priceAed: '1000000' });
      await unit(id, { unitNumber: 'z-hidden', priceAed: '1500000', status: 'on_request' });
      await unit(id, { unitNumber: 'a-none', priceAed: null, status: 'on_request' });
      expect(await numbers(id, { sort: 'price' })).toEqual(['low', 'mid', 'a-none', 'z-hidden']);
      expect(await numbers(id, { sort: 'price', order: 'desc' })).toEqual([
        'mid',
        'low',
        'a-none',
        'z-hidden',
      ]);
      const { items } = await readModel.listPublishedUnits({
        projectId: id,
        status: 'on_request',
        sort: 'floor',
        order: 'asc',
        layoutOrder: [],
        page: 1,
        pageSize: 10,
      });
      expect(items.map((item) => item.priceAed)).toEqual([null, null]);
    });

    it('FR-UNT-03 filters by status and layout and pages with the whole total', async () => {
      const id = await project();
      await unit(id, { unitNumber: '1' });
      await unit(id, { unitNumber: '2' });
      await unit(id, { unitNumber: '3', layoutId: twoBed });
      await unit(id, { unitNumber: '4', status: 'sold' });
      expect(await numbers(id, { status: 'available' })).toEqual(['1', '2', '3']);
      expect(await numbers(id, { status: 'available', layoutId: oneBed })).toEqual(['1', '2']);
      const page = await readModel.listPublishedUnits({
        projectId: id,
        sort: 'floor',
        order: 'asc',
        layoutOrder: [],
        page: 2,
        pageSize: 3,
      });
      expect(page.items.map((item) => item.unitNumber)).toEqual(['4']);
      expect(page.total).toBe(4);
    });
  });

  it('FR-UNT-02 findPublishedUnit returns the unit with its tags, only under its own project', async () => {
    const id = await project();
    const tag = await fixtures.reference('unit_tags');
    const unitId = await unit(id, {
      unitNumber: '1204',
      totalAreaSqm: '92.10',
      floor: { label: '10', sortKey: 11 },
      view: 'Marina',
      bathrooms: 2,
      tagIds: [tag],
    });
    expect(await readModel.findPublishedUnit(id, unitId)).toMatchObject({
      id: unitId,
      unitNumber: '1204',
      totalAreaSqm: '92.10',
      floorLabel: '10',
      view: 'Marina',
      bathrooms: 2,
      tagIds: [tag],
      priceAed: '1000000.00',
    });
    expect(await readModel.findPublishedUnit(await project(), unitId)).toBeNull();
  });

  it('FR-PRJ-05 the default plan comes first, then by creation, with milestones in order', async () => {
    const id = await project();
    const second = new Date('2026-02-01');
    await fixtures.paymentPlan(id, { name: 'Later', createdAt: second });
    await fixtures.paymentPlan(id, { name: 'Earlier', createdAt: new Date('2026-01-01') });
    await fixtures.paymentPlan(id, {
      name: 'Default',
      isDefault: true,
      createdAt: new Date('2026-03-01'),
      percentages: ['10', '30', '60'],
    });
    const plans = await readModel.listPublishedPlans(id);
    expect(plans.map((plan) => plan.name)).toEqual(['Default', 'Earlier', 'Later']);
    expect(plans[0]?.milestones.map((m) => [m.seq, m.percentage])).toEqual([
      [1, '10.00'],
      [2, '30.00'],
      [3, '60.00'],
    ]);
  });

  it('BR-08 a draft and an archived project give no units, no numbers and no plans', async () => {
    for (const status of ['draft', 'archived'] as const) {
      const id = await project({ status });
      const unitId = await unit(id);
      await fixtures.paymentPlan(id, { name: 'Hidden', isDefault: true });
      expect((await readModel.unitSummary(id)).total, status).toBe(0);
      expect(await numbers(id, {}), status).toEqual([]);
      expect(await readModel.findPublishedUnit(id, unitId), status).toBeNull();
      expect(await readModel.listPublishedPlans(id), status).toEqual([]);
    }
  });

  it('FR-PRJ-01 reads made in withSnapshot() see one state, and cannot write', async () => {
    const id = await project();
    await unit(id);
    const database = h.app.get(DatabaseService);
    await database.withSnapshot(async (tx) => {
      expect(await readModel.findPublished(id, tx)).not.toBeNull();
      await h.db.query("UPDATE projects SET status = 'draft' WHERE id = $1", [id]);
      // Unpublished by another connection meanwhile: this answer still sees the whole project.
      expect((await readModel.unitSummary(id, tx)).total).toBe(1);
      expect(await readModel.findPublished(id, tx)).not.toBeNull();
    });
    expect(await readModel.findPublished(id)).toBeNull();
    await expect(
      database.withSnapshot((tx) => tx.execute(`DELETE FROM units WHERE project_id = '${id}'`)),
    ).rejects.toMatchObject({ cause: { code: '25006' } });
  });
});
