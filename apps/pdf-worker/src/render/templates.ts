import type { CatalogSnapshot, LangCode } from '@reih/contracts';
import { localeDirection, messages } from '@reih/i18n';
import { DARK_TEXT, LARGE_TEXT, readableOnWhite, SMALL_TEXT } from './brand-colors.js';
import {
  escapeHtml,
  fill,
  formatArea,
  formatDay,
  formatInstantDay,
  formatMoney,
  formatPercent,
  isolated,
  ltr,
  whole,
} from './format.js';

// FR-CAT-04: the HTML of one catalog, drawn from its frozen snapshot only (BR-11). Pure: the same
// snapshot gives the same page. Every value from the snapshot is escaped; nothing here reads a
// table, a file or the network. A hidden section is absent because the snapshot does not hold it
// (FR-CAT-03), and an internal note never reaches it (FR-CAT-02).

type Project = CatalogSnapshot['projects'][number];
type Texts = (typeof messages)['en']['catalogPdf'];

/** Required by OpenFreeMap and the OpenStreetMap licence wherever their map is shown (SRS 3.2). */
export const MAP_ATTRIBUTION = '© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors';

export interface PageAssets {
  /** The URL of a stored file, by its key. */
  file: (key: string) => string;
  /** The @font-face rules of the embedded fonts. */
  fontFaces: string;
  /** What the map script needs: the module URL and the style. */
  maps: { moduleUrl: string; cssUrl: string; style: string | object };
}

export function catalogHtml(snapshot: CatalogSnapshot, assets: PageAssets): string {
  const language = snapshot.language;
  const t = messages[language].catalogPdf;
  const direction = localeDirection(language);
  const sections = snapshot.projects
    .map((project, index) => projectPage(snapshot, project, index, t, assets))
    .join('\n');
  const mapData = {
    style: assets.maps.style,
    points: snapshot.projects.map((project) => [project.location.lng, project.location.lat]),
  };
  return `<!DOCTYPE html>
<html lang="${language}" dir="${direction}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(snapshot.catalog.title)}</title>
<link rel="stylesheet" href="${escapeHtml(assets.maps.cssUrl)}" />
<style>
${assets.fontFaces}
${styles(snapshot)}
</style>
</head>
<body>
${coverPage(snapshot, t, assets)}
${sections}
${contactPage(snapshot, t, assets)}
<div id="stage" aria-hidden="true"></div>
<script type="application/json" id="map-data">${jsonForScript(mapData)}</script>
<script type="module">${mapScript(assets.maps.moduleUrl)}</script>
</body>
</html>`;
}

// ---------------------------------------------------------------- pages

function coverPage(snapshot: CatalogSnapshot, t: Texts, assets: PageAssets): string {
  const { agency, catalog, broker, language } = snapshot;
  // The agency's name once: the marketing name (beside the logo when there is one), and the
  // legal name under it only when it is not the same words.
  const logo = agency.logoKey
    ? `<img class="logo" src="${escapeHtml(assets.file(agency.logoKey))}" alt="${escapeHtml(agency.marketingName)}" />`
    : '';
  const legalName =
    plainText(escapeHtml(agency.name)) === plainText(escapeHtml(agency.marketingName))
      ? ''
      : `<div class="muted">${escapeHtml(agency.name)}</div>`;
  const cover = snapshot.projects[0]?.images[0];
  return `<section class="page cover">
  <header class="brand">${logo}<div><div class="agency">${escapeHtml(agency.marketingName)}</div>${legalName}${
    agency.officeLicenseNo
      ? `<div class="muted">${escapeHtml(t.officeLicenseNo)} ${ltr(agency.officeLicenseNo)}</div>`
      : ''
  }</div></header>
  <div class="cover-body">
    <p class="kicker">${escapeHtml(t.coverTitle)}</p>
    <h1>${escapeHtml(catalog.title)}</h1>
    ${catalog.clientName ? `<p class="client">${fill(t.preparedFor, { name: escapeHtml(catalog.clientName) })}</p>` : ''}
    <p class="muted">${isolated(formatInstantDay(snapshot.requestedAt, language))}</p>
    ${cover ? `<img class="cover-image" src="${escapeHtml(assets.file(cover.key))}" alt="${escapeHtml(cover.title)}" />` : ''}
  </div>
  ${broker ? `<footer class="broker">${brokerBlock(snapshot, t, assets)}</footer>` : ''}
</section>`;
}

