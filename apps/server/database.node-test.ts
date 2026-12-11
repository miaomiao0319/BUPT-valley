import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { probeRecords } from './schema.ts';

const migrationsFolder = fileURLToPath(new URL('./drizzle/', import.meta.url));

test('generated migrations apply to independent SQLite files and records persist after reopening', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'campus-sqlite-'));
  try {
    for (const name of ['first.sqlite', 'second.sqlite']) {
      const path = join(directory, name);
      const connection = new Database(path);
      try {
        const db = drizzle(connection);
        migrate(db, { migrationsFolder });
        migrate(db, { migrationsFolder });
        db.insert(probeRecords).values({ id: 'prototype', day: 2 }).run();
      } finally {
        connection.close();
      }
      const reopened = new Database(path);
      try {
        assert.deepEqual(drizzle(reopened).select().from(probeRecords).all(), [
          { id: 'prototype', day: 2 },
        ]);
      } finally {
        reopened.close();
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
