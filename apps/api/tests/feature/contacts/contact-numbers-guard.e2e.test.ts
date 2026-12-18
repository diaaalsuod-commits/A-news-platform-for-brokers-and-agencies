import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { ModulesContainer, Reflector } from '@nestjs/core';
import { projectUnitSortValues, type UserRole, unitStatusValues } from '@reih/contracts';
import { beforeAll, describe, expect, it } from 'vitest';
import { IS_PUBLIC } from '../../../src/middleware/public.decorator.js';
import { ROLES } from '../../../src/middleware/roles.decorator.js';
import { contentFixtures } from '../../support/content-fixtures.js';
import { useIdentityApp } from '../../support/identity-app.js';

/** Three contacts, so a leak of any kind of contact is seen; every value is used nowhere else. */
const CONTACTS = {
  active: { phone: '+971501110001', whatsapp: '+971502220002', email: 'Active.Guard@seller.test' },
  inactive: { phone: '+971503330003', whatsapp: '+971504440004', email: 'idle.guard@seller.test' },
  elsewhere: { phone: '+971505550005', whatsapp: '+971506660006', email: 'far.guard@seller.test' },
};

/** What of these contacts a text carries: a number however it is prefixed, an email in any case. */
function leaksIn(text: string): string[] {
  const lower = text.toLowerCase();
  const digits = text.replace(/[\s().+-]/g, '');
  return Object.values(CONTACTS).flatMap(({ phone, whatsapp, email }) => [
    ...[phone, whatsapp].filter((number) => digits.includes(number.slice(-9))),
    ...(lower.includes(email.toLowerCase()) ? [email] : []),
  ]);
}

/** Every key of a JSON value that names a phone, a WhatsApp number or an email. */
function contactKeysIn(value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => [
    ...(/phone|whatsapp|mobile|e-?mail/i.test(key) ? [key] : []),
    ...contactKeysIn(child),
  ]);
}

interface Route {
  path: string;
  roles: UserRole[] | null;
}

/**
 * FR-CNT-01 for the whole API: nothing a broker can read carries a sales contact's phone, WhatsApp
 * or email before a reveal. The routes are read from the running application, so a new endpoint
 * fails the first test until it is called here.
 */
