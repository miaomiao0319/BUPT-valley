export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; details?: unknown }; requestId?: string };

const failure = (code: string, message: string): ApiResult<never> => ({
  ok: false,
  error: { code, message },
});
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function createApiClient(fetcher: typeof fetch = globalThis.fetch, timeoutMs = 10000) {
  async function request<T>(
    path: string,
    options: {
      method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
      body?: unknown;
      csrfToken?: string;
      expectedRevision?: number;
    } = {},
  ): Promise<ApiResult<T>> {
    if (!/^\/[\w-]+(?:\/[\w-]+)*$/.test(path)) return failure('VALIDATION_ERROR', '无效接口路径');
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const headers: Record<string, string> = { accept: 'application/json' };
      if (options.body !== undefined) headers['content-type'] = 'application/json';
      if (options.csrfToken) headers['x-csrf-token'] = options.csrfToken;
      if (options.expectedRevision !== undefined)
        headers['if-match'] = '"' + options.expectedRevision + '"';
      const response = await fetcher('/api/v1' + path, {
        method: options.method ?? 'GET',
        credentials: 'same-origin',
        redirect: 'error',
        cache: 'no-store',
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal,
      });
      if (response.status === 204) return { ok: true, data: undefined as T };
      if (!response.headers.get('content-type')?.includes('application/json'))
        return failure('INTERNAL_ERROR', '服务响应格式错误');
      const body: unknown = await response.json();
      if (response.ok && record(body) && body.ok === true && 'data' in body)
        return { ok: true, data: body.data as T };
      if (
        !response.ok &&
        record(body) &&
        body.ok === false &&
        record(body.error) &&
        typeof body.error.code === 'string' &&
        typeof body.error.message === 'string'
      ) {
        return {
          ok: false,
          error: {
            code: body.error.code,
            message: body.error.message,
            details: body.error.details,
          },
          ...(typeof body.requestId === 'string' ? { requestId: body.requestId } : {}),
        };
      }
      return failure(response.status === 401 ? 'UNAUTHORIZED' : 'INTERNAL_ERROR', '服务响应无效');
    } catch {
      return failure(
        signal.aborted ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
        signal.aborted ? '请求超时' : '网络请求失败',
      );
    }
  }
  return { request };
}
