// NFR-01: the map query for the visible area under 1 s at p95 with 5,000 published projects.
// Run through Caddy (the browser's path); see perf/README.md.
import { check } from 'k6';
import http from 'k6/http';
import { Trend } from 'k6/metrics';
import { API, logIn, params, seeded } from './lib.js';

const ITERATIONS = Number(__ENV.ITERATIONS || 300);
const CASES = ['syria', 'damascus', 'damascus_filtered', 'zoomed', 'count_syria', 'count_filtered'];
// The JSON body in bytes after decompression; the bytes on the wire are measured with curl (README).
const payload = new Trend('body_bytes');

export const options = {
  insecureSkipTLSVerify: true,
  scenarios: {
    map: {
      executor: 'per-vu-iterations',
      vus: Number(__ENV.VUS || 1),
      iterations: ITERATIONS,
      maxDuration: '30m',
    },
  },
  summaryTrendStats: ['min', 'med', 'avg', 'p(90)', 'p(95)', 'max', 'count'],
  thresholds: Object.fromEntries(
    CASES.flatMap((name) => [
      [`http_req_duration{case:${name}}`, ['p(95)<1000']],
      [`body_bytes{case:${name}}`, ['max>=0']],
    ]),
  ),
};

const SYRIA = '35.5,32.2,42.5,37.4';
const DAMASCUS = '35.92,33.21,36.67,33.81';

export function setup() {
  const session = logIn();
  const options = http.get(`${API}/map/filter-options`, params(session, 'setup')).json();
  const damascus = options.governorates.find((governorate) => governorate.nameEn === 'Damascus');
  const layouts = options.layouts.filter((layout) => [1, 2].includes(layout.bedrooms));
  const filters = [
    `governorateIds=${damascus.id}`,
    `developerIds=${options.developers
      .slice(0, 20)
      .map((developer) => developer.id)
      .join(',')}`,
    'priceMin=5000000&priceMax=30000000',
    'handoverFrom=2027Q1&handoverTo=2029Q4&ready=true',
    'stages=under_construction,ready',
    `propertyTypeIds=${options.propertyTypes
      .slice(0, 2)
      .map((type) => type.id)
      .join(',')}`,
    `layoutIds=${layouts.map((layout) => layout.id).join(',')}`,
    'sizeMin=50&sizeMax=200',
  ].join('&');
  const centres = options.governorates.flatMap((governorate) =>
    governorate.districts.map((district) => district.center),
  );
  return { session, filters, centres };
}

/** A 1280 × 800 px view at a zoom of 10 to 14 around a district centre. */
function zoomedBox(random, centres) {
  const centre = centres[Math.floor(random() * centres.length)];
  const zoom = 10 + random() * 4;
  const degreesPerPixel = 360 / (256 * 2 ** zoom);
  const halfWidth = (1280 / 2) * degreesPerPixel;
  const halfHeight = (800 / 2) * degreesPerPixel * Math.cos((centre.lat * Math.PI) / 180);
  return [
    centre.lng - halfWidth,
    centre.lat - halfHeight,
    centre.lng + halfWidth,
    centre.lat + halfHeight,
  ]
    .map((value) => value.toFixed(6))
    .join(',');
}

export default function (data) {
  const random = seeded(__ITER + 1);
  const name = CASES[__ITER % CASES.length];
  const url = {
    syria: `${API}/map/projects?bbox=${SYRIA}`,
    damascus: `${API}/map/projects?bbox=${DAMASCUS}`,
    damascus_filtered: `${API}/map/projects?bbox=${DAMASCUS}&${data.filters}`,
    zoomed: `${API}/map/projects?bbox=${zoomedBox(random, data.centres)}`,
    count_syria: `${API}/map/projects/count?bbox=${SYRIA}`,
    count_filtered: `${API}/map/projects/count?bbox=${DAMASCUS}&${data.filters}`,
  }[name];
  const response = http.get(url, { ...params(data.session, name), responseType: 'binary' });
  check(response, { 'status 200': (r) => r.status === 200 });
  payload.add(response.body.byteLength, { case: name });
}