function projectPage(
  snapshot: CatalogSnapshot,
  project: Project,
  index: number,
  t: Texts,
  assets: PageAssets,
): string {
  const { language } = snapshot;
  const total = snapshot.projects.length;
  const subtitle = [project.developer?.name, project.district]
    .filter(Boolean)
    .map((part) => escapeHtml(part as string));
  const [first, ...more] = project.images;
  return `<section class="page project" data-project="${index}">
  <p class="kicker">${fill(t.projectOf, { n: ltr(String(index + 1)), total: ltr(String(total)) })}</p>
  <h2>${escapeHtml(project.name)}${
    project.isPreliminary
      ? ` <span class="badge preliminary">${escapeHtml(t.preliminary)}</span>`
      : ''
  }</h2>
  <p class="muted">${subtitle.join(' · ')}</p>
  ${project.isPreliminary && project.expectedLaunchDate ? `<p class="launch">${escapeHtml(t.expectedLaunch)}: ${isolated(formatDay(project.expectedLaunchDate, language))}</p>` : ''}
  <div class="media">
    ${first ? `<img class="hero" src="${escapeHtml(assets.file(first.key))}" alt="${escapeHtml(first.title)}" />` : ''}
    <figure class="map-figure"><img class="map" id="map-${index}" alt="${escapeHtml(t.location)}" /><span class="pin" aria-hidden="true"></span><figcaption dir="ltr">${escapeHtml(MAP_ATTRIBUTION)}</figcaption></figure>
  </div>
  ${more.length ? `<div class="thumbs">${more.map((image) => `<img src="${escapeHtml(assets.file(image.key))}" alt="${escapeHtml(image.title)}" />`).join('')}</div>` : ''}
  ${project.description ? `<p class="description">${escapeHtml(project.description)}</p>` : ''}
  ${keyFacts(snapshot, project, t)}
  ${unitsTable(snapshot, project, t)}
  ${paymentPlan(snapshot, project, t)}
  ${amenities(project, snapshot.language, t)}
  ${project.note ? `<p class="note"><strong>${escapeHtml(t.note)}:</strong> ${escapeHtml(project.note)}</p>` : ''}
</section>`;
}

function contactPage(snapshot: CatalogSnapshot, t: Texts, assets: PageAssets): string {
  const { agency, language } = snapshot;
  const verified = snapshot.projects
    .map(
      (project) =>
        `<bdi>${escapeHtml(project.name)}</bdi> ${isolated(formatDay(project.verification.date, language))}`,
    )
    .join(listSeparator(language));
  const rate = snapshot.rate
    ? `<p>${fill(t.disclaimerRate, {
        rate: ltr(snapshot.rate.sypPerUnit),
        currency: ltr(snapshot.rate.currency),
        date: isolated(formatDay(snapshot.rate.effectiveDate, language)),
      })}</p>`
    : '';
  const agencyLines = [
    agency.address,
    agency.phone ? ltr(agency.phone) : null,
    agency.email ? ltr(agency.email) : null,
    agency.website ? ltr(agency.website) : null,
  ]
    .filter(Boolean)
    .map((line) => (line?.startsWith('<bdi') ? line : escapeHtml(line as string)));
  return `<section class="page contact">
  ${snapshot.broker ? `<h2>${escapeHtml(t.contact)}</h2>${brokerBlock(snapshot, t, assets)}` : ''}
  <div class="agency-block">
    <div class="agency">${escapeHtml(agency.name)}</div>
    ${agencyLines.map((line) => `<div>${line}</div>`).join('')}
    ${agency.officeLicenseNo ? `<div>${escapeHtml(t.officeLicenseNo)} ${ltr(agency.officeLicenseNo)}</div>` : ''}
  </div>
  <div class="disclaimer">
    <h3>${escapeHtml(t.disclaimerTitle)}</h3>
    <p>${escapeHtml(t.disclaimerPrices)}</p>
    <p>${escapeHtml(t.disclaimerVerified)} ${verified}.</p>
    <p>${escapeHtml(t.disclaimerSyp)}</p>
    ${rate}
    <p>${fill(t.disclaimerFrozen, { date: isolated(formatInstantDay(snapshot.requestedAt, language)) })}</p>
    ${snapshot.projects.some((project) => project.isPreliminary) ? `<p>${escapeHtml(t.disclaimerPreliminary)}</p>` : ''}
  </div>
</section>`;
}

// ---------------------------------------------------------------- parts

