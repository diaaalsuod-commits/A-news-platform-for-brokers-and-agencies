import { describe, expect, it } from 'vitest';
import {
  contactLanguagesSchema,
  createAreaRequestSchema,
  createDeveloperRequestSchema,
  createProjectRequestSchema,
  createSalesContactRequestSchema,
  MEDIA_MAX_BYTES,
  MEDIA_MIME_TYPES,
  needsVerificationQuerySchema,
  salesContactListQuerySchema,
  updateAreaRequestSchema,
  updateDeveloperRequestSchema,
  updateProjectRequestSchema,
  updateSalesContactRequestSchema,
  verifyProjectRequestSchema,
} from './content.js';

const DEVELOPER_ID = '0b0f6f0e-3c58-4a8e-9d2b-0c7a6f3f1a11';

describe('developer requests', () => {
  const valid = { nameAr: 'لوميرا العقارية', nameEn: 'Lumera Estates' };

  it('FR-DAT-01 Arabic and English names are both required', () => {
    expect(createDeveloperRequestSchema.safeParse(valid).success).toBe(true);
    expect(createDeveloperRequestSchema.safeParse({ nameEn: 'Lumera' }).success).toBe(false);
    expect(createDeveloperRequestSchema.safeParse({ ...valid, nameAr: '  ' }).success).toBe(false);
  });

  it('FR-DAT-01 the website is https only; an empty optional field is cleared', () => {
    expect(
      createDeveloperRequestSchema.parse({ ...valid, website: ' https://lumera.example ' }).website,
    ).toBe('https://lumera.example');
    expect(
      createDeveloperRequestSchema.safeParse({ ...valid, website: 'http://lumera.example' })
        .success,
    ).toBe(false);
    expect(
      createDeveloperRequestSchema.parse({ ...valid, website: '', descriptionEn: '' }),
    ).toMatchObject({ website: null, descriptionEn: null });
  });

  it('FR-DAT-01 an update changes only what is sent, and may archive or restore', () => {
    expect(updateDeveloperRequestSchema.parse({ status: 'archived' })).toEqual({
      status: 'archived',
    });
    expect(updateDeveloperRequestSchema.parse({})).toEqual({});
    expect(updateDeveloperRequestSchema.safeParse({ status: 'deleted' }).success).toBe(false);
  });

  it('NFR-09 a field the client may not set is refused', () => {
    for (const extra of [{ status: 'archived' }, { logoPath: 'x.png' }, { id: DEVELOPER_ID }]) {
      expect(createDeveloperRequestSchema.safeParse({ ...valid, ...extra }).success).toBe(false);
    }
    expect(updateDeveloperRequestSchema.safeParse({ logoPath: 'x.png' }).success).toBe(false);
  });
});

describe('sales contact requests', () => {
  const valid = { developerId: DEVELOPER_ID, fullName: 'Sara Haddad', phone: '+971501234567' };

  it('FR-DAT-02 a contact needs a developer, a name and an E.164 phone', () => {
    expect(createSalesContactRequestSchema.safeParse(valid).success).toBe(true);
    for (const change of [
      { phone: '050 123 4567' },
      { fullName: '' },
      { developerId: 'x' },
      { whatsapp: '0501234567' },
      { email: 'not-an-email' },
    ]) {
      expect(
        createSalesContactRequestSchema.safeParse({ ...valid, ...change }).success,
        JSON.stringify(change),
      ).toBe(false);
    }
  });

  it('FR-DAT-02 the email is normalised, and an empty optional field is cleared', () => {
    const parsed = createSalesContactRequestSchema.parse({
      ...valid,
      email: '  Sara@Developer.Example ',
      whatsapp: '',
      title: '',
    });
    expect(parsed).toMatchObject({ email: 'sara@developer.example', whatsapp: null, title: null });
    expect(updateSalesContactRequestSchema.parse({ email: null })).toEqual({ email: null });
  });

  it('FR-DAT-02 languages are lower-case two-letter codes, at most 10, each once', () => {
    expect(contactLanguagesSchema.parse(['ar', ' EN ', 'ru'])).toEqual(['ar', 'en', 'ru']);
    for (const languages of [['arabic'], ['a'], ['ar', 'AR'], Array(11).fill('ar'), ['a1']]) {
      expect(contactLanguagesSchema.safeParse(languages).success, String(languages)).toBe(false);
    }
  });

  it('FR-DAT-02 assigned projects are ids, each once', () => {
    expect(
      createSalesContactRequestSchema.safeParse({ ...valid, projectIds: [DEVELOPER_ID] }).success,
    ).toBe(true);
    for (const projectIds of [['x'], [DEVELOPER_ID, DEVELOPER_ID]]) {
      expect(createSalesContactRequestSchema.safeParse({ ...valid, projectIds }).success).toBe(
        false,
      );
    }
  });

  it('FR-CNT-01 the list cannot be searched or filtered by phone, WhatsApp or email', () => {
    const parsed = salesContactListQuerySchema.parse({
      q: 'Sara',
      phone: '+971501234567',
      email: 'sara@developer.example',
    });
    expect(Object.keys(parsed).sort()).toEqual(['page', 'pageSize', 'q']);
  });
});

