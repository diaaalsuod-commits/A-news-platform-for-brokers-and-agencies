import { describe, expect, it } from 'vitest';
import { UserDirectory } from '../../../src/services/auth/index.js';
import { useIdentityApp } from '../../support/identity-app.js';

/** UserDirectory.catalogProfile: what a catalog prints about its broker, read fresh (P7.1). */
describe('catalog profile (FR-ACC-05, FR-ACC-06, FR-CAT-04)', () => {
  const h = useIdentityApp();

  it('FR-ACC-05 FR-CAT-04 a profile saved by the broker is what the catalog reads, with the preferences', async () => {
    const user = await h.createUser({ role: 'broker' });
    const session = await h.sessionFor(user.email);
    const directory = h.app.get(UserDirectory);

    expect(await directory.catalogProfile(user.id)).toMatchObject({
      email: user.email,
      mobile: null,
      brokerLicenseNo: null,
      photoKey: null,
      preferences: { language: 'en', currency: 'SYP' },
    });

    const profile = await h.send('patch', '/me', {
      session,
      body: {
        fullName: 'Omar Haddad',
        mobile: '+963950000001',
        whatsapp: '+963950000002',
        jobTitle: 'Broker',
        brokerLicenseNo: 'BL-123',
      },
    });
    expect(profile.status).toBe(200);
    const preferences = await h.send('patch', '/me/preferences', {
      session,
      body: { language: 'ar' },
    });
    expect(preferences.status).toBe(200);

    expect(await directory.catalogProfile(user.id)).toEqual({
      fullName: 'Omar Haddad',
      jobTitle: 'Broker',
      mobile: '+963950000001',
      whatsapp: '+963950000002',
      email: user.email,
      brokerLicenseNo: 'BL-123',
      photoKey: null,
      preferences: { language: 'ar', currency: 'SYP' },
    });
  });

  it('FR-CAT-04 an unknown user has no catalog profile', async () => {
    const directory = h.app.get(UserDirectory);
    expect(await directory.catalogProfile('00000000-0000-4000-8000-000000000000')).toBeNull();
  });
});
