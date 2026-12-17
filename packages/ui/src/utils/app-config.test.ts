import { describe, expect, it } from 'vitest';
import { homePath, navItemsFor } from './app-config';

const labels = (app: 'broker' | 'ops', role: Parameters<typeof navItemsFor>[1]) =>
  navItemsFor(app, role).map((item) => item.label);

describe('navigation by role (FR-ACC-04)', () => {
  it('FR-ACC-04 brokers see no Agency settings; Agency Admins do', () => {
    expect(labels('broker', 'broker')).toEqual(['map', 'catalogs', 'profile']);
    expect(labels('broker', 'agency_admin')).toEqual([
      'map',
      'catalogs',
      'agencySettings',
      'profile',
    ]);
  });

  it('FR-MAP-01 the map is the home of the Broker Web App; the Operations Dashboard keeps /', () => {
    expect(navItemsFor('broker', 'broker')[0]?.href).toBe('/map');
    expect(homePath('broker')).toBe('/map');
    expect(homePath('ops')).toBe('/');
  });

  it('FR-ACC-04 Data Operators see their content screens and no admin screens', () => {
    expect(labels('ops', 'data_operator')).toEqual([
      'home',
      'developers',
      'salesContacts',
      'areas',
      'projects',
      'needsVerification',
      'profile',
    ]);
  });

  it('FR-ACC-04 Platform Admins see the four admin screens and no content screens', () => {
    expect(labels('ops', 'platform_admin')).toEqual([
      'home',
      'agencies',
      'staff',
      'referenceData',
      'currenciesSettings',
      'profile',
    ]);
  });
});
