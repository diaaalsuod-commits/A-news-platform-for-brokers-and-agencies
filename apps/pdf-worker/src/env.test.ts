import { describe, expect, it } from 'vitest';
import { DEFAULT_MAP_STYLE_URL, EnvValidationError, parseEnv } from './env.js';

describe('parseEnv', () => {
  it('fails when REDIS_URL is missing and names it', () => {
    const source = { NODE_ENV: 'test', LOG_LEVEL: 'silent' };
    expect(() => parseEnv(source)).toThrow(EnvValidationError);
    expect(() => parseEnv(source)).toThrow(/REDIS_URL/);
  });

  it('names DATABASE_URL and FILES_DIR when they are missing, never a value', () => {
    const source = { NODE_ENV: 'test', LOG_LEVEL: 'silent', REDIS_URL: 'redis://secret-host:6379' };
    expect(() => parseEnv(source)).toThrow(/DATABASE_URL, FILES_DIR/);
    expect(() => parseEnv(source)).not.toThrow(/secret-host/);
  });

  it('FR-CAT-04 the map style is OpenFreeMap unless another https style is given', () => {
    const source = {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      REDIS_URL: 'redis://localhost:6379',
      DATABASE_URL: 'postgres://u:p@localhost:5432/reih',
      FILES_DIR: './.data/files',
    };
    expect(parseEnv(source).MAP_STYLE_URL).toBe(DEFAULT_MAP_STYLE_URL);
    expect(parseEnv({ ...source, MAP_STYLE_URL: '' }).MAP_STYLE_URL).toBe(DEFAULT_MAP_STYLE_URL);
    expect(() => parseEnv({ ...source, MAP_STYLE_URL: 'http://tiles.example/style' })).toThrow(
      /MAP_STYLE_URL/,
    );
  });
});
