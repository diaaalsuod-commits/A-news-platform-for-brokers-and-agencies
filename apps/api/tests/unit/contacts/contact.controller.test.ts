import { describe, expect, it } from 'vitest';
import { rateLimitsOf } from '../../../src/middleware/rate-limit.js';
import { ContactController } from '../../../src/controllers/contacts/contact.controller.js';

describe('contact reveal rate limit', () => {
  it('NFR-08 20 reveals per user in 15 minutes, and 503 without Redis', () => {
    const limits = rateLimitsOf(ContactController.prototype.reveal);
    expect(limits).toMatchObject([
      { name: 'contact-reveal', limit: 20, windowSeconds: 900, whenRedisDown: 'reject' },
    ]);
    const key = limits[0]?.key as (request: unknown) => string;
    expect(key({ user: { id: 'user-1' }, ip: '198.51.100.1' })).toBe('user-1');
  });
});
