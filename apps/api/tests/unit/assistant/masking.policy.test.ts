import { describe, expect, it } from 'vitest';
import { maskContacts } from '../../../src/policies/assistant/masking.policy.js';

describe('NFR-18 phone numbers and emails are masked before the text leaves the server', () => {
  it.each([
    '0944 123 456',
    '0944123456',
    '0944-123-456',
    '٠٩٤٤١٢٣٤٥٦',
    '+963 944 123 456',
    '+963944123456',
    '00963944123456',
    '963944123456',
    '944123456',
    '944 123 456',
    '(011) 222 3344',
    '011-2223344',
    '0112223344',
    '222-3344',
    '11-222-3344',
    '+49 151 23456789',
  ])('masks %s, wherever it stands', (phone) => {
    for (const text of [phone, `زبوني ${phone} بدو شقة`, `بدي شقة، رقمي ${phone}.`]) {
      const masked = maskContacts(text);
      expect(masked).toContain('[phone]');
      expect(masked.replace(/\D/g, '')).toBe('');
    }
  });

  it.each([
    '30000000',
    '30,000,000',
    '30.000.000',
    '30 000 000',
    '100000000',
    '900000000',
    '900 000 000',
    '3500000000',
    '30 مليون',
    '10-20 مليون',
    '100000-200000',
    '2027-2028',
    'بين 90 و 120 متر',
    '01/02/2027',
    'شقة 3 غرف 120 متر بـ 30 مليون',
    '1,250,000.50',
  ])('keeps %s, which is no phone number', (text) => {
    expect(maskContacts(text)).toBe(text);
  });

  it('keeps an amount that stands beside a phone number', () => {
    expect(maskContacts('30000000 0944123456')).toBe('30000000 [phone]');
    expect(maskContacts('رقمه +963944123456 30 مليون')).toBe('رقمه [phone] 30 مليون');
  });

  it('writes Arabic digits as 0 to 9, the same amount', () => {
    expect(maskContacts('أقل من ٣٠ مليون')).toBe('أقل من 30 مليون');
  });

  it.each(['ahmad@example.com', 'ahmad.k+reih@mail.example.sy'])('masks the email %s', (email) => {
    expect(maskContacts(`ابعتلي على ${email} لو سمحت`)).toBe('ابعتلي على [email] لو سمحت');
  });
});
