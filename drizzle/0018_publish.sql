-- Draft and publish. The editor saves a draft into workflow_steps and workflow_edges;
-- publishing copies them here, and triggers run this copy. Version 0 means never
-- published, and those workflows keep running whatever was saved last.
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS published_version integer NOT NULL DEFAULT 0;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS published_steps jsonb;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS published_edges jsonb;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS published_at timestamptz;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS published_by text NOT NULL DEFAULT '';
ALTER TABLE workflow_versions ADD COLUMN IF NOT EXISTS number integer NOT NULL DEFAULT 0;
ALTER TABLE runs ADD COLUMN IF NOT EXISTS use_draft boolean NOT NULL DEFAULT false
