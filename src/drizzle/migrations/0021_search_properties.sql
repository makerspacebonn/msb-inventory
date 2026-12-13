-- UX-057: the search finds items by their properties' names and values.
-- Joining them takes a subquery over the jsonb list; it depends on nothing
-- but the value, so the wrapper may be IMMUTABLE, as a generated column needs
CREATE OR REPLACE FUNCTION item_properties_text(properties jsonb) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  AS $$ SELECT COALESCE(string_agg(
    (property->>'name') || ' ' || (property->>'value'), ' '), '')
    FROM jsonb_array_elements(COALESCE(properties, '[]'::jsonb)) AS property $$;--> statement-breakpoint
ALTER TABLE "items" drop column "search_vector";--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "search_vector" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('german', COALESCE(name, '')), 'A') ||
         setweight(to_tsvector('german', item_tags_text(tags)), 'B') ||
         setweight(to_tsvector('german',
           COALESCE(category, '') || ' ' ||
           COALESCE(manufacturer, '') || ' ' ||
           COALESCE(model, '') || ' ' ||
           item_properties_text(properties)), 'C') ||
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
            item_tags_text(tags) || ' ' ||
            item_properties_text(properties)) STORED;--> statement-breakpoint
-- Dropping the columns dropped their indexes too
CREATE INDEX "idx_content_search" ON "items" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "idx_searchable_text" ON "items" USING gin ("searchable_text" gin_trgm_ops);
