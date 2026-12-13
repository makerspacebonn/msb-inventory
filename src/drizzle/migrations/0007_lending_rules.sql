ALTER TABLE "items" ADD COLUMN "lendable" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "max_lending_days" integer DEFAULT 7;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_max_lending_days" CHECK ("items"."max_lending_days" > 0);