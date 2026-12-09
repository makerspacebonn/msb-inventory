CREATE TABLE "deleted_users" (
	"user_id" varchar PRIMARY KEY NOT NULL,
	"deleted_at" timestamp DEFAULT now() NOT NULL
);