describe('FR-CNT-01 no answer before a reveal carries a number', () => {
  const h = useIdentityApp();
  const fixtures = contentFixtures(h);
  let broker: string;
  let agencyAdmin: string;
  let contactId: string;
  let projectId: string;
  /** The URLs called for each broker-reachable GET route, by the route's path. */
  let calls: Record<string, string[]>;

  beforeAll(async () => {
    const operatorId = (await h.createUser({ role: 'data_operator' })).id;
    const member = await h.createUser({ role: 'broker' });
    broker = await h.sessionFor(member.email);
    agencyAdmin = await h.sessionFor((await h.createUser({ role: 'agency_admin' })).email);

    const developerId = await fixtures.developer();
    const districtId = await fixtures.district(await fixtures.governorate());
    const tag = await fixtures.reference('unit_tags');
    const unitRefs = {
      propertyTypeId: await fixtures.reference('property_types'),
      layoutId: await fixtures.reference('layouts'),
      tagIds: [tag],
    };
    const projects: string[] = [];
    const units: string[] = [];
    for (const nameEn of ['Guarded Towers', 'Guarded Gardens']) {
      const id = await fixtures.project({
        developerId,
        districtId,
        createdBy: operatorId,
        verifiedAt: new Date(),
        nameEn,
        amenityIds: [await fixtures.amenity()],
      });
      projects.push(id);
      for (const status of unitStatusValues) {
        units.push(`${id}/units/${await fixtures.unit(id, { ...unitRefs, status })}`);
      }
      await fixtures.paymentPlan(id, { name: 'Standard', isDefault: true });
      await fixtures.media(id, operatorId);
      await fixtures.media(id, operatorId, { type: 'brochure' });
    }
    projectId = projects[0] as string;
    contactId = await fixtures.salesContact(developerId, {
      ...CONTACTS.active,
      fullName: 'Guarda Active',
      projectIds: [projectId],
    });
    await fixtures.salesContact(developerId, {
      ...CONTACTS.inactive,
      fullName: 'Guarda Inactive',
      isActive: false,
      projectIds: [projectId],
    });
    await fixtures.salesContact(developerId, {
      ...CONTACTS.elsewhere,
      fullName: 'Guarda Elsewhere',
      projectIds: [projects[1] as string],
    });
    await h.db.query(
      `INSERT INTO currencies (code, symbol, name_ar, name_en, is_enabled)
       VALUES ('USD', '$', 'دولار أمريكي', 'US Dollar', true)`,
    );
    await h.db.query(
      `INSERT INTO exchange_rates (currency_id, syp_per_unit, effective_at, entered_by)
       SELECT id, 3.6725, now() - interval '1 day', $1 FROM currencies WHERE code = 'USD'`,
      [operatorId],
    );

    // A catalog of each user with the guarded project and one of its units, generated once
    // (FR-CAT-01, FR-CAT-05). BR-12: each user reads their own, and the other one's is 404.
    const catalogs: string[] = [];
    for (const session of [broker, agencyAdmin]) {
      const created = await h.post('/catalogs', { session, body: { title: 'Guarded catalog' } });
      const catalogId = created.body.id as string;
      const unitId = (units[0] as string).split('/units/')[1];
      await h.post(`/catalogs/${catalogId}/items`, { session, body: { projectId, unitId } });
      expect((await h.post(`/catalogs/${catalogId}/generate`, { session })).status).toBe(202);
      catalogs.push(catalogId);
    }

    const displays = ['currency=SYP&areaUnit=sqm', 'currency=USD&areaUnit=sqft'];
    const bbox = 'bbox=51.4,22.4,56.6,26.5';
    const searched = [
      'Guarda',
      'Guarda Active',
      'Guarded',
      ...Object.values(CONTACTS).flatMap(({ phone, whatsapp, email }) => [phone, whatsapp, email]),
    ];
    calls = {
      'projects/:projectId': projects.flatMap((id) => displays.map((d) => `/projects/${id}?${d}`)),
      'projects/:projectId/units': projects.flatMap((id) =>
        displays.flatMap((display) =>
          projectUnitSortValues.flatMap((sort) =>
            ['', ...unitStatusValues.map((status) => `&status=${status}`)].flatMap((status) =>
              ['asc', 'desc'].map(
                (order) => `/projects/${id}/units?${display}&sort=${sort}&order=${order}${status}`,
              ),
            ),
          ),
        ),
      ),
      'projects/:projectId/units/:unitId': units.flatMap((unit) =>
        displays.map((display) => `/projects/${unit}?${display}`),
      ),
      'map/projects': [`/map/projects?${bbox}`, `/map/projects?${bbox}&priceMin=1&currency=USD`],
      'map/projects/count': [`/map/projects/count?${bbox}`],
      'map/filter-options': ['/map/filter-options'],
      search: searched.map((q) => `/search?q=${encodeURIComponent(q)}`),
      catalogs: ['/catalogs', '/catalogs?q=Guarded'],
      'catalogs/:catalogId': catalogs.map((id) => `/catalogs/${id}`),
      'catalogs/:catalogId/versions/:versionNo': catalogs.map((id) => `/catalogs/${id}/versions/1`),
      // Not about projects: the user's own account and agency, which have emails and phones of
      // their own. No value of a sales contact may be in them either.
      health: ['/health'],
      'auth/csrf': ['/auth/csrf'],
      'auth/invitations/:token': ['/auth/invitations/unknown-token'],
      currencies: ['/currencies'],
      me: ['/me'],
      'me/photo': ['/me/photo'],
      'agency/branding': ['/agency/branding'],
      'agency/branding/logo': ['/agency/branding/logo'],
      'agency/members': ['/agency/members'],
      'agency/members/:id': [`/agency/members/${member.id}`],
      'agency/invitations': ['/agency/invitations'],
      // The bytes of a file, by signed link only; an unsigned one is refused.
      'files/*key': ['/files/logos/none.png'],
    };
  });

  /** Every GET route of the application a broker or an agency admin may call, or anyone. */
  function brokerRoutes(): string[] {
    const reflector = h.app.get(Reflector);
    const routes: (Route & { public: boolean })[] = [];
    for (const module of h.app.get(ModulesContainer).values()) {
      for (const { metatype } of module.controllers.values()) {
        if (typeof metatype !== 'function') continue;
        const controller = metatype as new () => object;
        const prototype = controller.prototype as Record<string, unknown>;
        for (const name of Object.getOwnPropertyNames(prototype)) {
          const handler = prototype[name];
          if (name === 'constructor' || typeof handler !== 'function') continue;
          if (Reflect.getMetadata(METHOD_METADATA, handler) !== RequestMethod.GET) continue;
          const paths = [controller, handler].map(
            (target) => Reflect.getMetadata(PATH_METADATA, target) as string,
          );
          routes.push({
            path: paths
              .map((path) => path.replace(/^\/|\/$/g, ''))
              .filter(Boolean)
              .join('/'),
            roles: reflector.getAllAndOverride<UserRole[]>(ROLES, [handler as never, controller]),
            public: reflector.getAllAndOverride<boolean>(IS_PUBLIC, [handler as never, controller]),
          });
        }
      }
    }
    return routes
      .filter(
        (route) =>
          route.public || route.roles?.some((role) => role === 'broker' || role === 'agency_admin'),
      )
      .map((route) => route.path);
  }

  it('every GET a broker can reach is called by this test', () => {
    const routes = brokerRoutes();
    // The list is really read: the endpoints of this phase are in it.
    expect(routes).toEqual(expect.arrayContaining(['projects/:projectId', 'map/projects']));
    expect([...new Set(routes)].sort()).toEqual(Object.keys(calls).sort());
  });

  it('FR-CNT-01 no body carries a phone, WhatsApp or email of any sales contact', async () => {
    const ok = new Set<string>();
    for (const [route, urls] of Object.entries(calls)) {
      const ownAccount = /^(me|agency|auth|files|health)\b/.test(route);
      // BR-12: a catalog is its owner's, so the other user's one answers 404.
      const ownCatalog = route.startsWith('catalogs/');
      for (const url of urls) {
        for (const session of [broker, agencyAdmin]) {
          const response = await h.get(url, session);
          if (response.status === 200) ok.add(route);
          else expect(ownAccount || ownCatalog, `${url} answered ${response.status}`).toBe(true);
          expect(leaksIn(response.text ?? ''), url).toEqual([]);
          expect(leaksIn(JSON.stringify(response.headers)), url).toEqual([]);
          if (!ownAccount) expect(contactKeysIn(response.body), url).toEqual([]);
        }
      }
    }
    expect([...ok]).toEqual(
      expect.arrayContaining(
        Object.keys(calls).filter((route) => /^(projects|map|search|catalogs)/.test(route)),
      ),
    );
  });

  it('the card names its contacts, so the search above had something to leak', async () => {
    const card = await h.get(`/projects/${projectId}`, broker);
    expect(card.text).toContain('Guarda Active');
    expect(card.text).not.toContain('Guarda Inactive');
    expect(card.text).not.toContain('Guarda Elsewhere');
  });

  it('positive control: the same check finds the numbers in the answer of a reveal', async () => {
    const response = await h.post(`/contacts/${contactId}/reveal`, {
      session: broker,
      body: { projectId },
    });
    expect(response.status).toBe(200);
    const { phone, whatsapp, email } = CONTACTS.active;
    expect(leaksIn(response.text)).toEqual([phone, whatsapp, email]);
    expect(contactKeysIn(response.body).sort()).toEqual(['email', 'phone', 'whatsapp']);
    expect(leaksIn('call 971 50 111 0001 or 0501110001, ACTIVE.GUARD@SELLER.TEST')).toEqual([
      phone,
      email,
    ]);
  });
});
