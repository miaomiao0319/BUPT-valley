import { validateSnapshot } from '../gameplay/p0';
import { createApiClient } from '../infrastructure/apiClient';
import { createAuthClient } from '../infrastructure/authClient';
import { createCloudSaveRepository } from '../infrastructure/cloudSaveRepository';
import {
  createLocalSaveRepository,
  validateLocalSaveData,
  type LocalSaveData,
} from '../infrastructure/localSaveRepository';
import { createSaveSyncService } from '../infrastructure/saveSyncService';
import { createScopedLocalSaveRepository } from '../infrastructure/scopedLocalSaveRepository';
import type { SaveVersion, SyncCommand, SyncRow, SyncStatus } from '../ui/AccountCloud';

export type AuthClient = ReturnType<typeof createAuthClient>;
export type CloudSaveRepository = ReturnType<typeof createCloudSaveRepository>;
export type SaveSyncService = ReturnType<typeof createSaveSyncService>;
export type ScopedLocalSaveRepository = ReturnType<typeof createScopedLocalSaveRepository>;

export interface AccountServices {
  auth: AuthClient;
  cloud: CloudSaveRepository;
  createSyncService: (
    currentAuth: () => { userId: string; csrfToken: string } | null,
  ) => SaveSyncService;
  databaseBase?: string;
}

export interface GuestSaveItem {
  saveId: string;
  name: string;
  revision: number;
  updatedAt: string;
  semesterNumber: number;
  day: number;
  minuteOfDay: number;
}

export function isValidLocalSaveData(data: LocalSaveData): boolean {
  return validateSnapshot(data.game).ok;
}

export function isSessionErrorCode(code: string): boolean {
  return code === 'SESSION_EXPIRED' || code === 'UNAUTHORIZED';
}

export function createDefaultAccountServices(): AccountServices {
  const api = createApiClient();
  const auth = createAuthClient(api);
  const cloud = createCloudSaveRepository(api);
  return {
    auth,
    cloud,
    createSyncService: (currentAuth) => createSaveSyncService(cloud, currentAuth),
  };
}

export function createOwnerSaveRepository(
  owner: string | null,
  currentOwner: () => string | null,
  databaseBase = 'campus-tales-local',
): ScopedLocalSaveRepository {
  return createScopedLocalSaveRepository(owner, currentOwner, isValidLocalSaveData, databaseBase);
}

export async function listGuestLocalSaves(
  databaseBase = 'campus-tales-local',
): Promise<{ ok: true; data: GuestSaveItem[] } | { ok: false; errorCode: string }> {
  const guestRepo = createLocalSaveRepository(databaseBase);
  try {
    const listed = await guestRepo.list();
    if (!listed.ok) return { ok: false, errorCode: listed.error.code };
    const items = listed.data
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((row) => ({
        saveId: row.saveId,
        name: row.name,
        revision: row.revision,
        updatedAt: new Date(row.updatedAt).toLocaleString('zh-CN'),
        semesterNumber: row.summary.semesterNumber,
        day: row.summary.day,
        minuteOfDay: row.summary.minuteOfDay,
      }));
    return { ok: true, data: items };
  } finally {
    guestRepo.close();
  }
}

export interface SyncCoordinatorDeps {
  ownerId: string;
  localRepo: ScopedLocalSaveRepository;
  cloudRepo: CloudSaveRepository;
  syncService: SaveSyncService;
  activeSaveId?: string;
  activeDirty?: boolean;
  onSessionExpired: () => void;
  onLocalChanged: () => void | Promise<void>;
}

const formatTimestamp = (iso: string) => new Date(iso).toLocaleString('zh-CN');

