ALTER TABLE "items" ADD COLUMN "ordered_since" timestamp;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "ordered_by" varchar;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_ordered_by_users_id_fk" FOREIGN KEY ("ordered_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;