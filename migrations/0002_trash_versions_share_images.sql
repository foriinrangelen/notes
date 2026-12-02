CREATE TABLE `image` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`content_type` text NOT NULL,
	`size` integer NOT NULL,
	`created_at` integer NOT NULL,
	`checked_at` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `image_user_idx` ON `image` (`user_id`);--> statement-breakpoint
CREATE INDEX `image_checked_idx` ON `image` (`checked_at`);--> statement-breakpoint
CREATE TABLE `note_version` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`note_id` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`html` text DEFAULT '' NOT NULL,
	`margin` text DEFAULT 'normal' NOT NULL,
	`line_height` real DEFAULT 1.7 NOT NULL,
	`saved_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `note_version_note_idx` ON `note_version` (`user_id`,`note_id`,`id`);--> statement-breakpoint
CREATE TABLE `share` (
	`token` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`note_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `share_note_idx` ON `share` (`user_id`,`note_id`);--> statement-breakpoint
ALTER TABLE `note` ADD `header` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `note` ADD `footer` text;--> statement-breakpoint
ALTER TABLE `note` ADD `page_num` text DEFAULT 'total' NOT NULL;--> statement-breakpoint
ALTER TABLE `note` ADD `deleted_at` integer;--> statement-breakpoint
CREATE INDEX `note_deleted_at_idx` ON `note` (`deleted_at`);