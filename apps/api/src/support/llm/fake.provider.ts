import { LlmError, type LlmProvider, type LlmReply, type LlmRequest } from './llm-provider.js';

/**
 * Answers from a function, for the tests, the e2e runs and CI: no network, no quota, the same result each
 * time. An input it does not know is a service that does not answer, never an invented answer.
 */
export class FakeProvider implements LlmProvider {
  constructor(
    readonly model: string,
    private readonly answer: (request: LlmRequest) => string | null,
  ) {}

  async complete(request: LlmRequest): Promise<LlmReply> {
    const text = this.answer(request);
    if (text === null) throw new LlmError('unavailable');
    return { text, tokens: { input: 0, output: 0, thought: 0 } };
  }
}
