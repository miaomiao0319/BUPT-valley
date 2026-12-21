import { createLocalSaveRepository, type LocalSaveData } from './localSaveRepository';
import { createLocalSaveImportExport } from './localSaveImportExport';

type Owner = string | null;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const denied = () => ({ ok: false as const, error: { code: 'UNAUTHORIZED' as const } });
const invalid = () => ({ ok: false as const, error: { code: 'VALIDATION_ERROR' as const } });
function databaseName(owner: Owner, base: string) {
  if (owner === null) return base;
  if (!uuid.test(owner)) throw new Error('Invalid local save owner');
  return base + ':account:' + owner.toLowerCase();
}

/** Per-account database boundary. App supplies the authenticated owner and recreates the handle on account change. */
export function createScopedLocalSaveRepository(
  owner: Owner,
  currentOwner: () => Owner,
  validateSnapshot: (data: LocalSaveData) => boolean,
  base = 'campus-tales-local',
) {
  const repository = createLocalSaveRepository(databaseName(owner, base));
  const backups = createLocalSaveImportExport(repository, validateSnapshot);
  let closed = false;
  const active = () => !closed && currentOwner() === owner;
  async function guard<T>(operation: () => Promise<T>) {
    if (!active()) return denied();
    const result = await operation();
    return active() ? result : denied();
  }
  return {
    close() {
      closed = true;
      repository.close();
    },
    list: () => guard(() => repository.list()),
    load: (id: string) => guard(() => repository.load(id)),
    save: (request: Parameters<typeof repository.save>[0]) => guard(() => repository.save(request)),
    delete: (id: string, revision: number) => guard(() => repository.delete(id, revision)),
    exportSave: (id: string) => guard(() => backups.exportSave(id)),
    importSave: (json: string) => guard(() => backups.importSave(json)),
    listMigrationBackups: () => guard(() => repository.listMigrationBackups()),
    restoreMigrationBackup: (sourceId: string, revision: number, targetId: string) =>
      guard(() =>
        repository.restoreMigrationBackup(sourceId, revision, targetId, validateSnapshot),
      ),
    // Explicit player choice. Copy guest data to a new account slot, leaving guest data in place.
    importLegacyPlaytest() {
      return guard(async () => {
        if (owner === null) return invalid();
        const guest = createLocalSaveRepository(databaseName(null, base));
        try {
          const existing = await guest.load('integration-playtest');
          if (!existing.ok) return existing;
          if (!active()) return denied();
          try {
            if (validateSnapshot(structuredClone(existing.data.data)) !== true) return invalid();
          } catch {
            return invalid();
          }
          return repository.copyLegacyPlaytest({
            name: existing.data.name,
            data: existing.data.data,
          });
        } finally {
          guest.close();
        }
      });
    },
    copyGuestSave(sourceId: string, newId: string) {
      return guard(async () => {
        if (owner === null || sourceId === newId || !uuid.test(newId)) return invalid();
        const guest = createLocalSaveRepository(databaseName(null, base));
        try {
          const existing = await guest.load(sourceId);
          if (!existing.ok) return existing;
          if (!active()) return denied();
          try {
            if (validateSnapshot(structuredClone(existing.data.data)) !== true) return invalid();
          } catch {
            return invalid();
          }
          return repository.save({
            saveId: newId,
            name: existing.data.name,
            data: existing.data.data,
            expectedRevision: null,
          });
        } finally {
          guest.close();
        }
      });
    },
  };
}
