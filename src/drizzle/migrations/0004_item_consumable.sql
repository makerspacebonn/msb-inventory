ALTER TABLE "items" ADD COLUMN "consumable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "used_up_since" timestamp;