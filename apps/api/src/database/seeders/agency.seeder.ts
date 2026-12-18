import { fictionalPhone, seedId, type SeedDb } from './seed-helpers.js';
import { agencies, agencyBranding } from '../../models/agency/agency.model.js';

/** D-02: fictional demo agencies, made up for REIH. No logos (FR-AGY-01 lets the admin add one). */
const DEMO_AGENCIES = [
  {
    slug: 'sandline',
    nameEn: 'Sandline Realty (Demo)',
    nameAr: 'ساندلاين العقارية (تجريبي)',
    commercialRegistrationNo: 'DEMO-CR-0001',
    contactEmail: 'office@sandline.reih-demo.test',
    contactPhone: fictionalPhone(21),
    branding: {
      marketingName: 'Sandline Realty',
      primaryColor: '#0E4D64',
      secondaryColor: '#E0A458',
      phone: fictionalPhone(21),
      email: 'sales@sandline.reih-demo.test',
      website: 'https://sandline.reih-demo.test',
      address: 'Office 12, Demo Building, Mezzeh, Damascus (fictional)',
      officeLicenseNo: 'DEMO-OL-0001',
    },
  },
  {
    slug: 'barada-key',
    nameEn: 'Barada Key Homes (Demo)',
    nameAr: 'مفتاح بردى للمنازل (تجريبي)',
    commercialRegistrationNo: 'DEMO-CR-0002',
    contactEmail: 'office@barada-key.reih-demo.test',
    contactPhone: fictionalPhone(22),
    branding: {
      marketingName: 'Barada Key Homes',
      primaryColor: '#2E294E',
      secondaryColor: '#1B998B',
      phone: fictionalPhone(22),
      email: 'hello@barada-key.reih-demo.test',
      website: 'https://barada-key.reih-demo.test',
      address: 'Office 7, Example Street, Jaramana, Rural Damascus (fictional)',
      officeLicenseNo: 'DEMO-OL-0002',
    },
  },
] as const;

export interface DemoAgency {
  id: string;
  slug: string;
  name: string;
}

/**
 * db:seed:demo: two fictional agencies with branding and no logo. Deterministic ids and ON CONFLICT
 * DO NOTHING, so a second run changes nothing and never overwrites an admin's later edit.
 */
export async function seedDemoAgencies(db: SeedDb, createdBy: string): Promise<DemoAgency[]> {
  const seeded = DEMO_AGENCIES.map((agency) => ({ ...agency, id: seedId('agency', agency.slug) }));
  await db.transaction(async (tx) => {
    await tx
      .insert(agencies)
      .values(
        seeded.map(
          ({ id, nameEn, nameAr, commercialRegistrationNo, contactEmail, contactPhone }) => ({
            id,
            nameEn,
            nameAr,
            commercialRegistrationNo,
            contactEmail,
            contactPhone,
            createdBy,
          }),
        ),
      )
      .onConflictDoNothing();
    await tx
      .insert(agencyBranding)
      .values(seeded.map(({ id, branding }) => ({ agencyId: id, ...branding })))
      .onConflictDoNothing();
  });
  return seeded.map(({ id, slug, nameEn }) => ({ id, slug, name: nameEn }));
}
