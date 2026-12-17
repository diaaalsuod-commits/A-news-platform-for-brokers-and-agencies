import type { CatalogSummary } from '@reih/contracts';
import { messages } from '@reih/i18n';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AddedToast, AddFormBody, AddToCatalogButton } from './add-to-catalog';
import { renderIn, textOf } from './test-render';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: () => undefined, push: () => undefined }),
  usePathname: () => '/catalogs',
}));
vi.mock('../../navigation', () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const catalog = (id: string, title: string, clientName: string | null): CatalogSummary => ({
  id,
  title,
  clientName,
  projectCount: 2,
  unitCount: 3,
  lastVersion: null,
  createdAt: '2026-12-15T10:00:00.000Z',
  updatedAt: '2026-12-15T10:00:00.000Z',
});
const first = catalog('3b6f3a7e-0000-4000-8000-000000000001', 'Marina and Creek options', 'Khalid');
const second = catalog('3b6f3a7e-0000-4000-8000-000000000002', 'خيارات الخليج', null);
const noop = () => undefined;

describe('Add to catalog (FR-CAT-01, FR-PRJ-08, FR-UNT-04, reference 08)', () => {
  it('FR-PRJ-08 FR-UNT-04 the button is active, no longer "coming soon"', () => {
    for (const locale of ['en', 'ar'] as const) {
      const html = renderIn(
        locale,
        <AddToCatalogButton projectId={first.id} label={{ kind: 'project', name: 'Marina' }} />,
      );
      expect(html).toContain(
        `<button type="button" class="reih-primary">${messages[locale].project.addToCatalog}</button>`,
      );
      expect(html).not.toContain('aria-disabled');
      // The status region is in the page before any add, so its message is read out (polite).
      expect(html).toContain('<div role="status" class="reih-toast"></div>');
    }
  });

  it("FR-CAT-01 the dialog lists the broker's catalogs with their counters and offers a new one", () => {
    const html = renderIn(
      'en',
      <AddFormBody
        catalogs={[first, second]}
        projectId={first.id}
        onCancel={noop}
        onAdded={noop}
      />,
    );
    const text = textOf(html);
    expect(text).toContain('Your catalogs');
    expect(text).toContain('Marina and Creek options Khalid · 2 projects, 3 units');
    expect(text).toContain('خيارات الخليج No client · 2 projects, 3 units');
    expect(text).toContain('New catalog');
    // The most recently changed catalog is chosen; the title fields wait for "New catalog".
    expect(html).toMatch(new RegExp(`checked="" value="${first.id}"`));
    expect(html).not.toContain('placeholder=');
    expect(html).toContain('<bdi dir="ltr">2</bdi>');
  });

  it('FR-CAT-01 a broker with no catalog gets the title and optional client name of a new one', () => {
    const html = renderIn(
      'ar',
      <AddFormBody catalogs={[]} projectId={first.id} onCancel={noop} onAdded={noop} />,
    );
    expect(html).toMatch(/checked="" value="new"/);
    expect(textOf(html)).toContain(messages.ar.catalogs.fields.title);
    expect(textOf(html)).toContain(messages.ar.catalogs.fields.clientName);
    expect(textOf(html)).toContain(messages.ar.catalogs.add.submit);
  });

  it('FR-CAT-01 the message after an add names the catalog and its item counter, with a link to it', () => {
    const notice = { catalogId: first.id, title: 'خيارات الخليج', count: 4 };
    const ar = renderIn('ar', <AddedToast notice={notice} onDismiss={noop} />);
    expect(ar).toContain('role="status"');
    expect(ar).toContain('<bdi>خيارات الخليج</bdi>');
    expect(ar).toContain('<bdi dir="ltr">4</bdi>');
    expect(ar).toContain(`href="/catalogs/${first.id}"`);
    const en = renderIn('en', <AddedToast notice={{ ...notice, count: 1 }} onDismiss={noop} />);
    expect(textOf(en)).toContain('Added to خيارات الخليج · 1 item Open catalog');
  });
});
