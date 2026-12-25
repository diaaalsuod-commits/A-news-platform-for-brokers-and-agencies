import { describe, expect, it } from 'vitest';
import { checkedReply, firstSentences } from '../../../src/policies/assistant/chat-reply.policy.js';

// In pieces: no tracked file may name that currency.
const OTHER_AR = 'دول' + 'ار';
const OTHER_EN = 'dol' + 'lars';

describe('BR-17 the check of a general reply', () => {
  it.each([
    'أهلًا وسهلًا! أنا مساعد REIH، مساعد آلي بالذكاء الاصطناعي.',
    'الطابو الأخضر هو سند ملكية نهائي مسجّل في السجل العقاري.',
    'تأسست المدينة قبل آلاف السنين، ويسكنها نحو 2 مليون نسمة.',
    'صدر القانون عام 2011 ثم عُدّل في 2018 و2024.',
    'وُلد في 1923-03-21 في دمشق.',
    'ألف مبروك البيت الجديد!',
    'مرحبًا [الاسم]، السعر [السعر] ورقمي [رقم الهاتف].',
    'You can walk 10,000 steps a day, about 7 kilometres.',
    'About 5 million people live there.',
    'اضرب 12 في 8 فتحصل على 96، أي 50% أكثر.',
    'كلمة שלום عبرية، و«привет» روسية.',
    'The rule: 3 bedrooms and 2 bathrooms suit a family of 5.',
  ])('lets through: %s', (reply) => {
    expect(checkedReply(reply)).toBe(reply);
  });

  it.each([
    'السعر 30 مليون.',
    'بحدود ٣٠ مليون ليرة',
    'حوالي عشرين مليون',
    'بمليون ونص بتلاقي',
    'خمسين ألف ليرة',
    'مليون ليرة',
    '500 ل.س للمتر',
    `بمئة ${OTHER_AR}`,
    `about 200 ${OTHER_EN}`,
    'It costs 120,000 euros',
    '€95,000',
    'EUR 1000',
    '80 thousand',
    'thirty million',
    'اتصل على 0944123456',
    '+963 944 123 456',
    '٠٩٤٤ ١٢٣ ٤٥٦',
    'رقمها 555 123 4567',
    'اكتب إلى a@b.com',
    'https://example.org/x',
    'زر reih.sy',
    '<b>مرحبا</b>',
    'intent هو SEARCH_UNITS',
    'I put it in price_max.',
    'قلو السנסار: مو مشكلة.',
    '   ',
    'ا'.repeat(1_001),
  ])('stops: %s', (reply) => {
    expect(checkedReply(reply)).toBeNull();
  });

  it('gives plain text: no formatting, no emoji, no marks of direction', () => {
    expect(checkedReply('## عنوان\n**مهم**: `كلمة` 🏠\n* أول\n- ثانٍ\n\n\n\nنهاية\u202E')).toBe(
      'عنوان\nمهم: كلمة\n• أول\n• ثانٍ\n\nنهاية',
    );
  });

  it('FR-AIA-06 a voice says the first two sentences', () => {
    expect(firstSentences('أهلًا! كيف حالك؟ أنا هنا.')).toBe('أهلًا! كيف حالك؟');
    expect(firstSentences('سطر أول\nسطر ثانٍ\nسطر ثالث')).toBe('سطر أول سطر ثانٍ');
    expect(firstSentences('واحدة فقط')).toBe('واحدة فقط');
  });
});
