import { deflateSync } from 'node:zlib';

/**
 * A map style with no network at all: a background and a few shapes around every point of Damascus
 * the tests use, so the drawn map is not blank and needs no tile server.
 */
export const LOCAL_MAP_STYLE = {
  version: 8,
  name: 'reih-test-local',
  sources: {
    shapes: {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [
          [36.2457, 33.5022],
          [36.2371, 33.5388],
        ].map(([lng, lat]) => ({
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [(lng as number) - 0.004, (lat as number) - 0.003],
                [(lng as number) + 0.004, (lat as number) - 0.003],
                [(lng as number) + 0.004, (lat as number) + 0.003],
                [(lng as number) - 0.004, (lat as number) + 0.003],
                [(lng as number) - 0.004, (lat as number) - 0.003],
              ],
            ],
          },
        })),
      },
    },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#e6eef0' } },
    { id: 'blocks', type: 'fill', source: 'shapes', paint: { 'fill-color': '#9ec5d6' } },
    {
      id: 'edges',
      type: 'line',
      source: 'shapes',
      paint: { 'line-color': '#335566', 'line-width': 3 },
    },
  ],
};

function crc32(bytes: Buffer): number {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** A 64×40 PNG drawn here (D-02): two colour bands, enough to be a real picture. */
export const PNG = (() => {
  const width = 64;
  const height = 40;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  const rows: number[] = [];
  for (let y = 0; y < height; y += 1) {
    rows.push(0);
    for (let x = 0; x < width; x += 1) rows.push(y < 20 ? 40 : 200, 120, x * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
})();
