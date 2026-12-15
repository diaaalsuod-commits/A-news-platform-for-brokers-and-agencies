import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { contentFixtures } from '../../support/content-fixtures.js';
import { useIdentityApp } from '../../support/identity-app.js';

/**
 * Migration 0004 (Q8 of P4.3): what the Data Operator's deletes do to a broker's catalog items. The
 * catalog rows are written straight to the table, so these rules hold whatever the catalog API does.
 */
describe('catalog item foreign keys (FR-CAT-02, BR-11)', () => {
  const h = useIdentityApp();
  const fixtures = contentFixtures(h);
  let operator: { id: string; session: string };
  let broker: string;
  let developerId: string;
  let communityId: string;
  let propertyTypeId: string;
  let layoutId: string;

  beforeAll(async () => {
    const user = await h.createUser({ role: 'data_operator' });
    operator = { id: user.id, session: await h.sessionFor(user.email) };
    broker = (await h.createUser({ role: 'broker' })).id;
    developerId = await fixtures.developer();
    communityId = await fixtures.community(await fixtures.emirate());
    propertyTypeId = await fixtures.reference('property_types');
    layoutId = await fixtures.reference('layouts');
  });

  async function catalogItem(input: {
    projectId: string;
    unitId?: string;
    paymentPlanId?: string;
  }): Promise<string> {
    const catalogId = randomUUID();
    const itemId = randomUUID();
    await h.db.query('INSERT INTO catalogs (id, owner_id, title) VALUES ($1, $2, $3)', [
      catalogId,
      broker,
      'Foreign keys',
    ]);
    await h.db.query(
      `INSERT INTO catalog_items (id, catalog_id, project_id, unit_id, position, payment_plan_id)
       VALUES ($1, $2, $3, $4, 0, $5)`,
      [itemId, catalogId, input.projectId, input.unitId ?? null, input.paymentPlanId ?? null],
    );
    return itemId;
  }
  const item = async (id: string) =>
    (
      await h.db.query<{ payment_plan_id: string | null; unit_id: string | null }>(
        'SELECT payment_plan_id, unit_id FROM catalog_items WHERE id = $1',
        [id],
      )
    ).rows[0];

  it('FR-CAT-02 deleting the payment plan a broker chose keeps the item, with no plan', async () => {
    const projectId = await fixtures.project({ developerId, communityId, createdBy: operator.id });
    await fixtures.paymentPlan(projectId, { name: 'Default', isDefault: true });
    const chosen = await fixtures.paymentPlan(projectId, { name: 'Chosen' });
    const itemId = await catalogItem({ projectId, paymentPlanId: chosen });

    const response = await h.send(
      'delete',
      `/content/projects/${projectId}/payment-plans/${chosen}`,
      { session: operator.session },
    );
    expect(response.status).toBe(204);
    expect(await item(itemId)).toEqual({ payment_plan_id: null, unit_id: null });
  });

  it('FR-CAT-02 a unit named by a catalog item cannot be deleted (409 UNIT_IN_USE)', async () => {
    // Only a unit of a never-published project can be deleted at all (Q5 of P4.3), and the
    // catalog API never adds one; the row is written here to prove the guard.
    const projectId = await fixtures.project({
      developerId,
      communityId,
      createdBy: operator.id,
      status: 'draft',
    });
    const unitId = await fixtures.unit(projectId, { propertyTypeId, layoutId });
    const itemId = await catalogItem({ projectId, unitId });

    const response = await h.send('delete', `/content/projects/${projectId}/units/${unitId}`, {
      session: operator.session,
    });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('UNIT_IN_USE');
    expect(await item(itemId)).toEqual({ payment_plan_id: null, unit_id: unitId });
    await expect(h.db.query('DELETE FROM units WHERE id = $1', [unitId])).rejects.toMatchObject({
      code: '23503',
      constraint: 'catalog_items_unit_id_fk',
    });
  });
});
