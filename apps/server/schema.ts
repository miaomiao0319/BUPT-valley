import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const probeRecords = sqliteTable('probe_records', {
  id: text('id').primaryKey(),
  day: integer('day').notNull(),
});

export const users = sqliteTable('users', {
  id: text('id').primaryKey().notNull(),
  username: text('username').notNull(),
  usernameNormalized: text('username_normalized').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const sessions = sqliteTable(
  'sessions',
  {
    sessionIdHash: text('session_id_hash').primaryKey().notNull(),
    userId: text('user_id').references(() => users.id),
    sessionDataJson: text('session_data_json').notNull(),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('sessions_user_idx').on(table.userId),
    index('sessions_expiry_idx').on(table.expiresAt),
    check('sessions_json_valid', sql`json_valid(${table.sessionDataJson})`),
  ],
);

export const gameSaves = sqliteTable(
  'game_saves',
  {
    id: text('id').primaryKey().notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    name: text('name').notNull(),
    schemaVersion: integer('schema_version').notNull(),
    contentVersion: text('content_version').notNull(),
    revision: integer('revision').notNull(),
    stateJson: text('state_json').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('game_saves_owner_updated_idx').on(table.userId, table.updatedAt),
    check('game_saves_schema_positive', sql`${table.schemaVersion} >= 1`),
    check('game_saves_revision_positive', sql`${table.revision} >= 1`),
    check('game_saves_json_valid', sql`json_valid(${table.stateJson})`),
  ],
);
