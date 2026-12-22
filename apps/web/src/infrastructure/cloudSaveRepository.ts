import { createApiClient, type ApiResult } from './apiClient';
import { validateLocalSaveData, type LocalSaveData } from './localSaveRepository';

export interface CloudSaveRecord {
  saveId: string;
  name: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  data: LocalSaveData;
}
export interface CloudSaveSummary {
  saveId: string;
  name: string;
  revision: number;
  schemaVersion: number;
  contentVersion: string;
  updatedAt: string;
  summary: { day: number; minuteOfDay: number; semesterNumber: number };
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const error = (code: string, message: string): ApiResult<never> => ({
  ok: false,
  error: { code, message },
});
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function revision(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
function validData(value: unknown) {
  try {
    return validateLocalSaveData(value).ok;
  } catch {
    return false;
  }
}
function validRecord(value: unknown, id: string): value is CloudSaveRecord {
  return (
    record(value) &&
    value.saveId === id &&
    typeof value.name === 'string' &&
    revision(value.revision) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    validData(value.data)
  );
}
function validSummary(value: unknown): value is CloudSaveSummary {
  return (
    record(value) &&
    typeof value.saveId === 'string' &&
    uuid.test(value.saveId) &&
    typeof value.name === 'string' &&
    revision(value.revision) &&
    revision(value.schemaVersion) &&
    typeof value.contentVersion === 'string' &&
    typeof value.updatedAt === 'string' &&
    record(value.summary) &&
    revision(value.summary.day) &&
    revision(value.summary.semesterNumber) &&
    typeof value.summary.minuteOfDay === 'number' &&
    Number.isInteger(value.summary.minuteOfDay) &&
    value.summary.minuteOfDay >= 0 &&
    value.summary.minuteOfDay < 1440
  );
}
export function createCloudSaveRepository(api = createApiClient()) {
  async function checked(
    result: Promise<ApiResult<unknown>>,
    id: string,
  ): Promise<ApiResult<CloudSaveRecord>> {
    const r = await result;
    if (!r.ok) return r;
    return validRecord(r.data, id)
      ? { ok: true, data: r.data }
      : error('INTERNAL_ERROR', '云存档响应无效');
  }
  return {
    async list(): Promise<ApiResult<CloudSaveSummary[]>> {
      const r = await api.request<unknown>('/saves');
      if (!r.ok) return r;
      return Array.isArray(r.data) && r.data.every(validSummary)
        ? { ok: true, data: r.data }
        : error('INTERNAL_ERROR', '云存档列表无效');
    },
    load(id: string) {
      return uuid.test(id)
        ? checked(api.request('/saves/' + id), id)
        : Promise.resolve(error('VALIDATION_ERROR', '存档 ID 无效'));
    },
    write(
      id: string,
      name: string,
      data: LocalSaveData,
      expectedRevision: number | null,
      csrfToken: string,
    ) {
      if (
        !uuid.test(id) ||
        !name.trim() ||
        !validData(data) ||
        (expectedRevision !== null && !revision(expectedRevision))
      )
        return Promise.resolve(error('VALIDATION_ERROR', '存档参数无效'));
      if (!csrfToken) return Promise.resolve(error('CSRF_INVALID', '请重新验证会话'));
      return expectedRevision === null
        ? checked(
            api.request('/saves', { method: 'POST', body: { saveId: id, name, data }, csrfToken }),
            id,
          )
        : checked(
            api.request('/saves/' + id, {
              method: 'PUT',
              body: { name, data, expectedRevision },
              csrfToken,
            }),
            id,
          );
    },
    delete(id: string, expectedRevision: number, csrfToken: string): Promise<ApiResult<void>> {
      if (!uuid.test(id) || !revision(expectedRevision))
        return Promise.resolve(error('VALIDATION_ERROR', '存档参数无效'));
      if (!csrfToken) return Promise.resolve(error('CSRF_INVALID', '请重新验证会话'));
      return api.request('/saves/' + id, { method: 'DELETE', expectedRevision, csrfToken });
    },
  };
}
