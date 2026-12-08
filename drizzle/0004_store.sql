ALTER TABLE integrations ADD COLUMN IF NOT EXISTS catalog_slug text;
ALTER TABLE integrations ADD COLUMN IF NOT EXISTS spec_source_url text;
CREATE INDEX IF NOT EXISTS integrations_catalog_slug_idx ON integrations (catalog_slug)
