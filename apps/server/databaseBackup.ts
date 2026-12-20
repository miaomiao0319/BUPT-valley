import Database from 'better-sqlite3';
import { open, unlink } from 'node:fs/promises';

function verify(connection: Database.Database) {
  if (
    connection.pragma('integrity_check', { simple: true }) !== 'ok' ||
    (connection.pragma('foreign_key_check') as unknown[]).length !== 0
  )
    throw new Error('Database integrity check failed');
}

// Reserve a fresh destination before SQLite writes; never replace an existing file.
export async function backupDatabase(source: Database.Database, destination: string) {
  const file = await open(destination, 'wx', 0o600);
  await file.close();
  try {
    await source.backup(destination);
    const backup = new Database(destination, { readonly: true, fileMustExist: true });
    try {
      verify(backup);
    } finally {
      backup.close();
    }
  } catch (error) {
    await unlink(destination);
    throw error;
  }
}

export async function restoreDatabaseCopy(backupPath: string, destination: string) {
  const backup = new Database(backupPath, { readonly: true, fileMustExist: true });
  try {
    verify(backup);
    await backupDatabase(backup, destination);
  } finally {
    backup.close();
  }
  try {
    const restored = new Database(destination, { fileMustExist: true });
    try {
      // Restoring accounts and saves must not revive a previously revoked login.
      const hasSessions = restored
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sessions'")
        .get();
      if (hasSessions) restored.prepare('DELETE FROM sessions').run();
      verify(restored);
    } finally {
      restored.close();
    }
  } catch (error) {
    await unlink(destination);
    throw error;
  }
}
