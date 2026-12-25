import { describe, expect, it } from 'vitest';
import {
  assistantMessageRequestSchema,
  assistantModelOutputJsonSchema,
  assistantModelOutputSchema,
} from './assistant.js';

const schema = assistantModelOutputSchema(['apartment', 'villa']);
const answer = {
  intent: 'SEARCH_UNITS',
  mode: 'NEW',
  set: { place_text: 'المزة', price_max: 30_000_000 },
  clear: [],
  topic: null,
  price_unit: 'UNSPECIFIED',
  price_currency: 'NOT_SAID',
};
const withSet = (set: Record<string, unknown>) => ({ ...answer, set });

describe("the language model's answer (docs/plans/ai-assistant.md, section 5)", () => {
  it('accepts filters that are named, null or missing', () => {
    expect(schema.safeParse(answer).success).toBe(true);
    expect(schema.safeParse(withSet({ place_text: null, bedrooms_min: null })).success).toBe(true);
  });

  it.each([
    ['a field it does not know', { ...answer, text: 'text' }],
    ['a filter it does not know', withSet({ phone: '1' })],
    ['a property type that is not offered', withSet({ property_type: 'castle' })],
    ['a price that is not whole', withSet({ price_max: 1.5 })],
    ['a negative price', withSet({ price_min: -1 })],
    ['seven bedrooms', withSet({ bedrooms_min: 7 })],
    ['a place longer than 80 characters', withSet({ place_text: 'x'.repeat(81) })],
    ['a fifth quarter', withSet({ handover_to_quarter: 5 })],
    ['an unknown intent', { ...answer, intent: 'POEM' }],
    ['a missing topic', { ...answer, topic: undefined }],
    ['a currency left empty', { ...answer, price_currency: null }],
  ])('refuses %s', (_name, value) => {
    expect(schema.safeParse(value).success).toBe(false);
  });

  it('gives the provider a plain JSON Schema with the same rules', () => {
    const json = assistantModelOutputJsonSchema(['apartment', 'villa']) as {
      required: string[];
      additionalProperties: boolean;
      properties: { set: { required?: string[]; properties: Record<string, unknown> } };
    };
    expect(json).not.toHaveProperty('$schema');
    expect(json.additionalProperties).toBe(false);
    expect(json.required).toEqual([
      'intent',
      'mode',
      'set',
      'clear',
      'topic',
      'price_unit',
      'price_currency',
    ]);
    const { set } = json.properties;
    expect(set.required ?? []).toEqual([]);
    expect(set.properties.place_text).toEqual({ type: ['string', 'null'], maxLength: 80 });
    expect(set.properties.price_max).toEqual({ type: ['integer', 'null'], minimum: 0 });
    expect(set.properties.bedrooms_min).toEqual({
      type: ['integer', 'null'],
      minimum: 0,
      maximum: 6,
    });
    expect(set.properties.property_type).toEqual({
      anyOf: [{ type: 'string', enum: ['apartment', 'villa'] }, { type: 'null' }],
    });
  });
});

describe('POST /assistant/messages', () => {
  const ok = (body: unknown) => assistantMessageRequestSchema.safeParse(body).success;

  it('FR-AIA-07 a message has 1 to 300 characters', () => {
    expect(ok({ message: 'x'.repeat(300) })).toBe(true);
    expect(ok({ message: 'x'.repeat(301) })).toBe(false);
    expect(ok({ message: '   ' })).toBe(false);
  });

  it('is a message or the choice of an option, never both and never neither', () => {
    expect(ok({ choiceId: 'OLD_POUND' })).toBe(true);
    expect(ok({ message: 'x', choiceId: 'OLD_POUND' })).toBe(false);
    expect(ok({})).toBe(false);
  });

  it('names no user and no agency', () => {
    expect(ok({ message: 'x', userId: '1' })).toBe(false);
    expect(assistantMessageRequestSchema.parse({ message: 'x', currency: 'eur' }).currency).toBe(
      'EUR',
    );
  });
});
