ALTER TABLE "lendings" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "lendings" ADD COLUMN "external_name" varchar(200);--> statement-breakpoint
ALTER TABLE "lendings" ADD COLUMN "external_contact" varchar(200);--> statement-breakpoint
ALTER TABLE "lendings" ADD COLUMN "recorded_by" varchar;--> statement-breakpoint
ALTER TABLE "lendings" ADD CONSTRAINT "lendings_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lendings" ADD CONSTRAINT "lendings_member_or_external" CHECK (("lendings"."user_id" IS NULL) = ("lendings"."external_name" IS NOT NULL AND "lendings"."external_contact" IS NOT NULL));