export async function loadAccountSyncRows(
  deps: SyncCoordinatorDeps,
): Promise<{ ok: true; rows: SyncRow[] } | { ok: false; errorCode: string }> {
  const [localList, cloudList] = await Promise.all([deps.localRepo.list(), deps.cloudRepo.list()]);
  if (!cloudList.ok) {
    if (isSessionErrorCode(cloudList.error.code)) deps.onSessionExpired();
    return { ok: false, errorCode: cloudList.error.code };
  }
  if (!localList.ok) {
    if (isSessionErrorCode(localList.error.code)) deps.onSessionExpired();
    return { ok: false, errorCode: localList.error.code };
  }

  const localMap = new Map(localList.data.map((item) => [item.saveId, item]));
  const cloudMap = new Map(cloudList.data.map((item) => [item.saveId, item]));
  const allIds = Array.from(new Set([...localMap.keys(), ...cloudMap.keys()]));

  const rows: SyncRow[] = [];
  for (const saveId of allIds) {
    const localItem = localMap.get(saveId);
    const cloudItem = cloudMap.get(saveId);
    const local: SaveVersion | undefined = localItem
      ? {
          saveId: localItem.saveId,
          name: localItem.name,
          revision: localItem.revision,
          updatedAt: formatTimestamp(localItem.updatedAt),
        }
      : undefined;
    const cloud: SaveVersion | undefined = cloudItem
      ? {
          saveId: cloudItem.saveId,
          name: cloudItem.name,
          revision: cloudItem.revision,
          updatedAt: formatTimestamp(cloudItem.updatedAt),
        }
      : undefined;

    let status: SyncStatus = 'local-only';
    if (localItem) {
      const st = await deps.syncService.status(deps.ownerId, saveId, localItem.revision);
      if (!st.ok) {
        if (isSessionErrorCode(st.error.code)) {
          deps.onSessionExpired();
          return { ok: false, errorCode: st.error.code };
        }
      } else if (st.data.status === 'conflict') {
        status = 'conflict';
      } else if (st.data.status === 'pending') {
        status = 'pending';
      } else if (
        st.data.status === 'synced' &&
        cloudItem &&
        st.data.baseRevision === cloudItem.revision
      ) {
        status = 'synced';
      } else {
        status = 'local-only';
      }
    } else if (cloudItem) {
      status = 'local-only';
    }

    rows.push({
      saveId,
      ...(local ? { local } : {}),
      ...(cloud ? { cloud } : {}),
      status,
      ...(deps.activeSaveId === saveId && deps.activeDirty ? { dirty: true } : {}),
    });
  }

  rows.sort((a, b) => {
    const aTime = localMap.get(a.saveId)?.updatedAt ?? cloudMap.get(a.saveId)?.updatedAt ?? '';
    const bTime = localMap.get(b.saveId)?.updatedAt ?? cloudMap.get(b.saveId)?.updatedAt ?? '';
    return bTime.localeCompare(aTime);
  });

  return { ok: true, rows };
}

