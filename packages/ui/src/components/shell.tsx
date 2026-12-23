'use client';

import type { MeResponse, UserRole } from '@reih/contracts';
import { isLocale, type Locale, locales } from '@reih/i18n';
import { useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ME_QUERY_KEY,
  rememberLocale,
  useApi,
  useApp,
  useErrorText,
  useLogout,
  useMe,
} from '../api/hooks';
import { ApiError } from '../api/errors';
import { withLocale } from '../api/safe-next';
import { navItemsFor, servesRole } from '../utils/app-config';
import { localName } from '../utils/names';
import { Link, usePathname } from '../navigation';
import { richTags } from './text';

/** First on every page: a link that skips to the main landmark (NFR-14). */
function SkipLink() {
  const t = useTranslations('nav');
  return (
    <a href="#main" className="reih-skip-link">
      {t('skipToContent')}
    </a>
  );
}

/** The REIH mark next to the app title; decorative, the title says the name. */
function AppTitle() {
  const app = useApp();
  const t = useTranslations(app === 'broker' ? 'broker' : 'ops');
  return (
    <p className="reih-app-title">
      <span className="reih-mark" aria-hidden="true">
        RE
      </span>
      {t('title')}
    </p>
  );
}

/**
 * The pages anyone may open: the app title and the language switch above the form. Log in and
 * activation add the navy panel beside it (reference files 01 and 02).
 */
export function PublicFrame({
  children,
  aside = false,
}: {
  children: ReactNode;
  /** The panel that says what the platform is for. */
  aside?: boolean;
}) {
  return (
    <>
      <SkipLink />
      <div className="reih-auth" data-aside={aside ? 'true' : undefined}>
        <div className="reih-auth-column">
          <header className="reih-auth-header">
            <AppTitle />
            <LanguageSwitch />
          </header>
          <main id="main" tabIndex={-1}>
            {children}
          </main>
        </div>
        {aside && <AuthAside />}
      </div>
    </>
  );
}

function AuthAside() {
  const t = useTranslations('auth.aside');
  return (
    <aside className="reih-auth-aside">
      <div>
        <p className="reih-auth-headline">{t('headline')}</p>
        <ul className="reih-auth-points">
          <li>{t('search')}</li>
          <li>{t('units')}</li>
          <li>{t.rich('catalogs', richTags)}</li>
        </ul>
        <p className="reih-auth-note">{t('note')}</p>
      </div>
    </aside>
  );
}

/** The links the user's role may use (FR-ACC-04); the current screen's link is marked. */
function MainNav({ role }: { role: UserRole }) {
  const t = useTranslations('nav');
  const app = useApp();
  const pathname = usePathname();
  const isCurrent = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <nav aria-label={t('main')} className="reih-nav">
      {navItemsFor(app, role).map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isCurrent(item.href) ? 'page' : undefined}
        >
          {t(item.label)}
        </Link>
      ))}
    </nav>
  );
}

function LogoutButton() {
  const t = useTranslations('nav');
  const logout = useLogout();
  const [leaving, setLeaving] = useState(false);
  return (
    <button
      type="button"
      disabled={leaving}
      onClick={() => {
        setLeaving(true);
        void logout().finally(() => setLeaving(false));
      }}
    >
      {leaving ? t('loggingOut') : t('logout')}
    </button>
  );
}

/** The place in the Broker Web App's top bar where a screen adds its own controls. */
const TopbarSlotContext = createContext<HTMLElement | null>(null);

/**
 * Puts a screen's controls into the top bar, after the links (the map explorer's search and its
 * currency and area-unit buttons, reference 05), while their state stays in the screen. Nothing is
 * shown outside the Broker Web App's top bar.
 */
export function TopbarControls({ children }: { children: ReactNode }) {
  const slot = useContext(TopbarSlotContext);
  return slot ? createPortal(children, slot) : null;
}

/** The user's name, or the email while no name is saved. */
const displayName = (me: MeResponse) => me.user.fullName?.trim() || me.user.email;

/** Initials instead of a photo: no endpoint serves another member's photo yet (P3.3). */
export function Avatar({ name, email }: { name: string | null; email: string }) {
  const source = (name ?? email).trim();
  const initials = source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();
  return (
    <span className="reih-avatar" aria-hidden="true">
      {initials}
    </span>
  );
}

