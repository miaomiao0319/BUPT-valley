import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const probeRecords = sqliteTable('probe_records', {
  id: text('id').primaryKey(),
  day: integer('day').notNull(),
});
