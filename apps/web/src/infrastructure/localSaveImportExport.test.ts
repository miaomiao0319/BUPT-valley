import { describe, expect, it, vi } from 'vitest';
import { createLocalSaveImportExport } from './localSaveImportExport';

const data = {
  schemaVersion: 1,
  contentVersion: 'test',
  world: { sceneId: 'campus', position: [0, 0, 0] as [number, number, number], rotationY: 0 },
  game: { clock: { day: 1, minuteOfDay: 480 }, semester: { semesterNumber: 1 } },
};
const record = {
  saveId: 'original',
  name: '校园',
  revision: 7,
  createdAt: '2026-12-11T00:00:00.000Z',
  updatedAt: '2026-12-11T00:00:00.000Z',
  data,
};

function setup() {
  const load = vi.fn().mockResolvedValue({ ok: true, data: record });
  const save = vi.fn().mockResolvedValue({ ok: true, data: { ...record, saveId: 'new' } });
  const validateSnapshot = vi.fn().mockReturnValue(true);
  const backup = createLocalSaveImportExport({ load, save }, validateSnapshot, () => 'new');
  return { backup, load, save, validateSnapshot };
}

describe('local save backups', () => {
  it('exports only the name and snapshot and imports as a new record', async () => {
    const { backup, save, validateSnapshot } = setup();
    const result = await backup.exportSave('original');
    expect(result).toEqual({ ok: true, data: JSON.stringify({ name: '校园', data }) });
    if (!result.ok) throw new Error('Expected export to succeed');

    expect(await backup.importSave(result.data)).toMatchObject({ ok: true });
    expect(validateSnapshot).toHaveBeenCalledWith(data);
    expect(save).toHaveBeenCalledWith({
      saveId: 'new',
      name: '校园',
      data,
      expectedRevision: null,
    });
  });

  it('rejects malformed, oversized, invalid and future-version backups before writing', async () => {
    const { backup, save, validateSnapshot } = setup();
    const future = JSON.stringify({ name: '校园', data: { ...data, schemaVersion: 2 } });
    const invalid = JSON.stringify({ name: '校园', data: { ...data, world: null } });
    const oversized = JSON.stringify({ name: '校'.repeat(400_000), data });

    await expect(backup.importSave('{')).resolves.toMatchObject({
      error: { code: 'INVALID_SAVE_DATA' },
    });
    await expect(backup.importSave(invalid)).resolves.toMatchObject({
      error: { code: 'INVALID_SAVE_DATA' },
    });
    await expect(backup.importSave(future)).resolves.toMatchObject({
      error: { code: 'UNSUPPORTED_SAVE_VERSION' },
    });
    await expect(backup.importSave(oversized)).resolves.toMatchObject({
      error: { code: 'VALIDATION_ERROR' },
    });
    expect(validateSnapshot).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('refuses domain-invalid snapshots and propagates database conflicts', async () => {
    const { backup, save, validateSnapshot } = setup();
    const json = JSON.stringify({ name: '校园', data });

    validateSnapshot.mockReturnValueOnce(false);
    await expect(backup.importSave(json)).resolves.toMatchObject({
      error: { code: 'INVALID_SAVE_DATA' },
    });
    expect(save).not.toHaveBeenCalled();

    save.mockResolvedValueOnce({ ok: false, error: { code: 'SAVE_ID_CONFLICT' } });
    await expect(backup.importSave(json)).resolves.toMatchObject({
      error: { code: 'SAVE_ID_CONFLICT' },
    });
    expect(save).toHaveBeenCalledTimes(1);
  });
});
it('rejects a throwing snapshot validator without writing', async () => {
  const { backup, save, validateSnapshot } = setup();
  validateSnapshot.mockImplementation(() => {
    throw new Error('missing course');
  });
  expect(await backup.importSave(JSON.stringify({ name: 'test', data }))).toMatchObject({
    error: { code: 'INVALID_SAVE_DATA' },
  });
  expect(save).not.toHaveBeenCalled();
});

it('keeps ID generation failures inside the result boundary', async () => {
  const { load, save, validateSnapshot } = setup();
  const backup = createLocalSaveImportExport({ load, save }, validateSnapshot, () => {
    throw new Error('ID unavailable');
  });
  expect(await backup.importSave(JSON.stringify({ name: 'test', data }))).toMatchObject({
    error: { code: 'INTERNAL_ERROR' },
  });
  expect(save).not.toHaveBeenCalled();
});

it('requires explicit boolean approval before importing a snapshot', async () => {
  const { backup, save, validateSnapshot } = setup();
  validateSnapshot.mockReturnValue({ ok: false, error: { code: 'INVALID_SNAPSHOT' } });
  expect(await backup.importSave(JSON.stringify({ name: 'test', data }))).toMatchObject({
    error: { code: 'INVALID_SAVE_DATA' },
  });
  expect(save).not.toHaveBeenCalled();
});
