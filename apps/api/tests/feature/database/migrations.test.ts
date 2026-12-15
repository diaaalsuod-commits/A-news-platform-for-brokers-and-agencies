import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = join(import.meta.dirname, '../../../src/database/migrations');

describe('migration files', () => {
  // drizzle-kit quotes custom types, and PostgreSQL has no type named "geography(Point,4326)".
  // After pnpm db:generate, remove the quotes from the new migration before it is applied.
  it('do not quote a geography type', () => {
    const files = readdirSync(MIGRATIONS).filter((file) => file.endsWith('.sql'));
    expect(files.length).toBeGreaterThan(0);

    const offenders = files.filter((file) =>
      readFileSync(join(MIGRATIONS, file), 'utf8').includes('"geography('),
    );
    expect(offenders).toEqual([]);
  });

  // An amenity or a unit tag in use must refuse deletion instead of silently losing its links.
  it('FR-ADM-04 migration 0003 makes the amenity and unit tag links restrict a delete', () => {
    const sql = readFileSync(join(MIGRATIONS, '0003_reference_restrict.sql'), 'utf8');
    expect(sql).toMatch(/"project_amenities_amenity_id_fk"[^;]*ON DELETE restrict/);
    expect(sql).toMatch(/"unit_tag_links_unit_tag_id_fk"[^;]*ON DELETE restrict/);
  });

  // Q8 of P4.3: a deleted plan leaves the broker's item with no plan; a unit in a catalog stays.
  it('FR-CAT-02 migration 0004 sets a deleted plan to null and restricts deleting a catalog unit', () => {
    const sql = readFileSync(join(MIGRATIONS, '0004_catalog_items_fk.sql'), 'utf8');
    expect(sql).toMatch(/"catalog_items_payment_plan_id_fk"[^;]*ON DELETE set null/);
    expect(sql).toMatch(/"catalog_items_unit_id_fk"[^;]*ON DELETE restrict/);
  });
});
