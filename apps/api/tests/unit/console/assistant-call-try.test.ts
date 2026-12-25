import { describe, expect, it } from 'vitest';
import { callSetup, wavFile } from '../../../src/console/assistant-call-try.js';

/** The command itself calls the real service and is started by hand only. */
describe('assistant:call-try', () => {
  it('limits the token to the model, the voice and the one tool', () => {
    const setup = callSetup({ model: 'gemini-live-1', voice: 'Fola' });
    expect(setup.model).toBe('models/gemini-live-1');
    expect(setup.generationConfig.speechConfig.voiceConfig).toEqual({
      prebuiltVoiceConfig: { voiceName: 'Fola' },
    });
    expect(setup.tools[0]?.functionDeclarations.map(({ name }) => name)).toEqual(['search_units']);
  });

  it('writes raw sound as a WAV file of the right length', () => {
    const file = wavFile(Buffer.alloc(48_000));
    expect(file.toString('latin1', 0, 4)).toBe('RIFF');
    expect(file.toString('latin1', 8, 16)).toBe('WAVEfmt ');
    expect(file.readUInt32LE(4)).toBe(file.length - 8);
    expect(file.readUInt32LE(24)).toBe(24_000);
    expect(file.readUInt32LE(40)).toBe(48_000);
  });
});
