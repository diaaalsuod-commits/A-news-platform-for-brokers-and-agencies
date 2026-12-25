import type { AssistantResponse } from '@reih/contracts';
import type { AnswerText } from '../../policies/assistant/answer-text.policy.js';

/** An answer before it has its conversation. */
export interface Answer extends Omit<
  AssistantResponse,
  'conversationId' | 'displayText' | 'speechText'
> {
  text: AnswerText;
}

/** An answer that is only a text, with the options it offers. */
export const textAnswer = (
  kind: Answer['kind'],
  text: AnswerText,
  more: Partial<Pick<Answer, 'options' | 'project' | 'general' | 'notes'>> = {},
): Answer => ({
  kind,
  text,
  general: false,
  notes: [],
  items: [],
  total: 0,
  options: [],
  project: null,
  map: null,
  data: null,
  rate: null,
  ...more,
});
