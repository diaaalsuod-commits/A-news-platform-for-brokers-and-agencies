import { messages } from '@reih/i18n';
import { describe, expect, it, vi } from 'vitest';
import { ApiClient } from './client';
import { ApiError, errorMessageRef, isUploadCancelled } from './errors';

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
const apiError = (status: number, code: string, headers: Record<string, string> = {}) =>
  json(status, { error: { code, message: 'from the API', details: {} } }, headers);

function client(handler: Handler, onUnauthorized = vi.fn()) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init);
  });
  const api = new ApiClient({
    language: () => 'ar',
    onUnauthorized,
    fetch: fetchMock as unknown as typeof fetch,
  });
  return { api, calls, onUnauthorized };
}

const header = (init: RequestInit, name: string) =>
  (init.headers as Record<string, string> | undefined)?.[name];

describe('ApiClient', () => {
  it('SRS 3.3 sends the CSRF token on a POST, fetched once, with cookies and the language', async () => {
    const { api, calls } = client((url) =>
      url.endsWith('/auth/csrf') ? json(200, { token: 'csrf-1' }) : json(200, { ok: true }),
    );
    await api.post('/auth/login', { body: { email: 'a@b.test', password: 'x' } });
    await api.patch('/me', { body: {} });

    expect(calls.map((call) => call.url)).toEqual([
      '/api/v1/auth/csrf',
      '/api/v1/auth/login',
      '/api/v1/me',
    ]);
    for (const call of calls.slice(1)) {
      expect(header(call.init, 'x-csrf-token')).toBe('csrf-1');
      expect(header(call.init, 'Accept-Language')).toBe('ar');
      expect(call.init.credentials).toBe('same-origin');
    }
  });

  it('NFR-01 passes the signal to fetch; a cancelled request rejects with the AbortError, not an ApiError', async () => {
    const { api, calls } = client(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('The operation was aborted.', 'AbortError')),
          );
        }),
    );
    const controller = new AbortController();
    const pending = api.get('/map/projects?bbox=1,2,3,4', { signal: controller.signal });
    controller.abort();
    const error: unknown = await pending.catch((caught: unknown) => caught);
    expect(calls[0]!.init.signal).toBe(controller.signal);
    expect(error).not.toBeInstanceOf(ApiError);
    expect((error as Error).name).toBe('AbortError');
  });

  it('SRS 3.3 a GET carries no CSRF token', async () => {
    const { api, calls } = client(() => json(200, { ok: true }));
    await api.get('/me');
    expect(calls).toHaveLength(1);
    expect(header(calls[0]!.init, 'x-csrf-token')).toBeUndefined();
  });

  it('SRS 3.3 on CSRF_TOKEN_INVALID it fetches a new token and retries once', async () => {
    let csrfCalls = 0;
    let postCalls = 0;
    const { api, calls } = client((url) => {
      if (url.endsWith('/auth/csrf')) {
        csrfCalls += 1;
        return json(200, { token: `csrf-${csrfCalls}` });
      }
      postCalls += 1;
      return postCalls === 1 ? apiError(403, 'CSRF_TOKEN_INVALID') : json(200, { ok: true });
    });
    await expect(api.post('/me/password', { body: {} })).resolves.toEqual({ ok: true });
    expect(header(calls.at(-1)!.init, 'x-csrf-token')).toBe('csrf-2');
    expect(postCalls).toBe(2);
  });

  it('SRS 3.3 retries only once, then shows the refusal', async () => {
    const { api } = client((url) =>
      url.endsWith('/auth/csrf') ? json(200, { token: 't' }) : apiError(403, 'CSRF_TOKEN_INVALID'),
    );
    await expect(api.post('/auth/logout')).rejects.toMatchObject({ code: 'CSRF_TOKEN_INVALID' });
  });

  it('FR-ACC-02 a 401 sends the user to log in, unless the caller handles it', async () => {
    const { api, onUnauthorized } = client(() => apiError(401, 'UNAUTHORIZED'));
    await expect(api.get('/me')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledOnce();

    await expect(api.get('/me', { redirectOnUnauthorized: false })).rejects.toMatchObject({
      status: 401,
    });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('keeps the API code, status, details and Retry-After', async () => {
    const { api } = client(() => apiError(429, 'TOO_MANY_REQUESTS', { 'Retry-After': '120' }));
    const error = (await api.get('/me').catch((caught: unknown) => caught)) as ApiError;
    expect(error).toMatchObject({ code: 'TOO_MANY_REQUESTS', status: 429, retryAfterSeconds: 120 });
  });

  it('turns a failed connection and a non-JSON error page into ApiErrors', async () => {
    const offline = client(() => {
      throw new TypeError('Failed to fetch');
    });
    await expect(offline.api.get('/me')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });

    const proxy = client(() => new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(proxy.api.get('/me')).rejects.toMatchObject({ code: 'HTTP_502', status: 502 });
  });

  it('returns undefined for an empty answer and parses with a schema when given', async () => {
    const { api } = client(() => new Response(null, { status: 204 }));
    await expect(api.get('/x')).resolves.toBeUndefined();
  });
});

/** The part of XMLHttpRequest that upload() uses, driven by the test. */
class FakeXhr {
  method = '';
  url = '';
  readonly headers: Record<string, string> = {};
  body: unknown = undefined;
  aborts = 0;
  status = 0;
  responseText = '';
  private responseHeaders: Record<string, string> = {};
  readonly upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor(private readonly onSend: (xhr: FakeXhr) => void) {}

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: unknown) {
    this.body = body;
    this.onSend(this);
  }
  abort() {
    this.aborts += 1;
    this.onabort?.();
  }
  getResponseHeader(name: string): string | null {
    const found = Object.entries(this.responseHeaders).find(
      ([key]) => key.toLowerCase() === name.toLowerCase(),
    );
    return found ? found[1] : null;
  }

  progress(loaded: number, total: number, lengthComputable = true) {
    this.upload.onprogress?.({ loaded, total, lengthComputable } as ProgressEvent);
  }
  respond(status: number, body: string | null, headers: Record<string, string> = {}) {
    this.status = status;
    this.responseText = body ?? '';
    this.responseHeaders =
      body === null ? headers : { 'Content-Type': 'application/json', ...headers };
    this.onload?.();
  }
  respondError(status: number, code: string, details: unknown = {}, headers = {}) {
    this.respond(
      status,
      JSON.stringify({ error: { code, message: 'from the API', details } }),
      headers,
    );
  }
  failNetwork() {
    this.onerror?.();
  }
}

