-- UX-061: tags count in the search like words. array_to_string is only
-- STABLE, which a generated column refuses; joining the tags of a text[]
-- doesn't depend on settings, so this wrapper may be IMMUTABLE
CREATE OR REPLACE FUNCTION item_tags_text(tags text[]) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  AS $$ SELECT COALESCE(array_to_string(tags, ' '), '') $$;--> statement-breakpoint
ALTER TABLE "items" drop column "search_vector";--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "search_vector" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('german', COALESCE(name, '')), 'A') ||
         setweight(to_tsvector('german', item_tags_text(tags)), 'B') ||
         setweight(to_tsvector('german',
           COALESCE(category, '') || ' ' ||
           COALESCE(manufacturer, '') || ' ' ||
           COALESCE(model, '')), 'C') ||
         setweight(to_tsvector('german',
           COALESCE(description, '') || ' ' ||
           COALESCE(morestuff, '')), 'D')) STORED;--> statement-breakpoint
ALTER TABLE "items" drop column "searchable_text";--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "searchable_text" text GENERATED ALWAYS AS (COALESCE(name, '') || ' ' ||
            COALESCE(description, '') || ' ' ||
            COALESCE(manufacturer, '') || ' ' ||
            COALESCE(model, '') || ' ' ||
            COALESCE(category, '') || ' ' ||
            COALESCE(morestuff, '') || ' ' ||
            item_tags_text(tags)) STORED;--> statement-breakpoint
-- Dropping the columns dropped their indexes too
CREATE INDEX "idx_content_search" ON "items" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "idx_searchable_text" ON "items" USING gin ("searchable_text" gin_trgm_ops);
