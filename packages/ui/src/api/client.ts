import { csrfHeaderName, csrfResponseSchema } from '@reih/contracts';
import type { z } from 'zod';
import { ApiError } from './errors';

export const API_BASE = '/api/v1';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions<T> {
  /** A JSON body. */
  body?: unknown;
  /** A multipart body; the browser sets its content type. */
  formData?: FormData;
  /** Parses the answer; without it the answer is returned as JSON, or undefined when empty. */
  schema?: z.ZodType<T>;
  /**
   * When false, a 401 is the caller's to show (login, activation, reset). Otherwise the user is
   * sent to the login page.
   */
  redirectOnUnauthorized?: boolean;
  /**
   * Cancels the request (TanStack Query passes one, so a newer map view cancels an older request).
   * A cancelled request rejects with the signal's own AbortError, never an ApiError.
   */
  signal?: AbortSignal;
}

export interface UploadOptions<T> {
  /** Parses the answer; without it the answer is returned as JSON. */
  schema?: z.ZodType<T>;
  /** Bytes sent so far and in all, as the browser reports them. */
  onProgress?: (loaded: number, total: number) => void;
  /** Aborting it cancels the upload with ApiError UPLOAD_CANCELLED. */
  signal?: AbortSignal;
}

export interface ApiClientOptions {
  /** The caller's language, sent as Accept-Language so API messages match the screen. */
  language: () => string;
  /** Called on a 401 from a call that needs a session. */
  onUnauthorized?: () => void;
  fetch?: typeof fetch;
  /** Makes the XMLHttpRequest of an upload (tests pass a fake one). */
  xhr?: () => XMLHttpRequest;
}

