-- Minutes saved are recorded on each successful run when it finishes, so changing a
-- workflow's estimate later doesn't rewrite past reports.
ALTER TABLE runs ADD COLUMN IF NOT EXISTS minutes_saved integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS runs_created_idx ON runs (created_at DESC);