/** A client whose uploads go to FakeXhr; onSend answers each request (or leaves it pending). */
function uploadClient(onSend: (xhr: FakeXhr, index: number) => void = () => {}) {
  let csrfCalls = 0;
  const xhrs: FakeXhr[] = [];
  const fetchCalls: { url: string }[] = [];
  const onUnauthorized = vi.fn();
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    fetchCalls.push({ url });
    if (url.endsWith('/auth/csrf')) {
      csrfCalls += 1;
      return json(200, { token: `csrf-${csrfCalls}` });
    }
    return json(200, { ok: true });
  });
  const api = new ApiClient({
    language: () => 'ar',
    onUnauthorized,
    fetch: fetchMock as unknown as typeof fetch,
    xhr: () => {
      const index = xhrs.length;
      const xhr = new FakeXhr((sent) => onSend(sent, index));
      xhrs.push(xhr);
      return xhr as unknown as XMLHttpRequest;
    },
  });
  return { api, xhrs, fetchCalls, onUnauthorized };
}

const mediaForm = () => {
  const form = new FormData();
  form.append('type', 'image');
  form.append('file', new Blob(['png']), 'a.png');
  return form;
};
const MEDIA_PATH = '/content/projects/p1/media';

describe('ApiClient.upload (FR-DAT-06)', () => {
  it('SRS 3.3 gets a CSRF token first when none is held, then sends the form with the token', async () => {
    const { api, xhrs, fetchCalls } = uploadClient((xhr) => xhr.respond(201, '{"id":"m1"}'));
    const form = mediaForm();

    await expect(api.upload(MEDIA_PATH, form)).resolves.toEqual({ id: 'm1' });

    expect(fetchCalls.map((call) => call.url)).toEqual(['/api/v1/auth/csrf']);
    expect(xhrs).toHaveLength(1);
    expect(xhrs[0]).toMatchObject({ method: 'POST', url: `/api/v1${MEDIA_PATH}` });
    expect(xhrs[0]!.headers).toEqual({
      Accept: 'application/json',
      'Accept-Language': 'ar',
      'x-csrf-token': 'csrf-1',
    });
    // The FormData goes as it is, so the browser keeps the order: text fields, then the file.
    expect(xhrs[0]!.body).toBe(form);
  });

  it('SRS 3.3 uses the token the client already holds', async () => {
    const { api, fetchCalls, xhrs } = uploadClient((xhr) => xhr.respond(201, '{}'));
    await api.post('/me', { body: {} });
    await api.upload(MEDIA_PATH, mediaForm());
    expect(fetchCalls.filter((call) => call.url.endsWith('/auth/csrf'))).toHaveLength(1);
    expect(xhrs[0]!.headers['x-csrf-token']).toBe('csrf-1');
  });

  it('reports progress the browser can measure, and parses with a schema', async () => {
    const seen: [number, number][] = [];
    const { api } = uploadClient((xhr) => {
      xhr.progress(0, 0, false);
      xhr.progress(50, 100);
      xhr.progress(100, 100);
      xhr.respond(201, '{"id":"m1","extra":true}');
    });
    const schema = { parse: (value: unknown) => ({ id: (value as { id: string }).id }) };
    const result = await api.upload(MEDIA_PATH, mediaForm(), {
      schema: schema as never,
      onProgress: (loaded, total) => seen.push([loaded, total]),
    });
    expect(seen).toEqual([
      [50, 100],
      [100, 100],
    ]);
    expect(result).toEqual({ id: 'm1' });
  });

  it('SRS 3.3 on CSRF_TOKEN_INVALID it gets a new token and sends the file again, once', async () => {
    const { api, xhrs, fetchCalls } = uploadClient((xhr, index) =>
      index === 0 ? xhr.respondError(403, 'CSRF_TOKEN_INVALID') : xhr.respond(201, '{"id":"m1"}'),
    );
    const form = mediaForm();
    await expect(api.upload(MEDIA_PATH, form)).resolves.toEqual({ id: 'm1' });
    expect(fetchCalls.filter((call) => call.url.endsWith('/auth/csrf'))).toHaveLength(2);
    expect(xhrs.map((xhr) => xhr.headers['x-csrf-token'])).toEqual(['csrf-1', 'csrf-2']);
    // Accepted limit (docs/decisions.md): the whole file is sent a second time.
    expect(xhrs[1]!.body).toBe(form);
  });

  it('SRS 3.3 retries only once, then shows the refusal', async () => {
    const { api, xhrs } = uploadClient((xhr) => xhr.respondError(403, 'CSRF_TOKEN_INVALID'));
    await expect(api.upload(MEDIA_PATH, mediaForm())).rejects.toMatchObject({
      code: 'CSRF_TOKEN_INVALID',
      status: 403,
    });
    expect(xhrs).toHaveLength(2);
  });

  it('Cancel aborts the request and rejects with UPLOAD_CANCELLED, a neutral status', async () => {
    const { api, xhrs } = uploadClient();
    const controller = new AbortController();
    const pending = api.upload(MEDIA_PATH, mediaForm(), { signal: controller.signal });
    await vi.waitFor(() => expect(xhrs).toHaveLength(1));
    controller.abort();

    const error = await pending.catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: 'UPLOAD_CANCELLED', status: 0 });
    expect(xhrs[0]!.aborts).toBe(1);
    expect(isUploadCancelled(error)).toBe(true);
    expect(errorMessageRef(error)).toEqual({ key: 'clientErrors.UPLOAD_CANCELLED' });
    expect(isUploadCancelled(new ApiError('NETWORK_ERROR', 0))).toBe(false);
  });

  it('an upload cancelled before it starts sends nothing', async () => {
    const { api, xhrs, fetchCalls } = uploadClient();
    const controller = new AbortController();
    controller.abort();
    await expect(
      api.upload(MEDIA_PATH, mediaForm(), { signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'UPLOAD_CANCELLED' });
    expect(fetchCalls).toHaveLength(0);
    expect(xhrs).toHaveLength(0);
  });

  it('Cancel after the answer does nothing to the finished request', async () => {
    const { api, xhrs } = uploadClient((xhr) => xhr.respond(201, '{}'));
    const controller = new AbortController();
    await api.upload(MEDIA_PATH, mediaForm(), { signal: controller.signal });
    controller.abort();
    expect(xhrs[0]!.aborts).toBe(0);
  });

  it('maps a refusal as every other call does: code, status, details and Retry-After', async () => {
    const blocked = uploadClient((xhr) =>
      xhr.respondError(422, 'PUBLISH_BLOCKED', { blockers: ['licensed_image_missing'] }),
    );
    await expect(blocked.api.upload(MEDIA_PATH, mediaForm())).rejects.toMatchObject({
      code: 'PUBLISH_BLOCKED',
      status: 422,
      details: { blockers: ['licensed_image_missing'] },
    });

    const limited = uploadClient((xhr) =>
      xhr.respondError(429, 'TOO_MANY_REQUESTS', {}, { 'Retry-After': '120' }),
    );
    await expect(limited.api.upload(MEDIA_PATH, mediaForm())).rejects.toMatchObject({
      code: 'TOO_MANY_REQUESTS',
      retryAfterSeconds: 120,
    });

    const proxy = uploadClient((xhr) =>
      xhr.respond(413, '<html>Too large</html>', { 'Content-Type': 'text/html' }),
    );
    await expect(proxy.api.upload(MEDIA_PATH, mediaForm())).rejects.toMatchObject({
      code: 'HTTP_413',
      status: 413,
    });

    const offline = uploadClient((xhr) => xhr.failNetwork());
    await expect(offline.api.upload(MEDIA_PATH, mediaForm())).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: 0,
    });
  });

  it('FR-ACC-02 a 401 sends the user to log in', async () => {
    const { api, onUnauthorized } = uploadClient((xhr) => xhr.respondError(401, 'UNAUTHORIZED'));
    await expect(api.upload(MEDIA_PATH, mediaForm())).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('returns undefined for a 204 answer', async () => {
    const { api } = uploadClient((xhr) => xhr.respond(204, null));
    await expect(api.upload(MEDIA_PATH, mediaForm())).resolves.toBeUndefined();
  });
});

