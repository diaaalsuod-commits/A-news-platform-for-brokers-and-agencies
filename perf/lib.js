// Shared helpers for the k6 scripts (NFR-01, NFR-02; reused by P8.2).
// Credentials come only from the environment at run time and are never printed or written.
import { fail } from 'k6';
import http from 'k6/http';

export const BASE_URL = __ENV.BASE_URL || 'https://app.localhost';
export const API = `${BASE_URL}/api/v1`;

/** Logs in once (in setup) and returns the session cookie value for every virtual user. */
export function logIn() {
  const email = __ENV.PERF_EMAIL || 'broker1@sandline.reih-demo.test';
  const password = __ENV.DEMO_USER_PASSWORD;
  if (!password) fail('Set DEMO_USER_PASSWORD in the environment before running k6.');

  const csrf = http.get(`${API}/auth/csrf`);
  if (csrf.status !== 200) fail(`GET /auth/csrf answered ${csrf.status}`);
  const login = http.post(`${API}/auth/login`, JSON.stringify({ email, password }), {
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf.json('token') },
  });
  if (login.status !== 200) fail(`POST /auth/login answered ${login.status}`);
  const session = http.cookieJar().cookiesForURL(BASE_URL).reih_session;
  if (!session || !session[0]) fail('The login set no session cookie.');
  return session[0];
}

/** Request parameters with the session and the language, tagged with the case name. */
export function params(session, name) {
  return {
    headers: {
      Cookie: `reih_session=${session}`,
      'Accept-Language': __ENV.LANG_CODE || 'en',
      // What Chrome sends; k6 decompresses the answer.
      'Accept-Encoding': 'gzip, deflate, br, zstd',
    },
    tags: { case: name },
    responseCallback: http.expectedStatuses(200),
  };
}

/** A small deterministic random generator, so two runs ask for the same boxes. */
export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
