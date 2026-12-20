import { createApiClient, type ApiResult } from './apiClient';

export interface Account {
  userId: string;
  username: string;
}
export function createAuthClient(api = createApiClient()) {
  let csrfToken: string | undefined;
  let busy = false;
  async function csrf() {
    const result = await api.request<{ csrfToken: string }>('/auth/csrf');
    if (result.ok) csrfToken = result.data.csrfToken;
    return result;
  }
  async function mutate<T>(
    path: string,
    body: unknown,
    after?: (data: T) => void,
  ): Promise<ApiResult<T>> {
    if (busy)
      return { ok: false, error: { code: 'VALIDATION_ERROR', message: '认证操作正在进行' } };
    busy = true;
    try {
      if (!csrfToken) {
        const result = await csrf();
        if (!result.ok) return result;
      }
      const result = await api.request<T>(path, { method: 'POST', body, csrfToken });
      if (result.ok) after?.(result.data);
      else if (['CSRF_INVALID', 'UNAUTHORIZED', 'SESSION_EXPIRED'].includes(result.error.code))
        csrfToken = undefined;
      return result;
    } finally {
      busy = false;
    }
  }
  return {
    register: (username: string, password: string) =>
      mutate<Account>('/auth/register', { username, password }),
    login: (username: string, password: string) =>
      mutate<{ user: Account; csrfToken: string }>(
        '/auth/login',
        { username, password },
        (data) => {
          csrfToken = data.csrfToken;
        },
      ),
    logout: () =>
      mutate<void>('/auth/logout', undefined, () => {
        csrfToken = undefined;
      }),
    me: () => api.request<Account>('/auth/me'),
    refreshCsrf: async () => {
      if (busy)
        return {
          ok: false as const,
          error: { code: 'VALIDATION_ERROR', message: '认证操作正在进行' },
        };
      busy = true;
      try {
        return await csrf();
      } finally {
        busy = false;
      }
    },
    getCsrfToken: () => csrfToken,
  };
}