/**
 * The pages behind a login. The Operations Dashboard has a navy sidebar with the links, the user
 * and the language switch (reference file 15); the Broker Web App has a top bar (reference 04).
 */
function AppFrame({
  me,
  wide,
  fullBleed,
  children,
}: {
  me: MeResponse;
  wide: boolean;
  fullBleed: boolean;
  children: ReactNode;
}) {
  const app = useApp();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const locale = useLocale();
  const tRoles = useTranslations('roles');
  const name = displayName(me);
  const role = tRoles(me.role);

  if (app === 'ops') {
    return (
      <>
        <SkipLink />
        <div className="reih-ops">
          {/* The navy column runs the full height of the page; its content stays in view. */}
          <header className="reih-side">
            <div className="reih-side-inner">
              <AppTitle />
              <MainNav role={me.role} />
              <div className="reih-side-foot">
                <p className="reih-who">
                  <bdi>{name}</bdi>
                  <span>{role}</span>
                </p>
                <div className="reih-header-actions">
                  <LanguageSwitch />
                  <LogoutButton />
                </div>
              </div>
            </div>
          </header>
          <main id="main" tabIndex={-1} className="reih-main">
            <div className="reih-main-inner">{children}</div>
          </main>
        </div>
      </>
    );
  }

  const agency = me.agency ? localName(me.agency, locale) : '';
  return (
    <div className="reih-broker" data-full={fullBleed ? 'true' : undefined}>
      <SkipLink />
      <header className="reih-topbar">
        <AppTitle />
        <MainNav role={me.role} />
        <div ref={setSlot} className="reih-topbar-slot" />
        <p className="reih-user">
          <Avatar name={me.user.fullName} email={me.user.email} />
          <span>
            <bdi className="reih-user-name">{name}</bdi>
            <span className="reih-user-role">
              {agency ? (
                <>
                  <bdi>{agency}</bdi> · {role}
                </>
              ) : (
                role
              )}
            </span>
          </span>
        </p>
        <div className="reih-header-actions">
          <LanguageSwitch />
          <LogoutButton />
        </div>
      </header>
      <TopbarSlotContext value={slot}>
        {fullBleed ? (
          // The map explorer (P5.2, reference 05): the page fills the window under the top bar.
          <main id="main" tabIndex={-1} className="reih-full">
            {children}
          </main>
        ) : (
          <div className="reih-page" data-wide={wide ? 'true' : undefined}>
            <main id="main" tabIndex={-1}>
              {children}
            </main>
          </div>
        )}
      </TopbarSlotContext>
    </div>
  );
}

/**
 * Switches to the same screen in the other language and flips the layout (FR-ACC-06). When a user
 * is logged in the choice is saved first, so it is applied at every login; either way the language
 * cookie keeps it after logout.
 */
export function LanguageSwitch() {
  const t = useTranslations('common');
  const current = useLocale();
  const router = useRouter();
  const api = useApi();
  const queryClient = useQueryClient();
  const errorText = useErrorText();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const switchTo = async (locale: Locale) => {
    setPending(true);
    setError(null);
    try {
      if (queryClient.getQueryData<MeResponse>(ME_QUERY_KEY)) {
        const me = await api.patch<MeResponse>('/me/preferences', { body: { language: locale } });
        queryClient.setQueryData(ME_QUERY_KEY, me);
      }
      rememberLocale(locale);
      // Path and query only: a link token never travels in the address (see link-token.ts).
      router.replace(withLocale(`${window.location.pathname}${window.location.search}`, locale));
    } catch (caught) {
      setError(caught);
      setPending(false);
    }
  };

  return (
    <div className="reih-language-switch" aria-label={t('languageSwitch')} role="group">
      {locales
        .filter((locale) => locale !== current)
        .map((locale) => (
          <button
            key={locale}
            type="button"
            lang={locale}
            disabled={pending}
            onClick={() => void switchTo(locale)}
          >
            {t(`languageName.${locale}`)}
          </button>
        ))}
      {error !== null && (
        <span role="alert" className="reih-inline-error">
          {errorText(error)}
        </span>
      )}
    </div>
  );
}