describe('area requests', () => {
  const governorate = {
    level: 'governorate',
    nameAr: 'دمشق',
    nameEn: 'Damascus',
    center: { lng: 36.29, lat: 33.51 },
  };

  it('FR-DAT-03 an area has both names and a center point', () => {
    expect(createAreaRequestSchema.safeParse(governorate).success).toBe(true);
    for (const change of [
      { nameAr: '' },
      { center: undefined },
      { center: { lng: '36.29', lat: 33.51 } },
      { center: { lng: 36.29 } },
      { center: { lng: Number.NaN, lat: 33.51 } },
      { level: 'city' },
    ]) {
      expect(
        createAreaRequestSchema.safeParse({ ...governorate, ...change }).success,
        JSON.stringify(change),
      ).toBe(false);
    }
  });

  it('FR-LOC-04 the country is never accepted from the client', () => {
    expect(createAreaRequestSchema.safeParse({ ...governorate, countryCode: 'SY' }).success).toBe(
      false,
    );
    expect(createAreaRequestSchema.safeParse({ ...governorate, country_code: 'SA' }).success).toBe(
      false,
    );
    expect(updateAreaRequestSchema.safeParse({ countryCode: 'SA' }).success).toBe(false);
  });

  it('FR-DAT-03 the level cannot be sent in an update', () => {
    expect(updateAreaRequestSchema.safeParse({ level: 'district' }).success).toBe(false);
    expect(updateAreaRequestSchema.parse({ nameEn: 'Damascus' })).toEqual({ nameEn: 'Damascus' });
  });
});

describe('project requests', () => {
  const project = {
    nameAr: 'أبراج الواحة',
    nameEn: 'Oasis Towers',
    developerId: DEVELOPER_ID,
    districtId: DEVELOPER_ID,
    location: { lng: 36.25, lat: 33.5 },
    stage: 'under_construction',
    ownershipType: 'green_title_deed',
  };

  it('FR-DAT-04 a new project names its developer, district, location, stage and ownership', () => {
    expect(createProjectRequestSchema.safeParse(project).success).toBe(true);
    for (const key of Object.keys(project)) {
      const without = { ...project, [key]: undefined };
      expect(createProjectRequestSchema.safeParse(without).success, key).toBe(false);
    }
  });

  it('FR-DAT-04 the status is never sent: a new project is a draft', () => {
    expect(createProjectRequestSchema.safeParse({ ...project, status: 'draft' }).success).toBe(
      false,
    );
    expect(updateProjectRequestSchema.safeParse({ status: 'published' }).success).toBe(false);
  });

  it('BR-05 the expected handover is a quarter and a year together', () => {
    const handover = (expectedHandover: unknown) =>
      createProjectRequestSchema.safeParse({ ...project, expectedHandover }).success;
    expect(handover({ quarter: 4, year: 2029 })).toBe(true);
    expect(handover(null)).toBe(true);
    expect(handover({ quarter: 4 })).toBe(false);
    expect(handover({ quarter: 0, year: 2029 })).toBe(false);
    expect(handover({ quarter: 4, year: 2029, month: 11 })).toBe(false);
  });

  it('FR-DAT-04 the service charge is a decimal string with at most two decimals, never a number', () => {
    const charge = (serviceChargeSypPerSqm: unknown) =>
      createProjectRequestSchema.safeParse({ ...project, serviceChargeSypPerSqm }).success;
    expect(charge('18.50')).toBe(true);
    expect(charge('12345678.99')).toBe(true);
    expect(charge(18.5)).toBe(false);
    expect(charge('18.505')).toBe(false);
    expect(charge('123456789')).toBe(false);
    expect(charge('-1')).toBe(false);
  });

  it('FR-DAT-04 Q3 any valid WGS 84 point is accepted; Syria is checked when publishing', () => {
    const at = (location: unknown) =>
      createProjectRequestSchema.safeParse({ ...project, location }).success;
    expect(at({ lng: 44.37, lat: 33.32 })).toBe(true);
    expect(at({ lng: 180.1, lat: 0 })).toBe(false);
    expect(at({ lng: 0, lat: 90.1 })).toBe(false);
  });

  it('FR-DAT-10 a verification needs a date and a source; needs-verification never lists archived', () => {
    expect(
      verifyProjectRequestSchema.safeParse({ date: '2026-11-01', source: 'Call' }).success,
    ).toBe(true);
    expect(verifyProjectRequestSchema.safeParse({ date: '2026-11-01', source: ' ' }).success).toBe(
      false,
    );
    expect(verifyProjectRequestSchema.safeParse({ source: 'Call' }).success).toBe(false);
    expect(needsVerificationQuerySchema.safeParse({ status: 'archived' }).success).toBe(false);
  });
});

describe('media file types (FR-DAT-06)', () => {
  it('FR-DAT-06 images are JPEG, PNG or WebP; plans and brochures PDF; videos MP4', () => {
    expect(MEDIA_MIME_TYPES).toEqual({
      image: ['image/jpeg', 'image/png', 'image/webp'],
      floor_plan: ['application/pdf'],
      brochure: ['application/pdf'],
      master_plan: ['application/pdf'],
      video: ['video/mp4'],
    });
    expect(Object.keys(MEDIA_MIME_TYPES).sort()).toEqual(Object.keys(MEDIA_MAX_BYTES).sort());
  });
});
