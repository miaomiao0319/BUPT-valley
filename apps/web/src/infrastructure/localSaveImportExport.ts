import {
  validateLocalSaveData,
  type createLocalSaveRepository,
  type LocalSaveData,
} from './localSaveRepository';

type Repository = Pick<ReturnType<typeof createLocalSaveRepository>, 'load' | 'save'>;
const maxBackupBytes = 1024 * 1024;

function fitsBackupLimit(json: string): boolean {
  return json.length <= maxBackupBytes && new TextEncoder().encode(json).length <= maxBackupBytes;
}

export function createLocalSaveImportExport(
  repository: Repository,
  validateSnapshot: (data: LocalSaveData) => boolean,
  newSaveId: () => string = () => crypto.randomUUID(),
) {
  return {
    async exportSave(saveId: string) {
      const result = await repository.load(saveId);
      if (!result.ok) return result;
      const { name, data } = result.data;
      const json = JSON.stringify({ name, data });
      if (!fitsBackupLimit(json)) {
        return { ok: false, error: { code: 'VALIDATION_ERROR' } } as const;
      }
      return { ok: true, data: json } as const;
    },

    async importSave(json: string) {
      if (!fitsBackupLimit(json)) {
        return { ok: false, error: { code: 'VALIDATION_ERROR' } } as const;
      }

      let backup: unknown;
      try {
        backup = JSON.parse(json);
      } catch {
        return { ok: false, error: { code: 'INVALID_SAVE_DATA' } } as const;
      }

      if (
        !backup ||
        typeof backup !== 'object' ||
        !('name' in backup) ||
        typeof backup.name !== 'string' ||
        !backup.name.trim() ||
        !('data' in backup) ||
        Object.keys(backup).length !== 2
      ) {
        return { ok: false, error: { code: 'INVALID_SAVE_DATA' } } as const;
      }

      let checked;
      try {
        checked = validateLocalSaveData(backup.data);
      } catch {
        return { ok: false, error: { code: 'INVALID_SAVE_DATA' } } as const;
      }
      if (!checked.ok) return checked;
      if (!validateSnapshot(checked.data)) {
        return { ok: false, error: { code: 'INVALID_SAVE_DATA' } } as const;
      }

      return repository.save({
        saveId: newSaveId(),
        name: backup.name,
        data: checked.data,
        expectedRevision: null,
      });
    },
  };
}
