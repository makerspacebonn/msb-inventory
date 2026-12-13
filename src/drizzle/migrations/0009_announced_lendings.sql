DROP INDEX "lendings_one_open_per_item";--> statement-breakpoint
CREATE INDEX "idx_lendings_item" ON "lendings" USING btree ("item_id");