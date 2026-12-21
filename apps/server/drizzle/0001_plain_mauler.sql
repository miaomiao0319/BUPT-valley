CREATE TABLE `game_saves` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`schema_version` integer NOT NULL,
	`content_version` text NOT NULL,
	`revision` integer NOT NULL,
	`state_json` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "game_saves_schema_positive" CHECK("game_saves"."schema_version" >= 1),
	CONSTRAINT "game_saves_revision_positive" CHECK("game_saves"."revision" >= 1),
	CONSTRAINT "game_saves_json_valid" CHECK(json_valid("game_saves"."state_json"))
);
--> statement-breakpoint
CREATE INDEX `game_saves_owner_updated_idx` ON `game_saves` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`session_id_hash` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`session_data_json` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "sessions_json_valid" CHECK(json_valid("sessions"."session_data_json"))
);
--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_expiry_idx` ON `sessions` (`expires_at`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`username_normalized` text NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_normalized_unique` ON `users` (`username_normalized`);