import type { CatalogSnapshot } from '@reih/contracts';

// Fictional catalogs (D-02) for the worker's tests: names, numbers and pictures are made up.

export const IMAGE_KEY = 'project-media/0b8a9c1e-1d2f-4a3b-8c4d-5e6f7a8b9c0d.png';
export const LOGO_KEY = 'agency-logos/1c9b0d2f-2e3a-4b4c-9d5e-6f7a8b9c0d1e.png';

type Project = CatalogSnapshot['projects'][number];

export function snapshotProject(overrides: Partial<Project> = {}): Project {
  return {
    id: '2d0c1e3a-3f4b-4c5d-8e6f-7a8b9c0d1e2f',
    name: 'مارينا فيستا ريزيدنسز',
    description: 'أبراج على الواجهة البحرية',
    developer: { name: 'ساحل للتطوير', logoKey: null },
    community: 'دبي مارينا',
    location: { lng: 55.1403, lat: 25.0805 },
    stage: 'under_construction',
    isPreliminary: false,
    expectedLaunchDate: null,
    expectedHandover: { quarter: 4, year: 2027 },
    ownershipType: 'freehold',
    leaseTermYears: null,
    serviceCharge: { aed: '18.5', converted: null },
    verification: { date: '2026-10-17', source: 'Price list' },
    images: [{ key: IMAGE_KEY, title: 'صورة المشروع' }],
    paymentPlan: {
      name: '60/40',
      milestones: [
        {
          label: 'عند الحجز',
          percentage: '10',
          timing: 'on_booking',
          dueDate: null,
          constructionPct: null,
          monthsAfterHandover: null,
        },
        {
          label: 'عند التسليم',
          percentage: '90',
          timing: 'on_handover',
          dueDate: null,
          constructionPct: null,
          monthsAfterHandover: null,
        },
      ],
      forUnit: {
        unitNumber: '1407',
        amounts: [
          { aed: '218000.00', converted: null },
          { aed: '1962000.00', converted: null },
        ],
        total: { aed: '2180000.00', converted: null },
      },
    },
    amenities: [{ name: 'ترفيه', items: [{ name: 'مسبح', icon: 'pool' }] }],
    note: 'الوحدتان تطلّان على المارينا',
    units: [
      {
        id: '3e1d2f4b-4a5c-4d6e-9f7a-8b9c0d1e2f3a',
        unitNumber: '1407',
        propertyType: 'شقة',
        layout: 'غرفة نوم واحدة',
        bedrooms: 1,
        size: '94.00',
        floorLabel: '14',
        view: 'البحر',
        status: 'available',
        price: { aed: '2180000.00', converted: null },
        pricePerArea: { aed: '23191.49', converted: null },
        note: null,
      },
    ],
    ...overrides,
  };
}

export function arabicSnapshot(overrides: Partial<CatalogSnapshot> = {}): CatalogSnapshot {
  return {
    schemaVersion: 1,
    catalog: {
      id: '4f2e3a5c-5b6d-4e7f-8a8b-9c0d1e2f3a4b',
      title: 'خيارات المارينا والخور',
      clientName: 'خالد منصور',
      versionNo: 1,
    },
    requestedAt: '2026-10-21T10:10:00.000Z',
    language: 'ar',
    areaUnit: 'sqm',
    rate: null,
    show: {
      prices: true,
      paymentPlans: true,
      amenities: true,
      developer: true,
      brokerContact: true,
    },
    agency: {
      name: 'غولدن كي العقارية',
      marketingName: 'Golden Key Realty',
      primaryColor: '#0F766E',
      secondaryColor: '#134E4A',
      phone: '+97140000000',
      email: 'office@goldenkey.example',
      website: 'https://goldenkey.example',
      address: 'برج الأعمال، الخليج التجاري، دبي',
      orn: '00000',
      logoKey: LOGO_KEY,
    },
    broker: {
      fullName: 'عمر حداد',
      jobTitle: 'وسيط عقاري',
      mobile: '+971550000000',
      whatsapp: '+971550000000',
      email: 'omar@goldenkey.example',
      brn: '00000',
      photoKey: null,
    },
    projects: [
      snapshotProject(),
      snapshotProject({
        id: '5a3f4b6d-6c7e-4f8a-9b9c-0d1e2f3a4b5c',
        name: 'كريكلاين غاردنز',
        community: 'خور دبي',
        location: { lng: 55.3132, lat: 25.2285 },
        stage: 'upcoming',
        isPreliminary: true,
        expectedLaunchDate: '2027-03-01',
        note: null,
        verification: { date: '2026-10-14', source: 'Price list' },
      }),
    ],
    fileKeys: [LOGO_KEY, IMAGE_KEY].sort(),
    ...overrides,
  };
}

export function englishSnapshot(): CatalogSnapshot {
  const base = arabicSnapshot();
  return {
    ...base,
    language: 'en',
    catalog: { ...base.catalog, title: 'Marina and Creek options', clientName: 'Khalid Mansour' },
    agency: {
      ...base.agency,
      name: 'Golden Key Realty',
      address: 'Business Tower, Business Bay, Dubai',
    },
    broker: base.broker && { ...base.broker, fullName: 'Omar Haddad', jobTitle: 'Broker' },
    projects: base.projects.map((project, index) => ({
      ...project,
      name: index === 0 ? 'Marina Vista Residences' : 'Creekline Gardens',
      description: 'Waterfront towers',
      developer: { name: 'Sahil Developments', logoKey: null },
      community: index === 0 ? 'Dubai Marina' : 'Dubai Creek',
      note: index === 0 ? 'Both units look over the marina' : null,
      amenities: [{ name: 'Leisure', items: [{ name: 'Pool', icon: 'pool' }] }],
      units: project.units.map((unit) => ({
        ...unit,
        propertyType: 'Apartment',
        layout: '1 bedroom',
        view: 'Sea',
      })),
      paymentPlan: project.paymentPlan && {
        ...project.paymentPlan,
        milestones: project.paymentPlan.milestones.map((milestone, n) => ({
          ...milestone,
          label: n === 0 ? 'On booking' : 'On handover',
        })),
      },
    })),
  };
}