const MUTATING = new Set<Method>(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * The web apps' one way to the API (SRS 3.3): same origin, cookies sent, the CSRF token on every
 * state-changing call, and every failure turned into an ApiError.
 */
export class ApiClient {
  private csrfToken: Promise<string> | null = null;
  private readonly fetchImpl: typeof fetch;
  private readonly xhrImpl: () => XMLHttpRequest;

  constructor(private readonly options: ApiClientOptions) {
    this.fetchImpl = options.fetch ?? ((...args) => fetch(...args));
    this.xhrImpl = options.xhr ?? (() => new XMLHttpRequest());
  }

  get<T>(path: string, options: RequestOptions<T> = {}) {
    return this.request('GET', path, options);
  }
  post<T>(path: string, options: RequestOptions<T> = {}) {
    return this.request('POST', path, options);
  }
  put<T>(path: string, options: RequestOptions<T> = {}) {
    return this.request('PUT', path, options);
  }
  patch<T>(path: string, options: RequestOptions<T> = {}) {
    return this.request('PATCH', path, options);
  }
  delete<T>(path: string, options: RequestOptions<T> = {}) {
    return this.request('DELETE', path, options);
  }

  async request<T>(method: Method, path: string, options: RequestOptions<T> = {}): Promise<T> {
    return this.withCsrfRetry(() => this.send(method, path, options));
  }

  /**
   * A multipart POST with upload progress, which fetch cannot report (FR-DAT-06): the same CSRF
   * token and retry, the same error mapping and 401 handling as every other call. Cancelling
   * through the signal aborts the request and rejects with ApiError UPLOAD_CANCELLED.
   */
  upload<T>(path: string, formData: FormData, options: UploadOptions<T> = {}): Promise<T> {
    return this.withCsrfRetry(() => this.sendUpload(path, formData, options));
  }

  /** A token from before a restart or another tab: get a fresh one and try once more. */
  private async withCsrfRetry<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'CSRF_TOKEN_INVALID') {
        this.csrfToken = null;
        return call();
      }
      throw error;
    }
  }

  private async sendUpload<T>(
    path: string,
    formData: FormData,
    options: UploadOptions<T>,
  ): Promise<T> {
    const cancelled = () => new ApiError('UPLOAD_CANCELLED', 0);
    if (options.signal?.aborted) throw cancelled();
    const token = await this.csrf();
    if (options.signal?.aborted) throw cancelled();

    const response = await new Promise<Response>((resolve, reject) => {
      const xhr = this.xhrImpl();
      const onAbort = () => xhr.abort();
      const done = () => options.signal?.removeEventListener('abort', onAbort);
      xhr.open('POST', `${API_BASE}${path}`);
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.setRequestHeader('Accept-Language', this.options.language());
      xhr.setRequestHeader(csrfHeaderName, token);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) options.onProgress?.(event.loaded, event.total);
      };
      xhr.onload = () => {
        done();
        resolve(xhrResponse(xhr));
      };
      xhr.onerror = () => {
        done();
        reject(new ApiError('NETWORK_ERROR', 0));
      };
      xhr.onabort = () => {
        done();
        reject(cancelled());
      };
      options.signal?.addEventListener('abort', onAbort, { once: true });
      xhr.send(formData);
    });
    return this.finish(response, options.schema, true);
  }

  private async send<T>(method: Method, path: string, options: RequestOptions<T>): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Accept-Language': this.options.language(),
    };
    let body: BodyInit | undefined;
    if (options.formData) {
      body = options.formData;
    } else if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    if (MUTATING.has(method)) {
      headers[csrfHeaderName] = await this.csrf();
    }

    let response: Response;
    try {
      response = await this.fetchImpl(`${API_BASE}${path}`, {
        method,
        headers,
        body,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: options.signal,
      });
    } catch (error) {
      if (options.signal?.aborted) throw error;
      throw new ApiError('NETWORK_ERROR', 0);
    }

    return this.finish(response, options.schema, options.redirectOnUnauthorized !== false);
  }

  /** An answer as the caller's value, or an ApiError; a 401 sends the user to log in. */
  private async finish<T>(
    response: Response,
    schema: z.ZodType<T> | undefined,
    redirectOnUnauthorized: boolean,
  ): Promise<T> {
    if (!response.ok) {
      const error = await toApiError(response);
      if (error.status === 401 && redirectOnUnauthorized) {
        this.options.onUnauthorized?.();
      }
      throw error;
    }
    const text = await response.text();
    if (text === '') {
      return undefined as T;
    }
    const json: unknown = JSON.parse(text);
    return schema ? schema.parse(json) : (json as T);
  }

  private csrf(): Promise<string> {
    this.csrfToken ??= this.fetchCsrf().catch((error: unknown) => {
      this.csrfToken = null;
      throw error;
    });
    return this.csrfToken;
  }

  private async fetchCsrf(): Promise<string> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${API_BASE}/auth/csrf`, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
    } catch {
      throw new ApiError('NETWORK_ERROR', 0);
    }
    if (!response.ok) {
      throw await toApiError(response);
    }
    return csrfResponseSchema.parse(await response.json()).token;
  }
}

/** An XMLHttpRequest's answer as a Response, so uploads share the one error mapping. */
function xhrResponse(xhr: XMLHttpRequest): Response {
  const headers: Record<string, string> = {};
  for (const name of ['Content-Type', 'Retry-After']) {
    const value = xhr.getResponseHeader(name);
    if (value !== null) headers[name] = value;
  }
  const empty = xhr.status === 204 || xhr.status === 205 || xhr.status === 304;
  return new Response(empty ? null : xhr.responseText, { status: xhr.status, headers });
}

async function toApiError(response: Response): Promise<ApiError> {
  const retryAfter = Number(response.headers.get('Retry-After'));
  const retryAfterSeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null;
  try {
    const body = (await response.json()) as {
      error?: { code?: unknown; details?: unknown };
    };
    if (typeof body.error?.code === 'string') {
      const details =
        body.error.details && typeof body.error.details === 'object'
          ? (body.error.details as Record<string, unknown>)
          : {};
      return new ApiError(body.error.code, response.status, details, retryAfterSeconds);
    }
  } catch {
    // A proxy's own error page, for example: the status decides the message.
  }
  return new ApiError(`HTTP_${response.status}`, response.status, {}, retryAfterSeconds);
}