/** Loading and error-with-retry states, used by every data view (SRS 3.1, NFR-12). */
export function LoadState({
  pending,
  error,
  onRetry,
  children,
}: {
  pending: boolean;
  error: unknown;
  onRetry: () => void;
  children: ReactNode;
}) {
  const t = useTranslations('state');
  const errorText = useErrorText();
  if (pending) {
    // The status line is what assistive technology reads; the grey bars only show the shape.
    return (
      <div className="reih-loading">
        <p role="status" className="reih-muted">
          {t('loading')}
        </p>
        <div className="reih-skeleton" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="reih-alert" data-tone="error">
        <p>{errorText(error)}</p>
        <button type="button" onClick={onRetry}>
          {t('retry')}
        </button>
      </div>
    );
  }
  return <>{children}</>;
}

/**
 * For a list that only gives a screen its choices or its names, such as the developers of a filter. When
 * it does not arrive, the screen says so with Retry instead of showing an empty choice (NFR-12).
 */
export function SideListsError({
  lists,
}: {
  lists: readonly { error: unknown; refetch: () => Promise<unknown> }[];
}) {
  const failed = lists.filter((list) => list.error);
  return (
    <LoadState
      pending={false}
      error={failed[0]?.error}
      onRetry={() => failed.forEach((list) => void list.refetch())}
    >
      {null}
    </LoadState>
  );
}

/**
 * The pages behind a login. While the session is checked it says so; a 401 has already sent the
 * user to log in. A user of the other app is logged out here and sees the "no access" page. The
 * saved language wins: a page opened in the other language is reopened in the saved one.
 */
export function AuthGate({
  children,
  roles,
  wide = false,
  fullBleed = false,
}: {
  children: (me: MeResponse) => ReactNode;
  /** The roles this screen is for; another role sees the FORBIDDEN message. The API decides. */
  roles?: readonly UserRole[];
  wide?: boolean;
  /** The page fills the window under the top bar, with no page margins (the map explorer). */
  fullBleed?: boolean;
}) {
  const t = useTranslations('state');
  const app = useApp();
  const locale = useLocale();
  const router = useRouter();
  const logout = useLogout();
  const errorText = useErrorText();
  const me = useMe();
  const handled = useRef(false);

  const role = me.data?.role;
  const saved = me.data?.preferences.language;
  const wrongApp = role !== undefined && !servesRole(app, role);
  const wrongLanguage = !wrongApp && saved !== undefined && saved !== locale && isLocale(saved);

  useEffect(() => {
    if (handled.current) return;
    if (wrongApp) {
      handled.current = true;
      void logout('no-access');
    } else if (wrongLanguage && saved) {
      handled.current = true;
      rememberLocale(saved);
      router.replace(withLocale(`${window.location.pathname}${window.location.search}`, saved));
    }
  }, [wrongApp, wrongLanguage, saved, logout, router]);

  if (me.isPending || wrongApp || wrongLanguage) {
    return (
      <PublicFrame>
        <p role="status" className="reih-muted">
          {t('checkingSession')}
        </p>
      </PublicFrame>
    );
  }
  if (me.isError) {
    return (
      <PublicFrame>
        <div role="alert" className="reih-alert" data-tone="error">
          <p>{errorText(me.error)}</p>
          <button type="button" onClick={() => void me.refetch()}>
            {t('retry')}
          </button>
        </div>
      </PublicFrame>
    );
  }
  const allowed = roles === undefined || roles.includes(me.data.role);
  return (
    <AppFrame me={me.data} wide={wide} fullBleed={fullBleed}>
      {allowed ? (
        children(me.data)
      ) : (
        <div role="alert" className="reih-alert" data-tone="error">
          <p>{errorText(new ApiError('FORBIDDEN', 403))}</p>
        </div>
      )}
    </AppFrame>
  );
}

/**
 * A page's title row (reference files 15 to 20): the h1 with an optional line under it (a hint, a
 * status), and the page's main actions at the end of the row.
 */
export function PageHeader({
  title,
  meta,
  actions,
}: {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="reih-page-head">
      <div className="reih-page-title">
        <h1>{title}</h1>
        {meta}
      </div>
      {actions && <div className="reih-actions">{actions}</div>}
    </div>
  );
}
