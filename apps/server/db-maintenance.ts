import Database from 'better-sqlite3';
import { backupDatabase, restoreDatabaseCopy } from './databaseBackup.ts';

const [command, source, destination, ...extra] = process.argv.slice(2);
if (
  !source ||
  !destination ||
  extra.length ||
  !['backup', 'restore-copy'].includes(command ?? '')
) {
  console.error(
    'Usage: node apps/server/db-maintenance.ts backup|restore-copy <source.sqlite> <new-target.sqlite>',
  );
  process.exitCode = 2;
} else {
  try {
    if (command === 'backup') {
      // Read-only source, no migration or modification of the running database.
      const db = new Database(source, { readonly: true, fileMustExist: true, timeout: 3000 });
      try {
        await backupDatabase(db, destination);
      } finally {
        db.close();
      }
    } else {
      await restoreDatabaseCopy(source, destination);
    }
    console.log(command + ' completed; verified new database file');
  } catch {
    // Avoid emitting paths, SQL, credentials or other database internals.
    console.error(command + ' failed; check source, destination, permissions and integrity');
    process.exitCode = 1;
  }
}
