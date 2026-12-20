import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { fileURLToPath } from 'node:url';
import { backupDatabase } from './databaseBackup.ts';

const migrationsFolder = fileURLToPath(new URL('./drizzle/', import.meta.url));

export function openDatabase(path: string) {
  const connection = new Database(path);
  try {
    connection.pragma('foreign_keys = ON');
    connection.pragma('busy_timeout = 3000');
    connection.pragma('journal_mode = WAL');
    connection.pragma('synchronous = FULL');
    const db = drizzle(connection);
    migrate(db, { migrationsFolder });
    return {
      db,
      backup: (destination: string) => backupDatabase(connection, destination),
      close: () => connection.close(),
    };
  } catch (error) {
    connection.close();
    throw error;
  }
}