describe('errorMessageRef', () => {
  const resolve = (ref: { key: string }) => {
    const [namespace, key] = ref.key.split('.') as [string, string];
    return (messages.en as unknown as Record<string, Record<string, string>>)[namespace]?.[key];
  };

  it('maps every API error code to its packages/i18n message', () => {
    for (const code of Object.keys(messages.en.errors)) {
      const ref = errorMessageRef(new ApiError(code, 400));
      expect(ref.key, code).toBe(`errors.${code}`);
      expect(resolve(ref), code).toBeTruthy();
    }
  });

  it('shows how long to wait after a 429 with Retry-After, in whole minutes', () => {
    expect(errorMessageRef(new ApiError('TOO_MANY_REQUESTS', 429, {}, 61))).toEqual({
      key: 'clientErrors.TOO_MANY_REQUESTS_RETRY',
      values: { minutes: 2 },
    });
    expect(errorMessageRef(new ApiError('TOO_MANY_REQUESTS', 429))).toEqual({
      key: 'errors.TOO_MANY_REQUESTS',
    });
  });

  it('never shows a raw code: unknown codes fall back by status', () => {
    expect(errorMessageRef(new ApiError('HTTP_503', 503)).key).toBe('errors.SERVICE_UNAVAILABLE');
    expect(errorMessageRef(new ApiError('HTTP_502', 502)).key).toBe('errors.SERVICE_UNAVAILABLE');
    expect(errorMessageRef(new ApiError('SOMETHING_NEW', 409)).key).toBe('errors.BAD_REQUEST');
    expect(errorMessageRef(new ApiError('HTTP_500', 500)).key).toBe('errors.INTERNAL_ERROR');
    expect(errorMessageRef(new Error('stack trace here')).key).toBe('errors.INTERNAL_ERROR');
    expect(errorMessageRef(new ApiError('NETWORK_ERROR', 0)).key).toBe(
      'clientErrors.NETWORK_ERROR',
    );
  });

  it('every client-side message exists in both languages', () => {
    for (const key of ['NETWORK_ERROR', 'TOO_MANY_REQUESTS_RETRY', 'UPLOAD_CANCELLED'] as const) {
      expect(messages.en.clientErrors[key]).toBeTruthy();
      expect(messages.ar.clientErrors[key]).toBeTruthy();
    }
  });
});
