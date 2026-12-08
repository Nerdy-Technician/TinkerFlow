ALTER TABLE workflows ADD COLUMN IF NOT EXISTS form_options jsonb NOT NULL DEFAULT '{}'::jsonb;
