import { describe, expect, it } from 'vitest';
import { refusalOf } from '../../../src/policies/contacts/reveal.policy.js';

describe('RevealPolicy (BR-10)', () => {
  it('BR-10 an active agency may reveal an available contact', () => {
    expect(refusalOf({ agencyActive: true, contactAvailable: true })).toBeNull();
  });

  it('BR-10 a suspended agency is refused first, whatever the contact', () => {
    for (const contactAvailable of [true, false]) {
      expect(refusalOf({ agencyActive: false, contactAvailable })).toBe('AGENCY_SUSPENDED');
    }
  });

  it('BR-10 a contact that is inactive or not on the project is refused', () => {
    expect(refusalOf({ agencyActive: true, contactAvailable: false })).toBe(
      'CONTACT_NOT_AVAILABLE',
    );
  });
});
