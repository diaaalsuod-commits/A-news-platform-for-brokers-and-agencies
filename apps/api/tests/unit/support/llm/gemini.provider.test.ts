import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { serializeError } from '../../../../src/support/http/log-safety.js';
import {
  geminiConnectionProblem,
  GeminiProvider,
  LlmError,
} from '../../../../src/support/llm/index.js';

const KEY = 'test-key-1234567890';
const REQUEST = {
  instructions: 'Return JSON.',
  input: '{"state":null,"message":"شقة بالمزة"}',
  schema: { type: 'object', properties: { ok: { type: 'boolean' } } },
};
const completed = (text: string, more: object = {}) => ({
  id: 'v1_test',
  status: 'completed',
  steps: [
    { type: 'thought', signature: 'abc' },
    { type: 'model_output', content: [{ type: 'text', text }] },
  ],
  usage: { total_input_tokens: 900, total_output_tokens: 70, total_thought_tokens: 5 },
  ...more,
});

type Handler = (request: IncomingMessage, response: ServerResponse, body: string) => void;

/** The provider against a local stub server; nothing here reaches the real one. */
describe('GeminiProvider', () => {
  let server: Server;
  let handler: Handler;
  let calls: { method: string; url: string; headers: IncomingMessage['headers']; body: string }[];

  beforeEach(async () => {
    calls = [];
    server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        calls.push({
          method: request.method ?? '',
          url: request.url ?? '',
          headers: request.headers,
          body,
        });
        handler(request, response, body);
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  });

  afterEach(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const answer = (status: number, body: unknown): void => {
    handler = (_request, response) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(typeof body === 'string' ? body : JSON.stringify(body));
    };
  };
  const provider = (timeoutMs?: number) =>
    new GeminiProvider({
      apiKey: KEY,
      model: 'gemini-test',
      baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      ...(timeoutMs === undefined ? {} : { timeoutMs }),
    });
  const failure = async (timeoutMs?: number): Promise<LlmError> => {
    const error: unknown = await provider(timeoutMs)
      .complete(REQUEST)
      .catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(LlmError);
    return error as LlmError;
  };

  it('gives the text of the model and its tokens, and leaves the thoughts out', async () => {
    answer(200, completed('{"ok":true}'));
    expect(await provider().complete(REQUEST)).toEqual({
      text: '{"ok":true}',
      tokens: { input: 900, output: 70, thought: 5 },
    });
  });

  it('asks for structured output and for nothing to be stored', async () => {
    answer(200, completed('{}'));
    await provider().complete(REQUEST);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/v1beta/interactions' });
    expect(JSON.parse(calls[0]?.body ?? '')).toEqual({
      model: 'gemini-test',
      system_instruction: REQUEST.instructions,
      input: REQUEST.input,
      store: false,
      response_format: { type: 'text', mime_type: 'application/json', schema: REQUEST.schema },
      generation_config: { thinking_level: 'minimal', max_output_tokens: 1_000 },
    });
  });

  it('NFR-10 sends the key in a header only, never in the address or the body', async () => {
    answer(200, completed('{}'));
    await provider().complete(REQUEST);
    expect(calls[0]?.headers['x-goog-api-key']).toBe(KEY);
    expect(calls[0]?.url).not.toContain(KEY);
    expect(calls[0]?.body).not.toContain(KEY);
  });

  it.each([
    [400, 'invalid_request', 'bad_request'],
    [400, 'failed_precondition', 'refused'],
    [401, 'authentication', 'refused'],
    [402, 'payment_required', 'refused'],
    [403, 'permission_denied', 'refused'],
    [404, 'model_not_found', 'bad_request'],
    [429, 'quota_exceeded', 'quota'],
    [429, 'rate_limit_exceeded', 'rate_limited'],
    [429, 'too_many_requests', 'rate_limited'],
    [500, 'api_error', 'unavailable'],
    [503, 'service_unavailable', 'unavailable'],
    [504, 'deadline_exceeded', 'timeout'],
  ])('HTTP %i %s is "%s"', async (status, code, kind) => {
    answer(status, { error: { code, message: 'Why it failed.' } });
    const error = await failure();
    expect(error).toMatchObject({ kind, status, code });
    expect(error.providerMessage()).toBe('Why it failed.');
  });

  it('NFR-10 NFR-18 neither the key nor the words of the provider reach the log', async () => {
    answer(400, { error: { code: 'invalid_request', message: `Bad input شقة بالمزة ${KEY}` } });
    const error = await failure();
    expect(error.providerMessage()).toBe('Bad input شقة بالمزة [key]');
    const logged = JSON.stringify(serializeError(error));
    expect(logged).toContain('bad_request');
    expect(logged).not.toContain('المزة');
    expect(logged).not.toContain(KEY);
    expect(JSON.stringify(serializeError(new Error('x', { cause: error })))).not.toContain('المزة');
  });

  it.each([
    ['no answer at all', 0],
    ['an answer that stops half way', 1],
  ])('gives up after its time limit: %s', async (_name, begins) => {
    handler = (_request, response) => {
      if (begins) response.writeHead(200).write('{"status":');
    };
    const started = performance.now();
    expect((await failure(150)).kind).toBe('timeout');
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it('ends at once when nobody waits for the answer any more', async () => {
    const giveUp = new AbortController();
    handler = () => giveUp.abort();
    await expect(provider().complete({ ...REQUEST, signal: giveUp.signal })).rejects.toMatchObject({
      kind: 'aborted',
    });
  });

  it('an answer cut at the token limit is incomplete, not a result', async () => {
    answer(200, completed('{"ok":', { status: 'incomplete' }));
    expect(await failure()).toMatchObject({ kind: 'incomplete', code: 'incomplete' });
  });

  it('a completed answer without a text is incomplete', async () => {
    answer(200, { status: 'completed', steps: [] });
    expect((await failure()).kind).toBe('incomplete');
  });

  it('a page that is not JSON is "unavailable", and its text is kept nowhere', async () => {
    answer(200, '<html>proxy</html>');
    const error = await failure();
    expect(error.kind).toBe('unavailable');
    expect(error.providerMessage()).toBeNull();
  });

  it('a refused connection is "unavailable", with the code of the connection', async () => {
    const offline = provider();
    await new Promise((resolve) => server.close(resolve));
    await expect(offline.complete(REQUEST)).rejects.toMatchObject({
      kind: 'unavailable',
      status: null,
      code: 'ECONNREFUSED',
    });
    server.listen(0);
  });

  it('does not follow a redirect, which would take the key to another address', async () => {
    handler = (_request, response) => {
      response.writeHead(307, { location: '/elsewhere' }).end();
    };
    expect((await failure()).kind).toBe('unavailable');
    expect(calls.map(({ url }) => url)).toEqual(['/v1beta/interactions']);
  });

  it('NFR-19 the check of the connection is satisfied by any HTTP answer, and sends no key', async () => {
    const { port } = server.address() as AddressInfo;
    answer(403, { error: { code: 403, message: 'No key.' } });
    expect(await geminiConnectionProblem(`http://127.0.0.1:${port}`)).toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe('GET');
    expect(calls[0]?.headers).not.toHaveProperty('x-goog-api-key');
  });

  it('NFR-19 the check of the connection says why there is none', async () => {
    const { port } = server.address() as AddressInfo;
    handler = () => undefined;
    expect(await geminiConnectionProblem(`http://127.0.0.1:${port}`, 50)).toBe('timeout');
    const closed = createServer();
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve));
    const free = (closed.address() as AddressInfo).port;
    await new Promise((resolve) => closed.close(resolve));
    expect(await geminiConnectionProblem(`http://127.0.0.1:${free}`)).toBe('ECONNREFUSED');
  });
});
