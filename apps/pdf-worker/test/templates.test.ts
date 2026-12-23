import { messages } from '@reih/i18n';
import { describe, expect, it } from 'vitest';
import { catalogHtml, MAP_ATTRIBUTION, type PageAssets } from '../src/render/templates.js';
import { arabicSnapshot, englishSnapshot, snapshotProject } from './fixtures.js';

const assets: PageAssets = {
  file: (key) => `/files/${key}`,
  fontFaces: '@font-face { font-family: "IBM Plex Sans Arabic"; }',
  maps: {
    moduleUrl: '/vendor/maplibre-gl.mjs',
    cssUrl: '/vendor/maplibre-gl.css',
    style: 'https://tiles.example/style',
  },
};
const ar = messages.ar.catalogPdf;
const en = messages.en.catalogPdf;

/** The visible text of the page: tags, the style and the scripts removed. */
function textOf(html: string): string {
  return (
    html
      .replace(/<style>[\s\S]*?<\/style>/g, ' ')
      .replace(/<script[\s\S]*?<\/script>/g, ' ')
      // An isolate is inside its sentence: it adds no space.
      .replace(/<\/?bdi[^>]*>/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
  );
}

describe('catalog page (FR-CAT-04)', () => {
  it('FR-CAT-04 NFR-06 an Arabic catalog is right to left with the Arabic font; an English one left to right', () => {
    const arabic = catalogHtml(arabicSnapshot(), assets);
    expect(arabic).toContain('<html lang="ar" dir="rtl">');
    expect(arabic).toContain("html[lang='ar'] { font-family: 'IBM Plex Sans Arabic'");
    expect(arabic).toContain(assets.fontFaces);
    expect(catalogHtml(englishSnapshot(), assets)).toContain('<html lang="en" dir="ltr">');
  });

  it('FR-CAT-04 a cover, one section per project and a contact page with the disclaimer', () => {
    const html = catalogHtml(arabicSnapshot(), assets);
    expect(html.match(/<section class="page cover">/g)).toHaveLength(1);
    expect(html.match(/<section class="page project"/g)).toHaveLength(2);
    expect(html.match(/<section class="page contact">/g)).toHaveLength(1);
    const text = textOf(html);
    for (const shown of [
      'خيارات المارينا والخور',
      'خالد منصور',
      'Golden Key Realty',
      'عمر حداد',
      'مارينا فيستا ريزيدنسز',
      'كريكلاين غاردنز',
      ar.selectedUnits,
      ar.paymentPlan,
      ar.amenities,
      ar.disclaimerTitle,
      MAP_ATTRIBUTION,
    ]) {
      expect(text, shown).toContain(shown);
    }
  });

  it('NFR-06 numbers, amounts and Latin tokens inside Arabic text are isolated left to right', () => {
    const html = catalogHtml(arabicSnapshot(), assets);
    expect(html).toContain('<bdi dir="ltr">2,180,000</bdi> ل.س');
    expect(html).toContain('<bdi dir="ltr">1407</bdi>');
    expect(html).toContain('<bdi dir="ltr">omar@goldenkey.example</bdi>');
    expect(html).toContain('<bdi dir="ltr">94</bdi> م²');
    expect(textOf(html)).toContain('17 تشرين الأول 2026');
  });

  it('BR-06 FR-PRJ-09 an upcoming project carries Preliminary and its expected launch date', () => {
    const html = catalogHtml(arabicSnapshot(), assets);
    const sections = html.split('<section class="page project"');
    expect(sections[1]).not.toContain(ar.preliminary);
    expect(sections[2]).toContain(`<span class="badge preliminary">${ar.preliminary}</span>`);
    expect(textOf(sections[2] ?? '')).toContain(`${ar.expectedLaunch}: 1 آذار 2027`);
    expect(textOf(html)).toContain(ar.disclaimerPreliminary);
    const english = textOf(catalogHtml(englishSnapshot(), assets));
    expect(english).toContain(`Creekline Gardens ${en.preliminary}`);
  });

  it('FR-CAT-03 hidden sections are absent: prices, plans, amenities, developer, broker contact', () => {
    const full = arabicSnapshot();
    const hidden = arabicSnapshot({
      show: {
        prices: false,
        paymentPlans: false,
        amenities: false,
        developer: false,
        brokerContact: false,
      },
      broker: null,
      projects: full.projects.map((project) => ({
        ...project,
        developer: null,
        serviceCharge: null,
        paymentPlan: null,
        amenities: null,
        units: project.units.map((unit) => ({ ...unit, price: null, pricePerArea: null })),
      })),
    });
    const text = textOf(catalogHtml(hidden, assets));
    for (const absent of [
      ar.paymentPlan,
      ar.amenities,
      'مسبح',
      'ساحل للتطوير',
      'عمر حداد',
      'omar@goldenkey.example',
      '+963950000000',
      ar.columns.price,
      '2,180,000',
      ar.serviceCharge,
    ]) {
      expect(text, absent).not.toContain(absent);
    }
  });

  it('FR-CAT-02 a client note is printed; an internal note cannot be, the snapshot has no place for it', () => {
    const snapshot = arabicSnapshot();
    const withInternal = {
      ...snapshot,
      projects: snapshot.projects.map((project) => ({ ...project, internalNote: 'سرّي للوسيط' })),
    };
    const html = catalogHtml(withInternal, assets);
    expect(textOf(html)).toContain('الوحدتان تطلّان على المارينا');
    expect(html).not.toContain('سرّي للوسيط');
  });

  it('FR-ADM-05 the disclaimer names the rate used and its date; an SYP catalog names none', () => {
    expect(textOf(catalogHtml(arabicSnapshot(), assets))).not.toContain('3.6725');
    const eur = englishSnapshot();
    eur.rate = { currency: 'EUR', sypPerUnit: '3.6725', effectiveDate: '2026-10-21' };
    const text = textOf(catalogHtml(eur, assets));
    expect(text).toMatch(/3\.6725 SYP per EUR\s*, the rate of 21 October 2026/);
    expect(text).toContain(
      'Marina Vista Residences 17 October 2026, Creekline Gardens 14 October 2026',
    );
  });

  it('FR-CAT-04 FR-ADM-05 the disclaimer page shows each verification date and the rate used, in Arabic and English', () => {
    const rate = { currency: 'EUR', sypPerUnit: '3.6725', effectiveDate: '2026-10-21' };
    const contactPage = (html: string) =>
      textOf(html.split('<section class="page contact">')[1] ?? '');

    const arabic = contactPage(catalogHtml(arabicSnapshot({ rate }), assets));
    expect(arabic).toContain(ar.disclaimerTitle);
    expect(arabic).toContain(
      `${ar.disclaimerVerified} مارينا فيستا ريزيدنسز 17 تشرين الأول 2026، كريكلاين غاردنز 14 تشرين الأول 2026.`,
    );
    // NFR-06: without its own isolate the day would join a name in Latin letters before it.
    expect(catalogHtml(arabicSnapshot({ rate }), assets)).toContain(
      '<bdi>مارينا فيستا ريزيدنسز</bdi> <bdi>17 تشرين الأول 2026</bdi>',
    );
    expect(arabic).toMatch(/سعر صرف 3\.6725 ل.س لكل EUR بتاريخ 21 تشرين الأول 2026\./);

    const english = contactPage(catalogHtml({ ...englishSnapshot(), rate }, assets));
    expect(english).toContain(en.disclaimerTitle);
    expect(english).toContain(
      `${en.disclaimerVerified.replace("'", '&#39;')} Marina Vista Residences 17 October 2026, Creekline Gardens 14 October 2026.`,
    );
    expect(english).toMatch(/3\.6725 SYP per EUR\s*, the rate of 21 October 2026\./);
  });

  it('NFR-08 every value from the snapshot is escaped, so a name cannot add markup or script', () => {
    const snapshot = englishSnapshot();
    snapshot.catalog.title = '<script>alert(1)</script>';
    snapshot.projects[0] = snapshotProject({
      name: '<img src=x onerror=alert(1)>',
      note: '"><b>x</b>',
    });
    snapshot.agency.primaryColor = 'red;}body{display:none';
    const html = catalogHtml(snapshot, assets);
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('display:none');
  });

  it('FR-CAT-04 each project has a location map, and the map data cannot close its script', () => {
    const snapshot = englishSnapshot();
    const html = catalogHtml(snapshot, {
      ...assets,
      maps: { ...assets.maps, style: { name: '</script><b>' } },
    });
    expect(html).toContain('id="map-0"');
    expect(html).toContain('id="map-1"');
    expect(html).toContain('[36.2457,33.5022]');
    expect(html).not.toContain('</script><b>');
  });
});

describe('payment plan table (P7.3h)', () => {
  /** The plan table of the first project, and its rows. */
  const planOf = (html: string) => {
    const table = html.split('<table class="plan">')[1]?.split('</table>')[0] ?? '';
    return { table, rows: table.split('<tr').slice(1) };
  };

  it('FR-CAT-04 a milestone whose label already says when is printed once, not again as its timing', () => {
    const { table, rows } = planOf(catalogHtml(arabicSnapshot(), assets));
    // "عند الحجز" is both the label and the on_booking timing: one cell, once.
    expect(textOf(table).split(ar.timing.on_booking).length - 1).toBe(1);
    expect(textOf(table).split(ar.timing.on_handover).length - 1).toBe(1);
    // Label, percentage and amount: three cells a row, the total row too.
    for (const row of rows) expect(row.match(/<td/g)).toHaveLength(3);
  });

  it('FR-CAT-04 a timing that adds something (a date) stays, under its label', () => {
    const snapshot = englishSnapshot();
    const project = snapshot.projects[0]!;
    project.paymentPlan = {
      ...project.paymentPlan!,
      milestones: [
        { ...project.paymentPlan!.milestones[0]!, label: 'On booking' },
        {
          ...project.paymentPlan!.milestones[1]!,
          label: 'Second payment',
          timing: 'on_date',
          dueDate: '2027-06-30',
        },
      ],
    };
    const text = textOf(planOf(catalogHtml(snapshot, assets)).table);
    expect(text.split('On booking').length - 1).toBe(1);
    expect(text).toContain('Second payment');
    expect(text).toContain(en.timing.on_date.replace('{date}', '30 June 2027'));
  });
});

describe('agency name on the cover (P7.3h)', () => {
  const coverText = (html: string) =>
    textOf(html.split('<section class="page cover">')[1]?.split('</section>')[0] ?? '');
  const count = (text: string, part: string) => text.split(part).length - 1;

  it('FR-AGY-01 FR-CAT-04 the same legal and marketing name is printed once, with or without a logo', () => {
    const withLogo = englishSnapshot();
    expect(withLogo.agency.name).toBe(withLogo.agency.marketingName);
    expect(count(coverText(catalogHtml(withLogo, assets)), 'Golden Key Realty')).toBe(1);
    const noLogo = { ...withLogo, agency: { ...withLogo.agency, logoKey: null } };
    const html = catalogHtml(noLogo, assets);
    expect(count(coverText(html), 'Golden Key Realty')).toBe(1);
    expect(html).not.toContain('logo-text');
  });

  it('FR-AGY-01 FR-CAT-04 a different legal name is printed once under the marketing name', () => {
    const snapshot = arabicSnapshot({
      agency: { ...arabicSnapshot().agency, logoKey: null },
    });
    const text = coverText(catalogHtml(snapshot, assets));
    expect(count(text, 'Golden Key Realty')).toBe(1);
    expect(count(text, 'غولدن كي العقارية')).toBe(1);
  });
});

describe('percentages in the payment plan (P7.3h)', () => {
  it('NFR-06 FR-CAT-04 a plan stored as "60.00" and "12.50" prints 60% and 12.5%, in Arabic and English', () => {
    for (const base of [arabicSnapshot(), englishSnapshot()]) {
      const project = base.projects[0]!;
      const plan = project.paymentPlan!;
      project.paymentPlan = {
        ...plan,
        milestones: [
          { ...plan.milestones[0]!, percentage: '60.00' },
          { ...plan.milestones[1]!, percentage: '12.50' },
        ],
      };
      const table = catalogHtml(base, assets).split('<table class="plan">')[1] ?? '';
      expect(table).toContain('<bdi dir="ltr">60%</bdi>');
      expect(table).toContain('<bdi dir="ltr">12.5%</bdi>');
      expect(table).toContain('<bdi dir="ltr">100%</bdi>');
      expect(table).not.toMatch(/\d\.\d*0%/);
    }
  });
});
