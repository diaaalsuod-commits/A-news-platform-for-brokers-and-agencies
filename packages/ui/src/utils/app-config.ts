import type { UserRole } from '@reih/contracts';

/** The two web apps (SRS 2.1): the Broker Web App and the Operations Dashboard. */
export type AppKind = 'broker' | 'ops';

const APP_ROLES: Record<AppKind, readonly UserRole[]> = {
  broker: ['broker', 'agency_admin'],
  ops: ['data_operator', 'platform_admin'],
};

/** Whether a role works in this app; the other app is its home. */
export function servesRole(app: AppKind, role: UserRole): boolean {
  return APP_ROLES[app].includes(role);
}

export function otherApp(app: AppKind): AppKind {
  return app === 'broker' ? 'ops' : 'broker';
}

/** A link in the header; shown only to the roles that may use the screen (the server decides). */
export interface NavItem {
  href: string;
  /** A key in the "nav" messages. */
  label: string;
  roles: readonly UserRole[];
}

const NAV_ITEMS: Record<AppKind, readonly NavItem[]> = {
  broker: [
    // FR-MAP-01: the map explorer is the Broker's and the Agency Admin's home (P5.2).
    { href: '/map', label: 'map', roles: ['broker', 'agency_admin'] },
    // FR-CAT-07: the broker's own catalogs (P7.3). No count beside it (owner's answer 4 of P7.3).
    { href: '/catalogs', label: 'catalogs', roles: ['broker', 'agency_admin'] },
    // FR-AGY-01 to FR-AGY-04: the Agency Admin's own agency.
    { href: '/agency-settings', label: 'agencySettings', roles: ['agency_admin'] },
    { href: '/profile', label: 'profile', roles: ['broker', 'agency_admin'] },
  ],
  ops: [
    { href: '/', label: 'home', roles: ['data_operator', 'platform_admin'] },
    // FR-DAT-01 to FR-DAT-10: Data Operator content screens (P4.4), in the order of the
    // reference sidebar (docs/design/ui/15-developers.html).
    { href: '/developers', label: 'developers', roles: ['data_operator'] },
    { href: '/sales-contacts', label: 'salesContacts', roles: ['data_operator'] },
    { href: '/areas', label: 'areas', roles: ['data_operator'] },
    { href: '/projects', label: 'projects', roles: ['data_operator'] },
    { href: '/needs-verification', label: 'needsVerification', roles: ['data_operator'] },
    // FR-ADM-01 to FR-ADM-06: Platform Admin screens.
    { href: '/agencies', label: 'agencies', roles: ['platform_admin'] },
    { href: '/staff', label: 'staff', roles: ['platform_admin'] },
    { href: '/reference-data', label: 'referenceData', roles: ['platform_admin'] },
    { href: '/currencies-settings', label: 'currenciesSettings', roles: ['platform_admin'] },
    { href: '/profile', label: 'profile', roles: ['data_operator', 'platform_admin'] },
  ],
};

/**
 * Where a login leads when no safe ?next= is given: the map explorer in the Broker Web App
 * (FR-MAP-01, P5.2), the home page in the Operations Dashboard. "/" of the Broker Web App also
 * redirects to the map.
 */
export function homePath(app: AppKind): string {
  return app === 'broker' ? '/map' : '/';
}

/** The header links a role sees in an app. */
export function navItemsFor(app: AppKind, role: UserRole): NavItem[] {
  return NAV_ITEMS[app].filter((item) => item.roles.includes(role));
}

/** The public addresses of both apps, from APP_URL and OPS_URL. */
export interface AppLinks {
  broker: string;
  ops: string;
}
