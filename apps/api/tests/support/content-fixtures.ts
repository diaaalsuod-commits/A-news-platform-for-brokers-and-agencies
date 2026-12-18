import { randomUUID } from 'node:crypto';
import type { useIdentityApp } from './identity-app.js';

type App = ReturnType<typeof useIdentityApp>;

/**
 * Rows the content tests need, written straight to the test database: those whose endpoint does
 * not exist yet, and those a test needs in a state the API would refuse to create.
 */
export function contentFixtures(h: App) {
  const tag = () => randomUUID().slice(0, 8);

  async function developer(status: 'active' | 'archived' = 'active'): Promise<string> {
    const id = randomUUID();
    await h.db.query(
      'INSERT INTO developers (id, name_ar, name_en, status) VALUES ($1, $2, $3, $4)',
      [id, `مطوّر ${tag()}`, `Fixture Developer ${tag()}`, status],
    );
    return id;
  }

  async function governorate(): Promise<string> {
    const id = randomUUID();
    await h.db.query(
      `INSERT INTO areas (id, level, name_ar, name_en, center)
       VALUES ($1, 'governorate', $2, $3, ST_SetSRID(ST_MakePoint(55.27, 25.2), 4326)::geography)`,
      [id, `محافظة ${tag()}`, `Fixture Governorate ${tag()}`],
    );
    return id;
  }

  async function district(parentId: string): Promise<string> {
    const id = randomUUID();
    await h.db.query(
      `INSERT INTO areas (id, parent_id, level, name_ar, name_en, center)
       VALUES ($1, $2, 'district', $3, $4,
         ST_SetSRID(ST_MakePoint(55.14, 25.08), 4326)::geography)`,
      [id, parentId, `منطقة ${tag()}`, `Fixture District ${tag()}`],
    );
    return id;
  }

  async function project(input: {
    developerId: string;
    districtId: string;
    createdBy: string;
    status?: 'draft' | 'published' | 'archived';
    stage?: 'upcoming' | 'under_construction' | 'ready';
    location?: { lng: number; lat: number };
    nameEn?: string;
    nameAr?: string;
    handover?: { quarter: number; year: number } | null;
    actualHandoverDate?: string | null;
    expectedLaunchDate?: string | null;
    /** The last verification (FR-PRJ-03), which a published project has in real data. */
    verifiedAt?: Date | null;
    verificationSource?: string;
    description?: { ar: string | null; en: string | null };
    serviceChargeSypSqm?: string | null;
    amenityIds?: string[];
  }): Promise<string> {
    const id = randomUUID();
    const { lng, lat } = input.location ?? { lng: 55.14, lat: 25.08 };
    await h.db.query(
      `INSERT INTO projects (id, developer_id, district_id, name_ar, name_en, location, stage,
         ownership_type, status, created_by, updated_by, handover_quarter, handover_year,
         actual_handover_date, expected_launch_date, last_verified_at, last_verification_source,
         description_ar, description_en, service_charge_syp_sqm)
       VALUES ($1, $2, $3, $4, $5, ST_SetSRID(ST_MakePoint($8, $9), 4326)::geography, $10,
         'green_title_deed', $6, $7, $7, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
      [
        id,
        input.developerId,
        input.districtId,
        input.nameAr ?? `مشروع ${tag()}`,
        input.nameEn ?? `Fixture Project ${tag()}`,
        input.status ?? 'published',
        input.createdBy,
        lng,
        lat,
        input.stage ?? 'under_construction',
        input.handover?.quarter ?? null,
        input.handover?.year ?? null,
        input.actualHandoverDate ?? null,
        input.expectedLaunchDate ?? null,
        input.verifiedAt ?? null,
        input.verifiedAt ? (input.verificationSource ?? 'Fixture price list') : null,
        input.description?.ar ?? null,
        input.description?.en ?? null,
        input.serviceChargeSypSqm ?? null,
      ],
    );
    for (const amenityId of input.amenityIds ?? []) {
      await h.db.query('INSERT INTO project_amenities (project_id, amenity_id) VALUES ($1, $2)', [
        id,
        amenityId,
      ]);
    }
    return id;
  }

  /** A unit written straight to the table (no history row: only an update writes one). */
  async function unit(
    projectId: string,
    input: {
      propertyTypeId: string;
      layoutId: string;
      status?: 'available' | 'reserved' | 'sold' | 'on_request';
      priceSyp?: string | null;
      internalAreaSqm?: string;
      unitNumber?: string;
      totalAreaSqm?: string | null;
      floor?: { label: string; sortKey: number } | null;
      view?: string | null;
      bathrooms?: number | null;
      unitLevelId?: string | null;
      furnishingTypeId?: string | null;
      tagIds?: string[];
    },
  ): Promise<string> {
    const id = randomUUID();
    await h.db.query(
      `INSERT INTO units (id, project_id, unit_number, property_type_id, layout_id,
         internal_area_sqm, price_syp, status, total_area_sqm, floor_label, floor_sort_key, view,
         bathrooms, unit_level_id, furnishing_type_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        id,
        projectId,
        input.unitNumber ?? `U-${tag()}`,
        input.propertyTypeId,
        input.layoutId,
        input.internalAreaSqm ?? '80.00',
        input.priceSyp === undefined ? '1000000.00' : input.priceSyp,
        input.status ?? 'available',
        input.totalAreaSqm ?? null,
        input.floor?.label ?? null,
        input.floor?.sortKey ?? null,
        input.view ?? null,
        input.bathrooms ?? null,
        input.unitLevelId ?? null,
        input.furnishingTypeId ?? null,
      ],
    );
    for (const tagId of input.tagIds ?? []) {
      await h.db.query('INSERT INTO unit_tag_links (unit_id, unit_tag_id) VALUES ($1, $2)', [
        id,
        tagId,
      ]);
    }
    return id;
  }

  /** An active amenity in a new active category (admin's reference data, FR-ADM-04). */
  async function amenity(): Promise<string> {
    const categoryId = randomUUID();
    const id = randomUUID();
    await h.db.query('INSERT INTO amenity_categories (id, name_ar, name_en) VALUES ($1, $2, $3)', [
      categoryId,
      `فئة ${tag()}`,
      `Fixture Category ${tag()}`,
    ]);
    await h.db.query(
      'INSERT INTO amenities (id, category_id, name_ar, name_en) VALUES ($1, $2, $3, $4)',
      [id, categoryId, `مرفق ${tag()}`, `Fixture Amenity ${tag()}`],
    );
    return id;
  }

  /**
   * A media row with no file on disk, licensed unless told otherwise: what publishing counts
   * (FR-DAT-05, BR-14) before the media endpoints exist, and rows the API would refuse.
   */
  async function media(
    projectId: string,
    uploadedBy: string,
    options: {
      type?: 'image' | 'floor_plan' | 'brochure' | 'master_plan' | 'video';
      sourceNote?: string;
      licenseNote?: string;
      displayOrder?: number;
      title?: string;
      unitId?: string | null;
      /** The stored key, for a file the test put on disk. */
      key?: string;
    } = {},
  ): Promise<string> {
    const id = randomUUID();
    const type = options.type ?? 'image';
    await h.db.query(
      `INSERT INTO media_files (id, project_id, type, title, file_path, mime_type, size_bytes,
         display_order, source_note, license_note, uploaded_by, unit_id)
       VALUES ($1, $2, $3, $4, $5, $6, 100, $7, $8, $9, $10, $11)`,
      [
        id,
        projectId,
        type,
        options.title ?? `Fixture ${type} ${tag()}`,
        options.key ??
          `project-media/${id}.${type === 'image' ? 'png' : type === 'video' ? 'mp4' : 'pdf'}`,
        type === 'image' ? 'image/png' : type === 'video' ? 'video/mp4' : 'application/pdf',
        options.displayOrder ?? 0,
        options.sourceNote ?? 'Own photography',
        options.licenseNote ?? 'Owned by the REIH team',
        uploadedBy,
        options.unitId ?? null,
      ],
    );
    return id;
  }

  /** A payment plan whose milestones total 100% (BR-02), in one statement as the trigger wants. */
  async function paymentPlan(
    projectId: string,
    input: { name: string; isDefault?: boolean; createdAt?: Date; percentages?: string[] },
  ): Promise<string> {
    const id = randomUUID();
    await h.db.query(
      `WITH plan AS (INSERT INTO payment_plans (id, project_id, name, is_default, created_at)
         VALUES ($1, $2, $3, $4, $5) RETURNING id)
       INSERT INTO payment_plan_milestones (plan_id, seq, label_en, label_ar, percentage, timing)
       SELECT plan.id, m.seq, 'Milestone ' || m.seq, 'دفعة ' || m.seq, m.percentage, 'on_booking'
       FROM plan, unnest($6::numeric[]) WITH ORDINALITY AS m (percentage, seq)`,
      [
        id,
        projectId,
        input.name,
        input.isDefault ?? false,
        input.createdAt ?? new Date(),
        input.percentages ?? ['20', '80'],
      ],
    );
    return id;
  }

  /** A sales contact of the developer, assigned to these projects. */
  async function salesContact(
    developerId: string,
    input: {
      fullName: string;
      phone: string;
      whatsapp?: string | null;
      email?: string | null;
      isActive?: boolean;
      languages?: string[];
      projectIds?: string[];
    },
  ): Promise<string> {
    const id = randomUUID();
    await h.db.query(
      `INSERT INTO sales_contacts (id, developer_id, full_name, title, phone, whatsapp, email,
         languages, is_active)
       VALUES ($1, $2, $3, 'Sales Manager', $4, $5, $6, $7, $8)`,
      [
        id,
        developerId,
        input.fullName,
        input.phone,
        input.whatsapp ?? null,
        input.email ?? null,
        input.languages ?? ['Arabic', 'English'],
        input.isActive ?? true,
      ],
    );
    for (const projectId of input.projectIds ?? []) {
      await h.db.query(
        'INSERT INTO project_sales_contacts (project_id, sales_contact_id) VALUES ($1, $2)',
        [projectId, id],
      );
    }
    return id;
  }

  /**
   * An item of one of admin's unit reference lists (FR-ADM-04), active unless told otherwise. A
   * layout gets one bedroom.
   */
  async function reference(
    table: 'property_types' | 'layouts' | 'unit_levels' | 'furnishing_types' | 'unit_tags',
    isActive = true,
  ): Promise<string> {
    const id = randomUUID();
    const code = `fx_${tag()}`;
    if (table === 'layouts') {
      await h.db.query(
        `INSERT INTO layouts (id, code, bedrooms, name_ar, name_en, is_active)
         VALUES ($1, $2, 1, $3, $4, $5)`,
        [id, code, `تصميم ${code}`, `Fixture layout ${code}`, isActive],
      );
    } else {
      await h.db.query(
        `INSERT INTO ${table} (id, code, name_ar, name_en, is_active) VALUES ($1, $2, $3, $4, $5)`,
        [id, code, `عنصر ${code}`, `Fixture ${code}`, isActive],
      );
    }
    return id;
  }

  return {
    developer,
    governorate,
    district,
    project,
    unit,
    amenity,
    media,
    reference,
    paymentPlan,
    salesContact,
  };
}
