import type { CatalogDetail } from '@reih/contracts';
import { messages } from '@reih/i18n';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BuilderView } from './catalog-builder';
import { renderIn, textOf } from './test-render';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: () => undefined, push: () => undefined }),
  usePathname: () => '/catalogs',
}));
vi.mock('../../navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: () => undefined }),
}));

const uuid = (n: number) => `3b6f3a7e-0000-4000-8000-${String(n).padStart(12, '0')}`;
const currencies = {
  items: [{ code: 'USD', symbol: '$', nameAr: 'دولار', nameEn: 'US dollar' }],
  total: 1,
  page: 1,
  pageSize: 100,
};

const catalog: CatalogDetail = {
  id: uuid(1),
  title: 'Marina and Creek options',
  clientName: 'Khalid Mansour',
  settings: {
    language: 'ar',
    currency: 'AED',
    areaUnit: 'sqft',
    showPrices: false,
    showPaymentPlans: true,
    showAmenities: true,
    showDeveloper: false,
    showBrokerContact: true,
  },
  projectCount: 3,
  unitCount: 2,
  areaUnit: 'sqft',
  rate: null,
  projects: [
    {
      itemId: uuid(10),
      projectId: uuid(11),
      name: 'Marina Vista Residences',
      orphaned: false,
      details: {
        developer: 'Sahil Developments',
        community: 'Dubai Marina',
        stage: 'under_construction',
        isPreliminary: false,
        expectedLaunchDate: null,
        expectedHandover: { quarter: 4, year: 2027 },
        paymentPlans: [
          { id: uuid(12), name: '60/40', isDefault: true },
          { id: uuid(13), name: 'Post-handover 50/50', isDefault: false },
        ],
      },
      paymentPlanId: null,
      note: 'Both units face the marina.',
      noteVisibility: 'client',
      units: [
        {
          itemId: uuid(20),
          unitId: uuid(21),
          unitNumber: '1407',
          details: {
            layout: '1 bedroom',
            size: '1012',
            view: 'Sea view',
            status: 'available',
            price: { syp: '2180000.00', converted: null },
          },
          note: 'Ask about the DLD fee waiver.',
          noteVisibility: 'internal',
        },
        {
          itemId: uuid(22),
          unitId: uuid(23),
          unitNumber: '0812',
          details: {
            layout: '1 bedroom',
            size: '958',
            view: null,
            status: 'reserved',
            price: null,
          },
          note: null,
          noteVisibility: 'client',
        },
      ],
    },
    {
      itemId: uuid(30),
      projectId: uuid(31),
      name: 'Creekline Gardens',
      orphaned: false,
      details: {
        developer: 'Noor Crest Properties',
        community: 'Dubai Creek Harbour',
        stage: 'upcoming',
        isPreliminary: true,
        expectedLaunchDate: '2027-03-01',
        expectedHandover: null,
        paymentPlans: [],
      },
      paymentPlanId: null,
      note: null,
      noteVisibility: 'client',
      units: [],
    },
    {
      itemId: uuid(40),
      projectId: uuid(41),
      name: 'Al Qudra Courtyards',
      orphaned: true,
      details: null,
      paymentPlanId: null,
      note: null,
      noteVisibility: 'client',
      units: [],
    },
  ],
  versions: [],
  createdAt: '2026-12-15T08:00:00.000Z',
  updatedAt: '2026-12-15T08:00:00.000Z',
};

const render = (locale: 'en' | 'ar', detail: CatalogDetail = catalog) =>
  renderIn(locale, <BuilderView catalog={detail} />, [[['currencies'], currencies]]);

/** The HTML of one project's panel, by its name. */
const panelOf = (html: string, name: string) =>
  html.split('<section').find((part) => part.includes(`<bdi>${name}</bdi>`)) ?? '';

