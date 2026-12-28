-- Whole-workflow retries with backoff, and a dead-letter queue for runs that used them all up.
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS retry_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS retry_delay_seconds integer NOT NULL DEFAULT 60;
ALTER TABLE runs ADD COLUMN IF NOT EXISTS attempt integer NOT NULL DEFAULT 1;
ALTER TABLE runs ADD COLUMN IF NOT EXISTS run_after timestamptz;
ALTER TABLE runs ADD COLUMN IF NOT EXISTS dead_letter_at timestamptz;
CREATE INDEX IF NOT EXISTS runs_dead_letter_idx ON runs (dead_letter_at) WHERE dead_letter_at IS NOT NULL;
