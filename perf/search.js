// NFR-02: search suggestions under 500 ms at p95. Run through Caddy; see perf/README.md.
import { check } from 'k6';
import http from 'k6/http';
import { API, logIn, params } from './lib.js';

const ITERATIONS = Number(__ENV.ITERATIONS || 400);
// 2- and 3-character queries in English and Arabic, digits, and longer ones, matching the load
// data's names ("Load Project 1234", "مشروع اختبار 1234", "Load Developer 12", the seeded districts).
// "Lo" and "مش" match all 5,000 projects: the worst case for ranking.
const QUERIES = {
  en2: ['Lo', 'Pr', 'De', 'Da', 'Me', 'Al', 'Ja', 'Qu'],
  en3: ['Loa', 'Pro', 'Dev', 'Dam', 'Mez', 'Jar', 'Kaf', 'Qud'],
  ar2: ['مش', 'اخ', 'مط', 'دم', 'جر', 'ال'],
  ar3: ['مشر', 'اخت', 'مطو', 'دمش', 'جرم', 'الم'],
  digits: ['12', '345', '4999', '07'],
  long: ['Load Project 4999', 'Kafr Sousa', 'Load Developer 7', 'مشروع اختبار 250'],
};
const CASES = Object.keys(QUERIES);

export const options = {
  insecureSkipTLSVerify: true,
  scenarios: {
    search: {
      executor: 'per-vu-iterations',
      vus: Number(__ENV.VUS || 1),
      iterations: ITERATIONS,
      maxDuration: '30m',
    },
  },
  summaryTrendStats: ['min', 'med', 'avg', 'p(90)', 'p(95)', 'max', 'count'],
  thresholds: {
    'http_req_duration{endpoint:search}': ['p(95)<500'],
    ...Object.fromEntries(CASES.map((name) => [`http_req_duration{case:${name}}`, ['p(95)<500']])),
  },
};

export function setup() {
  return { session: logIn() };
}

export default function (data) {
  const name = CASES[__ITER % CASES.length];
  const list = QUERIES[name];
  const q = list[Math.floor(__ITER / CASES.length) % list.length];
  const request = params(data.session, name);
  request.tags.endpoint = 'search';
  const response = http.get(`${API}/search?q=${encodeURIComponent(q)}`, request);
  check(response, { 'status 200': (r) => r.status === 200 });
}