describe('Catalog builder (FR-CAT-01 to FR-CAT-04, reference 10)', () => {
  it('FR-CAT-01 the counter, and an added unit under its project', () => {
    const html = render('en');
    expect(textOf(html)).toContain('All catalogs · 3 projects, 2 units');
    const marina = textOf(panelOf(html, 'Marina Vista Residences'));
    expect(marina).toContain('1 · Marina Vista Residences');
    expect(marina).toContain('Unit 1407 · 1 bedroom · 1,012 ft² · Sea view');
    expect(marina).toContain('AED 2,180,000');
    expect(marina).toContain('Unit 0812');
    expect(marina).toContain('Price on request');
    expect(textOf(panelOf(html, 'Creekline Gardens'))).not.toContain('Unit 1407');
  });

  it('FR-CAT-02 NFR-14 every item moves up and down by keyboard; the edges stay focusable', () => {
    const html = render('en');
    const marina = panelOf(html, 'Marina Vista Residences');
    expect(marina).toMatch(/aria-label="Move Marina Vista Residences up" aria-disabled="true"/);
    expect(marina).toContain('aria-label="Move Marina Vista Residences down"');
    expect(marina).not.toMatch(/aria-label="Move Marina Vista Residences down" aria-disabled/);
    expect(marina).toMatch(/aria-label="Move unit 0812 down" aria-disabled="true"/);
    expect(marina).toContain('draggable="true"');
    // The status line that says where an item went is polite and never takes the focus.
    expect(html).toContain('<p role="status" class="reih-status-notice"></p>');
  });

  it('FR-CAT-02 the plan picker offers the default plan and the others; notes say who they are for', () => {
    const html = render('en');
    const marina = panelOf(html, 'Marina Vista Residences');
    expect(textOf(marina)).toContain('Payment plan shown 60/40 (default) Post-handover 50/50');
    expect(marina).toContain('Note on Marina Vista Residences');
    expect(marina).toContain('Both units face the marina.');
    // The unit's internal note is open, in the note colours, and says it is never printed.
    expect(marina).toMatch(/<div class="reih-note" data-internal="true">[^]*Note on unit 1407/);
    expect(marina).toMatch(/checked="" value="internal"/);
    expect(textOf(marina)).toContain('Internal, never in the PDF');
    expect(textOf(panelOf(html, 'Creekline Gardens'))).toContain(
      'This project has no payment plan.',
    );
  });

  it('FR-CAT-04 a project no longer published is marked, left out of new versions, removable only', () => {
    const html = render('en');
    const orphan = panelOf(html, 'Al Qudra Courtyards');
    expect(orphan).toContain('data-orphaned="true"');
    expect(textOf(orphan)).toContain(
      'This project is no longer published. It is left out of new PDF versions.',
    );
    expect(orphan).toContain('aria-label="Remove Al Qudra Courtyards"');
    expect(orphan).not.toContain('Move Al Qudra');
    expect(orphan).not.toContain('Payment plan shown');
    expect(orphan).not.toContain('Note on');
  });

  it('BR-06 FR-PRJ-09 an upcoming project carries Preliminary and its launch date, in both languages', () => {
    const en = panelOf(render('en'), 'Creekline Gardens');
    expect(textOf(en)).toContain('Preliminary');
    expect(en).toContain('<bdi dir="ltr">2027-03-01</bdi>');
    expect(textOf(panelOf(render('en'), 'Marina Vista Residences'))).not.toContain('Preliminary');
    const ar = panelOf(render('ar'), 'Creekline Gardens');
    expect(textOf(ar)).toContain(messages.ar.explore.preliminary);
    expect(ar).toContain('<bdi dir="ltr">2027-03-01</bdi>');
  });

  it('FR-CAT-03 the settings show the language, currency, area unit and each section of the PDF', () => {
    const html = render('en');
    expect(html).toMatch(/<option value="ar" lang="ar" selected="">العربية<\/option>/);
    expect(html).toMatch(/<option value="sqft" selected="">ft²<\/option>/);
    expect(html).toContain('<option value="USD">USD</option>');
    const box = (label: string) =>
      new RegExp(`<input([^>]*)/><label[^>]*>${label}</label>`).exec(html)?.[1] ?? '';
    expect(box('Prices')).not.toContain('checked');
    expect(box('Payment plans')).toContain('checked');
    expect(box('Developer name')).not.toContain('checked');
    expect(box('My contact details')).toContain('checked');
  });

  it('NFR-06 Arabic: numbers and Latin tokens are wrapped left to right', () => {
    const html = render('ar');
    const marina = panelOf(html, 'Marina Vista Residences');
    expect(marina).toContain('<bdi dir="ltr">1407</bdi>');
    expect(marina).toContain('<bdi dir="ltr">Q4 2027</bdi>');
    expect(textOf(html)).toContain(messages.ar.catalogs.settings.title);
  });
});
