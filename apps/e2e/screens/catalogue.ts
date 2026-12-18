import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export type Lang = 'en' | 'ar';
export type ScreenSet = 'before' | 'after';

/** docs/design/screens/ (in .gitignore): one folder per set and the review page. */
export const SCREENS_DIR = resolve(import.meta.dirname, '../../../docs/design/screens');

/**
 * Every picture the capture takes, in review order, with its reference file in docs/design/ui/
 * (null when the screen has none; README of the plan, section 1). An Arabic picture uses the
 * reference's -ar file when there is one.
 */
export const SCREENS = [
  { name: 'broker-login', ref: '01-log-in.html', refAr: '01-log-in-ar.html' },
  { name: 'broker-login-error', ref: '01-log-in.html', refAr: '01-log-in-ar.html' },
  { name: 'ops-login', ref: '01-log-in.html', refAr: '01-log-in-ar.html' },
  { name: 'broker-activate-invalid', ref: '02-activate-account.html' },
  { name: 'broker-forgot-password', ref: '03-reset-password.html' },
  { name: 'broker-reset-password-invalid', ref: '03-reset-password.html' },
  { name: 'broker-no-access', ref: null },
  { name: 'broker-home', ref: null },
  { name: 'broker-profile', ref: '04-profile.html' },
  { name: 'agency-branding', ref: '14-agency.html' },
  { name: 'agency-members', ref: '14-agency.html' },
  { name: 'agency-invitations', ref: '14-agency.html' },
  { name: 'catalog-library-empty', ref: '09-catalog-library.html' },
  { name: 'catalog-add-dialog', ref: '08-add-to-catalog.html' },
  { name: 'catalog-library', ref: '09-catalog-library.html' },
  { name: 'catalog-builder', ref: '10-catalog-builder.html' },
  { name: 'ops-home', ref: null },
  { name: 'ops-profile', ref: '04-profile.html' },
  { name: 'developers', ref: '15-developers.html' },
  { name: 'developers-loading', ref: '27-states.html' },
  { name: 'developers-error', ref: '27-states.html' },
  { name: 'developers-no-match', ref: '27-states.html' },
  { name: 'developer-new-dialog', ref: '15-developers.html' },
  { name: 'developer', ref: '15b-developer.html' },
  { name: 'sales-contacts', ref: '16-sales-contacts.html' },
  { name: 'sales-contact-dialog', ref: '16-sales-contacts.html' },
  { name: 'areas-governorates', ref: '17-areas.html' },
  { name: 'areas-districts', ref: '17-areas.html' },
  { name: 'projects', ref: '18-projects.html' },
  { name: 'project-new', ref: '19-project-details.html' },
  { name: 'project-details', ref: '19-project-details.html' },
  { name: 'project-amenities', ref: '19b-project-amenities.html' },
  { name: 'project-media', ref: '19c-project-media.html' },
  { name: 'project-plans', ref: '19d-project-plans.html' },
  { name: 'project-units', ref: '19e-project-units.html' },
  { name: 'project-unit-history', ref: '19e-project-units.html' },
  { name: 'project-publish-checklist', ref: '19-project-details.html' },
  { name: 'project-verify-dialog', ref: '20-needs-verification.html' },
  { name: 'needs-verification', ref: '20-needs-verification.html' },
  { name: 'agencies', ref: '22-agencies.html' },
  { name: 'agency-detail', ref: '22-agencies.html' },
  { name: 'staff', ref: '23-staff.html' },
  { name: 'reference-data', ref: '24-reference-data.html' },
  { name: 'currencies-settings', ref: '25-currencies-settings.html' },
] as const satisfies readonly { name: string; ref: string | null; refAr?: string }[];

export type ScreenName = (typeof SCREENS)[number]['name'];

export function screenSetFromEnv(): ScreenSet {
  const set = process.env.SCREENS_SET;
  if (set !== 'before' && set !== 'after') {
    throw new Error('Set SCREENS_SET to "before" or "after" for the design-review capture.');
  }
  return set;
}

export function pictureFile(name: ScreenName, lang: Lang): string {
  return `${name}-${lang}.png`;
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Writes docs/design/screens/index.html: before, after and the reference for every picture. */
export function writeReviewPage(): void {
  mkdirSync(SCREENS_DIR, { recursive: true });
  const cell = (set: ScreenSet, file: string) =>
    existsSync(join(SCREENS_DIR, set, file))
      ? `<a href="${set}/${file}"><img src="${set}/${file}" alt="${set} ${escape(file)}" loading="lazy"></a>`
      : '<span class="none">not captured</span>';
  const rows = SCREENS.flatMap((screen) =>
    (['en', 'ar'] as const).map((lang) => {
      const file = pictureFile(screen.name, lang);
      const refFile = lang === 'ar' && 'refAr' in screen ? screen.refAr : screen.ref;
      const ref = refFile ? `<a href="../ui/${refFile}">${refFile}</a>` : 'none';
      return `<tr><th scope="row">${screen.name}<br><span>${lang}</span><br>${ref}</th><td>${cell('before', file)}</td><td>${cell('after', file)}</td></tr>`;
    }),
  );
  writeFileSync(
    join(SCREENS_DIR, 'index.html'),
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>REIH design review</title>
<style>
body{font:14px system-ui,sans-serif;margin:24px;color:#111827;background:#F4F5F7}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #E5E7EB;padding:8px;vertical-align:top;background:#fff}
th{text-align:start;width:220px}th span{color:#5B6472}td{width:45%}img{width:100%;border:1px solid #E5E7EB}
.none{color:#5B6472}
</style></head><body>
<h1>REIH design review (design phase D)</h1>
<p>Generated by <code>pnpm --filter @reih/e2e screens</code>. Before = before D1a; after = the current build. Reference files open from docs/design/ui/.</p>
<table><thead><tr><th>Screen</th><th>Before</th><th>After</th></tr></thead><tbody>
${rows.join('\n')}
</tbody></table></body></html>
`,
  );
}
