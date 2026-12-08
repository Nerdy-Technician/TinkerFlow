ALTER TABLE integrations ADD COLUMN IF NOT EXISTS icon_url text;
ALTER TABLE integrations ADD COLUMN IF NOT EXISTS icon_mime text;
ALTER TABLE integrations ADD COLUMN IF NOT EXISTS icon_bytes bytea;
