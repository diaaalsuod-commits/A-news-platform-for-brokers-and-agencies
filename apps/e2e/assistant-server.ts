import { readFileSync } from 'node:fs';
import { runFile } from './run-folder';

/**
 * The assistant's specs ask only the fake language model (docs/plans/ai-assistant.md, C3). dev-server.ts sets
 * it for the server that a run starts. A `pnpm dev` that already ran may have the real one, whose calls are
 * counted and leave this computer, so with such a server these specs stop before their first question.
 */
export function assertFakeAssistant(): void {
  const log = readFileSync(runFile('dev.log'), 'utf8');
  if (!log.includes('started by the e2e run')) {
    throw new Error(
      'Stop the running pnpm dev first: the assistant specs need the server of this run.',
    );
  }
}
