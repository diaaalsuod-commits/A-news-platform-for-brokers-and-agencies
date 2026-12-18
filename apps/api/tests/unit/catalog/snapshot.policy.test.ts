import { catalogSnapshotSchema } from '@reih/contracts';
import { describe, expect, it } from 'vitest';
import {
  buildSnapshot,
  chosenPlan,
  clientNote,
  MAX_IMAGES_PER_PROJECT,
  milestoneAmounts,
  type SnapshotInput,
  type SnapshotProject,
  type SnapshotSettings,
} from '../../../src/policies/catalog/snapshot.policy.js';

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const settings: SnapshotSettings = {
  language: 'ar',
  currencyCode: 'USD',
  areaUnit: 'sqm',
  showPrices: true,
  showPaymentPlans: true,
  showAmenities: true,
  showDeveloper: true,
  showBrokerContact: true,
};

function project(overrides: Partial<SnapshotProject['project']> = {}): SnapshotProject {
  return {
    paymentPlanId: null,
    note: 'Sea view on both units',
    noteVisibility: 'client',
    project: {
      id: ID(10),
      nameAr: 'مارينا فيستا',
      nameEn: 'Marina Vista',
      descriptionAr: null,
      descriptionEn: 'Waterfront towers',
      developer: { nameAr: 'ساحل', nameEn: 'Sahil', logoKey: 'developer-logos/dev.png' },
      community: { nameAr: 'دبي مارينا', nameEn: 'Dubai Marina' },
      location: { lng: 55.14, lat: 25.08 },
      stage: 'under_construction',
      expectedLaunchDate: null,
      expectedHandover: { quarter: 4, year: 2027 },
      ownershipType: 'freehold',
      leaseTermYears: null,
      serviceChargeSypPerSqm: '18.50',
      lastVerifiedAt: new Date('2026-10-17T08:00:00Z'),
      lastVerificationSource: 'Developer price list',
      ...overrides,
    },
    media: [1, 2, 3, 4].map((n) => ({
      type: 'image',
      title: `Picture ${n}`,
      fileKey: `project-media/${ID(n)}.png`,
    })),
    plans: [
      {
        id: ID(20),
        name: '60/40',
        isDefault: true,
        milestones: [
          {
            labelAr: 'عند الحجز',
            labelEn: 'On booking',
            percentage: '10',
            timing: 'on_booking',
            dueDate: null,
            constructionPct: null,
            monthsAfterHandover: null,
          },
          {
            labelAr: null,
            labelEn: 'On handover',
            percentage: '90',
            timing: 'on_handover',
            dueDate: null,
            constructionPct: null,
            monthsAfterHandover: null,
          },
        ],
      },
      { id: ID(21), name: '50/50', isDefault: false, milestones: [] },
    ],
    amenities: [{ id: ID(30), nameAr: 'مسبح', nameEn: 'Pool', icon: 'pool', categoryId: ID(31) }],
    amenityCategories: [{ id: ID(31), nameAr: 'ترفيه', nameEn: 'Leisure' }],
    units: [
      {
        note: 'Owner may accept less',
        noteVisibility: 'internal',
        unit: {
          id: ID(40),
          unitNumber: '1407',
          internalAreaSqm: '94.00',
          floorLabel: '14',
          view: 'Sea',
          priceSyp: '2180000.00',
          status: 'available',
        },
        propertyType: { nameAr: 'شقة', nameEn: 'Apartment' },
        layout: { nameAr: 'غرفة نوم واحدة', nameEn: '1 bedroom', bedrooms: 1 },
      },
      {
        note: null,
        noteVisibility: 'internal',
        unit: {
          id: ID(41),
          unitNumber: '0812',
          internalAreaSqm: '89.00',
          floorLabel: '8',
          view: null,
          priceSyp: null,
          status: 'on_request',
        },
        propertyType: { nameAr: 'شقة', nameEn: 'Apartment' },
        layout: { nameAr: 'غرفة نوم واحدة', nameEn: '1 bedroom', bedrooms: 1 },
      },
    ],
  };
}

function input(overrides: Partial<SnapshotInput> = {}): SnapshotInput {
  return {
    catalog: { id: ID(1), title: 'Marina options', clientName: 'Khalid', versionNo: 2 },
    settings,
    requestedAt: new Date('2026-10-21T10:10:00Z'),
    rate: { code: 'USD', sypPerUnit: '3.6725', effectiveDate: '2026-10-21' },
    agency: {
      nameAr: 'غولدن كي',
      nameEn: 'Golden Key',
      marketingName: 'Golden Key Realty',
      primaryColor: '#0F766E',
      secondaryColor: '#134E4A',
      phone: '+97140000000',
      email: 'office@goldenkey.example',
      website: 'https://goldenkey.example',
      address: null,
      orn: '00000',
      logoKey: 'agency-logos/logo.svg',
    },
    broker: {
      fullName: 'Omar Haddad',
      jobTitle: 'Broker',
      mobile: '+971550000000',
      whatsapp: null,
      email: 'omar@goldenkey.example',
      brn: '00000',
      photoKey: 'profile-photos/omar.jpg',
    },
    projects: [project()],
    ...overrides,
  };
}

