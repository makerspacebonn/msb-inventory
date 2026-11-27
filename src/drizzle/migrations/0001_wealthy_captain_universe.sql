CREATE TABLE "label_sheets" (
	"user_id" varchar PRIMARY KEY NOT NULL,
	"state" json NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "label_sheets" ADD CONSTRAINT "label_sheets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;