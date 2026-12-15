import { describe, expect, it } from 'vitest';
import { SeedRefused } from '../../../src/database/seeders/seed-helpers.js';
import { assertE2eAllowed } from '../../../src/console/e2e-guards.js';

const local = {
  NODE_ENV: 'development',
  APP_URL: 'https://app.localhost',
  OPS_URL: 'https://ops.localhost',
  DATABASE_URL: 'postgres://reih:secret-db-password@localhost:5432/reih',
  REDIS_URL: 'redis://localhost:6379',
};

describe('e2e commands guard', () => {
  it('allows a development stack on *.localhost with the database and Redis on this machine', () => {
    expect(() => assertE2eAllowed(local)).not.toThrow();
    expect(() => assertE2eAllowed({ ...local, NODE_ENV: 'test' })).not.toThrow();
  });

  it('refuses when NODE_ENV is production, even on *.localhost', () => {
    expect(() => assertE2eAllowed({ ...local, NODE_ENV: 'production' })).toThrow(SeedRefused);
    expect(() => assertE2eAllowed({ ...local, NODE_ENV: 'production' })).toThrow(/production/);
  });

  it.each([
    'https://app.reih.ae',
    'https://localhost',
    'https://app.localhost.evil.test',
    'https://app.localhost@evil.test',
    'not a url',
  ])('refuses an APP_URL of %s', (url) => {
    expect(() => assertE2eAllowed({ ...local, APP_URL: url })).toThrow(SeedRefused);
  });

  it('refuses when only OPS_URL is not local', () => {
    expect(() => assertE2eAllowed({ ...local, OPS_URL: 'https://ops.reih.ae' })).toThrow(
      SeedRefused,
    );
  });

  it.each([
    'postgres://reih:pw@localhost:5432/reih',
    'postgres://reih:pw@127.0.0.1:5432/reih',
    'postgresql://reih:pw@[::1]:5432/reih',
    'postgres://reih:pw@db.localhost:5432/reih',
  ])('allows a DATABASE_URL of %s', (url) => {
    expect(() => assertE2eAllowed({ ...local, DATABASE_URL: url })).not.toThrow();
  });

  it.each([
    'postgres://reih:pw@db.reih.ae:5432/reih',
    'postgres://reih:pw@postgres:5432/reih',
    'postgres://reih:pw@10.0.0.5:5432/reih',
    'postgres://reih:pw@localhost.evil.test:5432/reih',
    'postgres://localhost:pw@evil.test:5432/reih',
    'not a url',
  ])('refuses a DATABASE_URL of %s, naming the variable but not its value', (url) => {
    const run = () => assertE2eAllowed({ ...local, DATABASE_URL: url });
    expect(run).toThrow(SeedRefused);
    expect(run).toThrow(/DATABASE_URL/);
    expect(run).not.toThrow(/pw|evil|reih\.ae|10\.0\.0\.5/);
  });

  it.each(['redis://cache.reih.ae:6379', 'redis://redis:6379', 'rediss://192.168.1.20:6380'])(
    'refuses a REDIS_URL of %s',
    (url) => {
      const run = () => assertE2eAllowed({ ...local, REDIS_URL: url });
      expect(run).toThrow(SeedRefused);
      expect(run).toThrow(/REDIS_URL/);
    },
  );

  it('allows a REDIS_URL on 127.0.0.1 or [::1]', () => {
    expect(() => assertE2eAllowed({ ...local, REDIS_URL: 'redis://127.0.0.1:6379' })).not.toThrow();
    expect(() => assertE2eAllowed({ ...local, REDIS_URL: 'redis://[::1]:6379' })).not.toThrow();
  });
});
