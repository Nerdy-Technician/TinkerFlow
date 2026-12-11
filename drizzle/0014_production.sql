ALTER TABLE workflows ADD COLUMN IF NOT EXISTS error_workflow_id uuid;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS minutes_saved integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS runs_workflow_created_idx ON runs (workflow_id, created_at DESC);