describe('catalog snapshot policy (FR-CAT-04, FR-CAT-06, BR-11)', () => {
  it('FR-CAT-06 the snapshot matches the shared schema the PDF worker reads', () => {
    expect(() => catalogSnapshotSchema.parse(buildSnapshot(input()))).not.toThrow();
  });

  it('FR-CAT-04 FR-LOC-03 texts are in the catalog language, falling back to the other one', () => {
    const snapshot = buildSnapshot(input());
    const [first] = snapshot.projects;
    expect(first?.name).toBe('مارينا فيستا');
    expect(first?.description).toBe('Waterfront towers');
    expect(first?.paymentPlan?.milestones.map((m) => m.label)).toEqual([
      'عند الحجز',
      'On handover',
    ]);
    expect(snapshot.agency.name).toBe('غولدن كي');
  });

  it('FR-CAT-02 an internal note never enters the snapshot; a client note does', () => {
    const snapshot = buildSnapshot(input());
    expect(JSON.stringify(snapshot)).not.toContain('Owner may accept less');
    expect(snapshot.projects[0]?.note).toBe('Sea view on both units');
    expect(clientNote({ note: 'x', noteVisibility: 'internal' })).toBeNull();
    expect(clientNote({ note: 'x', noteVisibility: 'client' })).toBe('x');
  });

  it('FR-LOC-01 BR-03 prices carry the AED amount and the converted one, from the frozen rate', () => {
    const snapshot = buildSnapshot(input());
    expect(snapshot.rate).toEqual({
      currency: 'USD',
      sypPerUnit: '3.6725',
      effectiveDate: '2026-10-21',
    });
    expect(snapshot.projects[0]?.units[0]?.price).toEqual({
      syp: '2180000.00',
      converted: { currency: 'USD', amount: '593601.09' },
    });
  });

  it('FR-UNT-02 a unit on request has no price in the snapshot', () => {
    const units = buildSnapshot(input()).projects[0]?.units ?? [];
    expect(units[1]).toMatchObject({ status: 'on_request', price: null, pricePerArea: null });
  });

  it('FR-CAT-03 hidden prices leave no amount in the snapshot', () => {
    const snapshot = buildSnapshot(input({ settings: { ...settings, showPrices: false } }));
    const [first] = snapshot.projects;
    expect(first?.units.every((unit) => unit.price === null && unit.pricePerArea === null)).toBe(
      true,
    );
    expect(first?.serviceCharge).toBeNull();
    expect(first?.paymentPlan?.forUnit).toBeNull();
    expect(JSON.stringify(snapshot)).not.toContain('2180000');
  });

  it('FR-CAT-03 hidden payment plans, amenities, developer and broker contact are absent', () => {
    const snapshot = buildSnapshot(
      input({
        settings: {
          ...settings,
          showPaymentPlans: false,
          showAmenities: false,
          showDeveloper: false,
          showBrokerContact: false,
        },
      }),
    );
    const [first] = snapshot.projects;
    expect(first?.paymentPlan).toBeNull();
    expect(first?.amenities).toBeNull();
    expect(first?.developer).toBeNull();
    expect(snapshot.broker).toBeNull();
    const text = JSON.stringify(snapshot);
    for (const absent of ['Sahil', 'ساحل', 'مسبح', 'Omar Haddad', '+971550000000']) {
      expect(text).not.toContain(absent);
    }
    expect(snapshot.fileKeys).not.toContain('developer-logos/dev.png');
    expect(snapshot.fileKeys).not.toContain('profile-photos/omar.jpg');
  });

  it('BR-06 FR-PRJ-09 an upcoming project is preliminary, with its launch date', () => {
    const snapshot = buildSnapshot(
      input({ projects: [project({ stage: 'upcoming', expectedLaunchDate: '2027-03-01' })] }),
    );
    expect(snapshot.projects[0]).toMatchObject({
      isPreliminary: true,
      expectedLaunchDate: '2027-03-01',
    });
    expect(buildSnapshot(input()).projects[0]?.isPreliminary).toBe(false);
  });

  it('FR-CAT-02 the chosen plan is shown, else the default, else the first one', () => {
    const plans = [
      { id: 'a', isDefault: false },
      { id: 'b', isDefault: true },
    ];
    expect(chosenPlan(plans, 'a')?.id).toBe('a');
    expect(chosenPlan(plans, null)?.id).toBe('b');
    expect(chosenPlan(plans, 'deleted')?.id).toBe('b');
    expect(chosenPlan([{ id: 'c', isDefault: false }], null)?.id).toBe('c');
    expect(chosenPlan([], null)).toBeNull();
  });

  it('BR-02 milestone amounts are for display, each rounded, with the price as the total', () => {
    const { amounts, total } = milestoneAmounts('1000000.01', ['33.33', '66.67'], {
      areaUnit: 'sqm',
      rate: null,
    });
    expect(amounts.map((amount) => amount.syp)).toEqual(['333300.00', '666700.01']);
    expect(total.syp).toBe('1000000.01');
  });

  it('FR-CAT-04 a project shows at most three licensed pictures, all kept in fileKeys', () => {
    const snapshot = buildSnapshot(input());
    expect(snapshot.projects[0]?.images).toHaveLength(MAX_IMAGES_PER_PROJECT);
    for (const image of snapshot.projects[0]?.images ?? []) {
      expect(snapshot.fileKeys).toContain(image.key);
    }
    expect(snapshot.fileKeys).toContain('agency-logos/logo.svg');
    expect(snapshot.fileKeys).not.toContain(`project-media/${ID(4)}.png`);
  });

  it('BR-07 each project keeps its verification day (UAE) and source for the disclaimer', () => {
    expect(buildSnapshot(input()).projects[0]?.verification).toEqual({
      date: '2026-10-17',
      source: 'Developer price list',
    });
  });
});
