import {
  type AssistantModelOutput,
  assistantModelOutputJsonSchema,
  assistantModelOutputSchema,
} from '@reih/contracts';

/** The model's text as an answer, or null when it is not JSON, not in the schema, or a chat without words. */
export type ReadModelOutput = (text: string) => AssistantModelOutput | null;

/** The schema for these property types: how the provider is asked, and how its text is read. */
export function modelOutput(propertyTypeCodes: readonly string[]): {
  schema: Record<string, unknown>;
  read: ReadModelOutput;
} {
  const [first, ...others] = propertyTypeCodes;
  if (first === undefined) throw new RangeError('At least one property type is needed');
  const codes: [string, ...string[]] = [first, ...others];
  const zodSchema = assistantModelOutputSchema(codes);
  return {
    schema: assistantModelOutputJsonSchema(codes),
    read: (text) => {
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        return null;
      }
      const output = zodSchema.safeParse(json).data ?? null;
      return output?.intent === 'CHAT' && !output.reply?.trim() ? null : output;
    },
  };
}
