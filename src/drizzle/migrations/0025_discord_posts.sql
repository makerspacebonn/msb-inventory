CREATE TABLE "discord_posts" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "discord_posts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"kind" varchar(10) NOT NULL,
	"message_id" varchar(30) NOT NULL,
	"group_key" varchar(50),
	"lending_ids" integer[] DEFAULT '{}' NOT NULL,
	"content" text NOT NULL,
	"photos" text[] DEFAULT '{}' NOT NULL,
	"delete_at" timestamp,
	CONSTRAINT "discord_posts_kind_fields" CHECK (("discord_posts"."kind" = 'lending') = ("discord_posts"."group_key" IS NOT NULL AND "discord_posts"."delete_at" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "discord_webhook" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"url" text NOT NULL,
	"updated_at" timestamp NOT NULL,
	CONSTRAINT "discord_webhook_single_row" CHECK ("discord_webhook"."id" = 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "idx_discord_posts_group" ON "discord_posts" USING btree ("group_key");