# Security review of REIH v1.0 (P8.1)

Reviewed on 22 and 23 December 2026 on the branch `phase-8`, on a local machine: there is no server and no domain yet
(P0.3). What only the real server can show is in [Check on the server](#check-on-the-server-p03) and is **not**
counted as passed here.

- Requirements: NFR-08, NFR-09, NFR-10, NFR-11 and SRS 3.3.
- Endpoints, roles, scoping, rate limits and CSRF: [security-endpoints.md](security-endpoints.md), generated from
  the running application.

## Security checklist (NFR-08)

Every line names the test that proves it. Paths are under `apps/api/tests` unless they start with `apps/` or
`packages/`.

| Requirement | How it is met | Test |
| --- | --- | --- |
| HTTPS only | Caddy serves both sites over HTTPS and redirects HTTP; the real certificate, TLS versions and HSTS are for the server | Server list |
| Passwords hashed with Argon2id | `support/security/password-hasher.ts`: 19 MiB, 2 passes | `feature/database/seeds.integration.test.ts` |
| Secure, HTTP-only, SameSite cookies | `middleware/auth-cookies.ts` | `feature/auth/auth.e2e.test.ts`: "FR-ACC-02 login sets a Secure, HttpOnly, SameSite=Lax…" |
| A new session on every login | The session the browser still sent ends | `feature/auth/auth.e2e.test.ts`: "FR-ACC-02 every login creates a new session and ends the one…" |
| A password change ends the other sessions | In the same transaction as the new password | `feature/auth/account.e2e.test.ts`: "FR-ACC-03 a change ends the other sessions and keeps this one" |
| A password reset ends every session | In the same transaction as the new password | `feature/auth/account.e2e.test.ts`: "FR-ACC-03 a reset ends all the user sessions and clears the lock" |
| CSRF protection | A token on every POST, PUT, PATCH and DELETE | `feature/middleware/endpoints.e2e.test.ts`: "SRS 3.3 every state-changing endpoint refuses…" |
| Validation of all input | zod at the edge of every route | `unit/middleware/http-exception.filter.test.ts`: "NFR-08 the pipe refuses invalid input…" |
| Rate limits on login, reset and reveals | Redis counters; the numbers are in security-endpoints.md | `feature/auth/auth.e2e.test.ts`, `feature/auth/account.e2e.test.ts`, `feature/contacts/contact-reveal.e2e.test.ts` (names with NFR-08) |
| Uploads checked by real type and size | Magic bytes, and the size while the bytes arrive | `unit/support/files/file-storage.test.ts`: "NFR-08 refuses a renamed .exe uploaded as .png"; `feature/content/content-media.e2e.test.ts` |
| SVG logos sanitized | DOMPurify, no script, link or outside address | `unit/support/files/svg.test.ts`; `feature/agency/agency-branding.e2e.test.ts`: "FR-AGY-01 NFR-08 sanitizes an SVG…" |
| Files by short-lived signed links | Five to ten minutes; HMAC over the file and its expiry | `feature/files/files-download.e2e.test.ts`: "SRS 3.2 an expired, changed or unsigned link…" |
| No stack trace or SQL in an error answer | The exception filter answers a code and a message only | `feature/support/log-safety.e2e.test.ts`: "NFR-08 the answer to a failed query has no SQL…" |
| No phone, email or token in the log | `support/http/log-safety.ts` and `logger.options.ts`; the Referer loses its query | `feature/support/log-safety.e2e.test.ts`, `feature/support/log-free-text.e2e.test.ts`, `unit/support/http/logger.options.test.ts` |
| Security headers of the API | `middleware/security-headers.ts` | `feature/middleware/security-headers.e2e.test.ts` |
| Security headers of both web apps | `packages/config/next/security-headers.mjs` | `packages/ui/src/security-headers.test.ts`; `apps/e2e/tests/security-headers.spec.ts` |
| No form sends its fields in the address | Every form is a POST, also before its script runs | `packages/ui/src/forms-method.test.ts`; `apps/e2e/tests/security-headers.spec.ts` |
| No GET changes business data | Caddy may send a GET twice; only `sessions.last_activity_at` and `sessions.expires_at` may move | `feature/middleware/get-is-read-only.e2e.test.ts` |

## Security headers

| Header | API answers | Photos, logos, signed files | Web pages and their files |
| --- | --- | --- | --- |
| Content-Security-Policy | `default-src 'none'; frame-ancestors 'none'` | `frame-ancestors 'none'`; an SVG also runs and loads nothing | see below |
| Cache-Control | `no-store` | their own (`private`, or `private, max-age` until the link ends) | Next.js's own |
| X-Content-Type-Options | `nosniff` | `nosniff` | `nosniff` |
| Referrer-Policy | `no-referrer` | `no-referrer` | `same-origin` |
| Cross-Origin-Resource-Policy | `same-origin` | `same-origin` | `same-origin` |
| Cross-Origin-Opener-Policy | — | — | `same-origin-allow-popups` (a document or WhatsApp opens in its own tab) |
| Permissions-Policy | — | — | `camera=(), microphone=(), geolocation=()`; broker-web has `microphone=(self)` (FR-AIA-06) |
| X-Powered-By | removed | removed | removed |

The web policy: `default-src 'self'`; scripts and styles from the site itself and inline; images also from `data:`
and `blob:`; requests to the site and to `https://tiles.openfreemap.org` only; no plugin, no frame, no other base
address and no form to another site. Production has no `unsafe-eval`; the development server needs it for hot reload.

Confirmed by reading the code: nothing uses `dangerouslySetInnerHTML`, `innerHTML` or `document.write`; no page shows
a PDF or any other file in a frame (a PDF opens in a new tab, a video in a `<video>` element); nothing uses the
camera or the location. The microphone is for the assistant of broker-web only: its own pages, after the browser has asked
the broker, while the panel says that it listens. The browser's own service turns the speech into text, and REIH never gets the sound.

## OWASP Top 10 (2025)

| Risk | In REIH |
| --- | --- |
| A01 Broken access control | Roles on every route, refused when missing; agency, owner and project scoping; every route is called by a test with every role, no session and no CSRF token |
| A02 Security misconfiguration | Security headers, no framework name, no stack trace; a missing or wrong environment variable stops the start. The server's own settings are in the server list |
| A03 Software supply chain failures | Lock file, versions at least one day old, no install script runs, `pnpm audit` below, gitleaks in CI |
| A04 Cryptographic failures | Argon2id; only the SHA-256 of session, invitation and reset tokens is stored; HMAC-SHA-256 for file links |
| A05 Injection | Every query is parameterised by Drizzle, with no `sql.raw`; React escapes the pages, and the PDF templates escape every value; the CSP stands behind them |
| A06 Insecure design | Rate limits and lockout; a contact is revealed one at a time, and only once its log row is written; catalogs are frozen copies |
| A07 Authentication failures | Generic login error with equal timing, lockout after five failures, 8-hour idle limit, a new session on each login, single-use links |
| A08 Software or data integrity failures | Unit history is append-only and a payment plan totals 100% in the database itself; a file's type is read from its bytes |
| A09 Logging and alerting failures | Each 403 is logged with the user, role and route, with no personal data. Alerts are not part of v1.0; see the server list |
| A10 Mishandling of exceptional conditions | One filter answers every error; without Redis, reveals and resets are refused, not let through |

The API and the PDF worker never request an address that a user typed: the worker's browser may load only the
map style's host and the files that the catalog names.

## Scans

### Secrets (NFR-10)

gitleaks 8.30.1 (`sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f`), 22 December 2026, full
history of every local and remote branch, no network, values hidden.

- Before the work: 238 commits, **no leak**. During it: 243 commits, no leak.
- Control: the same command found both fake secrets that a throwaway repository had added and then deleted.
- CI runs it on every push (job `secrets`). There is no allow-list. If one is ever needed, `.gitleaksignore` takes the
  fingerprint of one finding with its reason, never a folder.
- `.env.example` holds names only, in every version of the history.

### Dependencies

`pnpm audit` with pnpm 12.18.0, 22 December 2026.

| | Critical | High | Moderate |
| --- | --- | --- | --- |
| Before (22 December) | 2 | 5 | 6 |
| After the updates (23 December) | 2 | 3 | 5 |

**Updated, because the package runs in the API:**

| Package | Advisory | Could our code be reached? |
| --- | --- | --- |
| `parse5` 8.1.0 → 8.1.1 | GHSA-wp8c-jm64-5g84 (high): two low surrogates crash the parser | No. An uploaded SVG is read as UTF-8, which cannot give such a pair; tried on `svg.ts` with the raw bytes and with character references. 8.1.1 is inside jsdom's own range (`^8.0.1`), so there is no override |
| `dompurify` 3.4.17 → 3.5.2 | GHSA-hrxw-jjj6-2g2j (high), GHSA-qm7q-q8h9-jg8q (moderate): a bypass of `SAFE_FOR_TEMPLATES` | No. That option is not used |

**Left for a later update: development tools only.** None is installed for, or called by, the running system.

| Package | Advisory | Why it cannot be reached |
| --- | --- | --- |
| `vite` 8.3.6 (through Vitest) | GHSA-p4f5-76q4-ffq7 (**critical**): code execution on a development server open to the network | Only a server started with `--host` or `server.host` is affected; no configuration here sets either, and Vitest runs the tests without opening one |
| `cross-spawn` 7.0.6 (through ESLint and Testcontainers) | GHSA-ghv9-86vm-4v8m (**critical**), GHSA-m6qr-m48x-3xhh and GHSA-w3gc-668g-rf8f (high): command injection on Windows | It needs a command name or argument from an attacker. These tools start fixed commands on the developer's machine and in CI |
| `minimatch` 9.0.9, 10.2.6, 11.0.5 (ESLint, Nest CLI, Testcontainers) | GHSA-cf2h-pxjq-68xw (high), GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4, GHSA-hqmv-qgp3-jx75 (moderate): slow or wrong patterns | The patterns are written in this repository |
| `glob` 10.5.0 (Testcontainers) | GHSA-3g3m-2fjr-6pw4 (moderate) | Tests only, on our own paths |
| `esbuild` 0.18.20 (through drizzle-kit) | GHSA-67mh-4wv8-2f99 (moderate): its development server answers any site | drizzle-kit never starts that server |

### ZAP baseline

ZAP 2.17.1 (`ghcr.io/zaproxy/zaproxy@sha256:d0fa70b1d435b883ed66ab97f8b50a5406dc75e9fbaeef80a8884293c8f9437c`), passive
rules only, no add-on updates, on a local production build behind Caddy (HTTPS), with the temporary database
`reih_scan`. Three runs each time: `zap-baseline.py` on each site without a login, and a list of 121 GET addresses
(pages and API, in both languages) as an Agency Admin, a Data Operator and a Platform Admin.

| Date | Build | High | Medium | Low | Informational |
| --- | --- | --- | --- | --- | --- |
| 22 December 2026 | before the header fixes | 0 | 2 kinds | 8 kinds | 5 kinds |
| 23 December 2026 | after them (`d9542be`) | 0 | 3 kinds | 5 kinds | 4 kinds |

Fixed between the two scans:

| Alert | Fix |
| --- | --- |
| 10038 no Content-Security-Policy; 10020 no protection against framing | The headers above |
| 10021 no `X-Content-Type-Options` | The headers above |
| 10037 `X-Powered-By` | Removed from the API and both apps |
| 10011 cookie without Secure | `NEXT_LOCALE` is Secure |
| 10024 and 10111: email and password in the address | **A real weakness.** A log-in sent before the page's script was ready went out as a GET, with the password in the address, the history and the logs. Every form is now a POST |

What the second scan still reports:

| Alert | Risk given by ZAP | Verdict |
| --- | --- | --- |
| 10055 `unsafe-inline` for scripts, and for styles | Medium | Accepted risk, below |
| 10202 no anti-CSRF token in a form | Medium | False alarm, new because the forms are now POST. ZAP looks for a hidden field; the token travels in the `X-CSRF-Token` header, and the API refuses a request without it. A form sent without scripts goes to its own page, which does nothing with it |
| 10035 no HSTS | Low | Not for the local sites; in the server list |
| 10010 cookie not HttpOnly | Low | `NEXT_LOCALE` only; accepted risk, below |
| 10023 debug error message | Low | False alarm: the words "Under construction", a project stage, in our own texts |
| 10044 big redirect | Low | False alarm: `/ar` sends the whole page with its redirect to `/ar/map`; it holds no user data |
| 10096 timestamp | Low | The expiry of a signed link, which is meant to be read |
| 10015 cache directives | Informational | Pages built ahead, the same for everybody; user data comes from the API with `no-store` |
| 10109, 10111, 10112 | Informational | Descriptions, not weaknesses |

ZAP was told not to send forms, but its baseline spider ignored that setting: it sent its own test values to the log-in
and "forgot password" **pages**. No form reached the API; its log holds only the log-ins of the scan's own users.

A second check opened 70 pages of the production build in Chromium (the screens in both languages): no refusal by the CSP, no
console error, and no outside host except `tiles.openfreemap.org`.

## Accepted risks

| Risk | Why it is accepted |
| --- | --- |
| The CSP allows inline scripts and styles | Next.js writes inline scripts into each page. A code per request would forbid building the pages ahead. No code of ours writes HTML from data, and scripts from other hosts and `eval` stay refused |
| The language cookie `NEXT_LOCALE` is not HttpOnly | The language switch writes it in the browser; it holds `ar` or `en`. It is Secure and SameSite=Lax |
| Anyone who gets a signed file link can open that file for at most ten minutes | SRS 3.2 asks for short-lived links; the link is given only to a user who may see the file, and the log hides its signature |
| Login keeps working when Redis is down, with no rate limit | The lockout after five failures is in the database (owner decision of 2026-11-07) |
| A Data Operator edits all content | Content belongs to the platform, not to an agency (docs/decisions.md, P4.1) |
| The advisories of the development tools | None is part of the running system; see the table above |

## Personal data (NFR-11)

| Data | Where | Against the SRS |
| --- | --- | --- |
| Account: email, password hash, role, status, accepted terms, last login, failed attempts | `users`, `invitations` | Account fields (FR-ACC-01, FR-ACC-02, FR-AGY-03) |
| Profile: name, mobile, WhatsApp, job title, photo, broker license number, language, currency | `users` | Profile fields (FR-ACC-05, FR-ACC-06) |
| Agency contact: email, phone, address | `agencies`, `agency_branding` | FR-ADM-01, FR-AGY-01; business data |
| Sales contacts: name, title, phone, WhatsApp, email, languages | `sales_contacts` | FR-DAT-02; given only by a logged reveal |
| Who revealed which contact, and when | `contact_reveals` | FR-CNT-01; kept 12 months |
| A client's name on a catalog | `catalogs`, `catalog_versions` | FR-CAT-01, typed by the broker |
| IP address and browser name of a session | `sessions.ip_address`, `sessions.user_agent` | **Not stored since 22 December 2026**: nothing read them. The columns stay, empty; sessions made before keep their values until P10.2 removes old sessions |
| IP address in the API log | The server's log files | Operational; its retention is set in P10.2 |

Test: `feature/auth/auth.e2e.test.ts`: "NFR-11 a login stores no IP address and no browser name". Removing reveal logs
and audit records older than 12 months is an operations task (P10.2), not done here.

## Check on the server (P0.3)

Nothing here has been checked.

- [ ] HTTP redirects to HTTPS on both names, with a real certificate; TLS 1.2 or later only.
- [ ] HSTS in the server's Caddy, first with a short time, then one year.
- [ ] Only ports 80 and 443 are open; the API, PostgreSQL, Redis and the web apps' own ports are not reachable from
      outside, so nobody can send a false `X-Forwarded-For` straight to the API.
- [ ] The rate limits count the real client address behind Caddy.
- [ ] New production secrets, only in the server's environment; `NODE_ENV=production`; no demo or e2e user.
- [ ] Every image is pinned by version and digest (today Caddy, Redis and PostGIS are pinned by a moving tag).
- [ ] Redis and PostgreSQL have passwords, and the containers do not run as root where the image allows it.
- [ ] SPF and DKIM of the sender domain (D-03).
- [ ] The security headers arrive through the server's Caddy.
- [ ] A second ZAP baseline scan on the real domain.
- [ ] Log rotation, log retention (IP addresses) and somebody who reads the errors (P10.2).