function brokerBlock(snapshot: CatalogSnapshot, t: Texts, assets: PageAssets): string {
  const broker = snapshot.broker;
  if (!broker) return '';
  const lines = [
    broker.jobTitle ? escapeHtml(broker.jobTitle) : null,
    broker.brokerLicenseNo
      ? `${escapeHtml(t.brokerLicenseNo)} ${ltr(broker.brokerLicenseNo)}`
      : null,
    broker.mobile ? ltr(broker.mobile) : null,
    broker.whatsapp ? `${escapeHtml(t.whatsapp)} ${ltr(broker.whatsapp)}` : null,
    ltr(broker.email),
  ].filter(Boolean);
  return `<div class="person">${
    broker.photoKey
      ? `<img class="photo" src="${escapeHtml(assets.file(broker.photoKey))}" alt="${escapeHtml(broker.fullName)}" />`
      : ''
  }<div><div class="name">${escapeHtml(broker.fullName)}</div><div class="muted">${lines.join(' · ')}</div></div></div>`;
}

function keyFacts(snapshot: CatalogSnapshot, project: Project, t: Texts): string {
  const { language } = snapshot;
  const rows: [string, string][] = [[t.stage, escapeHtml(t.stages[project.stage])]];
  if (project.expectedHandover) {
    rows.push([
      t.expectedHandover,
      fill(t.quarter, {
        quarter: ltr(String(project.expectedHandover.quarter)),
        year: ltr(String(project.expectedHandover.year)),
      }),
    ]);
  }
  rows.push([t.ownership, escapeHtml(t.ownershipTypes[project.ownershipType])]);
  if (project.serviceCharge) {
    rows.push([
      t.serviceCharge,
      `${formatMoney(project.serviceCharge, language, t.syp)} / ${escapeHtml(t.areaUnit)}`,
    ]);
  }
  rows.push([t.lastVerified, isolated(formatDay(project.verification.date, language))]);
  return `<dl class="facts">${rows
    .map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${value}</dd></div>`)
    .join('')}</dl>`;
}

function unitsTable(snapshot: CatalogSnapshot, project: Project, t: Texts): string {
  if (project.units.length === 0) return '';
  const { language, show } = snapshot;
  const head = [
    t.columns.unit,
    t.columns.type,
    t.columns.size,
    t.columns.floorView,
    t.columns.status,
    ...(show.prices ? [t.columns.price] : []),
  ];
  const rows = project.units.map((unit) => {
    const floorView = [
      unit.floorLabel ? ltr(unit.floorLabel) : null,
      unit.view ? escapeHtml(unit.view) : null,
    ]
      .filter(Boolean)
      .join(' · ');
    const cells = [
      whole(ltr(unit.unitNumber)),
      `${escapeHtml(unit.layout)} · ${escapeHtml(unit.propertyType)}`,
      formatArea(unit.size, language, t.areaUnit),
      floorView || '—',
      escapeHtml(t.unitStatus[unit.status]),
      ...(show.prices
        ? [unit.price ? formatMoney(unit.price, language, t.syp) : escapeHtml(t.onRequest)]
        : []),
    ];
    const note = unit.note
      ? `<tr class="unit-note"><td colspan="${cells.length}">${escapeHtml(t.note)}: ${escapeHtml(unit.note)}</td></tr>`
      : '';
    return `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>${note}`;
  });
  return `<h3>${escapeHtml(t.selectedUnits)}</h3>
  <table class="units"><thead><tr>${head.map((cell) => `<th>${escapeHtml(cell)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

function timingText(
  milestone: NonNullable<Project['paymentPlan']>['milestones'][number],
  language: LangCode,
  t: Texts,
): string {
  switch (milestone.timing) {
    case 'on_date':
      return milestone.dueDate
        ? fill(t.timing.on_date, { date: isolated(formatDay(milestone.dueDate, language)) })
        : escapeHtml(t.timing.on_booking);
    case 'construction_stage':
      return fill(t.timing.construction_stage, {
        pct: ltr(`${milestone.constructionPct ?? ''}%`),
      });
    case 'after_handover':
      return fill(t.timing.after_handover, {
        months: ltr(String(milestone.monthsAfterHandover ?? '')),
      });
    default:
      return escapeHtml(t.timing[milestone.timing]);
  }
}

function paymentPlan(snapshot: CatalogSnapshot, project: Project, t: Texts): string {
  const plan = project.paymentPlan;
  if (!plan) return '';
  const { language } = snapshot;
  const forUnit = plan.forUnit;
  const rows = plan.milestones.map((milestone, index) => {
    const amount = forUnit?.amounts[index];
    // The label says when, and the timing says it again when they are the same words ("On
    // booking"): the timing is printed under the label only when it adds something (a date).
    const label = escapeHtml(milestone.label);
    const timing = timingText(milestone, language, t);
    const when = plainText(timing) === plainText(label) ? '' : `<div class="muted">${timing}</div>`;
    return `<tr><td>${label}${when}</td><td>${ltr(formatPercent(milestone.percentage, language))}</td>${
      forUnit ? `<td>${amount ? formatMoney(amount, language, t.syp) : ''}</td>` : ''
    }</tr>`;
  });
  const totalRow = forUnit
    ? `<tr class="total"><td>${escapeHtml(t.total)}</td><td>${ltr(formatPercent('100', language))}</td><td>${formatMoney(forUnit.total, language, t.syp)}</td></tr>`
    : '';
  return `<h3>${escapeHtml(t.paymentPlan)} · ${escapeHtml(plan.name)}${
    forUnit ? ` · ${fill(t.forUnit, { unit: whole(ltr(forUnit.unitNumber)) })}` : ''
  }</h3>
  <table class="plan"><tbody>${rows.join('')}${totalRow}</tbody></table>`;
}

/** The words of an HTML fragment made here (escaped text and <bdi> isolates), to compare two. */
function plainText(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase();
}

function listSeparator(language: LangCode): string {
  return language === 'ar' ? '، ' : ', ';
}

function amenities(project: Project, language: LangCode, t: Texts): string {
  if (!project.amenities || project.amenities.length === 0) return '';
  return `<h3>${escapeHtml(t.amenities)}</h3><div class="amenities">${project.amenities
    .map(
      (group) =>
        `<div><strong>${escapeHtml(group.name)}</strong>: ${group.items.map((item) => escapeHtml(item.name)).join(listSeparator(language))}</div>`,
    )
    .join('')}</div>`;
}

// ---------------------------------------------------------------- styles and script

/** Colours come from the frozen branding; they were checked as #RRGGBB when saved. */
function safeColor(value: string, fallback: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

function styles(snapshot: CatalogSnapshot): string {
  const primary = safeColor(snapshot.agency.primaryColor, '#0F766E');
  const secondary = safeColor(snapshot.agency.secondaryColor, '#134E4A');
  const text = (color: string, minimum: number) => readableOnWhite(color, primary, minimum);
  return `@page { size: A4; margin: 14mm 14mm 16mm; }
* { box-sizing: border-box; }
html { font-family: 'IBM Plex Sans', 'IBM Plex Sans Arabic', sans-serif; font-size: 10.5pt; color: ${DARK_TEXT}; }
html[lang='ar'] { font-family: 'IBM Plex Sans Arabic', 'IBM Plex Sans', sans-serif; }
body { margin: 0; }
.page { break-after: page; }
.page:last-of-type { break-after: auto; }
h1 { font-size: 26pt; margin: 4mm 0; color: ${text(secondary, LARGE_TEXT)}; }
h2 { font-size: 17pt; margin: 0 0 2mm; color: ${text(secondary, LARGE_TEXT)}; }
h3 { font-size: 11.5pt; margin: 5mm 0 2mm; color: ${text(primary, SMALL_TEXT)}; }
.kicker { text-transform: uppercase; letter-spacing: .04em; color: ${text(primary, SMALL_TEXT)}; font-weight: 600; margin: 0; }
.muted { color: #4b5563; }
.brand { display: flex; align-items: center; gap: 4mm; border-bottom: 2px solid ${secondary}; padding-bottom: 3mm; }
.logo { height: 16mm; max-width: 50mm; object-fit: contain; }
.agency { font-weight: 700; font-size: 13pt; color: ${text(secondary, SMALL_TEXT)}; }
.cover-body { margin-top: 18mm; }
.client { font-size: 13pt; }
.cover-image { width: 100%; height: 95mm; object-fit: cover; border-radius: 3mm; margin-top: 6mm; }
.broker { margin-top: 10mm; border-top: 1px solid #d1d5db; padding-top: 4mm; }
.person { display: flex; gap: 4mm; align-items: center; }
.photo { width: 16mm; height: 16mm; border-radius: 50%; object-fit: cover; }
.name { font-weight: 600; }
.badge { display: inline-block; font-size: 9pt; padding: .5mm 2.5mm; border-radius: 2mm; vertical-align: middle; }
.preliminary { background: #FEF3C7; color: #92400E; }
.launch { color: #92400E; margin: 0 0 2mm; }
.media { display: grid; grid-template-columns: 3fr 2fr; gap: 3mm; margin: 3mm 0; }
.hero { width: 100%; height: 62mm; object-fit: cover; border-radius: 2mm; }
.map-figure { position: relative; margin: 0; }
.map { width: 100%; height: 62mm; object-fit: cover; border-radius: 2mm; background: #e5e7eb; display: block; }
.pin { position: absolute; left: 50%; top: 31mm; width: 4mm; height: 4mm; margin: -2mm 0 0 -2mm; border-radius: 50%; background: #a3201a; border: .8mm solid #fff; }
figcaption { font-size: 6.5pt; color: #6b7280; margin-top: .5mm; }
.thumbs { display: flex; gap: 3mm; }
.thumbs img { width: 40mm; height: 26mm; object-fit: cover; border-radius: 1.5mm; }
.facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2mm 6mm; margin: 3mm 0; }
.facts dt { color: #6b7280; font-size: 8.5pt; }
.facts dd { margin: 0; font-weight: 600; }
table { width: 100%; border-collapse: collapse; font-size: 9pt; }
th { text-align: start; color: #6b7280; font-weight: 500; border-bottom: 1px solid #d1d5db; padding: 1.5mm 1mm; }
td { border-bottom: 1px solid #e5e7eb; padding: 1.5mm 1mm; vertical-align: top; }
tr { break-inside: avoid; }
.total td { font-weight: 600; }
/* A unit number, a size, one amount: a line breaks between them, never inside. */
.whole { white-space: nowrap; }
.converted { color: #4b5563; font-size: 8.5pt; }
.unit-note td, .note { color: #374151; font-style: italic; }
.amenities div { margin-bottom: 1mm; }
.contact h2 { margin-top: 4mm; }
.agency-block { margin-top: 8mm; line-height: 1.6; }
.disclaimer { margin-top: 10mm; font-size: 8.5pt; color: #4b5563; border-top: 1px solid #d1d5db; }
#stage { position: fixed; left: -10000px; top: 0; width: 640px; height: 400px; }`;
}

/** JSON inside a <script> element: "<" is escaped, so no value can close the element. */
function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

/**
 * The maps, as the P0.4 spike proved: one MapLibre map off screen, moved to each project, kept with
 * preserveDrawingBuffer and copied to an image once idle. A map that does not load, reports an
 * error, or comes out blank (a lost drawing buffer) stops the page with an error. The worker reads
 * window.__report when window.__done is set.
 */
function mapScript(moduleUrl: string): string {
  return `
const MAP_TIMEOUT_MS = 20000;
window.__report = { error: null, stage: 'map', maps: [] };
const within = (promise, what) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error('timeout: ' + what)), MAP_TIMEOUT_MS)),
]);
function blankShare(source) {
  const probe = document.createElement('canvas');
  probe.width = 64; probe.height = 40;
  const context = probe.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0, probe.width, probe.height);
  const { data } = context.getImageData(0, 0, probe.width, probe.height);
  let opaque = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] === 255) opaque += 1;
  return opaque / (probe.width * probe.height);
}
try {
  const { style, points } = JSON.parse(document.getElementById('map-data').textContent);
  if (points.length > 0) {
    const { Map } = await import(${JSON.stringify(moduleUrl)});
    let failure = null;
    const map = new Map({
      container: 'stage', style, center: points[0], zoom: 14, interactive: false,
      attributionControl: false, fadeDuration: 0, pixelRatio: 2,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    map.on('error', (event) => { failure = String(event && event.error && event.error.message || 'map error'); });
    await within(map.once('load'), 'map style');
    for (const [index, center] of points.entries()) {
      const idle = map.once('idle');
      map.jumpTo({ center });
      await within(idle, 'map ' + index);
      if (failure) throw new Error(failure);
      const canvas = map.getCanvas();
      const opaque = blankShare(canvas);
      if (opaque < 0.99) throw new Error('blank map ' + index);
      const image = document.getElementById('map-' + index);
      image.src = canvas.toDataURL('image/jpeg', 0.9);
      await image.decode();
      window.__report.maps.push({ index, opaque });
      await window.__progress(15 + Math.round((65 * (index + 1)) / points.length));
    }
    map.remove();
  }
  window.__report.stage = 'page';
  await document.fonts.ready;
  await Promise.all([...document.images].filter((image) => image.src).map((image) => image.decode()));
} catch (error) {
  window.__report.error = String(error && error.message || error);
}
window.__done = true;
`;
}
