import { randomUUID } from 'node:crypto';
import { areaSchema } from '@reih/contracts';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedAreas } from '../../../src/database/seeders/content.seeder.js';
import { DATABASE } from '../../../src/support/database/index.js';
import { contentFixtures } from '../../support/content-fixtures.js';
import { useIdentityApp } from '../../support/identity-app.js';

const DAMASCUS = { lng: 36.2919, lat: 33.5132 };
const MEZZEH = { lng: 36.2457, lat: 33.5022 };

describe('Areas (FR-DAT-03, FR-LOC-04)', () => {
  const h = useIdentityApp();
  const fixtures = contentFixtures(h);
  let operator: { id: string; email: string };
  let session: string;

  beforeAll(async () => {
    operator = await h.createUser({ role: 'data_operator' });
  });

  beforeEach(async () => {
    session = await h.sessionFor(operator.email);
  });

  const mark = () => randomUUID().slice(0, 8);
  const governorateBody = (overrides: object = {}) => ({
    level: 'governorate',
    nameAr: `محافظة ${mark()}`,
    nameEn: `Governorate ${mark()}`,
    center: DAMASCUS,
    ...overrides,
  });
  const districtBody = (parentId: string, overrides: object = {}) => ({
    level: 'district',
    parentId,
    nameAr: `منطقة ${mark()}`,
    nameEn: `District ${mark()}`,
    center: MEZZEH,
    ...overrides,
  });
  const create = (body: object) => h.post('/content/areas', { session, body });
  const createId = async (body: object) => {
    const response = await create(body);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body.id as string;
  };
  const patch = (id: string, body: object) =>
    h.send('patch', `/content/areas/${id}`, { session, body });
  const remove = (id: string) => h.send('delete', `/content/areas/${id}`, { session });
  const issues = (response: { body: { error: { details: { issues: unknown[] } } } }) =>
    response.body.error.details.issues;
  const ids = (response: { body: { items: { id: string }[] } }) =>
    response.body.items.map((item) => item.id);

  // ---------------------------------------------------------------- create and edit

  it('FR-DAT-03 creates a governorate and a district with names, descriptions and a center point', async () => {
    const governorate = await create(
      governorateBody({ descriptionAr: 'وصف المحافظة', descriptionEn: 'About the governorate' }),
    );
    expect(governorate.status).toBe(201);
    expect(areaSchema.safeParse(governorate.body).success).toBe(true);
    expect(governorate.body).toMatchObject({
      level: 'governorate',
      parentId: null,
      countryCode: 'SY',
      descriptionAr: 'وصف المحافظة',
      descriptionEn: 'About the governorate',
      center: DAMASCUS,
      isActive: true,
    });

    const district = await create(districtBody(governorate.body.id));
    expect(district.status).toBe(201);
    expect(district.body).toMatchObject({
      level: 'district',
      parentId: governorate.body.id,
      countryCode: 'SY',
      descriptionAr: null,
      center: MEZZEH,
    });
    const read = await h.get(`/content/areas/${district.body.id}`, session);
    expect(read.body).toEqual(district.body);
  });

  it('FR-DAT-03 an edit changes only the fields sent, the center included', async () => {
    const id = await createId(governorateBody({ descriptionEn: 'Before' }));
    const moved = await patch(id, { center: { lng: 37.1343, lat: 36.2021 }, nameEn: 'Renamed' });
    expect(moved.status).toBe(200);
    expect(moved.body).toMatchObject({
      nameEn: 'Renamed',
      descriptionEn: 'Before',
      center: { lng: 37.1343, lat: 36.2021 },
    });
    expect((await patch(id, { descriptionEn: '' })).body.descriptionEn).toBeNull();
    expect((await patch(randomUUID(), { nameEn: 'Nobody' })).status).toBe(404);
  });

  it('FR-DAT-03 both names and the center are required', async () => {
    for (const change of [
      { nameAr: undefined },
      { nameEn: ' ' },
      { center: undefined },
      { center: { lng: 36.29 } },
      { center: { lng: '36.29', lat: '33.51' } },
      { center: { lng: 36.29, lat: 33.51, alt: 3 } },
      { level: 'city' },
    ]) {
      const response = await create(governorateBody(change));
      expect(response.status, JSON.stringify(change)).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_FAILED');
    }
  });

  // ---------------------------------------------------------------- FR-LOC-04

  it('FR-LOC-04 every area has country_code SY, set by the server', async () => {
    const governorateId = await createId(governorateBody());
    const districtId = await createId(districtBody(governorateId));
    const { rows } = await h.db.query('SELECT country_code FROM areas WHERE id = ANY($1::uuid[])', [
      [governorateId, districtId],
    ]);
    expect(rows.map((row: { country_code: string }) => row.country_code)).toEqual(['SY', 'SY']);
  });

  it('FR-LOC-04 the country is never accepted from the client', async () => {
    for (const extra of [{ countryCode: 'SY' }, { countryCode: 'SA' }, { country_code: 'SA' }]) {
      const response = await create(governorateBody(extra));
      expect(response.status, JSON.stringify(extra)).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_FAILED');
    }
    const id = await createId(governorateBody());
    expect((await patch(id, { countryCode: 'SA' })).status).toBe(400);
    const { rows } = await h.db.query('SELECT country_code FROM areas WHERE id = $1', [id]);
    expect(rows[0].country_code).toBe('SY');
    const all = await h.db.query("SELECT count(*)::int AS n FROM areas WHERE country_code <> 'SY'");
    expect(all.rows[0].n).toBe(0);
  });

  it('FR-LOC-04 the 14 seeded governorates and their districts are all in Syria', async () => {
    await seedAreas(h.app.get(DATABASE));
    const governorates = await h.get(
      '/content/areas?level=governorate&q=Rural%20Damascus',
      session,
    );
    expect(governorates.body.items).toHaveLength(1);
    expect(governorates.body.items[0]).toMatchObject({
      countryCode: 'SY',
      center: { lng: 36.4, lat: 33.57 },
    });
    const districts = await h.get(
      `/content/areas?level=district&parentId=${governorates.body.items[0].id}`,
      session,
    );
    expect(districts.body.total).toBe(5);

    // Every seeded center passes the same check a new area does.
    const { rows } = await h.db.query(
      `SELECT id, ST_X(center::geometry) AS lng, ST_Y(center::geometry) AS lat
       FROM areas WHERE level = 'governorate' AND name_en IN
         ('Damascus', 'Rural Damascus', 'Aleppo', 'Homs', 'Hama', 'Latakia', 'Tartus', 'Idlib',
          'Daraa', 'As-Suwayda', 'Quneitra', 'Deir ez-Zor', 'Raqqa', 'Al-Hasakah')`,
    );
    expect(rows).toHaveLength(14);
    for (const row of rows as { id: string; lng: number; lat: number }[]) {
      const response = await patch(row.id, { center: { lng: row.lng, lat: row.lat } });
      expect(response.status).toBe(200);
    }
  });

  // ---------------------------------------------------------------- a district belongs to a governorate

  it('FR-DAT-03 a district must belong to a governorate', async () => {
    const governorateId = await createId(governorateBody());
    const districtId = await createId(districtBody(governorateId));

    const noParent = await create(districtBody(governorateId, { parentId: undefined }));
    expect(noParent.status).toBe(400);
    expect(issues(noParent)).toEqual([{ path: 'parentId', code: 'required' }]);

    const nullParent = await create(districtBody(governorateId, { parentId: null }));
    expect(issues(nullParent)).toEqual([{ path: 'parentId', code: 'required' }]);

    const underDistrict = await create(districtBody(districtId));
    expect(underDistrict.status).toBe(400);
    expect(issues(underDistrict)).toEqual([{ path: 'parentId', code: 'not_governorate' }]);

    const unknownParent = await create(districtBody(randomUUID()));
    expect(unknownParent.status).toBe(400);
    expect(issues(unknownParent)).toEqual([{ path: 'parentId', code: 'not_found' }]);
  });

  it('FR-DAT-03 a governorate has no parent', async () => {
    const governorateId = await createId(governorateBody());
    const onCreate = await create(governorateBody({ parentId: governorateId }));
    expect(onCreate.status).toBe(400);
    expect(issues(onCreate)).toEqual([{ path: 'parentId', code: 'not_allowed' }]);

    const other = await createId(governorateBody());
    const onUpdate = await patch(other, { parentId: governorateId });
    expect(onUpdate.status).toBe(400);
    expect(issues(onUpdate)).toEqual([{ path: 'parentId', code: 'not_allowed' }]);
  });

  it('FR-DAT-03 the level never changes; a district may move to another governorate only', async () => {
    const [first, second] = [await createId(governorateBody()), await createId(governorateBody())];
    const districtId = await createId(districtBody(first));
    const sibling = await createId(districtBody(first));

    expect((await patch(districtId, { level: 'governorate' })).status).toBe(400);
    expect((await patch(first, { level: 'district', parentId: second })).status).toBe(400);

    const moved = await patch(districtId, { parentId: second });
    expect(moved.status).toBe(200);
    expect(moved.body.parentId).toBe(second);

    const underDistrict = await patch(districtId, { parentId: sibling });
    expect(issues(underDistrict)).toEqual([{ path: 'parentId', code: 'not_governorate' }]);
    const underItself = await patch(districtId, { parentId: districtId });
    expect(issues(underItself)).toEqual([{ path: 'parentId', code: 'not_governorate' }]);
    expect((await patch(districtId, { parentId: randomUUID() })).status).toBe(400);
    expect((await patch(districtId, { parentId: null })).status).toBe(400);

    const { rows } = await h.db.query('SELECT level, parent_id FROM areas WHERE id = $1', [
      districtId,
    ]);
    expect(rows[0]).toEqual({ level: 'district', parent_id: second });
  });

  // ---------------------------------------------------------------- center point

  it('FR-DAT-03 a center whose swapped lng and lat fall outside the box is refused', async () => {
    const swapped = { lng: DAMASCUS.lat, lat: DAMASCUS.lng };
    const onCreate = await create(governorateBody({ center: swapped }));
    expect(onCreate.status).toBe(400);
    expect(issues(onCreate)).toEqual([{ path: 'center', code: 'outside_market' }]);

    const id = await createId(governorateBody());
    const onUpdate = await patch(id, { center: swapped });
    expect(onUpdate.status).toBe(400);
    expect(issues(onUpdate)).toEqual([{ path: 'center', code: 'outside_market' }]);
    expect((await h.get(`/content/areas/${id}`, session)).body.center).toEqual(DAMASCUS);
  });

  it('FR-DAT-03 FR-LOC-04 a center outside the Syria box or outside the lng/lat ranges is refused', async () => {
    for (const center of [
      { lng: 35.9283, lat: 31.9539 }, // Amman
      { lng: 44.3661, lat: 33.3152 }, // Baghdad
      { lng: 0, lat: 0 },
      { lng: 181, lat: 33 },
      { lng: 36, lat: 91 },
      { lng: -36.29, lat: -33.51 },
    ]) {
      const response = await create(governorateBody({ center }));
      expect(response.status, JSON.stringify(center)).toBe(400);
      expect(issues(response)).toEqual([{ path: 'center', code: 'outside_market' }]);
    }
  });

  // ---------------------------------------------------------------- delete and deactivate

  it('FR-DAT-03 a governorate that has districts cannot be deleted: 409, and it is still there', async () => {
    const governorateId = await createId(governorateBody());
    const districtId = await createId(districtBody(governorateId));

    const response = await remove(governorateId);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('AREA_IN_USE');
    expect((await h.get(`/content/areas/${governorateId}`, session)).status).toBe(200);

    // Once its last district is gone, the governorate can be deleted.
    expect((await remove(districtId)).status).toBe(204);
    expect((await remove(governorateId)).status).toBe(204);
    expect((await h.get(`/content/areas/${governorateId}`, session)).status).toBe(404);
  });

  it('FR-DAT-03 a district that a project uses cannot be deleted: 409; it is deactivated instead', async () => {
    const districtId = await createId(districtBody(await createId(governorateBody())));
    await fixtures.project({
      developerId: await fixtures.developer(),
      districtId,
      createdBy: operator.id,
    });

    const response = await remove(districtId);
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('AREA_IN_USE');

    const deactivated = await patch(districtId, { isActive: false });
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.isActive).toBe(false);
  });

  it('FR-DAT-03 an area that nothing uses is deleted; an unknown one is 404', async () => {
    const id = await createId(governorateBody());
    expect((await remove(id)).status).toBe(204);
    expect((await remove(id)).status).toBe(404);
  });

  // ---------------------------------------------------------------- list

  it('FR-DAT-03 the list is paged and filters by level, governorate, active status and name', async () => {
    const tag = mark();
    const governorateId = await createId(
      governorateBody({ nameEn: `Zeta ${tag} Governorate`, nameAr: `زيتا ${tag}` }),
    );
    const first = await createId(districtBody(governorateId, { nameEn: `Zeta ${tag} Alpha` }));
    const second = await createId(
      districtBody(governorateId, { nameEn: `Zeta ${tag} Beta`, isActive: false }),
    );

    const all = await h.get(`/content/areas?q=${encodeURIComponent(`zeta ${tag}`)}`, session);
    expect(all.status).toBe(200);
    expect(all.body).toMatchObject({ total: 3, page: 1, pageSize: 20 });
    // Governorates first, then by English name.
    expect(ids(all)).toEqual([governorateId, first, second]);

    expect(ids(await h.get(`/content/areas?q=${tag}&level=governorate`, session))).toEqual([
      governorateId,
    ]);
    expect(ids(await h.get(`/content/areas?parentId=${governorateId}`, session))).toEqual([
      first,
      second,
    ]);
    expect(
      ids(await h.get(`/content/areas?parentId=${governorateId}&active=false`, session)),
    ).toEqual([second]);
    expect(
      ids(await h.get(`/content/areas?q=${encodeURIComponent(`زيتا ${tag}`)}`, session)),
    ).toEqual([governorateId]);

    const paged = await h.get(
      `/content/areas?parentId=${governorateId}&page=2&pageSize=1`,
      session,
    );
    expect(paged.body).toMatchObject({ total: 2, page: 2, pageSize: 1 });
    expect(ids(paged)).toEqual([second]);
    expect((await h.get('/content/areas?pageSize=101', session)).status).toBe(400);
    expect((await h.get('/content/areas?level=city', session)).status).toBe(400);
  });
});