export async function executeSyncCommand(
  deps: SyncCoordinatorDeps,
  command: SyncCommand,
): Promise<{ status: SyncStatus; errorCode?: string }> {
  if (command.ownerId !== deps.ownerId) {
    deps.onSessionExpired();
    return { status: 'failed', errorCode: 'UNAUTHORIZED' };
  }

  const runUpload = async (saveId: string): Promise<{ status: SyncStatus; errorCode?: string }> => {
    const loaded = await deps.localRepo.load(saveId);
    if (!loaded.ok) {
      if (isSessionErrorCode(loaded.error.code)) deps.onSessionExpired();
      return { status: 'failed', errorCode: loaded.error.code };
    }
    const uploaded = await deps.syncService.upload(deps.ownerId, {
      saveId: loaded.data.saveId,
      name: loaded.data.name,
      localRevision: loaded.data.revision,
      data: loaded.data.data,
    });
    if (uploaded.ok) {
      return { status: 'synced' };
    }
    const code = uploaded.error.code;
    if (isSessionErrorCode(code)) {
      deps.onSessionExpired();
      return { status: 'failed', errorCode: code };
    }
    if (code === 'SAVE_CONFLICT' || code === 'SAVE_ID_CONFLICT' || code === 'SAVE_NOT_FOUND') {
      return { status: 'conflict', errorCode: code };
    }
    const st = await deps.syncService.status(deps.ownerId, saveId, loaded.data.revision);
    if (st.ok && st.data.status === 'pending') {
      return { status: 'pending', errorCode: code };
    }
    if (st.ok && st.data.status === 'conflict') {
      return { status: 'conflict', errorCode: code };
    }
    return { status: 'failed', errorCode: code };
  };

  if (command.action === 'upload' || command.action === 'verify') {
    return runUpload(command.saveId);
  }

  if (command.action === 'download' || command.action === 'use-cloud') {
    const remote = await deps.cloudRepo.load(command.saveId);
    if (!remote.ok) {
      if (isSessionErrorCode(remote.error.code)) deps.onSessionExpired();
      return { status: 'failed', errorCode: remote.error.code };
    }
    if (
      command.action === 'use-cloud' &&
      command.remoteRevision !== undefined &&
      remote.data.revision !== command.remoteRevision
    ) {
      return { status: 'conflict', errorCode: 'SAVE_CONFLICT' };
    }
    const validated = validateLocalSaveData(remote.data.data);
    if (!validated.ok || !isValidLocalSaveData(validated.data)) {
      return { status: 'failed', errorCode: 'INVALID_SAVE_DATA' };
    }
    const existing = await deps.localRepo.load(command.saveId);
    if (!existing.ok && existing.error.code !== 'SAVE_NOT_FOUND') {
      if (isSessionErrorCode(existing.error.code)) deps.onSessionExpired();
      return { status: 'failed', errorCode: existing.error.code };
    }
    const expectedRevision = existing.ok ? existing.data.revision : null;
    const saved = await deps.localRepo.save({
      saveId: remote.data.saveId,
      name: remote.data.name,
      data: validated.data,
      expectedRevision,
    });
    if (!saved.ok) {
      if (isSessionErrorCode(saved.error.code)) deps.onSessionExpired();
      return { status: 'failed', errorCode: saved.error.code };
    }
    if (command.action === 'use-cloud') {
      const resolved = await deps.syncService.resolveConflict(
        deps.ownerId,
        {
          saveId: saved.data.saveId,
          name: saved.data.name,
          localRevision: saved.data.revision,
          data: saved.data.data,
        },
        remote.data.revision,
        'use-cloud',
      );
      if (!resolved.ok) {
        if (isSessionErrorCode(resolved.error.code)) deps.onSessionExpired();
        return {
          status: resolved.error.code === 'SAVE_CONFLICT' ? 'conflict' : 'failed',
          errorCode: resolved.error.code,
        };
      }
    }
    await deps.onLocalChanged();
    return { status: 'synced' };
  }

  // overwrite-cloud
  const loaded = await deps.localRepo.load(command.saveId);
  if (!loaded.ok) {
    if (isSessionErrorCode(loaded.error.code)) deps.onSessionExpired();
    return { status: 'failed', errorCode: loaded.error.code };
  }
  let expectedRemoteRevision = command.remoteRevision;
  if (expectedRemoteRevision === undefined) {
    const remote = await deps.cloudRepo.load(command.saveId);
    if (!remote.ok) {
      if (isSessionErrorCode(remote.error.code)) deps.onSessionExpired();
      return { status: 'failed', errorCode: remote.error.code };
    }
    expectedRemoteRevision = remote.data.revision;
  }
  const resolved = await deps.syncService.resolveConflict(
    deps.ownerId,
    {
      saveId: loaded.data.saveId,
      name: loaded.data.name,
      localRevision: loaded.data.revision,
      data: loaded.data.data,
    },
    expectedRemoteRevision,
    'overwrite-cloud',
  );
  if (!resolved.ok) {
    if (isSessionErrorCode(resolved.error.code)) deps.onSessionExpired();
    return {
      status: resolved.error.code === 'SAVE_CONFLICT' ? 'conflict' : 'failed',
      errorCode: resolved.error.code,
    };
  }
  return runUpload(command.saveId);
}
