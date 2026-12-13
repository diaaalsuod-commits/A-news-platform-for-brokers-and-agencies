// NFR-03: opening the card of a project with 500 units, answered by GET /projects/:id, under 1.5 s
// at p95. The units pages (each sort) and the unit card are measured next to it. Run through Caddy;
// see perf/README.md for PROJECT_IDS.
import { check, fail } from 'k6';
import http from 'k6/http';
import { Trend } from 'k6/metrics';
import { API, logIn, params } from './lib.js';

const ITERATIONS = Number(__ENV.ITERATIONS || 400);
const CASES = [
  'card',
  'card_usd_sqft',
  'units_floor',
  'units_price',
  'units_size',
  'units_layout',
  'units_available',
  'unit_card',
];
// The JSON body in bytes after decompression.
const payload = new Trend('body_bytes');

export const options = {
  insecureSkipTLSVerify: true,
  scenarios: {
    project_card: {
      executor: 'per-vu-iterations',
      vus: Number(__ENV.VUS || 1),
      iterations: ITERATIONS,
      maxDuration: '30m',
    },
  },
  summaryTrendStats: ['min', 'med', 'avg', 'p(90)', 'p(95)', 'max', 'count'],
  thresholds: Object.fromEntries(
    CASES.flatMap((name) => [
      [`http_req_duration{case:${name}}`, ['p(95)<1500']],
      [`body_bytes{case:${name}}`, ['max>=0']],
    ]),
  ),
};

export function setup() {
  const ids = (__ENV.PROJECT_IDS || '').split(',').filter(Boolean);
  if (ids.length === 0) fail('Set PROJECT_IDS to the ids of the projects with 500 units.');
  const session = logIn();
  const projects = ids.map((id) => {
    const page = http.get(`${API}/projects/${id}/units?pageSize=100`, params(session, 'setup'));
    if (page.json('total') !== 500) fail(`Project ${id} has ${page.json('total')} units, not 500.`);
    return { id, unitIds: page.json('items.#.id') };
  });
  return { session, projects };
}

export default function (data) {
  const name = CASES[__ITER % CASES.length];
  const round = Math.floor(__ITER / CASES.length);
  const { id, unitIds } = data.projects[(round + __VU * 7) % data.projects.length];
  // Every page of 100 in turn, the last ones too.
  const page = `pageSize=100&page=${(round % 5) + 1}`;
  const path = {
    card: '',
    card_usd_sqft: '?currency=USD&areaUnit=sqft',
    units_floor: `/units?sort=floor&${page}`,
    units_price: `/units?sort=price&order=desc&${page}`,
    units_size: `/units?sort=size&${page}`,
    units_layout: `/units?sort=layout&${page}`,
    units_available: '/units?status=available&sort=price&pageSize=100',
    unit_card: `/units/${unitIds[round % unitIds.length]}`,
  }[name];
  const response = http.get(`${API}/projects/${id}${path}`, {
    ...params(data.session, name),
    responseType: 'binary',
  });
  check(response, { 'status 200': (r) => r.status === 200 });
  payload.add(response.body.byteLength, { case: name });
}
