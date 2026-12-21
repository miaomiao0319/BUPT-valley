import Dexie from 'dexie';
import { validateLocalSaveData, type LocalSaveData } from './localSaveRepository';
import type { ApiResult } from './apiClient';
import type { CloudSaveRecord, createCloudSaveRepository } from './cloudSaveRepository';

interface LocalRevision {
  saveId: string;
  name: string;
  localRevision: number;
  data: LocalSaveData;
}
interface Upload {
  localRevision: number;
  name: string;
  data: LocalSaveData;
  expectedRevision: number | null;
}
interface SyncRow {
  ownerId: string;
  saveId: string;
  baseRevision: number | null;
  syncedLocalRevision: number | null;
  pending: Upload | null;
  conflict: boolean;
}
type Cloud = Pick<ReturnType<typeof createCloudSaveRepository>, 'load' | 'write'>;
type Auth = { userId: string; csrfToken: string };
const fail = (code: string, message: string): ApiResult<never> => ({
  ok: false,
  error: { code, message },
});
function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const x = a as Record<string, unknown>,
    y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  return (
    keys.length === Object.keys(y).length &&
    keys.every((k) => Object.hasOwn(y, k) && equal(x[k], y[k]))
  );
}
function matches(record: CloudSaveRecord, upload: Upload) {
  return (
    record.revision === (upload.expectedRevision ?? 0) + 1 &&
    record.name === upload.name.trim() &&
    equal(record.data, upload.data)
  );
}
export function createSaveSyncService(
  cloud: Cloud,
  currentAuth: () => Auth | null,
  databaseName = 'campus-tales-sync',
) {
  const db = new Dexie(databaseName) as Dexie & { sync: Dexie.Table<SyncRow, [string, string]> };
  db.version(1).stores({ sync: '[ownerId+saveId]' });
  async function get(ownerId: string, saveId: string) {
    return db.sync.get([ownerId, saveId]);
  }
  const initial = (ownerId: string, saveId: string): SyncRow => ({
    ownerId,
    saveId,
    baseRevision: null,
    syncedLocalRevision: null,
    pending: null,
    conflict: false,
  });
  // Explicit owner-bound selection is required from App. No guest auto-upload.
  async function upload(
    ownerId: string,
    local: LocalRevision,
  ): Promise<ApiResult<{ baseRevision: number; uploadedLocalRevision: number }>> {
    const auth = currentAuth();
    if (!auth || auth.userId !== ownerId) return fail('UNAUTHORIZED', '请登录原账号');
    const csrfToken = auth.csrfToken;
    if (!navigator.locks) return fail('INTERNAL_ERROR', '当前浏览器不支持同步协调');
    return navigator.locks.request(
      'campus-sync:' + ownerId + ':' + local.saveId,
      { ifAvailable: true },
      async (lock) => {
        if (!lock) return fail('SAVE_CONFLICT', '该存档正在同步');
        if (currentAuth()?.userId !== ownerId || currentAuth()?.csrfToken !== auth.csrfToken)
          return fail('UNAUTHORIZED', '会话已经变化');
        const row = (await get(ownerId, local.saveId)) ?? initial(ownerId, local.saveId);
        if (row.conflict) return fail('SAVE_CONFLICT', '请先处理云存档冲突');
        if (row.syncedLocalRevision !== null && local.localRevision < row.syncedLocalRevision)
          return fail('SAVE_CONFLICT', '本地版本已经变化');
        async function commit(pending: Upload, record: CloudSaveRecord) {
          if (!matches(record, pending)) return fail('INTERNAL_ERROR', '云存档返回内容不一致');
          await db.sync.put({
            ...row,
            baseRevision: record.revision,
            syncedLocalRevision: pending.localRevision,
            pending: null,
            conflict: false,
          });
          if (currentAuth()?.userId !== ownerId || currentAuth()?.csrfToken !== csrfToken)
            return fail('UNAUTHORIZED', '会话已经变化');
          return {
            ok: true as const,
            data: { baseRevision: record.revision, uploadedLocalRevision: pending.localRevision },
          };
        }
        if (row.pending) {
          const remote = await cloud.load(local.saveId);
          if (currentAuth()?.userId !== ownerId || currentAuth()?.csrfToken !== auth.csrfToken)
            return fail('UNAUTHORIZED', '会话已经变化');
          if (remote.ok && matches(remote.data, row.pending))
            return commit(row.pending, remote.data);
          if (
            (remote.ok && remote.data.revision !== row.pending.expectedRevision) ||
            (!remote.ok &&
              remote.error.code === 'SAVE_NOT_FOUND' &&
              row.pending.expectedRevision !== null)
          ) {
            await db.sync.put({ ...row, conflict: true });
            return fail('SAVE_CONFLICT', '云存档已经变化');
          }
          if (!remote.ok && remote.error.code !== 'SAVE_NOT_FOUND') return remote;
        }
        if (
          !row.pending &&
          row.syncedLocalRevision === local.localRevision &&
          row.baseRevision !== null
        )
          return {
            ok: true,
            data: { baseRevision: row.baseRevision, uploadedLocalRevision: local.localRevision },
          };
        const pending = row.pending ?? {
          localRevision: local.localRevision,
          name: local.name,
          data: structuredClone(local.data),
          expectedRevision: row.baseRevision,
        };
        await db.sync.put({ ...row, pending });
        if (currentAuth()?.userId !== ownerId || currentAuth()?.csrfToken !== auth.csrfToken)
          return fail('UNAUTHORIZED', '会话已经变化');
        const result = await cloud.write(
          local.saveId,
          pending.name,
          pending.data,
          pending.expectedRevision,
          auth.csrfToken,
        );
        if (result.ok) return commit(pending, result.data);
        if (['SAVE_CONFLICT', 'SAVE_ID_CONFLICT', 'SAVE_NOT_FOUND'].includes(result.error.code)) {
          await db.sync.put({ ...row, pending, conflict: true });
        } else if (
          [
            'VALIDATION_ERROR',
            'INVALID_SAVE_DATA',
            'UNSUPPORTED_SAVE_VERSION',
            'PAYLOAD_TOO_LARGE',
            'SAVE_LIMIT_REACHED',
            'UNAUTHORIZED',
            'SESSION_EXPIRED',
            'CSRF_INVALID',
            'FORBIDDEN',
            'RATE_LIMITED',
          ].includes(result.error.code)
        ) {
          // A definitive rejected write did not commit. Do not pin an invalid older
          // snapshot forever; leave the current local revision dirty for a corrected retry.
          await db.sync.put({ ...row, pending: null });
        }
        if (currentAuth()?.userId !== ownerId || currentAuth()?.csrfToken !== auth.csrfToken)
          return fail('UNAUTHORIZED', '会话已经变化');
        return result;
      },
    );
  }
  return {
    close: () => db.close(),
    // App asks for explicit confirmation and, for use-cloud, backs up and durably applies
    // the remote data first. Neither option performs a cloud write here.
    async resolveConflict(
      ownerId: string,
      local: LocalRevision,
      expectedRemoteRevision: number,
      choice: 'use-cloud' | 'overwrite-cloud',
    ) {
      const auth = currentAuth();
      if (!auth || auth.userId !== ownerId) return fail('UNAUTHORIZED', '请登录原账号');
      if (!navigator.locks) return fail('INTERNAL_ERROR', '当前浏览器不支持同步协调');
      try {
        if (
          !Number.isSafeInteger(local.localRevision) ||
          local.localRevision < 1 ||
          !Number.isSafeInteger(expectedRemoteRevision) ||
          expectedRemoteRevision < 1 ||
          !['use-cloud', 'overwrite-cloud'].includes(choice) ||
          !validateLocalSaveData(local.data).ok
        )
          return fail('VALIDATION_ERROR', '冲突处理参数无效');
        const snapshot = structuredClone(local);
        return await navigator.locks.request(
          'campus-sync:' + ownerId + ':' + snapshot.saveId,
          { ifAvailable: true },
          async (lock) => {
            if (!lock) return fail('SAVE_CONFLICT', '该存档正在同步');
            const state = await get(ownerId, snapshot.saveId);
            if (!state?.conflict) return fail('VALIDATION_ERROR', '当前没有待处理冲突');
            const remote = await cloud.load(snapshot.saveId);
            if (!remote.ok) return remote;
            if (currentAuth()?.userId !== ownerId || currentAuth()?.csrfToken !== auth.csrfToken)
              return fail('UNAUTHORIZED', '会话已经变化');
            if (remote.data.revision !== expectedRemoteRevision)
              return fail('SAVE_CONFLICT', '云存档再次变化，请重新确认');
            if (
              choice === 'use-cloud' &&
              (!equal(snapshot.data, remote.data.data) || snapshot.name.trim() !== remote.data.name)
            )
              return fail('VALIDATION_ERROR', '本地尚未恢复到确认的云版本');
            await db.sync.put({
              ...state,
              baseRevision: expectedRemoteRevision,
              pending: null,
              conflict: false,
              syncedLocalRevision: choice === 'use-cloud' ? snapshot.localRevision : null,
            });
            if (currentAuth()?.userId !== ownerId || currentAuth()?.csrfToken !== auth.csrfToken)
              return fail('UNAUTHORIZED', '会话已经变化');
            return { ok: true as const, data: undefined };
          },
        );
      } catch {
        return fail('INTERNAL_ERROR', '同步状态保存失败');
      }
    },
    async upload(ownerId: string, local: LocalRevision) {
      try {
        if (
          !Number.isSafeInteger(local.localRevision) ||
          local.localRevision < 1 ||
          !validateLocalSaveData(local.data).ok
        )
          return fail('VALIDATION_ERROR', '本地存档无效');
        return await upload(ownerId, structuredClone(local));
      } catch {
        return fail('INTERNAL_ERROR', '同步状态保存失败');
      }
    },
    async status(ownerId: string, saveId: string, localRevision: number) {
      if (currentAuth()?.userId !== ownerId) return fail('UNAUTHORIZED', '请登录原账号');
      try {
        const state = await get(ownerId, saveId);
        if (currentAuth()?.userId !== ownerId) return fail('UNAUTHORIZED', '请登录原账号');
        return {
          ok: true as const,
          data: {
            baseRevision: state?.baseRevision ?? null,
            status: state?.conflict
              ? 'conflict'
              : state?.pending
                ? 'pending'
                : state?.syncedLocalRevision === localRevision
                  ? 'synced'
                  : state
                    ? 'pending'
                    : 'local-only',
          },
        };
      } catch {
        return fail('INTERNAL_ERROR', '同步状态读取失败');
      }
    },
  };
}
